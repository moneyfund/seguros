import {calculate,candidates,currencies,duplicateCounts,reconcile,sourceBalance,type Currency,type Cut,type Policy,type Rate,type Settlement} from './commissionEngine.ts';
export type DemoRow={date:string;policy:string;client:string;reference:string;premiumCents:number;grossCents:number};
export type DemoDocument={insurerId:string;currency:Currency;format:'pdf'|'xlsx'|'csv';name:string;rows:DemoRow[];expectedCents:number};
export const demoStart='2026-11-01',demoEnd='2026-11-30';
const insurers=[
 {id:'iniser',short:'IN',currency:'USD',format:'pdf',gross:2500,declared:50000},
 {id:'assa',short:'AS',currency:'USD',format:'csv',gross:1800,declared:34200},
 {id:'america',short:'AM',currency:'USD',format:'xlsx',gross:2200,declared:44000},
 {id:'lafise',short:'LF',currency:'USD',format:'pdf',gross:3000,declared:61200},
 {id:'mapfre',short:'MF',currency:'NIO',format:'xlsx',gross:95000,declared:1920000}
] as const;
export const demoMembers=Array.from({length:5},(_,i)=>({id:'demo-agent-'+(i+1),uid:'demo-agent-'+(i+1),displayName:'Agente de prueba '+String(i+1).padStart(2,'0')}));
const basisPoints=[7000,6500,8000,6000,7500],deductionBps=[200,0,100,300,0];
export const demoRates:Rate[]=currencies.flatMap(currency=>demoMembers.map((member,i)=>({uid:member.uid,currency,basisPoints:basisPoints[i],deductionBps:deductionBps[i],deductionCents:(currency==='USD'?[200,0,100,0,0]:[5000,0,2500,0,0])[i],note:'Condiciones ficticias de demostración; no constituyen tasas fiscales.'})));
export const demoPolicies:Policy[]=insurers.flatMap(ins=>Array.from({length:20},(_,j)=>({id:'demo-'+ins.id+'-'+(j+1),policyNumber:'DEMO-'+ins.short+'-'+String(j+1).padStart(4,'0'),insurerId:ins.id,agentUid:demoMembers[j%5].uid,clientName:'Cliente prueba '+ins.short+String(j+1).padStart(2,'0'),currency:ins.currency,status:'ISSUED'})));
export const demoDocuments:DemoDocument[]=insurers.map(ins=>{
 const rows:DemoRow[]=demoPolicies.filter(p=>p.insurerId===ins.id).map((p,j)=>({date:'2026-11-'+String(j+1).padStart(2,'0'),policy:p.policyNumber,client:p.clientName,reference:'REC-'+ins.short+'-'+String(j+1).padStart(3,'0'),premiumCents:ins.gross*5,grossCents:ins.gross}));
 if(ins.id==='iniser')rows.push({...rows[0]}); // duplicates an existing receipt, excluded from the declared total
 if(ins.id==='assa')rows.push({...rows[1],date:'2026-11-22',reference:'REV-AS-002',premiumCents:-rows[1].premiumCents,grossCents:-rows[1].grossCents});
 if(ins.id==='america')rows.push({...rows[2],date:'2026-11-23',reference:'AJU-AM-003',premiumCents:0,grossCents:0});
 if(ins.id==='lafise')rows.push({date:'2026-11-24',policy:'DEMO-LF-9999',client:'Cartera propia ficticia',reference:'REC-LF-PROPIA',premiumCents:6000,grossCents:1200});
 if(ins.id==='mapfre')rows.push({...rows[4],date:'2026-11-25',reference:'REC-MF-ADICIONAL',premiumCents:100000,grossCents:20000});
 return {insurerId:ins.id,currency:ins.currency,format:ins.format,name:'SIMULACION-'+ins.id+'-2026-11.'+ins.format,rows,expectedCents:ins.declared};
});
export const demoExpected={USD:{grossCents:189400,shareCents:131830,brokerageCents:57570,deductionCents:1820,netCents:130010},NIO:{grossCents:1920000,shareCents:1345000,brokerageCents:575000,deductionCents:22700,netCents:1322300}} as const;
export const demoExpectedCounts={documents:5,policies:100,movements:105,initialPending:5,afterExcluded:1,afterIncluded:104,agentStatements:10};
export const newDemoCut=():Cut=>({id:'simulacion-'+crypto.randomUUID(),start:demoStart,end:demoEnd,sources:[],movements:[],rates:demoRates.map(r=>({...r})),status:'draft',revision:0});
export function resolveDemo(cut:Cut):Cut{
 if(cut.sources.length!==5||cut.movements.length!==105||!demoDocuments.every(d=>cut.sources.some(s=>s.name===d.name&&s.insurerId===d.insurerId&&s.currency===d.currency&&s.expectedCents===d.expectedCents)))throw Error('Esta solución corresponde al escenario original de 5 documentos. Restablécelo para continuar.');
 const seen=new Set<string>();
 const movements=cut.movements.map(m=>{
  const s=cut.sources.find(s=>s.id===m.sourceId)!;
  const match=candidates(m,s,demoPolicies);
  if(m.reference==='REC-IN-001'){
   if(seen.has(m.reference))return {...m,decision:'excluded' as const,policyId:'',reviewed:true,reason:'Prueba: segundo registro idéntico del mismo recibo; se excluye para cuadrar con el total.'};
   seen.add(m.reference);
   return {...m,decision:'policy' as const,policyId:match[0]?.id||'',reviewed:true,reason:'Prueba: se conserva el movimiento original.'};
  }
  if(m.reference==='REC-LF-PROPIA')return {...m,decision:'brokerage' as const,policyId:'',reviewed:true,reason:'Prueba: póliza de cartera propia, confirmada por administración ficticia.'};
  if(match.length===1)return {...m,decision:'policy' as const,policyId:match[0].id,reviewed:true,reason:m.grossCents<0?'Prueba: reversión legítima, se conserva su signo.':m.grossCents===0?'Prueba: ajuste sin importe, conservar para trazabilidad.':m.reason};
  return m;
 });
 return {...cut,movements};
}
export function demoChecks(cut:Cut,statements:Settlement[]){
 const totals=(currency:Currency)=>statements.filter(s=>s.currency===currency).reduce((v,s)=>({grossCents:v.grossCents+s.grossCents,shareCents:v.shareCents+s.shareCents,brokerageCents:v.brokerageCents+s.brokerageCents,deductionCents:v.deductionCents+s.deductionCents,netCents:v.netCents+s.netCents}),{grossCents:0,shareCents:0,brokerageCents:0,deductionCents:0,netCents:0});
 const compare=(currency:Currency)=>Object.entries(demoExpected[currency]).every(([k,v])=>totals(currency)[k as keyof typeof demoExpected.USD]===v);
 const counts=duplicateCounts(cut);
 const resolved=cut.movements.filter(m=>m.decision==='pending').length===0&&cut.movements.length===105;
 return [
  {label:'5 documentos y 105 movimientos extraídos',passed:cut.sources.length===5&&cut.movements.length===105},
  {label:'Duplicado exacto detectado',passed:[...counts.values()].some(n=>n===2)},
  {label:'Ajuste negativo y movimiento cero conservados',passed:cut.movements.some(m=>m.grossCents<0)&&cut.movements.some(m=>m.grossCents===0)},
  {label:'Póliza desconocida enviada a revisión / cartera propia justificada',passed:cut.movements.some(m=>m.reference==='REC-LF-PROPIA'&&['pending','brokerage'].includes(m.decision))},
  {label:'Totales de las cinco aseguradoras conciliados',passed:cut.sources.length===5&&cut.sources.every(s=>sourceBalance(cut,s).difference===0)},
  {label:'10 liquidaciones individuales (5 agentes en dos monedas)',passed:resolved&&statements.filter(s=>s.uid!=='__brokerage__').length===10},
  {label:'Importes USD coinciden con el control independiente',passed:resolved&&compare('USD')},
  {label:'Importes NIO coinciden con el control independiente',passed:resolved&&compare('NIO')}
 ];
}
type Stored={cut:Cut;statements:Settlement[]};
/** Ephemeral, deliberately has no Firebase imports, credentials, network or localStorage. */
export function createDemoStore(){
 const cuts=new Map<string,Stored>(),locks=new Set<string>();
 const copy=<T,>(v:T):T=>structuredClone(v);
 function guard(cut:Cut){if(!cut.id.startsWith('simulacion-'))throw Error('El almacén de prueba solo admite cortes ficticios.');}
 return {
  async listCuts(){return [...cuts.values()].map(v=>copy(v.cut));},
  async saveCut(cut:Cut,_uid:string){guard(cut);const saved=cuts.get(cut.id)?.cut;if(cut.status!=='draft'||saved&&(saved.status!=='draft'||saved.revision!==cut.revision)||!saved&&cut.revision!==0)throw Error('El borrador cambió o ya fue aprobado.');const next:Cut={...cut,revision:cut.revision+1};cuts.set(next.id,{cut:copy(next),statements:[]});return copy(next);},
  async publishCut(cut:Cut,statements:Settlement[],_uid:string){guard(cut);const saved=cuts.get(cut.id)?.cut;if(!saved||saved.revision!==cut.revision||saved.status!=='draft'||cut.status!=='draft')throw Error('Guarda el borrador antes de aprobar la simulación.');if(cut.sources.some(s=>locks.has(s.id)))throw Error('Un documento ya está liquidado en esta simulación.');const check=calculate(cut,demoPolicies);if(check.errors.length)throw Error('Todavía hay comprobaciones pendientes.');const next:Cut={...cut,status:'published',revision:cut.revision+1};cuts.set(next.id,{cut:copy(next),statements:copy(statements)});cut.sources.forEach(s=>locks.add(s.id));return copy(next);},
  async getPublished(cut:Cut){guard(cut);return copy(cuts.get(cut.id)?.statements||[]);}
 };
}
