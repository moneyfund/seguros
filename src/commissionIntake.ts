import {type ColumnMap,type Currency,type InputTable,type Source,type Movement,emptyMap,importRows,parseMoney,suggestColumns} from './commissionEngine.ts';
import {nicaraguanInsurers} from './insurers.ts';

export type ReadFile={id:string;tables:InputTable[];warning:string;agentSettlement:boolean;ocrUsed?:boolean};
export type TableSelection={index:number;header:number;map:ColumnMap;included:boolean};
export type Proposal={id:string;name:string;data:ReadFile;insurerId:string;currency:Currency|'';expected:string;tables:TableSelection[];confirmed:boolean;reason:string;metadataConflict:boolean};
export const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_.-]/g,' ').replace(/\s+/g,' ').trim();
function headerMap(cells:string[]):ColumnMap{
 const out={...emptyMap};
 for(const key of Object.keys(out) as (keyof ColumnMap)[]){
  const indexes=cells.flatMap((raw,i)=>{
   const single=suggestColumns([raw]);
   const paid=key==='commission'&&/^(?:comision|importe de comision) (?:pagada|pagado|abonada|abonado)(?: (?:al corredor|a la correduria))?$/.test(norm(raw));
   return single[key]===0||paid?[i]:[];
  });if(indexes.length===1)out[key]=indexes[0];
 }
 return out;
}
const totalLabel=(s:string)=>/^(?:gran total|total(?: general| declarado| informado| de comisiones| comisiones?| a pagar)?|comision(?:es)? total)(?:\s*[:=]|\s*$)/i.test(norm(s));
const summaryRow=(row:string[])=>row.some(totalLabel)||row.some(v=>/^subtotal(?:\s|:|$)/i.test(norm(v)));
const parse=(s:string)=>{try{return parseMoney(s);}catch{return null;}};
function amountFromTotal(cells:string[],commission:number,headerBefore:boolean){
 const inline=cells.flatMap(c=>{const m=c.match(/(?:^|[\s/])total (?:declarado|informado)\s*[:=]\s*([+\-]?(?:(?:USD|NIO|US\$|C\$|\$)\s*)?[\d.,]+)\s*$/i);const n=m?parse(m[1]):null;return n===null?[]:[n];});
 if(inline.length===1)return inline[0];
 if(!cells.some(totalLabel))return null;
 // Aligned footer totals: read precisely the commission column, not the premium.
 if(headerBefore&&commission>=0&&parse(cells[commission]||'')!==null)return parse(cells[commission]||'');
 // Standalone declared-total metadata must contain exactly one amount.
 const nums=cells.flatMap(c=>{const direct=parse(c);if(direct!==null)return [direct];
  if(totalLabel(c)){const tail=c.match(/[:=]\s*([+\-]?(?:(?:USD|NIO|US\$|C\$|\$)\s*)?[\d.,]+)\s*$/i)?.[1];const n=tail?parse(tail):null;return n===null?[]:[n];}return [];});
 return nums.length===1?nums[0]:null;
}
function inferCurrency(values:string[]):Currency[] {
 const result=new Set<Currency>();
 for(const v of values){if(/\b(?:USD|d[oó]lares?|US[D]?\$)\b|US\$|(^|[^A-Za-z])\$(?![A-Za-z])/i.test(v.replace(/C\$/gi,'')))result.add('USD');if(/\b(?:NIO|c[oó]rdobas?)\b|C\$/i.test(v))result.add('NIO');}
 return [...result];
}
export function proposeDocument(name:string,data:ReadFile):Proposal{
 const tables=data.tables.map((t,index)=>{
  let header=t.rows.slice(0,30).findIndex(r=>{const m=headerMap(r.cells);return m.policy>=0&&m.commission>=0;});
  const included=header>=0;
  if(!included)header=Math.max(0,t.rows.slice(0,30).findIndex(r=>headerMap(r.cells).policy>=0));
  return {index,header,map:headerMap(t.rows[header]?.cells||[]),included};
 });
 if(!tables.some(t=>t.included)&&tables.length)tables[0].included=true;
 const metadata=[name,...tables.flatMap(t=>data.tables[t.index].rows.slice(0,t.header).flatMap(r=>r.cells)),...tables.map(t=>data.tables[t.index].name)];
 const words=norm(metadata.join(' '));
 const candidates=nicaraguanInsurers.filter(i=>new RegExp('(?:^|[^a-z0-9])'+i.id+'(?:$|[^a-z0-9])','i').test(words));
 const commValues=tables.filter(t=>t.included).flatMap(t=>data.tables[t.index].rows.slice(t.header+1).filter(r=>!summaryRow(r.cells)).map(r=>r.cells[t.map.commission]||''));
 const amountCurrencies=inferCurrency(commValues);
 const allCurrencies=inferCurrency([...metadata,...tables.flatMap(t=>data.tables[t.index].rows[t.header]?.cells||[]),...commValues]);
 const totals=tables.filter(t=>t.included).map(t=>{
  const vals=data.tables[t.index].rows.flatMap((r,i)=>{const a=amountFromTotal(r.cells,t.map.commission,i>t.header);return a===null?[]:[a];});const unique=[...new Set(vals)];return unique.length===1?unique[0]:null;
 });
 const expected=totals.length&&totals.every(v=>v!==null)?(totals.reduce<number>((s,v)=>s+(v??0),0)/100).toFixed(2):'';
 return {id:data.id,name,data,insurerId:candidates.length===1?candidates[0].id:'',currency:allCurrencies.length===1?allCurrencies[0]:'',expected,tables,confirmed:false,reason:'',metadataConflict:amountCurrencies.length>1};
}
export function extractProposal(p:Proposal){
 const source:Source={id:p.id,name:p.name,insurerId:p.insurerId,currency:p.currency||'USD',expectedCents:null,verifiedMapping:true,ignoredRows:0};
 const movements:Movement[]=[],issues:{location:string;values:string;message:string}[]=[];
 for(const t of p.tables.filter(t=>t.included)){
  if(t.map.policy<0||t.map.commission<0||t.map.policy===t.map.commission){issues.push({location:p.data.tables[t.index].name,values:'',message:'Identifica las columnas de póliza y comisión.'});continue;}
  // Only obvious totals/subtotals are omitted, never unknown movement rows.
  const rows=p.data.tables[t.index].rows.slice(t.header+1).filter(r=>!summaryRow(r.cells)||(/\d/.test(r.cells[t.map.policy]||'')&&!totalLabel(r.cells[t.map.policy]||'')&&!/^subtotal\b/i.test(norm(r.cells[t.map.policy]||''))));
  const extracted=importRows(rows,source,t.map,0);
  movements.push(...extracted.movements);issues.push(...extracted.issues);
 }
 return {movements,issues,source};
}
export function proposalIssues(p:Proposal):string[]{
 const issues:string[]=[];
 if(p.data.agentSettlement)issues.push('Este archivo es una liquidación de agente, no un reporte de comisiones de la aseguradora.');
 if(p.metadataConflict)issues.push('Contiene importes en monedas distintas. Separa el reporte por moneda antes de cargarlo.');
 if(!p.insurerId)issues.push('Identifica la aseguradora.');
 if(!p.currency)issues.push('Confirma la moneda del pago.');
 const currencies=inferCurrency(p.tables.filter(t=>t.included).flatMap(t=>p.data.tables[t.index].rows.slice(t.header+1).filter(r=>!summaryRow(r.cells)).map(r=>r.cells[t.map.commission]||'')));
 if(currencies.length>1||currencies.length===1&&p.currency&&currencies[0]!==p.currency)issues.push('La moneda seleccionada no coincide con los importes del reporte.');
 if(!p.expected.trim()||parse(p.expected)===null)issues.push('Confirma el total informado por la aseguradora.');
 if(!p.tables.some(t=>t.included))issues.push('Selecciona una tabla con movimientos.');
 if(p.tables.some(t=>t.included&&(t.map.policy<0||t.map.commission<0||t.map.policy===t.map.commission)))issues.push('Identifica las columnas de póliza y comisión.');
 let extracted:ReturnType<typeof extractProposal>|null=null;
 try{extracted=extractProposal(p);if(!extracted.movements.length)issues.push('No se detectaron movimientos válidos.');}catch{issues.push('Revisa las columnas del documento.');}
 const needsConfirmation=p.data.ocrUsed||p.tables.length>1||p.tables.some(t=>!t.included)||!!extracted?.issues.length;
 if(needsConfirmation&&(!p.confirmed||p.reason.trim().length<4))issues.push('Verifica las filas y hojas no reconocidas contra el archivo original e indica el motivo.');
 return issues;
}
export function acceptProposal(p:Proposal){
 const problems=proposalIssues(p);if(problems.length)throw Error(problems.join(' '));
 const {source,movements,issues}=extractProposal(p);
 return {source:{...source,expectedCents:parseMoney(p.expected),ignoredRows:issues.length,reviewNote:p.reason.trim().slice(0,300)},movements};
}
