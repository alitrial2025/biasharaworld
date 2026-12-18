import {createHash} from 'node:crypto';
import {z} from 'zod';
import {admin,identity,loadBusiness,ensureBusiness,fail,json,ApiError} from '@/lib/backend/server';
import {applyCommand} from '@/lib/backend/commands';
import {businessStorefront} from '@/lib/backend/storefront';
import {splitState} from '@/lib/backend/empty';
import {merchantVerificationStatus,verificationRequired} from '@/lib/backend/merchant-verification';
import {requireSubscriptionCapacity} from '@/lib/backend/subscriptions';
export const dynamic='force-dynamic';
// Restrict the response only. Always validate and commit against the complete server state.
function forDevice(workspace:Awaited<ReturnType<typeof loadBusiness>>, actor:string) {
 if(!workspace||["Owner","Manager"].includes(workspace.role))return workspace;
 const state=structuredClone(workspace.state);
 state.operations.receipts=state.operations.receipts.filter(r=>r.recordedBy===actor);
 const ids=new Set(state.operations.receipts.map(r=>r.id));
 state.operations.returns=state.operations.returns.filter(r=>ids.has(r.saleId));
 state.sales=state.sales.filter(s=>ids.has(s.id));
 state.expenses=[];state.target=0;
 state.products.forEach(p=>{p.cost=0});
 for(const item of [...state.operations.receipts,...state.operations.documents,...state.operations.deliveries]){
   item.lines.forEach(line=>{delete line.cost});
 }
 return {...workspace,state};
}
export async function GET(request:Request) {
 try {const user=await identity(request);return json({workspace:forDevice(await loadBusiness(user,true),user.id)});}catch(e){return fail(e)}
}
export async function POST(request:Request) {
 try {
  const user=await identity(request);
  if(Number(request.headers.get('content-length')||0)>200000) throw new ApiError('Request is too large.',413);
  const raw=await request.text();if(raw.length>200000) throw new ApiError('Request is too large.',413);
  const body=JSON.parse(raw);
  if(body.type==='createBusiness') {
   const profile=z.object({name:z.string().trim().min(1).max(200),business:z.string().trim().min(1).max(200),location:z.string().trim().max(200),type:z.string().trim().min(1).max(200)}).strict().parse(body.profile);
   return json({workspace:forDevice(await ensureBusiness(user,profile),user.id)});
  }
  const input=z.object({businessId:z.uuid().optional(),requestId:z.uuid(),revision:z.number().int().min(0),command:z.unknown(),draft:z.object({cart:z.record(z.string().regex(/^\d+$/),z.number().int().min(0).max(1000000)),customer:z.string().trim().min(1).max(200),discount:z.number().int().min(0).max(1e9),discountKind:z.enum(['percent','fixed']),promotion:z.string().max(30),redeem:z.number().int().min(0).max(1e9)}).strict().optional()}).strict().parse(body);
  const workspace=await loadBusiness(user,true);
  if(!workspace) throw new ApiError('Create your business first.',409);
  if(input.businessId&&input.businessId!==workspace.businessId)throw new ApiError("Workspace changed. Review your saved transactions.",409);
  const hash=createHash('sha256').update(JSON.stringify({command:input.command,...(input.draft?{draft:input.draft}:{})})).digest('hex');
  // A retried confirmed command returns its original result, even if stock has changed since then.
  const previous=await admin().from('business_commands').select('user_id,command_hash,result').eq('business_id',workspace.businessId).eq('request_id',input.requestId).maybeSingle();
  if(previous.error) throw new ApiError('Could not verify this request. Retry safely.',503);
  if(previous.data) {
   if(previous.data.user_id!==user.id||previous.data.command_hash!==hash) throw new ApiError('Request ID was used for another action.',409);
   return json({workspace:forDevice(workspace,user.id),result:{...previous.data.result,duplicate:true}});
  }
  if(input.revision!==workspace.revision) throw new ApiError('Records changed. Refresh and review before trying again.',409);
  if(input.draft)Object.assign(workspace.state.operations,input.draft);
  const branchCount=workspace.state.operations.branches.length;
  const teamCount=workspace.state.members.length;
  const result=applyCommand(workspace.state,input.command,workspace.role);
  const command=input.command as {type:string;published?:boolean;id?:number;kind?:string};
  if(command.type==='addBranch') await requireSubscriptionCapacity(workspace.businessId,'branchLimit',branchCount);
  if(command.type==='inviteMember') await requireSubscriptionCapacity(workspace.businessId,'teamLimit',teamCount);
  if(command.type==='shop' && (await businessStorefront(workspace.businessId))?.live) {
   throw new ApiError('Manage the published storefront in Shop builder.',409);
  }
  if(command.type==='shop' && command.published===true) {
   const status=await merchantVerificationStatus(workspace.businessId);
   if(status!=='verified')throw new ApiError(verificationRequired[status],403);
  }
  if(command.type==='return') {
   const online=await admin().from('customer_order_payments').select('receipt_id')
    .eq('business_id',workspace.businessId).eq('receipt_id',command.id).maybeSingle();
   if(online.error)throw new ApiError('Could not verify the receipt before recording a return.',503);
   if(online.data)throw new ApiError('This receipt was paid online. Review the refund in Paystack and contact support to reconcile the return.',409);
  }
  const priorReceipts=new Set(workspace.state.operations.receipts.map(r=>r.id));
  for(const r of result.state.operations.receipts)if(!priorReceipts.has(r.id))r.recordedBy=user.id;
  const {business,workspace:personal}=splitState(result.state);
  const auditedCommand=command.type==='importBusiness'?{type:command.type,kind:command.kind}:input.command;
  const {data,error}=await admin().rpc('commit_business_command',{
   p_business:workspace.businessId,p_user:user.id,p_revision:workspace.revision,p_request:input.requestId,p_hash:hash,
   p_type:command.type,p_state:business,p_workspace:personal,p_result:{message:result.message,id:result.id},p_input:{command:auditedCommand,...(input.draft?{draft:input.draft}:{})}
  });
  if(data?.conflict)throw new ApiError('Records changed. Refresh and review before trying again.',409);
  if(error?.code==='42501' && error.message.includes('Merchant verification is required'))throw new ApiError('Complete merchant verification before publishing the shop.',403);
  if(error?.code==='42501' && error.message.includes('online payment is pending'))throw new ApiError('An online payment is pending for this order. Check its status before recording another payment.',409);
  if(error) throw new ApiError(error.code==='40001'?'Records changed. Refresh and review before trying again.':'The change could not be confirmed. Retry the same request safely.',error.code==='40001'?409:503);
  return json({workspace:forDevice(await loadBusiness(user,true),user.id),result:data});
 } catch(e) {return fail(e)}
}
