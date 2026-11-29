// Isolated browser fixture only: no Firebase network or writes.
import {fieldOrder,normalizeField,type FieldKey,type ProgressiveRecord} from '../../src/progressiveSchema';
import type {User} from 'firebase/auth';import type {Customer} from '../../src/enterpriseTrial';
const rows=new Map<string,ProgressiveRecord>(),listeners=new Set<(r:ProgressiveRecord[])=>void>();let seq=0;
const now=()=>({toDate:()=>new Date()});
function notify(){for(const callback of listeners)callback([...rows.values()]);}
export function subscribeProgressive(_uid:string,_admin:boolean,_sales:boolean,_helper:boolean,next:(r:ProgressiveRecord[])=>void){listeners.add(next);queueMicrotask(()=>next([...rows.values()]));return()=>{listeners.delete(next);};}
export function subscribeProgressiveAlerts(_uid:string,_admin:boolean,_helper:boolean,next:(n:number)=>void){queueMicrotask(()=>next(0));return()=>{};}
export async function startProgressive(user:User,ownerUid:string,customer?:Customer){const id='fixture-'+(++seq);rows.set(id,{id,version:1,ownerUid,existingClientId:customer?.id||'',clientName:customer?.fullName||'',createdBy:user.uid,createdByEmail:user.email||'',createdAt:now(),updatedAt:now(),count:0,revision:0,fields:{},history:{},helpStatus:'SELF',helpMessage:'',requestedBy:'',requestedAt:null,assignedUid:'',assignedBy:'',assignedAt:null});notify();return id;}
export async function saveProgressiveField(user:User,draft:ProgressiveRecord,key:FieldKey,raw:string,skipped:boolean,reason=''){const d=rows.get(draft.id)!;if(!d.fields[key]&&fieldOrder(d.existingClientId)[d.count]?.key!==key)throw Error('Orden incorrecto');const correction=!!d.fields[key],value=normalizeField(key,raw,skipped,d.fields),revision=d.revision+1,e={key,value,skipped,uid:user.uid,email:user.email||'',at:now(),reason};rows.set(d.id,{...d,revision,count:d.count+(correction?0:1),fields:{...d.fields,[key]:e},history:{...d.history,[String(revision)]:e},updatedAt:now()});notify();}
export async function requestProgressiveHelp(user:User,id:string,message:string){const d=rows.get(id)!;rows.set(id,{...d,helpStatus:'REQUESTED',helpMessage:message,requestedBy:user.uid,requestedAt:now()});notify();}
export async function assignProgressive(){throw Error('No hay colaboradores reales en la prueba aislada.');}
export async function finalizeProgressive(){throw Error('No se registra ninguna póliza real desde la prueba aislada.');}
