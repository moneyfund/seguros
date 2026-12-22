import {currencies,type Currency,type Cut,type Settlement,type StatementLine} from './commissionEngine.ts';
import {insurerById} from './insurers.ts';

export const insurerOrder=['iniser','america','lafise','assa','mapfre'] as const;
export const paymentCurrencies=['NIO','USD'] as const;
export const currencyLabel=(c:Currency)=>c==='NIO'?'Córdobas · NIO':'Dólares · USD';
export const statementMoney=(cents:number,c:Currency)=> (c==='NIO'?'C$ ':'$ ')+ (cents/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export const statementName=(id:string)=>insurerById(id)?.displayName||id;
export type PaymentAmounts=Record<Currency,number>;
export type PaymentLine=StatementLine&{currency:Currency};
export type PaymentGroup={id:string;name:string;lines:PaymentLine[];gross:PaymentAmounts;share:PaymentAmounts};
export type AgentPayment={id:string;name:string;start:string;end:string;demo:boolean;status:Cut['status'];groups:PaymentGroup[];perceptions:PaymentAmounts;gross:PaymentAmounts;brokerage:PaymentAmounts;percentageDeductions:PaymentAmounts;fixedDeductions:PaymentAmounts;deductions:PaymentAmounts;net:PaymentAmounts;rates:Partial<Record<Currency,Settlement>>;count:number};
const zero=():PaymentAmounts=>({NIO:0,USD:0});
export const settlementConfigured=(s:Settlement)=>s.basisPoints!==null&&s.deductionBps!==null&&s.fixedDeductionCents!==null;
export function groupSettlements(statements:Settlement[]){
 const groups=new Map<string,Settlement[]>();
 for(const s of statements){const g=groups.get(s.uid)||[];g.push(s);groups.set(s.uid,g);}
 return [...groups.values()].sort((a,b)=>Number(a[0].uid==='__brokerage__')-Number(b[0].uid==='__brokerage__'));
}
export function buildAgentPayment(cut:Pick<Cut,'id'|'start'|'end'|'status'>,statements:Settlement[],name:string,demo=false):AgentPayment{
 if(!statements.length||statements.some(s=>s.uid!==statements[0].uid||!settlementConfigured(s))||new Set(statements.map(s=>s.currency)).size!==statements.length)throw Error('Configura las condiciones de cada moneda antes de generar la liquidación.');
 if(statements[0].uid==='__brokerage__')throw Error('La cartera propia no es una liquidación de agente.');
 const byInsurer=new Map<string,PaymentGroup>();const perceptions=zero(),gross=zero(),brokerage=zero(),percentageDeductions=zero(),fixedDeductions=zero(),deductions=zero(),net=zero();
 const rates:AgentPayment['rates']={};
 for(const s of statements){
  const c=s.currency;rates[c]=s;perceptions[c]=s.shareCents;gross[c]=s.grossCents;brokerage[c]=s.brokerageCents;fixedDeductions[c]=s.fixedDeductionCents!;deductions[c]=s.deductionCents;percentageDeductions[c]=s.deductionCents-s.fixedDeductionCents!;net[c]=s.netCents;
  for(const l of s.lines){const g=byInsurer.get(l.insurerId)||{id:l.insurerId,name:statementName(l.insurerId),lines:[],gross:zero(),share:zero()};g.lines.push({...l,currency:c});g.gross[c]+=l.grossCents;g.share[c]+=l.shareCents;byInsurer.set(g.id,g);}
 }
 const rank=(id:string)=>{const i=insurerOrder.findIndex(x=>x===id);return i<0?999:i;};
 const groups=[...byInsurer.values()].sort((a,b)=>rank(a.id)-rank(b.id)||a.name.localeCompare(b.name,'es'));
 for(const g of groups)g.lines.sort((a,b)=>paymentCurrencies.indexOf(a.currency)-paymentCurrencies.indexOf(b.currency)||a.date.localeCompare(b.date)||a.policyNumber.localeCompare(b.policyNumber)||a.reference.localeCompare(b.reference));
 for(const c of currencies){if(groups.reduce((n,g)=>n+g.share[c],0)!==perceptions[c]||groups.reduce((n,g)=>n+g.gross[c],0)!==gross[c]||gross[c]-perceptions[c]!==brokerage[c]||perceptions[c]-deductions[c]!==net[c])throw Error('El detalle no coincide con el resumen de la liquidación.');}
 return {id:cut.id,name,start:cut.start,end:cut.end,status:cut.status,demo,groups,perceptions,gross,brokerage,percentageDeductions,fixedDeductions,deductions,net,rates,count:groups.reduce((n,g)=>n+g.lines.length,0)};
}
export const paymentStatus=(p:AgentPayment)=>p.demo?'SIMULACIÓN · DATOS FICTICIOS · NO VÁLIDO PARA PAGO':p.status==='published'?'LIQUIDACIÓN APROBADA · NO ACREDITA TRANSFERENCIA':'BORRADOR · NO AUTORIZADO PARA PAGO';
export const paymentRows=(p:AgentPayment)=>[
 {label:'Deducción porcentual autorizada',amounts:p.percentageDeductions},
 {label:'Deducción fija autorizada',amounts:p.fixedDeductions},
];
