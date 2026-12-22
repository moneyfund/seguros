import {useState} from 'react';
import {FileText,FileSpreadsheet,ChevronDown} from 'lucide-react';
import {insurerById} from './insurers';
import {type AgentPayment,paymentCurrencies,paymentRows,paymentStatus,statementMoney,currencyLabel} from './agentStatement';
import {agentStatementPdf} from './agentStatementPdf';
import {agentStatementWorkbook} from './agentStatementWorkbook';

const download=(bytes:Uint8Array,filename:string,type:string)=>{const blob=new Blob([new Uint8Array(bytes)],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const fileName=(p:AgentPayment)=>((p.demo?'SIMULACION-':'')+'ACOS-Liquidacion-'+p.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-')+'-'+p.start+'-'+p.end).slice(0,140);
export async function downloadAgentPayment(p:AgentPayment,format:'pdf'|'xlsx'){const bytes=format==='pdf'?agentStatementPdf(p):await agentStatementWorkbook(p);download(bytes,fileName(p)+'.'+format,format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}
export function AgentPaymentView({payment:p,allowDownload=true}:{payment:AgentPayment;allowDownload?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const run=async(format:'pdf'|'xlsx')=>{setBusy(true);setError('');try{await downloadAgentPayment(p,format);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const amounts=(a:Record<'USD'|'NIO',number>)=>paymentCurrencies.map(c=><td key={c}>{statementMoney(a[c],c)}</td>);
 return <section className="ap-statement">
 <header className="ap-heading"><img src="/brand/acos-horizontal.png" alt="ACOS"/><div><h4>Liquidación individual</h4><span>{p.name} · {p.start} al {p.end}</span></div>{allowDownload&&<div className="sc-exports"><button className="btn btn-dark" disabled={busy} onClick={()=>void run('pdf')}><FileText size={16}/> PDF</button><button className="btn btn-soft" disabled={busy} onClick={()=>void run('xlsx')}><FileSpreadsheet size={16}/> Excel</button></div>}</header>
 <div className="ap-status">{paymentStatus(p)}</div>{error&&<div className="sc-alert" role="alert">{error}</div>}

 <div className="ap-grid"><section><h5>I. Percepciones</h5><div className="table-wrap"><table className="ap-summary-table"><thead><tr><th>Aseguradora</th><th>Córdobas</th><th>Dólares</th></tr></thead><tbody>{p.groups.map(g=><tr key={g.id}><td><span className="ap-carrier-inline">{insurerById(g.id)&&<img src={insurerById(g.id)!.logo} alt=""/>}{g.name}</span></td>{amounts(g.share)}</tr>)}<tr className="ap-total"><td>Total percepciones</td>{amounts(p.perceptions)}</tr></tbody></table></div></section>
 <section><h5>II. Deducciones</h5><div className="table-wrap"><table className="ap-summary-table"><thead><tr><th>Concepto</th><th>Córdobas</th><th>Dólares</th></tr></thead><tbody>{paymentRows(p).map(r=><tr key={r.label}><td>{r.label}</td>{amounts(r.amounts)}</tr>)}<tr className="ap-total"><td>Total deducciones</td>{amounts(p.deductions)}</tr></tbody></table></div>{paymentCurrencies.map(c=>p.rates[c]?.note?<small className="ap-note" key={c}>{c}: {p.rates[c]!.note}</small>:null)}</section></div>
 <div className="ap-net"><div><span>III. Neto a recibir</span><strong>{p.count} movimientos · {p.groups.length} aseguradoras</strong></div>{paymentCurrencies.map(c=><div key={c}><small>{currencyLabel(c)}</small><b>{statementMoney(p.net[c],c)}</b></div>)}</div>
 <details className="ap-detail" ><summary><span>Detalle de pólizas por aseguradora</span><ChevronDown size={17}/></summary>{p.groups.map(g=><section className="ap-insurer" key={g.id}><header>{insurerById(g.id)&&<img src={insurerById(g.id)!.logo} alt={g.name}/>}<div><h5>{g.name}</h5><small>{g.lines.length} movimientos</small></div></header><div className="table-wrap"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Póliza</th><th>Recibo</th><th>Prima</th><th>Comisión recibida</th><th>Comisión agente</th></tr></thead><tbody>{g.lines.map((l,i)=><tr key={l.source+'|'+l.location+'|'+i}><td>{l.date||'—'}</td><td>{l.client||'—'}</td><td><strong>{l.policyNumber}</strong></td><td>{l.reference||'—'}</td><td>{l.premiumCents==null?'—':statementMoney(l.premiumCents,l.currency)}</td><td>{statementMoney(l.grossCents,l.currency)}</td><td>{statementMoney(l.shareCents,l.currency)}</td></tr>)}{paymentCurrencies.filter(c=>g.lines.some(l=>l.currency===c)).map(c=><tr className="ap-total" key={c}><td colSpan={5}>Subtotal {c}</td><td>{statementMoney(g.gross[c],c)}</td><td>{statementMoney(g.share[c],c)}</td></tr>)}</tbody></table></div></section>)}</details>
 </section>;
}
