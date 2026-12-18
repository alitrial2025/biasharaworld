import {ZodError} from 'zod';
import {createClient, type User} from '@supabase/supabase-js';
import {emptyBusiness,mergeState} from './empty';
import type {DemoState} from '../data';
export function admin() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key) throw new Error('Business service is not configured.');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(15000),cache:'no-store'})}});
}
export async function verifiedSession(request:Request,allowSuspended=false) {
 const header=request.headers.get('authorization');
 if(!header?.startsWith('Bearer ')) throw new ApiError('Sign in to continue.',401);
 const {data,error}=await admin().auth.getUser(header.slice(7));
 if(error||!data.user) throw new ApiError(error&&(!error.status||error.status>=500)?'Account service is temporarily unavailable. Please retry.':'Your session expired. Please sign in again.',error&&(!error.status||error.status>=500)?503:401);
 const {session_id:sid,aal}=JSON.parse(Buffer.from(header.slice(7).split('.')[1],"base64url").toString());
 const actor=data.user.id;
 if(!sid)throw new ApiError("Sign in again.",401);
 const {data:access,error:err}=await admin().rpc("platform_session",{actor,sid});
 if(err)throw new ApiError("Cannot verify access. Retry shortly.",503);
 if(!access?.valid)throw new ApiError("Please sign in again on this device.",401);
 if(access.factor && aal!=="aal2")throw new ApiError("Enter your authenticator code.",428);
 if(access.suspended&&!allowSuspended)throw new ApiError("Access suspended. Contact support to request a review.",423);
 return {user:data.user,actor,sid,operator:!!access.operator,factor:!!access.factor,verified:aal==="aal2"&&!!access.factor,suspended:!!access.suspended};
}
export async function identity(request:Request):Promise<User>{
 return (await verifiedSession(request)).user;
}
export class ApiError extends Error {constructor(message:string,public status=400){super(message)}}
export async function businessMembership(user: User, db = admin()) {
 const claimed=await db.rpc("claim_business_invites",{p_user:user.id,p_email:user.email||""});
 if(claimed.error)throw new ApiError("Could not check team membership. Please retry.",503);
 const {data:members,error}=await db.from('business_members').select('business_id,role').eq('user_id',user.id).order('business_id').limit(1);
 if(error) throw new ApiError('Business records are unavailable. Please retry.',503);
 return members?.[0] ?? null;
}
export async function loadBusiness(user:User, withPageKind = false) {
 const membership = await businessMembership(user);
 if (!membership) return null;
 const db = admin();
 const [record,workspace,business,page]=await Promise.all([
  db.from('business_records').select('state,revision,updated_at').eq('business_id',membership.business_id).single(),
  db.from('user_workspaces').select('state').eq('business_id',membership.business_id).eq('user_id',user.id).maybeSingle(),
  db.from('businesses').select('slug').eq('id',membership.business_id).single(),
  // The owner needs only the saved format to route the editor, never the full draft here.
  withPageKind && membership.role === 'Owner'
    ? db.from('business_storefronts').select('kind:draft->>kind').eq('business_id',membership.business_id).maybeSingle()
    : null
 ]);
 if(record.error||workspace.error||business.error||page?.error) throw new ApiError('Could not load business records. Please retry.',503);
 // Older storefronts predate the kind field and always represent shops.
 const siteKind: 'website'|'shop'|undefined = page?.data ? (page.data.kind === 'website' ? 'website' : 'shop') : undefined;
 return {siteKind,businessId:membership.business_id,role:membership.role,slug:business.data.slug,revision:record.data.revision,updatedAt:record.data.updated_at,state:mergeState(record.data.state as DemoState,workspace.data?.state ?? {})};
}
export async function ensureBusiness(user:User,profile:Record<string,string>) {
 const state=emptyBusiness({...profile,email:user.email||'',name:profile.name||user.user_metadata?.name||''});
 state.members=[{id:1,name:state.profile.name,email:user.email||'',role:'Owner',status:'Active',userId:user.id}];
 const {error}=await admin().rpc('create_business',{p_user:user.id,p_state:state});
 if(error) throw new ApiError('Could not create your business. Please retry.',503);
 return loadBusiness(user);
}
export function fail(error:unknown) {
 const status=error instanceof ApiError?error.status:400;
 const raw=error instanceof ZodError?'Please check the details and try again.':error instanceof Error?error.message:'Please retry this request.';
 const message=/supabase|vercel|postgres|sqlstate|fetch failed|ECONN|timeout/i.test(raw)?'Connection unavailable. Please try again.':raw;
 return Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
}
export const json=(value:unknown)=>Response.json(value,{headers:{'Cache-Control':'no-store'}});
