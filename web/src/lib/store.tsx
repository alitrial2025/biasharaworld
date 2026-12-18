"use client";
import {createContext,useContext,useEffect,useState,useSyncExternalStore,type ReactNode} from 'react';
import type {Customer,Expense,Member,Order,Product,Profile} from './data';
import type {Action} from './operations';
import {emptyBusiness} from './backend/empty';
import {Authenticator} from '@/components/security';
import {supabase} from './supabase';
export type LiveWorkspace={siteKind?:"shop"|"website";businessId:string;slug:string;role:string;revision:number;updatedAt:string;state:ReturnType<typeof emptyBusiness>};
class BusinessStore {
 gate=0;storageWarning='';error='';busy=false;ready=false;authenticated=false;workspace:LiveWorkspace|null=null;
 private state=emptyBusiness();private serverState=this.state;private listeners=new Set<()=>void>();
 private readVersion=0;
 private queue:Promise<unknown>=Promise.resolve();private userId='';private generation=0;
 private pending:{businessId?:string;requestId:string;command:unknown;revision:number}|null=null;
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener)}};
 getSnapshot=()=>this.state;getServerSnapshot=()=>this.serverState;
 private emit=()=>{this.state={...this.state};this.listeners.forEach(fn=>fn())};
 private accept=(workspace:LiveWorkspace|null)=>{this.readVersion++;this.workspace=workspace;this.state=workspace?.state??emptyBusiness();if(workspace&&!this.pending){try{const raw=sessionStorage.getItem(this.pendingKey());if(raw)this.pending=JSON.parse(raw)}catch{this.error='Could not restore an unconfirmed request. Review recent records before submitting again.'}}this.ready=true;this.emit()};
 private pendingKey=()=>`biashara.pending.${this.userId}.${this.workspace?.businessId||''}`;
 private savePending=()=>{if(this.pending)sessionStorage.setItem(this.pendingKey(),JSON.stringify(this.pending));else sessionStorage.removeItem(this.pendingKey())};
 setupError=(message:string)=>{this.session('');this.error=message;this.emit()};
 session=(id:string)=>{
  if (id === this.userId && (id || this.ready)) return;
  this.generation++;
  this.gate=0;this.userId = id;
  this.authenticated = !!id;
  this.workspace = null;
  this.pending = null;
  this.busy = false;
  this.queue = Promise.resolve();
  this.error = '';
  this.state = emptyBusiness();
  this.ready = !id;
  this.emit();
  if(id)void this.hydrate();
 };
 private async request(body?:unknown) {
  const generation = this.generation;
  const {data:{session}}=await supabase().auth.getSession();
  if(!session)throw new Error('Sign in to continue.');
  if (generation !== this.generation || session.user.id !== this.userId) {
   throw new Error('Account changed. Please retry.');
  }
  const response=await fetch('/api/workspace',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(30000)});
  const result=await response.json();
  if(!response.ok){if(generation===this.generation&&[423,428,401].includes(response.status)){this.workspace=null;this.gate=response.status;this.emit()}const e=new Error(result.error||'Could not confirm this request.');Object.assign(e,{status:response.status});throw e}
  return result;
 }
 hydrate=async()=>{
  // A slow refresh must never replace a newer session or a confirmed write.
  const generation = this.generation;
  const version = ++this.readVersion;
  const current = () => generation === this.generation && version === this.readVersion;
  try {
   const data = await this.request();
   if (!current()) return;
   this.error = '';
   this.gate=0;this.accept(data.workspace);
  } catch (e) {
   if (!current()) return;
   this.gate=(e as {status?:number}).status??0;
   if([423,428,401].includes(this.gate))this.workspace=null;
   this.error = e instanceof Error ? e.message : 'Connection failed.';
   this.ready = true;
   this.emit();
  }
 };
 createBusiness=async(profile:{name:string;business:string;location:string;type:string})=>{
  const generation = this.generation;
  this.busy = true;
  this.error = '';
  this.emit();
  try {
   const data = await this.request({ type: 'createBusiness', profile });
   if (generation !== this.generation) throw new Error('Account changed. Please retry.');
   this.accept(data.workspace);
  } catch (failure) {
   if (generation === this.generation) {
    this.error = failure instanceof Error ? failure.message : 'Could not create business.';
   }
   throw failure;
  } finally {
   if (generation === this.generation) {
    this.busy = false;
    this.emit();
   }
  }
 };
 private run=(command:unknown):Promise<{message:string;id?:number}>=>{
  const generation=this.generation;
  const task=async()=>{
   if(generation!==this.generation)throw new Error('Account changed. Please retry.');
   if(!this.workspace)throw new Error('Create your business first.');
   if(this.pending)throw new Error('A previous request is unconfirmed. Use Retry saved request before making another change.');
   this.pending={businessId:this.workspace.businessId,command,revision:this.workspace.revision,requestId:crypto.randomUUID()};
   try{this.savePending()}catch{this.pending=null;throw new Error("Cannot safely retain this request in browser storage. Enable session storage before saving.")}
   return this.sendPending();
  };
  const result=this.queue.then(task);this.queue=result.catch(()=>{});return result;
 };
 private sendPending=async()=>{
  if(this.busy)throw new Error('A request is already in progress.');
  if(!this.pending)throw new Error('No request to retry.');
  const generation=this.generation;this.busy=true;this.error='';this.emit();
  try{const data=await this.request(this.pending);if(generation!==this.generation)throw new Error('Account changed.');this.pending=null;this.savePending();this.accept(data.workspace);return data.result as {message:string;id?:number}}
  catch(e){if(generation===this.generation){this.error=e instanceof Error?e.message:'Request unconfirmed.';const status=(e as {status?:number}).status;if(status&&status<500&&![401,408,423,428,429].includes(status)){this.pending=null;this.savePending();if(status===409){
    const conflict = this.error;
    await this.hydrate();
    if(generation===this.generation && !this.error)this.error=conflict;
   }}this.emit()}throw e}
  finally{if(generation===this.generation){this.busy=false;this.emit()}}
 };
 get sessionKey(){return this.generation}
 get offlineKey(){return this.workspace?"biashara.expense."+this.userId+"."+this.workspace.businessId+".":""}
 offlineEntries=()=>{
  const key=this.offlineKey;
  return key?Object.keys(localStorage).filter(id=>id.startsWith(key)).sort().map(id=>({id,...JSON.parse(localStorage.getItem(id)!) as {requestId:string;expense:{name:string;amount:number;date:string}}})):[];
 };
 queueCash=(name:string,amount:number)=>{
  if(!this.workspace||!name.trim()||name.length>120||amount<=0||amount>1e9||!Number.isFinite(amount))throw Error("Check the amount and description.");
  const requestId=crypto.randomUUID();
  const date=new Date(Date.now()+10800000).toISOString().slice(0,10);
  localStorage.setItem(this.offlineKey+Date.now()+requestId,JSON.stringify({requestId,expense:{name:name.trim(),amount,date}}));this.emit();
 };
 syncCash=async()=>{
  const generation=this.generation;
  if(!this.workspace||this.pending||this.busy||!navigator.onLine)return;
  for(const {id,requestId,expense} of this.offlineEntries()){
   if(this.pending||this.busy||generation!==this.generation||!this.workspace)return;
   this.busy=true;this.emit();
   try{
    const result=await this.request({businessId:this.workspace.businessId,requestId,revision:this.workspace.revision,command:{type:"addExpense",expense:{...expense,category:"Other",method:"Cash"}}});
    if(generation!==this.generation)return;
    localStorage.removeItem(id);this.accept(result.workspace);
   }catch(e){if(generation===this.generation){if((e as {status?:number}).status===409)await this.hydrate();this.error="Expense saved on device. Review and retry in Account centre."}throw e}
   finally{if(generation===this.generation){this.busy=false;this.emit()}}
  }
 };
 retry=()=>this.sendPending();
 get hasPending(){return !!this.pending}
 command=(action:Action)=>this.run(action);
 saveRecord=(command:unknown)=>this.run(command);
 updateProfile=(profile:Partial<Profile>)=>this.run({type:'updateProfile',profile});
 setTarget=(target:number)=>this.run({type:'setTarget',target});
 addProduct=(product:Omit<Product,'id'>)=>this.run({type:'addProduct',product});
 updateProduct=(id:number,changes:Partial<Product>)=>this.run({type:'updateProduct',id,changes});
 addCustomer=(customer:Omit<Customer,'id'>)=>this.run({type:'addCustomer',customer});
 payBalance=(id:number,amount:number)=>this.run({type:'payBalance',id,amount});
 addExpense=(expense:Omit<Expense,'id'>)=>this.run({type:'addExpense',expense});
 removeExpense=(id:number)=>this.run({type:'removeExpense',id});
 inviteMember=(member:Omit<Member,'id'|'status'>)=>this.run({type:'inviteMember',member});
 updateMember=(id:number,role:string)=>this.run({type:'updateMember',id,role});
 removeMember=(id:number)=>this.run({type:'removeMember',id});
 toggleNotification=(name:string)=>this.run({type:'toggleNotification',name});
 createOrder=async(supplier:string,items:Order['items'],deliveryFee=300)=>{const result=await this.run({type:'createOrder',supplier,items,deliveryFee});return this.state.orders.find(o=>o.id===result.id)!};
 receiveOrder=(id:number)=>this.run({type:'receiveOrder',id});
 checkout=async(quantities:Record<number,number>,method:string,customer:string)=>{
  await this.command({type:'clearCart'});
  for(const [id,quantity] of Object.entries(quantities))await this.command({type:'cart',id:+id,quantity});
  await this.command({type:'basket',customer:customer||'Walk-in customer',discount:0,redeem:0,promotion:''});
  const result=await this.command({type:'checkout',payments:[{method,amount:this.state.products.reduce((s,p)=>s+Math.round(p.price*100)*(quantities[p.id]||0),0)}]});
  return this.state.sales.find(s=>s.id===result.id)??null;
 };
 reset=()=>{throw new Error('Real business records cannot be reset to sample data.')};
 signOut=async()=>{if(this.busy||this.pending)throw new Error('Finish or retry the pending request before signing out.');const {error}=await supabase().auth.signOut();if(error){this.error=error.message;this.emit();throw error}this.session('')};
}
const StoreContext=createContext<BusinessStore|null>(null);
export function DemoProvider({children}:{children:ReactNode}){
 const [store]=useState(()=>new BusinessStore());
 useEffect(()=>{
  let active=true;
  try {
   const client=supabase();
   const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>{if(active)store.session(session?.user.id||'')})});
   return()=>{active=false;subscription.unsubscribe()};
  }catch(e){store.setupError(e instanceof Error?e.message:'Account service unavailable.')}
 },[store]);
 useSyncExternalStore(store.subscribe,store.getSnapshot,store.getServerSnapshot);
 const key=store.offlineKey;
 useEffect(()=>{
  if(!key)return;
  const sync=()=>{void store.syncCash().catch(()=>{})};
  sync();window.addEventListener("online",sync);
  return ()=>window.removeEventListener("online",sync);
 },[key,store]);
 return <StoreContext.Provider value={store}>{store.gate===428&&typeof window!=="undefined"&&!["/contact","/reset-password","/auth/callback"].includes(window.location.pathname)?<main className="hub narrow"><Authenticator challenge done={store.hydrate} exit={async()=>{await supabase().auth.signOut({scope:"local"});store.session("")}}/></main>:children}</StoreContext.Provider>;
}
export function useDemo(){const store=useContext(StoreContext);if(!store)throw new Error('Business provider required.');const state=useSyncExternalStore(store.subscribe,store.getSnapshot,store.getServerSnapshot);return {state,store}}
