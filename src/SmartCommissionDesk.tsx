import {useState} from 'react';
import {ChevronLeft,ChevronRight,ShieldCheck} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {LiveRecord} from './backend';
import type {Currency,Settlement} from './commissionEngine';
import {buildAgentPayment} from './agentStatement';
import {AgentPaymentView} from './AgentPaymentView';
import CommissionFlow from './CommissionFlow';
import './smart-commissions.css';
const money=(n:number,c:Currency)=>new Intl.NumberFormat('es-NI',{style:'currency',currency:c}).format(n/100);
const memberName=(uid:string,members:LiveRecord[])=>String(members.find(m=>m.id===uid||m.uid===uid)?.displayName||uid);
export function SmartStatements({rows,members,user,own}:{rows:LiveRecord[];members:LiveRecord[];user:User;own:boolean}){
 const visible=rows.filter(r=>r.source==='SMART_SETTLEMENT'&&r.status==='approved'&&(!own||r.agentUid===user.uid)&&r.statement&&Array.isArray((r.statement as Settlement).lines)&&(r.statement as Settlement).uid===r.agentUid);
 const groups=new Map<string,LiveRecord[]>();for(const r of visible){const k=JSON.stringify([r.cutId,r.agentUid,r.periodStart,r.periodEnd]);const g=groups.get(k)||[];g.push(r);groups.set(k,g);}
 const [selected,setSelected]=useState('');
 const records=groups.get(selected),first=records?.[0],ss=records?.map(r=>r.statement as Settlement)||[];
 if(!groups.size)return <section className="data-card sc-panel"><h3>Liquidaciones inteligentes</h3><p className="ed-muted">Las liquidaciones aprobadas aparecerán aquí.</p></section>;
 return <section className="data-card sc-panel"><div className="sc-heading"><div><h3>Liquidaciones aprobadas</h3><p>Consulta el estado de comisiones y el detalle de pólizas por aseguradora.</p></div><ShieldCheck size={24}/></div>{first&&ss.length?<><button className="btn btn-soft" onClick={()=>setSelected('')}><ChevronLeft size={16}/> Volver</button><AgentPaymentView payment={buildAgentPayment({id:String(first.cutId),start:String(first.periodStart),end:String(first.periodEnd),status:'published'},ss,own?(user.displayName||user.email||'Agente'):memberName(ss[0].uid,members))}/></>:<div className="sc-history">{[...groups.entries()].map(([key,g])=>{const ss=g.map(r=>r.statement as Settlement),r=g[0];return <button className="sc-history-item" key={key} onClick={()=>setSelected(key)}><div><strong>{String(r.periodStart)} — {String(r.periodEnd)}</strong><small>{own?'Mi liquidación':memberName(ss[0].uid,members)} · {ss.reduce((n,s)=>n+s.lines.length,0)} movimientos</small></div><strong>{ss.map(s=>money(s.netCents,s.currency)).join(' · ')}</strong><ChevronRight size={17}/></button>;})}</div>}</section>;
}

export default CommissionFlow;
