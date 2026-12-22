export type Currency='USD'|'NIO';
export type Source={id:string;name:string;insurerId:string;currency:Currency;expectedCents:number|null;ignoredRows?:number;verifiedMapping?:boolean;reviewNote?:string};
export type Movement={id:string;sourceId:string;location:string;policyNumber:string;client:string;date:string;reference:string;premiumCents:number|null;grossCents:number;decision:'pending'|'policy'|'brokerage'|'excluded';policyId:string;reason:string;reviewed:boolean};
export type Policy={id:string;policyNumber:string;insurerId:string;agentUid:string;clientName:string;currency:string;status:string;archived?:boolean};
export type Rate={uid:string;currency:Currency;basisPoints:number|null;deductionBps:number|null;deductionCents:number|null;note:string};
export type Cut={id:string;start:string;end:string;sources:Source[];movements:Movement[];rates:Rate[];status:'draft'|'published';revision:number};
export type InputRow={location:string;cells:string[]};
export type InputTable={name:string;rows:InputRow[]};
export type ColumnMap={policy:number;commission:number;client:number;date:number;reference:number;premium:number};
export const emptyMap:ColumnMap={policy:-1,commission:-1,client:-1,date:-1,reference:-1,premium:-1};
export const currencies=['USD','NIO'] as const;
export const normalizePolicy=(s:string)=>s.normalize('NFKC').trim().toUpperCase().replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,'');
const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export function parseMoney(raw:string):number{
 let x=raw.trim().replace(/(?:USD|NIO|US\$|C\$|\$)/gi,'').replace(/\s+/g,'');
 if(/^\(.*\)$/.test(x))x='-'+x.slice(1,-1);
 if(!/^[+-]?[\d.,]+$/.test(x))throw Error('Importe inválido: '+raw);
 const last=Math.max(x.lastIndexOf('.'),x.lastIndexOf(','));
 if(last!==-1){
   const tail=x.length-last-1;
   if(tail===1||tail===2){const before=x.slice(0,last);if(!/^[-+]?\d+$/.test(before)&&!/^[-+]?\d{1,3}([.,]\d{3})+$/.test(before))throw Error('Separadores inválidos: '+raw);x=before.replace(/[.,]/g,'')+'.'+x.slice(last+1);}
   else if(/^[-+]?\d{1,3}([.,]\d{3})+$/.test(x))x=x.replace(/[.,]/g,'');
   else throw Error('Importe ambiguo: '+raw);
 }
 if(!/^[+-]?\d{1,10}(?:\.\d{1,2})?$/.test(x))throw Error('Importe inválido: '+raw);
 const sign=x.startsWith('-')?-1:1;const [whole,fraction='']=x.replace(/^[+-]/,'').split('.');
 const cents=sign*(Number(whole)*100+Number(fraction.padEnd(2,'0')));
 if(!Number.isSafeInteger(cents)||Math.abs(cents)>100000000000)throw Error('Importe fuera de rango.');
 return cents===0?0:cents;
}
export function parseDelimited(text:string):InputRow[]{
 const line=text.replace(/^\uFEFF/,'').split(/\r?\n/).find(x=>x.trim())||'';
 const delimiter=line.includes('\t')?'\t':line.includes(';')?';':',';
 const output:InputRow[]=[];let cells:string[]=[],value='',quoted=false,lineNo=1,start=1;
 for(let i=0;i<text.length;i++){const c=text[i];
   if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
   else if(c===delimiter&&!quoted){cells.push(value.trim());value='';}
   else if(c==='\n'&&!quoted){cells.push(value.trim());if(cells.some(Boolean))output.push({location:'Fila '+start,cells});cells=[];value='';start=lineNo+1;}
   else if(c!=='\r')value+=c;
   if(c==='\n')lineNo++;
 }
 if(quoted)throw Error('El archivo tiene comillas sin cerrar.');
 cells.push(value.trim());if(cells.some(Boolean))output.push({location:'Fila '+start,cells});return output;
}
export function suggestColumns(cells:string[]):ColumnMap{
 const m={...emptyMap};cells.forEach((raw,i)=>{
 const t=normalized(raw);
 if(/^(n[°ºo.]?\s*|num(?:ero)?\s*(de\s*)?)?poliza(?:\s*(n[°ºo.]?|numero))?$/.test(t)||t==='policy number')m.policy=i;
 else if(/comision|commission/.test(t)&&!/porcentaje|%|agente|antes ir|deduc|retenc|neta|neto|pagad[oa]/.test(t))m.commission=i;
 else if(/^(cliente|asegurado|contratante|nombre(?: del cliente| del asegurado)?)$/.test(t))m.client=i;
 else if(/^fecha(?: de (pago|movimiento|emision|recibo))?$/.test(t))m.date=i;
 else if(/^(recibo|referencia|movimiento|transaccion|numero de recibo|no. recibo|id movimiento)$/.test(t))m.reference=i;
 else if(/^prima(?: (pagada|neta|total))?$/.test(t))m.premium=i;
 });return m;
}
export function hasAgentSettlement(rows:InputRow[]){return rows.some(r=>/comision\s+(?:del\s+)?agente|comision\s+antes\s+ir|sub[ -]?agente|neto a recibir/.test(normalized(r.cells.join(' '))));}
export function findHeader(rows:InputRow[]){
 const i=rows.slice(0,30).findIndex(r=>{const m=suggestColumns(r.cells);return m.policy>=0&&m.commission>=0;});
 return i>=0?i:0;
}
export function importRows(rows:InputRow[],source:Source,map:ColumnMap,offset:number){
 if(map.policy<0||map.commission<0||map.policy===map.commission)throw Error('Selecciona columnas distintas de póliza y comisión de correduría.');
 const movements:Movement[]=[],issues:{location:string;values:string;message:string}[]=[];
 for(const r of rows.slice(offset)){
   const val=(idx:number)=>idx<0?'':(r.cells[idx]||'').trim();
   const policyNumber=val(map.policy),gross=val(map.commission),joined=r.cells.join(' ');
   if(!policyNumber&&!gross){if(r.cells.some(Boolean))issues.push({location:r.location,values:joined,message:'Sin póliza ni importe; revisar si corresponde a un encabezado o movimiento.'});continue;}
   if(/^(total(?:es)?|subtotal|gran total|poliza|póliza)$/i.test(policyNumber)||/^(sub)?total(?:es)?\s*[:]?$/i.test(normalized(joined)))continue;
   try{
     if(!policyNumber||policyNumber.length>100||!/[0-9]/.test(policyNumber))throw Error('Número de póliza ausente o no reconocido.');
     const premium=val(map.premium);
     movements.push({id:source.id+':'+r.location,sourceId:source.id,location:r.location,policyNumber,client:val(map.client).slice(0,160),date:val(map.date).slice(0,40),reference:val(map.reference).slice(0,100),premiumCents:premium?parseMoney(premium):null,grossCents:parseMoney(gross),decision:'pending',policyId:'',reason:'',reviewed:false});
   }catch(e){issues.push({location:r.location,values:joined,message:e instanceof Error?e.message:'Registro inválido'});}
 }
 return {movements,issues};
}
export function candidates(m:Movement,source:Source,policies:Policy[]){
 return policies.filter(p=>p.status==='ISSUED'&&!p.archived&&p.agentUid&&p.insurerId===source.insurerId&&normalizePolicy(p.policyNumber)===normalizePolicy(m.policyNumber));
}
export function duplicateKey(m:Movement,s:Source){return JSON.stringify([s.insurerId,s.currency,normalizePolicy(m.policyNumber),m.date.trim(),m.reference.trim(),m.premiumCents,m.grossCents]);}
export function duplicateCounts(cut:Cut){const counts=new Map<string,number>();for(const m of cut.movements){const s=cut.sources.find(s=>s.id===m.sourceId);if(s){const key=duplicateKey(m,s);counts.set(key,(counts.get(key)||0)+1);}}return counts;}
export function reconcile(cut:Cut,policies:Policy[]):Cut{
 const counts=duplicateCounts(cut);
 return {...cut,movements:cut.movements.map(m=>{
 const s=cut.sources.find(s=>s.id===m.sourceId);if(!s||m.decision==='excluded'||m.decision==='brokerage'||m.reviewed)return m;
 const matches=candidates(m,s,policies),risk=(counts.get(duplicateKey(m,s))||0)>1||m.grossCents<=0||(matches.length===1&&matches[0].currency!==s.currency);
 return {...m,decision:matches.length===1&&!risk?'policy':'pending',policyId:matches.length===1?matches[0].id:''};
 })};
}
export function sourceBalance(cut:Cut,s:Source){const rows=cut.movements.filter(m=>m.sourceId===s.id);const total=rows.filter(m=>m.decision!=='excluded').reduce((a,m)=>a+m.grossCents,0);return {total,excluded:rows.filter(m=>m.decision==='excluded').reduce((a,m)=>a+m.grossCents,0),difference:s.expectedCents===null?null:total-s.expectedCents,count:rows.length};}
const validBps=(v:number|null):v is number=>v!==null&&Number.isInteger(v)&&v>=0&&v<=10000;
const roundRatio=(cents:number,bps:number)=>{const scaled=BigInt(Math.abs(cents))*BigInt(bps);return Math.sign(cents)*Number((scaled+5000n)/10000n);};
export type StatementLine={policyNumber:string;policyId:string;insurerId:string;date:string;reference:string;source:string;location:string;grossCents:number;shareCents:number;client:string;premiumCents?:number|null};
export type Settlement={uid:string;currency:Currency;grossCents:number;shareCents:number;brokerageCents:number;deductionCents:number;netCents:number;basisPoints:number|null;deductionBps:number|null;fixedDeductionCents:number|null;note:string;lines:StatementLine[]};
export function calculate(cut:Cut,policies:Policy[]):{statements:Settlement[];errors:string[]}{
 const errors:string[]=[],groups=new Map<string,Settlement>();
 const counts=duplicateCounts(cut);
 for(const m of cut.movements){
 const s=cut.sources.find(x=>x.id===m.sourceId);if(!s){errors.push('Movimiento sin documento.');continue;}
 if(m.decision==='excluded'){if(m.reason.trim().length<4)errors.push('Exclusión sin motivo: '+m.policyNumber);continue;}
 if(m.decision==='pending'){errors.push('Pendiente: '+m.policyNumber);continue;}
 if(((counts.get(duplicateKey(m,s))||0)>1||m.grossCents<=0)&&!m.reviewed){errors.push('Movimiento requiere revisión: '+m.policyNumber);continue;}
 const p=policies.find(x=>x.id===m.policyId&&x.insurerId===s.insurerId&&x.status==='ISSUED'&&!x.archived&&x.agentUid);
 if(m.decision==='policy'&&!p){errors.push('Póliza no disponible: '+m.policyNumber);continue;}
 if(m.decision==='policy'&&!m.reviewed&&(candidates(m,s,policies).length!==1||p!.currency!==s.currency)){errors.push('Verifica coincidencia o moneda: '+m.policyNumber);continue;}
 if(m.decision==='policy'&&normalizePolicy(p!.policyNumber)!==normalizePolicy(m.policyNumber)&&(!m.reviewed||m.reason.trim().length<4)){errors.push('Cruce manual sin motivo: '+m.policyNumber);continue;}
 if(m.decision==='brokerage'&&m.reason.trim().length<4){errors.push('Asignación a ACOS sin motivo: '+m.policyNumber);continue;}
 const uid=m.decision==='brokerage'?'__brokerage__':p!.agentUid;
 const key=uid+'|'+s.currency;
 const rate=cut.rates.find(r=>r.uid===uid&&r.currency===s.currency);
 const bps=uid==='__brokerage__'?0:validBps(rate?.basisPoints??null)?rate!.basisPoints:null;
 const deductionBps=uid==='__brokerage__'?0:validBps(rate?.deductionBps??null)?rate!.deductionBps:null;
 const fixed=uid==='__brokerage__'?0:rate?.deductionCents??null;
 const existing=groups.get(key)||{uid,currency:s.currency,grossCents:0,shareCents:0,brokerageCents:0,deductionCents:0,netCents:0,basisPoints:bps,deductionBps,fixedDeductionCents:fixed,note:rate?.note??'',lines:[]};
 const share=bps===null?0:roundRatio(m.grossCents,bps);existing.grossCents+=m.grossCents;existing.shareCents+=share;existing.brokerageCents+=m.grossCents-share;
 existing.lines.push({policyNumber:m.policyNumber,policyId:p?.id||'',insurerId:s.insurerId,date:m.date,reference:m.reference,source:s.name,location:m.location,grossCents:m.grossCents,shareCents:share,premiumCents:m.premiumCents,client:m.client||p?.clientName||''});groups.set(key,existing);
 }
 for(const g of groups.values()){
 if(g.basisPoints===null||g.deductionBps===null||g.fixedDeductionCents===null||!Number.isSafeInteger(g.fixedDeductionCents)||g.fixedDeductionCents<0){errors.push('Configura participación y deducciones: '+g.uid+' · '+g.currency);continue;}
 if((g.deductionBps>0||g.fixedDeductionCents>0)&&g.note.trim().length<4)errors.push('Indica el concepto/base de deducciones: '+g.uid+' · '+g.currency);
 g.deductionCents=roundRatio(Math.max(0,g.shareCents),g.deductionBps)+g.fixedDeductionCents;g.netCents=g.shareCents-g.deductionCents;
 }
 if(new Set(cut.sources.map(s=>s.id)).size!==cut.sources.length||new Set(cut.movements.map(m=>m.id)).size!==cut.movements.length)errors.push('Identificadores de origen repetidos.');
 for(const s of cut.sources){const b=sourceBalance(cut,s);if(!b.count||b.difference!==0)errors.push('Documento sin cuadrar: '+s.name);}
 if(!cut.movements.length)errors.push('Importa movimientos.');
 return {statements:[...groups.values()],errors:[...new Set(errors)]};
}
