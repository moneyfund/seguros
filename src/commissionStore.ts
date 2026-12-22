import {collection,doc,documentId,getDoc,getDocs,query,where,runTransaction,serverTimestamp} from 'firebase/firestore';
import {db,companyId} from './firebase';
import type {Cut,Settlement,Rate} from './commissionEngine';
const settings=collection(db,'companies',companyId,'settings');
const commissions=collection(db,'companies',companyId,'commissions');
const prefix='commissionEngine-cut-';
const cutDoc=(id:string)=>doc(settings,prefix+id);
const profilesDoc=doc(settings,'commissionEngine-contract-profiles');
export async function listContractProfiles():Promise<Rate[]>{const d=await getDoc(profilesDoc);return Array.isArray(d.data()?.rates)?d.data()!.rates as Rate[]:[];}
const sourceLock=(id:string)=>doc(settings,'commissionEngine-source-'+id);
function sizeCheck(v:unknown){if(new TextEncoder().encode(JSON.stringify(v)).length>650000)throw Error('El corte supera el tamaño seguro. Divídelo en cortes más pequeños por aseguradora o periodo.');}
export async function listCuts():Promise<Cut[]>{
 const q=query(settings,where(documentId(),'>=',prefix),where(documentId(),'<',prefix+'\uf8ff'));
 const list=await getDocs(q);
 return list.docs.map(d=>d.data().cut as Cut).filter(c=>c&&typeof c.id==='string'&&Array.isArray(c.movements)&&Array.isArray(c.sources)&&Array.isArray(c.rates)).sort((a,b)=>b.end.localeCompare(a.end));
}
export async function saveCut(cut:Cut,uid:string):Promise<Cut>{
 if(cut.status!=='draft')throw Error('Un corte publicado no es editable.');
 sizeCheck(cut);const next={...cut,revision:cut.revision+1};
 await runTransaction(db,async tx=>{
  const ref=cutDoc(cut.id),current=await tx.get(ref);
  const saved=current.data()?.cut as Cut|undefined;
  if(current.exists()&&(!saved||saved.status!=='draft'||saved.revision!==cut.revision)||!current.exists()&&cut.revision!==0)throw Error('El corte cambió en otra sesión. Recarga el historial.');
  tx.set(ref,{cut:next,updatedBy:uid,updatedAt:serverTimestamp()});
 });
 return next;
}
export async function publishCut(cut:Cut,statements:Settlement[],uid:string,options:{shareWithAgents?:boolean;rememberRates?:boolean}={}):Promise<Cut>{
 if(cut.status!=='draft'||!cut.sources.length)throw Error('Corte no disponible.');
 const next:Cut={...cut,status:'published',revision:cut.revision+1};sizeCheck({cut:next,statements});
 const agentStatements=statements.filter(s=>s.uid!=='__brokerage__');
 const share=options.shareWithAgents!==false;
 if(agentStatements.length+cut.sources.length+1>400)throw Error('Demasiadas liquidaciones para una operación atómica; divide el corte.');
 for(const s of agentStatements)sizeCheck(s);
 await runTransaction(db,async tx=>{
  const ref=cutDoc(cut.id),current=await tx.get(ref);const saved=current.data()?.cut as Cut|undefined;
  if(!saved||saved.status!=='draft'||saved.revision!==cut.revision)throw Error('Guarda y vuelve a verificar el corte antes de publicarlo.');
  // Source hashes are acquired atomically, preventing reuse of exact files in later cuts.
  const locks=await Promise.all(cut.sources.map(s=>tx.get(sourceLock(s.id))));
  if(locks.some(s=>s.exists()))throw Error('Uno de los documentos ya se liquidó en otro corte.');
  const refs=(share?agentStatements:[]).map(s=>doc(commissions,'smart-'+cut.id+'-'+encodeURIComponent(s.uid)+'-'+s.currency));
  const receipts=await Promise.all(refs.map(r=>tx.get(r)));
  if(receipts.some(r=>r.exists()))throw Error('Ya existe una liquidación de este corte.');
  const policyIds=[...new Set(agentStatements.flatMap(s=>s.lines.map(l=>l.policyId)))];
  const policySnaps=await Promise.all(policyIds.map(id=>tx.get(doc(db,'companies',companyId,'enterpriseIssuance',id))));
  const policyById=new Map(policySnaps.map(p=>[p.id,p.data()]));
  for(const s of agentStatements)for(const l of s.lines){const p=policyById.get(l.policyId);if(!p||p.status!=='ISSUED'||p.archived===true||p.insurerId!==l.insurerId||p.agentUid!==s.uid)throw Error('La póliza o su agente cambió durante la revisión. Vuelve a conciliar.');}

  const existing=options.rememberRates?(await tx.get(profilesDoc)).data()?.rates as Rate[]|undefined:undefined;
  if(options.rememberRates){const merged=new Map((Array.isArray(existing)?existing:[]).map(r=>[r.uid+'|'+r.currency,r]));for(const r of cut.rates){if(r.basisPoints!==null&&r.deductionBps!==null&&r.uid!=='__brokerage__'&&agentStatements.some(s=>s.uid===r.uid&&s.currency===r.currency)){merged.set(r.uid+'|'+r.currency,{...r,deductionCents:0});}}tx.set(profilesDoc,{rates:[...merged.values()],updatedBy:uid,updatedAt:serverTimestamp()});}
  tx.set(ref,{cut:next,statements,adminOnly:!share,publishedBy:uid,publishedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  cut.sources.forEach(s=>tx.set(sourceLock(s.id),{cutId:cut.id,insurerId:s.insurerId,createdAt:serverTimestamp(),createdBy:uid}));
  // Only the assigned agent receives their detailed statement. No other agents or unallocated movements are included.
  if(share)agentStatements.forEach((s,i)=>tx.set(refs[i],{source:'SMART_SETTLEMENT',agentUid:s.uid,cutId:cut.id,periodStart:cut.start,periodEnd:cut.end,currency:s.currency,status:'approved',statement:s,createdAt:serverTimestamp(),createdBy:uid}));
 });
 return next;
}
export async function getPublished(cut:Cut):Promise<Settlement[]>{
 const snap=await getDoc(cutDoc(cut.id));return (snap.data()?.statements||[]) as Settlement[];
}
