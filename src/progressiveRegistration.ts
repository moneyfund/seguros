import {collection,doc,onSnapshot,query,where,runTransaction,serverTimestamp,type Unsubscribe} from 'firebase/firestore';
import type {User} from 'firebase/auth';
import {db,companyId} from './firebase';
import type {Customer} from './enterpriseTrial';
import {fieldOrder,normalizeField,registrationAudit,materializeRegistration,type ProgressiveRecord,type FieldKey} from './progressiveSchema';
const root=(name:string)=>collection(db,'companies',companyId,name);
const ref=(id:string)=>doc(root('enterpriseProgressive'),id);
const now=serverTimestamp;
export function subscribeProgressive(uid:string,admin:boolean,sales:boolean,helper:boolean,onRows:(rows:ProgressiveRecord[])=>void,onError:(err:Error)=>void):Unsubscribe{
 const sources=admin?[root('enterpriseProgressive')]:[...(sales?[query(root('enterpriseProgressive'),where('ownerUid','==',uid))]:[]),...(helper?[query(root('enterpriseProgressive'),where('assignedUid','==',uid))]:[])];
 const buckets=new Map<number,ProgressiveRecord[]>();
 const stops=sources.map((source,i)=>onSnapshot(source,{includeMetadataChanges:true},snap=>{if(snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;buckets.set(i,snap.docs.map(d=>({...d.data(),id:d.id} as ProgressiveRecord)));const merged=new Map<string,ProgressiveRecord>();for(const rows of buckets.values())for(const row of rows)merged.set(row.id,row);onRows([...merged.values()]);},onError));
 if(!sources.length)onRows([]);
 return ()=>stops.forEach(stop=>stop());
}
export async function startProgressive(user:User,ownerUid:string,customer?:Customer){
 const target=doc(root('enterpriseProgressive'));
 await runTransaction(db,async tx=>{
  let name='';
  if(customer){const c=await tx.get(doc(root('enterpriseClients'),customer.id));if(!c.exists()||c.data().archived||c.data().ownerUid!==ownerUid)throw Error('El cliente cambió o ya no está disponible.');name=c.data().fullName;}
  tx.set(target,{version:1,ownerUid,existingClientId:customer?.id||'',clientName:name,createdBy:user.uid,createdByEmail:user.email,createdAt:now(),updatedAt:now(),count:0,revision:0,fields:{},history:{},helpStatus:'SELF',helpMessage:'',requestedBy:'',requestedAt:null,assignedUid:'',assignedBy:'',assignedAt:null});
 });
 return target.id;
}
export async function saveProgressiveField(user:User,draft:ProgressiveRecord,key:FieldKey,raw:string,skipped:boolean,reason=''){
 await runTransaction(db,async tx=>{
  const target=ref(draft.id),snap=await tx.get(target);if(!snap.exists())throw Error('Este expediente ya fue cerrado.');
  const d=snap.data() as ProgressiveRecord;if(d.revision!==draft.revision)throw Error('Otro usuario guardó datos. Revisa la versión actual antes de continuar.');
  const order=fieldOrder(d.existingClientId),correction=!!d.fields[key];
  if(!correction&&order[d.count]?.key!==key)throw Error('Completa primero el campo anterior.');
  const value=normalizeField(key,raw,skipped,d.fields),why=reason.trim();
  if(correction&&(why.length<3||why.length>200))throw Error('Indica el motivo de la corrección (3–200 caracteres).');
  if(d.revision>=100)throw Error('Se alcanzó el límite de correcciones. Solicita revisión administrativa.');
  const e={key,value,skipped,uid:user.uid,email:user.email,at:now(),reason:correction?why:''},revision=d.revision+1;
  tx.update(target,{fields:{...d.fields,[key]:e},history:{...d.history,[String(revision)]:e},count:d.count+(correction?0:1),revision,updatedAt:now()});
 });
}
export async function requestProgressiveHelp(user:User,id:string,message:string){
 const clean=message.trim();if(clean.length<3||clean.length>500)throw Error('Escribe una instrucción de 3 a 500 caracteres.');
 await runTransaction(db,async tx=>{const target=ref(id),s=await tx.get(target);if(!s.exists()||s.data().helpStatus!=='SELF')throw Error('Ya existe una solicitud o asignación.');tx.update(target,{helpStatus:'REQUESTED',helpMessage:clean,requestedBy:user.uid,requestedAt:now(),updatedAt:now()});});
}
export async function assignProgressive(user:User,id:string,uid:string){
 await runTransaction(db,async tx=>{const target=ref(id),s=await tx.get(target);if(!s.exists())throw Error('Expediente no disponible.');tx.update(target,{helpStatus:uid?'ASSIGNED':s.data().helpMessage?'REQUESTED':'SELF',assignedUid:uid,assignedBy:user.uid,assignedAt:now(),updatedAt:now()});});
}
export async function finalizeProgressive(user:User,draft:ProgressiveRecord){
 return runTransaction(db,async tx=>{
  const target=ref(draft.id),snap=await tx.get(target);if(!snap.exists())throw Error('Ya se registró o no está disponible.');
  const d={...snap.data(),id:snap.id} as ProgressiveRecord;if(d.revision!==draft.revision)throw Error('Revisa los últimos cambios antes de registrar.');
  const {client,policy}=materializeRegistration(d),clientId=d.existingClientId||d.id,clientRef=doc(root('enterpriseClients'),clientId),policyRef=doc(root('enterpriseIssuance'),d.id);
  let clientName=client.fullName;
  if(d.existingClientId){const existing=await tx.get(clientRef);if(!existing.exists()||existing.data().archived||existing.data().ownerUid!==d.ownerUid)throw Error('El cliente original no está disponible.');clientName=existing.data().fullName;}
  else tx.set(clientRef,{...client,ownerUid:d.ownerUid,trial:true,createdAt:now()});
  tx.set(policyRef,{...policy,clientId,clientName,agentUid:d.ownerUid,productKey:'VEHICLE_MANDATORY',status:'ISSUED',files:{front:'',back:'',registration:''},pdf:'',operatorUid:'',reason:'',revision:0,agentSeenRevision:0,trial:true,source:'EXTERNAL',registeredBy:user.uid,registrationAudit:registrationAudit(d),createdAt:now(),updatedAt:now()});
  tx.delete(target);return {clientId,policyId:d.id};
 });
}

export function subscribeProgressiveAlerts(uid:string,admin:boolean,helper:boolean,next:(n:number)=>void){
 if(!admin&&!helper){next(0);return ()=>{};}
 const source=admin?query(root('enterpriseProgressive'),where('helpStatus','==','REQUESTED')):query(root('enterpriseProgressive'),where('assignedUid','==',uid));
 return onSnapshot(source,{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)next(snap.size);},()=>next(0));
}
