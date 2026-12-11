import {useState} from 'react';
import {Download,FileText,Sheet} from 'lucide-react';
import type {Customer,RequestRecord} from './enterpriseTrial';
import type {LiveRecord} from './backend';
import {insurerById} from './insurers';
import {productById} from './insuranceCatalog';
import {localToday,policyValidity} from './operationMath';
import {downloadReport,type Report} from './reportFormats';
import './enterprise-desk.css';

import {validPeriod,overlaps,type ReportPeriod} from './reportPeriod';
const periodLabel=(p:ReportPeriod)=>p.from||p.to?(p.from||'Sin límite inicial')+' a '+(p.to||'Sin límite final'):'Todo el historial';
const display=(v:unknown)=>typeof v==='string'&&v.trim()?v:'Sin registrar';
const money=(n:number,c:string)=>c+' '+(n/100).toFixed(2);
const validity={invalid:'Fechas inválidas',future:'Futura',expired:'Vencida',due:'Por vencer',active:'Vigente'};
const cents=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function agentLabel(uid:string,members:LiveRecord[]){const member=members.find(m=>m.id===uid||m.uid===uid);return member&&typeof member.displayName==='string'&&member.displayName.trim()?member.displayName:uid;}
function usePeriod(){const [period,setPeriod]=useState<ReportPeriod>({from:'',to:''});return {period,setPeriod};}
function PeriodFields({period,setPeriod}:{period:ReportPeriod;setPeriod:(v:ReportPeriod)=>void}){
 const today=localToday();
 const preset=(kind:string)=>{if(kind==='all')setPeriod({from:'',to:''});else if(kind==='month')setPeriod({from:today.slice(0,7)+'-01',to:today});else if(kind==='year')setPeriod({from:today.slice(0,4)+'-01-01',to:today});else if(kind==='30'){const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-29);setPeriod({from:d.toISOString().slice(0,10),to:today});}};
 return <><div className="ed-button-row" aria-label="Períodos rápidos">{[['all','Todo el historial'],['month','Este mes'],['30','Últimos 30 días'],['year','Este año']].map(([k,label])=><button key={k} type="button" className="btn btn-soft" onClick={()=>preset(k)}>{label}</button>)}</div><div className="ed-form"><label>Desde<input type="date" value={period.from} max={period.to||undefined} onChange={e=>setPeriod({...period,from:e.target.value})}/></label><label>Hasta<input type="date" value={period.to} min={period.from||undefined} onChange={e=>setPeriod({...period,to:e.target.value})}/></label></div>{!validPeriod(period)&&<p role="alert" className="live-error">Revisa el rango de fechas.</p>}</>;
}
function ExportButtons({make,disabled,filename,pdfLabel='Descargar PDF',excelLabel='Descargar Excel'}:{make:(format:'pdf'|'xlsx')=>Report;disabled:boolean;filename:string;pdfLabel?:string;excelLabel?:string}){
 const [error,setError]=useState('');
 function run(format:'pdf'|'xlsx'){setError('');try{downloadReport(make(format),format,filename);}catch{setError('No se pudo generar el documento. Intenta de nuevo.');}}
 return <><div className="ed-button-row"><button type="button" className="btn btn-dark" disabled={disabled} onClick={()=>run('pdf')}><FileText size={17}/>{pdfLabel}</button><button type="button" className="btn btn-soft" disabled={disabled} onClick={()=>run('xlsx')}><Sheet size={17}/>{excelLabel}</button></div>{error&&<p className="live-error" role="alert">{error}</p>}</>;
}
export function ClientReports({client,policies,members,ready}:{client:Customer;policies:RequestRecord[];members:LiveRecord[];ready:boolean}){
 const {period,setPeriod}=usePeriod();const [open,setOpen]=useState(false);
 const all=policies.filter(r=>r.clientId===client.id&&r.status==='ISSUED'&&!r.archived);
 const selected=all.filter(r=>overlaps(r.startDate,r.endDate,period)).sort((a,b)=>String(a.startDate||'').localeCompare(String(b.startDate||'')));
 const today=localToday(),profile=client.profile;
 function make(format:'pdf'|'xlsx'):Report{return {
 title:format==='pdf'?'Expediente de cliente':'Listado de pólizas del cliente',subtitle:client.fullName+' | '+periodLabel(period),
 metadata:[['Cliente',client.fullName],['Período de vigencia',periodLabel(period)],['Fecha de generación',today+' · Nicaragua']],
 summary:{count:selected.length+' póliza(s) en el período',columns:['Moneda','Prima total'],rows:(['USD','NIO'] as const).map(c=>[c,selected.filter(r=>r.currency===c&&cents(r.premiumCents)).reduce((n,r)=>n+r.premiumCents,0)/100])},
 notes:['Generado: '+today+' (Nicaragua).','Criterio: pólizas emitidas cuya vigencia coincide con el período; se excluyen registros archivados.','Vigencia y datos consultados a la fecha de generación. No sustituye la póliza original.','Los importes son primas registradas, no saldos ni pagos.',...((period.from||period.to)&&all.some(r=>!overlaps(r.startDate,r.endDate,{from:'0001-01-01',to:'9999-12-31'}))?['Las pólizas con fechas de vigencia inválidas no se incluyen en este rango.']:[])],
 profile:format==='pdf'?[['Nombre',display(client.fullName)],['Identificación',[profile?.documentType,profile?.documentNumber].filter(Boolean).join(' ')||'Sin registrar'],['Nacimiento',display(profile?.birthDate)],['Nacionalidad',display(profile?.nationality)],['Ocupación',display(profile?.occupation)],['Correo',display(client.email)],['Teléfono',display(client.phone)],['Teléfono alternativo',display(profile?.alternatePhone)],['Departamento',display(profile?.department)],['Ciudad',display(client.city)],['Dirección',display(profile?.address)]]:undefined,
 headers:['Número de póliza','Aseguradora','Tipo de seguro','Inicio de vigencia','Vencimiento','Estado de vigencia','Moneda','Prima','Agente','Placa','Marca','Modelo','Año','Color','VIN','Uso','PDF original adjunto'],
 rows:selected.map(r=>[display(r.policyNumber),insurerById(r.insurerId)?.displayName||display(r.insurerId),productById(r.productKey)?.name||display(r.productKey),display(r.startDate),display(r.endDate),validity[policyValidity(r.startDate,r.endDate,today)],display(r.currency),cents(r.premiumCents)?r.premiumCents/100:'Sin registrar',agentLabel(r.agentUid,members),display(r.plate),display(r.vehicle?.make),display(r.vehicle?.model),display(r.vehicle?.year),display(r.vehicle?.color),display(r.vehicle?.vin),display(r.vehicle?.use),r.pdf?'Sí':'No']),
 totals:[selected.length+' póliza(s)',...(['USD','NIO'] as const).map(c=>c+' · Prima total: '+money(selected.filter(r=>r.currency===c&&cents(r.premiumCents)).reduce((n,r)=>n+r.premiumCents,0),c))]
 };}
 return <div className="ed-block"><button className="btn btn-soft" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}><Download size={17}/> Generar documentos del cliente</button>{open&&<div className="ed-block"><h4>Documentos del expediente</h4><p className="ed-muted">Selecciona un período de vigencia. El PDF incluye los datos personales y las pólizas seleccionadas; Excel contiene el detalle de las pólizas.</p><PeriodFields period={period} setPeriod={setPeriod}/><p role="status">{selected.length} póliza(s) en la selección · {!ready?'Esperando la carga completa de los registros.':'Se generará un archivo confidencial.'}</p><ExportButtons make={make} disabled={!ready||!validPeriod(period)} filename="ACOS-expediente-cliente" pdfLabel="Expediente PDF" excelLabel="Pólizas Excel"/></div>}</div>;
}
export type CommissionReportItem={id:string;agentUid:string;policyId:string;insurerId:string;cutId:string;periodStart:string;periodEnd:string;currency:'USD'|'NIO';amountCents:number;paidCents:number;policyNumber?:string};
export function CommissionReports({items,members,source,excluded,scope}:{items:CommissionReportItem[];members:LiveRecord[];source:string;excluded:number;scope:string}){
 const {period,setPeriod}=usePeriod();const [open,setOpen]=useState(false);
 const selected=items.filter(r=>overlaps(r.periodStart,r.periodEnd,period)).sort((a,b)=>a.periodStart.localeCompare(b.periodStart));
 const totals=(rows:CommissionReportItem[])=>{const total=rows.reduce((n,r)=>n+r.amountCents,0),paid=rows.reduce((n,r)=>n+r.paidCents,0);return {total,paid};};
 function make():Report{return {title:'Estado de comisiones y liquidaciones',subtitle:periodLabel(period)+' | '+scope,
 metadata:[['Período consultado',periodLabel(period)],['Alcance del informe',scope],['Fecha de generación',localToday()+' · Nicaragua']],
 summary:{count:selected.length+' registros de comisión',columns:['Moneda','Comisión registrada','Abonado acumulado','Saldo pendiente'],rows:(['USD','NIO'] as const).map(c=>{const {total,paid}=totals(selected.filter(r=>r.currency===c));return [c,total/100,paid/100,(total-paid)/100];})},
 notes:['Generado: '+localToday()+' (Nicaragua).','Origen: '+(source==='trial'?'REGISTROS DE PRUEBA — no es una liquidación oficial.':'Otros registros estructurados.'),'Criterio: cortes que coinciden con el período elegido. Se incluye el importe íntegro del corte, sin prorratear.','Abonado y pendiente son saldos registrados al momento de generar el informe, no saldos históricos al cierre del período.',...(excluded?[excluded+' registros del origen elegido requieren conciliación y no se incluyen.']:[])],
 headers:['Agente','UID agente','Aseguradora','Número de póliza','ID póliza','Corte','Desde','Hasta','Moneda','Comisión registrada','Abonado acumulado','Saldo pendiente','Estado'],
 rows:selected.map(r=>[agentLabel(r.agentUid,members),r.agentUid,insurerById(r.insurerId)?.displayName||r.insurerId,display(r.policyNumber),r.policyId,r.cutId,r.periodStart,r.periodEnd,r.currency,r.amountCents/100,r.paidCents/100,(r.amountCents-r.paidCents)/100,r.paidCents===r.amountCents?'Pagada':r.paidCents?'Parcial':'Pendiente']),
 totals:[selected.length+' registros de comisión',...(['USD','NIO'] as const).map(c=>{const {total,paid}=totals(selected.filter(r=>r.currency===c));return c+' | Comisión '+money(total,c)+' | Abonado '+money(paid,c)+' | Pendiente '+money(total-paid,c);})]};}
 return <div className="ed-block"><button type="button" className="btn btn-soft" aria-expanded={open} onClick={()=>setOpen(!open)}><Download size={17}/> Generar estado de comisiones</button>{open&&<div className="ed-block"><h4>Seleccionar período del informe</h4><p className="ed-muted">Aplica la búsqueda y los filtros de agente, aseguradora, estado y corte de arriba. Los totales se separan por moneda y los abonos son acumulados actuales.</p><PeriodFields period={period} setPeriod={setPeriod}/><p role="status">{selected.length} registro(s) en la selección.</p><ExportButtons make={make} disabled={!validPeriod(period)} filename="ACOS-estado-comisiones"/></div>}</div>;
}
