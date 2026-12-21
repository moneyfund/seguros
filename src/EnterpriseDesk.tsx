import {ClientReports} from './BusinessReports';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {FocusBack,useWorkspaceFocus} from './WorkspaceFocus';
import type {User} from 'firebase/auth';
import {Bell,Camera,CheckCircle2,Download,FileText,LoaderCircle,Upload,FolderOpen,Plus,Search,ShieldCheck,Users,X} from 'lucide-react';
import InsurerLogo from './InsurerLogo';
import AttachmentActions from './AttachmentActions';
import {RenewalDesk} from './OperationModules';
import {ExternalRegistration,AdminEditor,ArchiveAction,DeleteAttachmentAction,ValidityBadge} from './PolicyRegistry';
import type {LiveRecord} from './backend';
import {GuidedForm,SlideConfirm,PrivateSkeleton} from './MobileControls';
import {nicaraguanInsurers,insurerById} from './insurers';
import {attachExternalDocument,attachDocument,claimRequest,createCustomer,createRequest,documentSlots,issueRequest,markSeen,returnRequest,slotLabels,statusLabels,submitRequest,unseen,setEnterpriseTrialEnabled,emptyProfile,emptyVehicle,attachmentError,type AttachmentProgress,type Customer,type EnterpriseRecords,type RequestRecord,type Slot} from './enterpriseTrial';
import './enterprise-desk.css';

const emptyClient={fullName:'',email:'',phone:'',city:'',profile:emptyProfile};
const emptyPolicy={policyNumber:'',startDate:'',endDate:'',premium:'',currency:'USD' as 'USD'|'NIO'};
const editable=(r:RequestRecord,uid:string)=>r.agentUid===uid&&['DRAFT','NEEDS_CORRECTION'].includes(r.status);
function price(cents:number,currency:string){return new Intl.NumberFormat('es-NI',{style:'currency',currency}).format(cents/100);}
export default function EnterpriseDesk({user,records,access,mode,onChangeMode,search,admin,openNewClient=false,focusRequest=null,visible=true,members=[],navigationKey=0}:{members?:LiveRecord[];visible?:boolean;navigationKey?:number;openNewClient?:boolean;focusRequest?:{id:string}|null;user:User;admin:boolean;records:EnterpriseRecords;access:{canView:boolean;wide:boolean;sales:boolean;operator:boolean;issuance:boolean};mode:'clients'|'issuance'|'policies'|'renewals';onChangeMode:(value:'clients'|'issuance'|'policies'|'renewals')=>void;search:string}){
 const [clientId,setClientId]=useState(''),[requestId,setRequestId]=useState(''),[carrier,setCarrier]=useState<string|null>(null);
 const [requestOrigin,setRequestOrigin]=useState<typeof mode>('issuance');
 const [requestAction,setRequestAction]=useState<'issue'|'return'|null>(null);
 const [register,setRegister]=useState<'new'|'existing'|null>(null),[edit,setEdit]=useState<'client'|'policy'|null>(null);
 const [newClient,setNewClient]=useState(false),[clientForm,setClientForm]=useState(emptyClient);
 const [newRequest,setNewRequest]=useState(false),[insurer,setInsurer]=useState('iniser'),[plate,setPlate]=useState('');
 const [vehicle,setVehicle]=useState(emptyVehicle);
 const vehicleDrafts=useRef(new Map<string,{insurer:string;plate:string;vehicle:typeof emptyVehicle;open:boolean}>());
 function selectClient(id:string){
  if(id===clientId)return;
  if(clientId)vehicleDrafts.current.set(clientId,{insurer,plate,vehicle,open:newRequest});
  const draft=vehicleDrafts.current.get(id);
  setInsurer(draft?.insurer||'iniser');setPlate(draft?.plate||'');setVehicle(draft?.vehicle||emptyVehicle);setNewRequest(draft?.open||false);setClientId(id);
 }
 const [policyUpload,setPolicyUpload]=useState<AttachmentProgress|null>(null);
 const [policy,setPolicy]=useState(emptyPolicy),[pdf,setPdf]=useState<File|null>(null),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [filter,setFilter]=useState('all');
 const [queueCarrier,setQueueCarrier]=useState('');
 const [photoStates,setPhotoStates]=useState<Record<string,AttachmentProgress&{result?:'saved'|'error';message?:string;file?:File}>>({});
 const uploadLock=useRef(false);
 const photoKey=(id:string,slot:Slot)=>id+':'+slot;
 async function uploadPhoto(record:RequestRecord,slot:Slot,file:File){
  if(uploadLock.current||busy)return;
  uploadLock.current=true;setBusy(true);setError('');setNotice('');
  const key=photoKey(record.id,slot);
  const progress=(value:AttachmentProgress)=>setPhotoStates(prev=>({...prev,[key]:value}));
  progress({phase:'preparing',percent:0,originalBytes:file.size});
  try{
   if(record.source==='EXTERNAL')await attachExternalDocument(user,record,slot,file,progress);else await attachDocument(user,record,slot,file,progress);
   setPhotoStates(prev=>({...prev,[key]:{...prev[key],phase:'saving',percent:100,result:'saved'}}));
  }catch(e){
   setPhotoStates(prev=>({...prev,[key]:{...prev[key],result:'error',message:attachmentError(e),file}}));
  }finally{uploadLock.current=false;setBusy(false);}
 }
 const formatBytes=(n:number)=>n>=1024*1024?(n/(1024*1024)).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';

 const client=records.clients.find(x=>x.id===clientId);
 const req=records.requests.find(x=>x.id===requestId);
 const canAttach=(r:RequestRecord,slot:Slot)=>r.source==='EXTERNAL'?(admin||access.sales&&r.agentUid===user.uid)&&!r.files[slot]:editable(r,user.uid)&&access.sales&&!r.files[slot];
 const registered=(v:{clientId:string;policyId:string})=>{setRegister(null);setNewClient(false);selectClient(v.clientId);setRequestOrigin('clients');setRequestId(v.policyId);setNotice('Póliza registrada.');};
 useEffect(()=>{setRequestAction(null);setEdit(null);setPolicy(emptyPolicy);setPdf(null);setReason('');setPolicyUpload(null);setError('');setNotice('');},[requestId]);
 useEffect(()=>{setCarrier(null);},[clientId]);
 useEffect(()=>{setRequestId('');setEdit(null);setRequestAction(null);if(!register&&!newClient)selectClient('');},[navigationKey]);
 useEffect(()=>{if(openNewClient&&access.sales&&access.issuance){setRequestId('');setEdit(null);setNewClient(false);selectClient('');setRegister('new');}},[openNewClient,access.sales,access.issuance]);
 useEffect(()=>{if(focusRequest&&access.issuance){setRequestOrigin('issuance');setRequestId(focusRequest.id);setEdit(null);setRequestAction(null);}},[focusRequest,access.issuance]);
 async function action(fn:()=>Promise<unknown>,success:string){if(busy||uploadLock.current)return;setBusy(true);setError('');setNotice('');try{await fn();setNotice(success);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}}
 function openRequest(r:RequestRecord){setRequestOrigin(mode);setRequestId(r.id);setEdit(null);setRequestAction(null);}
 function closeRequest(){setRequestId('');setEdit(null);setRequestAction(null);}
 function changeMode(next:typeof mode){if(busy)return;closeRequest();setEdit(null);if(next==='clients'&&!register&&!newClient)selectClient('');onChangeMode(next);}
 async function addClient(e:FormEvent){e.preventDefault();await action(async()=>{const id=await createCustomer(user,clientForm);selectClient(id);setClientForm(emptyClient);setNewClient(false);},'Expediente registrado.');}
 async function startRequest(e:FormEvent){e.preventDefault();if(!client)return;await action(async()=>{const id=await createRequest(user,client,insurer,plate,vehicle);setRequestId(id);setNewRequest(false);setPlate('');setVehicle(emptyVehicle);setFilter('all');setQueueCarrier('');onChangeMode('issuance');setTimeout(()=>document.getElementById('ed-request-detail')?.scrollIntoView({block:'start',behavior:'smooth'}),400);},'Solicitud guardada como borrador.');}
 const notifications=records.requests.filter(r=>unseen(r,user.uid));
 const pending=access.operator?records.requests.filter(r=>r.status==='SUBMITTED'||(r.status==='IN_REVIEW'&&r.operatorUid===user.uid)).length:0;
 const matches=(value:string)=>value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
 const clients=records.clients.filter(c=>matches([c.fullName,c.email,c.phone,c.city,c.profile?.documentNumber].join(' ')));
 const requests=records.requests.filter(r=>(!queueCarrier||r.insurerId===queueCarrier)&&matches([r.clientName,r.plate,r.policyNumber,r.id,insurerById(r.insurerId)?.displayName||''].join(' '))&&(filter==='all'||filter==='pending'&&['SUBMITTED','IN_REVIEW','NEEDS_CORRECTION'].includes(r.status)||filter==='inbox'&&(unseen(r,user.uid)||access.operator&&r.status==='SUBMITTED')||filter===r.status));
 const dossier=client?records.requests.filter(r=>r.clientId===client.id):[];
 const issued=dossier.filter(r=>r.status==='ISSUED');
 const visiblePolicies=carrier?issued.filter(r=>r.insurerId===carrier):issued;
 const allIssued=records.requests.filter(r=>r.status==='ISSUED'&&matches([r.clientName,r.policyNumber,r.plate,insurerById(r.insurerId)?.displayName].join(' ')));
 const showRequest=access.issuance&&requestOrigin===mode&&!!requestId;
 const showRegistration=mode==='clients'&&access.sales&&access.issuance&&!showRequest&&register!==null&&(register==='new'||!client||admin||client.ownerUid===user.uid);
 const showClientForm=mode==='clients'&&access.sales&&!showRequest&&!showRegistration&&newClient;
 const showClient=mode==='clients'&&!showRequest&&!showRegistration&&!showClientForm&&!!clientId;
 const showClientEdit=showClient&&admin&&edit==='client';
 const showPolicyEdit=showRequest&&admin&&edit==='policy'&&req?.status==='ISSUED';
 const showRequestAction=showRequest&&access.operator&&req?.status==='IN_REVIEW'&&req.operatorUid===user.uid&&requestAction!==null;
 const focusTitle=showRequest?(showPolicyEdit?'Editar póliza':showRequestAction?(requestAction==='issue'?'Registrar póliza emitida':'Devolver solicitud'):'Expediente de póliza'):showRegistration?(register==='new'?'Registrar cliente y póliza':'Registrar nueva póliza'):showClientForm?'Registrar cliente':showClient?(showClientEdit?'Editar cliente':'Expediente de cliente'):null;
 useWorkspaceFocus(visible&&access.canView&&records.enabled?focusTitle:null);
 if(!access.canView)return null;
 return <section className="enterprise-desk" hidden={!visible}>
  {!focusTitle&&<div className="data-card ed-toolbar"><div className="ed-tabs"><button type="button" aria-pressed={mode==='clients'} onClick={()=>changeMode('clients')}><Users size={16}/> Expedientes</button>{access.issuance&&<button type="button" aria-pressed={mode==='issuance'} onClick={()=>changeMode('issuance')}><Bell size={16}/> Historial <b>{pending+notifications.length}</b></button>}{access.issuance&&<button type="button" aria-pressed={mode==='policies'} onClick={()=>changeMode('policies')}><FileText size={16}/> Pólizas emitidas</button>}{access.issuance&&<button type="button" aria-pressed={mode==='renewals'} onClick={()=>changeMode('renewals')}>Vigencias y renovaciones</button>}</div></div>}
  {admin&&!records.loading&&!records.enabled&&<button className="btn btn-dark" disabled={busy} onClick={()=>void action(()=>setEnterpriseTrialEnabled(user,true),'Registro habilitado.')}>Habilitar registro</button>}
  {error&&<p className="live-error" role="alert">{error}</p>}{notice&&<p role="status" className="ed-success"><CheckCircle2 size={17}/> {notice}</p>}
  {records.loading?<div className="data-card ed-note"><PrivateSkeleton/></div>:!records.enabled?<div className="data-card ed-note"><ShieldCheck size={22}/><div><strong>Registro deshabilitado</strong><p>Dirección debe habilitarlo. {records.error||'No se permiten registros nuevos mientras esté desactivado.'}</p></div></div>:<>
  {records.error&&<p className="live-error" role="alert">{records.error}</p>}
  {(mode==='clients'||register!==null||newClient)&&<div hidden={mode!=='clients'} className="acos-registry-client-pane">
    {!showClient&&!showRegistration&&!showClientForm&&!showRequest&&<div className="data-card ed-block"><div className="ed-head"><div><h3>{access.wide?'Cartera de clientes':'Mi cartera'} <small>({clients.length})</small></h3></div><div className="acos-client-actions">{access.sales&&access.issuance&&<button className="btn btn-dark" disabled={busy} onClick={()=>{setRegister(register==='new'?null:'new');setNewClient(false);}}><Plus size={17}/> Registrar cliente y póliza</button>}{access.sales&&<button className="btn btn-soft" disabled={busy} onClick={()=>{setNewClient(!newClient);setRegister(null);}}>Solo cliente</button>}</div></div>
    {!clients.length?<p className="ed-muted">No hay clientes autorizados que coincidan.</p>:<div className="table-wrap"><table><thead><tr><th>Cliente</th><th>Correo</th><th>Teléfono</th><th>Ciudad</th><th>Expediente</th></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td><button className="ed-text-button" onClick={()=>selectClient(c.id)}>{c.fullName}</button></td><td>{c.email||'—'}</td><td>{c.phone||'—'}</td><td>{c.city||'—'}</td><td><button className="btn btn-soft" onClick={()=>selectClient(c.id)}><FolderOpen size={15}/> Abrir</button></td></tr>)}</tbody></table></div>}
    </div>}
    {register==='new'&&access.sales&&access.issuance&&<div className="acos-focus-screen" hidden={!showRegistration}><ExternalRegistration key="new" user={user} admin={admin} members={members} onClose={()=>setRegister(null)} onSaved={registered}/></div>}
    {newClient&&access.sales&&<div className="data-card ed-block acos-focus-screen" hidden={!showClientForm}><FocusBack disabled={busy} onClick={()=>setNewClient(false)}>Volver a clientes</FocusBack><GuidedForm id="acos-client-form" busy={busy} onSubmit={e=>void addClient(e)} onClose={()=>setNewClient(false)} submitLabel="Guardar y abrir expediente" steps={[{title:'Identificación del cliente',content:<><label>Nombre completo *<input required minLength={2} maxLength={120} value={clientForm.fullName} onChange={e=>setClientForm(v=>({...v,fullName:e.target.value}))}/></label>
    <label>Tipo de identificación<select value={clientForm.profile.documentType} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,documentType:e.target.value}}))}><option value="CEDULA">Cédula</option><option value="PASAPORTE">Pasaporte</option><option value="RESIDENCIA">Residencia</option><option value="RUC">RUC</option><option value="OTRO">Otro</option></select></label>
    {([{key:'documentNumber',label:'Número de identificación',max:40},{key:'nationality',label:'Nacionalidad',max:60},{key:'occupation',label:'Ocupación',max:100}] as const).map(f=><label key={f.key}>{f.label}<input maxLength={f.max} value={clientForm.profile[f.key]} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,[f.key]:e.target.value}}))}/></label>)}
    <label>Fecha de nacimiento<input type="date" max={new Date().toISOString().slice(0,10)} value={clientForm.profile.birthDate} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,birthDate:e.target.value}}))}/></label>
    </>},{title:'Contacto y domicilio',content:<>
    <label>Correo electrónico · futuro portal Google<input type="email" maxLength={150} value={clientForm.email} onChange={e=>setClientForm(v=>({...v,email:e.target.value}))}/></label>
    <label>Teléfono principal<input type="tel" maxLength={32} value={clientForm.phone} onChange={e=>setClientForm(v=>({...v,phone:e.target.value}))}/></label>
    <label>Teléfono alternativo<input type="tel" maxLength={32} value={clientForm.profile.alternatePhone} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,alternatePhone:e.target.value}}))}/></label>
    <label>Departamento<input maxLength={80} value={clientForm.profile.department} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,department:e.target.value}}))}/></label>
    <label>Municipio / ciudad<input maxLength={100} value={clientForm.city} onChange={e=>setClientForm(v=>({...v,city:e.target.value}))}/></label>
    <label className="ed-span">Dirección<textarea rows={2} maxLength={240} value={clientForm.profile.address} onChange={e=>setClientForm(v=>({...v,profile:{...v.profile,address:e.target.value}}))}/></label>
    
    </>}]}/></div>}
    {showClient&&client&&!showClientEdit&&<div className="data-card ed-block"><div className="ed-head"><div><h3>{client.fullName}</h3><p>{client.email||'Sin correo'} · {client.phone||'Sin teléfono'} · Portal externo deshabilitado</p></div><FocusBack onClick={()=>{setEdit(null);selectClient('');}}>Volver a clientes</FocusBack></div>
      <div className="ed-profile-grid">{[['Identificación',client.profile?.documentType+' '+(client.profile?.documentNumber||'')],['Fecha de nacimiento',client.profile?.birthDate],['Nacionalidad',client.profile?.nationality],['Ocupación',client.profile?.occupation],['Teléfono alternativo',client.profile?.alternatePhone],['Departamento / municipio',[client.profile?.department,client.city].filter(Boolean).join(' / ')],['Dirección',client.profile?.address]].map(([k,v])=><div key={k}><small>{k}</small><strong>{!v||v.startsWith('undefined')?'Sin registrar':v}</strong></div>)}</div>
      {admin&&<div className="ed-button-row"><button className="btn btn-soft" type="button" onClick={()=>setEdit(edit==='client'?null:'client')}>Editar cliente</button><ArchiveAction user={user} kind="enterpriseClients" id={client.id} label={client.fullName} blocked={dossier.length>0}/></div>}
      
      {admin&&<ClientReports key={client.id} client={client} policies={issued} members={members} ready={records.reportsReady&&!records.error}/>}
      {access.sales&&access.issuance&&(admin||client.ownerUid===user.uid)&&<div className="ed-next"><div><strong>Registrar póliza ya emitida</strong><small>Selecciona la aseguradora y luego uno de sus seguros.</small></div><button className="btn btn-dark" disabled={busy} onClick={()=>{setRegister('existing');setEdit(null);}}><Plus size={16}/> Registrar nueva póliza</button></div>}
      <div className="ed-head"><div><h4>Aseguradoras del expediente</h4><p>Selecciona el logo para consultar las pólizas registradas.</p></div><button className="btn btn-soft" onClick={()=>setCarrier(null)}>Todas</button></div>
      <div className="ed-carriers">{nicaraguanInsurers.map(i=>{const count=issued.filter(r=>r.insurerId===i.id).length;return <button key={i.id} type="button" className={'ed-carrier '+(count?'has-policy':'')} aria-pressed={carrier===i.id} onClick={()=>setCarrier(carrier===i.id?null:i.id)}><InsurerLogo insurer={i}/><strong>{i.displayName}</strong><small>{count?count+' póliza(s)':'Sin pólizas'}</small></button>;})}</div>
      <h4>Pólizas {carrier?'· '+(insurerById(carrier)?.displayName||''):'registradas'}</h4>
      {!visiblePolicies.length?<p className="ed-muted">No hay pólizas registradas en esta selección.</p>:visiblePolicies.map(r=><div className="ed-record" key={r.id}><FileText size={20}/><div><strong>{r.policyNumber} · Seguro obligatorio vehicular</strong><ValidityBadge record={r}/><small>{r.startDate} — {r.endDate} · {price(r.premiumCents,r.currency)}</small></div>{r.pdf&&<AttachmentActions key={r.id+':'+r.pdf} record={r} name={r.pdf} label="Póliza PDF" downloadLabel="PDF" disabled={busy}/>}</div>)}
      <h4>Historial del expediente</h4>{dossier.map(r=><div className="ed-record" key={r.id}><ShieldCheck size={18}/><div><strong>{insurerById(r.insurerId)?.displayName} · {r.plate}</strong><small>{r.source==='EXTERNAL'?'Registrada externamente':statusLabels[r.status]}</small></div><button className="btn btn-soft" onClick={()=>openRequest(r)}>Ver</button></div>)}
    </div>}
    {showClientEdit&&client&&<div className="data-card ed-block"><div className="ed-head"><h3>{client.fullName}</h3></div><AdminEditor key={client.id} user={user} customer={client} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);setNotice('Datos del cliente corregidos.');}}/></div>}
    {showClient&&!client&&<div className="data-card ed-block"><FocusBack onClick={()=>selectClient('')}>Volver a clientes</FocusBack><p className="ed-muted">Expediente no disponible.</p></div>}
    {register==='existing'&&client&&access.sales&&access.issuance&&(admin||client.ownerUid===user.uid)&&<div className="acos-focus-screen" hidden={!showRegistration}><ExternalRegistration key={client.id} user={user} admin={admin} members={members} customer={client} onClose={()=>setRegister(null)} onSaved={registered}/></div>}
    {showRegistration&&register==='existing'&&!client&&<div className="data-card ed-block"><FocusBack onClick={()=>setRegister(null)}>Volver a clientes</FocusBack><p className="ed-muted">Expediente no disponible.</p></div>}
  </div>}
  {!showRequest&&mode==='policies'&&access.issuance&&<div className="data-card ed-block"><div className="ed-head"><div><h3>Pólizas emitidas <small>({allIssued.length})</small></h3></div>{access.sales&&<button className="btn btn-dark" onClick={()=>changeMode('clients')}><Plus size={16}/> Registrar desde cliente</button>}<button className="btn btn-soft" onClick={()=>changeMode('issuance')}>Historial de registros</button></div>
   <div className="ed-carriers acos-carrier-report">{nicaraguanInsurers.map(i=>{
    const count=allIssued.filter(r=>r.insurerId===i.id).length;
    const share=allIssued.length ? count / allIssued.length : 0;
    return <button type="button" key={i.id} className="ed-carrier" aria-pressed={carrier===i.id} onClick={()=>setCarrier(carrier===i.id?null:i.id)}>
      <InsurerLogo insurer={i}/><strong>{i.displayName}</strong><small>{count} {count===1?'póliza':'pólizas'} · {Math.round(share*100)}%</small>
      <span className="acos-share-track" aria-hidden="true"><i style={{width:share*100+'%'}}/></span>
    </button>;
   })}</div>
   {allIssued.filter(r=>!carrier||r.insurerId===carrier).length===0?<p className="ed-muted">Sin pólizas emitidas.</p>:allIssued.filter(r=>!carrier||r.insurerId===carrier).map(r=><div className="ed-record" key={r.id}><FileText size={20}/><div><strong>{r.clientName} · {r.policyNumber}</strong><ValidityBadge record={r}/><small>{insurerById(r.insurerId)?.displayName} · {r.plate} · {r.startDate} — {r.endDate} · {price(r.premiumCents,r.currency)}</small></div><button className="btn btn-soft" onClick={()=>openRequest(r)}>Ver expediente</button>{r.pdf&&<AttachmentActions key={r.id+':'+r.pdf} record={r} name={r.pdf} label="Póliza PDF" downloadLabel="PDF" disabled={busy}/>}</div>)}</div>}
  {mode==='renewals'&&access.issuance&&<div className="acos-focus-screen" hidden={showRequest}><RenewalDesk records={records} search={search} openRequest={openRequest}/></div>}
  {!showRequest&&mode==='issuance'&&access.issuance&&<>
    <div className="data-card ed-block"><div className="ed-head"><div><h3>{access.operator?'Historial de pólizas y solicitudes':'Mis registros e historial'}</h3><p>{pending} en cola o revisión propia · {notifications.length} resultados sin leer</p></div><button className="btn btn-soft" onClick={()=>changeMode('clients')}><Plus size={15}/> Desde expediente</button></div>
      <div className="op-metrics">{(['DRAFT','SUBMITTED','IN_REVIEW','NEEDS_CORRECTION','ISSUED'] as const).map(s=><button key={s} type="button" aria-pressed={filter===s} onClick={()=>setFilter(s)}><strong>{records.requests.filter(r=>r.status===s).length}</strong><span>{statusLabels[s]}</span></button>)}</div><div className="ed-form op-filter"><label>Estado<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option><option value="inbox">Avisos y nuevas solicitudes</option><option value="pending">En proceso</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Aseguradora<select value={queueCarrier} onChange={e=>setQueueCarrier(e.target.value)}><option value="">Todas</option>{nicaraguanInsurers.map(i=><option value={i.id} key={i.id}>{i.displayName}</option>)}</select></label><div className="op-filter-count">{requests.length} solicitudes visibles</div></div>
      {requests.length===0?<p className="ed-muted">No hay solicitudes disponibles.</p>:requests.map(r=><div key={r.id} className="ed-record"><span className="ed-status">{unseen(r,user.uid)&&<Bell size={14}/>} {r.source==='EXTERNAL'?'Registrada externamente':statusLabels[r.status]}</span><div><strong>{r.clientName}</strong><small>{insurerById(r.insurerId)?.displayName} · {r.plate} · {r.id.slice(0,8)}</small></div><button className="btn btn-soft" onClick={()=>openRequest(r)}>Abrir</button></div>)}
    </div>
  </>}
    {showRequest&&req&&!showPolicyEdit&&!showRequestAction&&<div id="ed-request-detail" className="data-card ed-block op-request-detail"><div className="ed-head"><div><h3>{req.clientName} · {req.plate}</h3>{req.status==='ISSUED'&&<ValidityBadge record={req}/>}<p>{insurerById(req.insurerId)?.displayName} · {req.source==='EXTERNAL'?'Registrada externamente':statusLabels[req.status]} · Revisión {req.revision}</p></div><FocusBack disabled={busy} onClick={closeRequest}>{requestOrigin==='clients'&&clientId?'Volver al expediente':requestOrigin==='policies'?'Volver a pólizas':requestOrigin==='renewals'?'Volver a renovaciones':'Volver al historial'}</FocusBack></div>
      {admin&&<div className="ed-button-row">{req.status==='ISSUED'&&<button type="button" className="btn btn-soft" onClick={()=>setEdit(edit==='policy'?null:'policy')}>Editar póliza</button>}<ArchiveAction user={user} kind="enterpriseIssuance" id={req.id} label={req.policyNumber||req.plate}/></div>}

      {req.source!=='EXTERNAL'&&<div className="op-steps">{[{label:'Solicitud',done:true},{label:'Documentación',done:documentSlots.every(s=>!!req.files[s])},{label:'Revisión',done:['IN_REVIEW','ISSUED','NEEDS_CORRECTION','REJECTED'].includes(req.status)},{label:'Póliza PDF',done:req.status==='ISSUED'&&!!req.pdf}].map((step,i)=><div key={step.label} className={step.done?'op-step-done':''}><span>{step.done?'✓':i+1}</span><strong>{step.label}</strong></div>)}</div>}
      {req.reason&&<p className="live-error">Observación de emisión: {req.reason}</p>}
      <div className="ed-profile-grid">{[['Marca',req.vehicle?.make],['Modelo',req.vehicle?.model],['Año',req.vehicle?.year],['Color',req.vehicle?.color],['VIN / chasis',req.vehicle?.vin],['Uso',req.vehicle?.use]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v||'Sin registrar'}</strong></div>)}</div>
      <h4>3. Documentos del vehículo y titular · {documentSlots.filter(s=>req.files[s]).length}/3</h4><p className="ed-muted">JPG, PNG o WebP · Máx. 8 MB.</p>
      <div className="ed-docs">{documentSlots.map(slot=>{
       const state=photoStates[photoKey(req.id,slot)],loading=!!state&&!state.result;
       const saved=!!req.files[slot];
       return <div key={slot} className={'ed-doc '+(loading?'ed-doc-loading':state?.result==='error'?'ed-doc-error':saved?'ed-doc-saved':'')}>
        <strong>{slotLabels[slot]}</strong>
        <div className="ed-upload-status" role="status" aria-live="polite">
          {loading?<><LoaderCircle size={15} className="ed-spin"/><span>{state.phase==='preparing'?'Preparando fotografía…':state.phase==='saving'?'Guardando en expediente…':state.paused?'Carga en pausa…':'Subiendo fotografía…'}</span></>:state?.result==='error'?<span>La carga no se completó</span>:saved?<><CheckCircle2 size={16}/><span>Documento guardado</span></>:<span>Pendiente de adjuntar</span>}
        </div>
        {loading&&<><progress className="ed-upload-progress" max={100} value={state.phase==='preparing'?undefined:state.percent} aria-label={'Progreso de '+slotLabels[slot]}/><small>{state.phase==='uploading'?state.percent+'% · '+formatBytes(state.bytesTransferred||0)+' de '+formatBytes(state.totalBytes||0):state.phase==='saving'?'100% transferido · verificando registro':'Optimizando tamaño sin perder legibilidad innecesariamente'}</small></>}
        {state?.totalBytes&&state.originalBytes&&state.totalBytes<state.originalBytes?<small>Imagen optimizada: {formatBytes(state.originalBytes)} → {formatBytes(state.totalBytes)}</small>:null}
        {state?.result==='error'&&<><p className="ed-upload-error" role="alert">{state.message}</p>{state.file&&canAttach(req,slot)&&<button type="button" className="btn btn-soft" disabled={busy} onClick={()=>{if(state.file)void uploadPhoto(req,slot,state.file);}}>Reintentar carga</button>}</>}
        {req.files[slot]&&<AttachmentActions key={req.id+':'+req.files[slot]} record={req} name={req.files[slot]} label={slotLabels[slot]} disabled={busy}/>}
        {admin&&req.files[slot]&&<DeleteAttachmentAction user={user} record={req} slot={slot}/>}
        {canAttach(req,slot)&&<>
         <label className={'ed-file ed-file-control '+(busy?'ed-file-disabled':'')}><Camera size={17}/><span>Tomar fotografía</span><input aria-label={'Tomar fotografía de '+slotLabels[slot]} disabled={busy} type="file" accept="image/*" capture="environment" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void uploadPhoto(req,slot,f);}}/></label>
         <label className={'ed-file ed-file-control '+(busy?'ed-file-disabled':'')}><Upload size={16}/><span>{saved?'Cambiar imagen':'Elegir imagen'}</span><input aria-label={'Elegir imagen de '+slotLabels[slot]} disabled={busy} type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void uploadPhoto(req,slot,f);}}/></label>
        </>}
       </div>
      })}</div>
      {busy&&documentSlots.some(slot=>{const s=photoStates[photoKey(req.id,slot)];return s&&!s.result;})&&<p className="ed-muted" role="status">Espera a que termine la carga.</p>}
      {editable(req,user.uid)&&access.sales&&<SlideConfirm label="Enviar a emisión" disabled={busy||!documentSlots.every(s=>req.files[s])} onConfirm={()=>void action(()=>submitRequest(user,req),'Solicitud enviada a emisión.')}/>}
      {access.operator&&req.status==='SUBMITTED'&&<button className="btn btn-dark" disabled={busy} onClick={()=>void action(()=>claimRequest(user,req),'Solicitud asignada a tu revisión.')}>Tomar solicitud</button>}
      {access.operator&&req.status==='IN_REVIEW'&&req.operatorUid===user.uid&&<div className="ed-button-row"><button className="btn btn-dark" disabled={busy} onClick={()=>setRequestAction('issue')}>Registrar póliza emitida</button><button className="btn btn-soft" disabled={busy} onClick={()=>setRequestAction('return')}>Devolver o rechazar</button></div>}
      {req.status==='ISSUED'&&<div className="ed-record"><FileText size={23}/><div><strong>{req.policyNumber}</strong><small>{req.startDate} — {req.endDate} · {price(req.premiumCents,req.currency)}</small></div>{req.pdf?<><AttachmentActions key={req.id+':'+req.pdf} record={req} name={req.pdf} label="Póliza PDF" downloadLabel="Descargar PDF" disabled={busy}/>{admin&&<DeleteAttachmentAction user={user} record={req} slot="policy"/>}</>:<><small>PDF pendiente de adjuntar</small>{req.source==='EXTERNAL'&&(admin||access.sales&&req.agentUid===user.uid)&&<label className="ed-file ed-file-control"><Upload size={16}/> Adjuntar PDF<input type="file" accept="application/pdf" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void action(async()=>{try{await attachExternalDocument(user,req,'policy',f,setPolicyUpload);}finally{setPolicyUpload(null);}},'PDF guardado.');}}/></label>}{policyUpload&&<progress max={100} value={policyUpload.percent} aria-label="Carga de PDF"/>}</>}</div>}
      {unseen(req,user.uid)&&<button className="btn btn-soft" disabled={busy} onClick={()=>void action(()=>markSeen(user,req),'Aviso marcado como leído.')}>Marcar aviso como leído</button>}
    </div>}
    {showPolicyEdit&&req&&<div className="data-card ed-block"><h3>{req.clientName}</h3><AdminEditor key={req.id} user={user} record={req} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);setNotice('Póliza corregida.');}}/></div>}
    {showRequestAction&&req&&<div className="data-card ed-block"><div className="ed-head"><h3>{req.clientName} · {req.plate}</h3><FocusBack disabled={busy} onClick={()=>setRequestAction(null)}>Volver al expediente</FocusBack></div>{requestAction==='return'?<div className="ed-form"><label>Motivo de devolución o rechazo<textarea maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="btn btn-soft" disabled={busy||reason.trim().length<2} onClick={()=>void action(async()=>{await returnRequest(user,req,reason);setRequestAction(null);},'Devuelta al agente.')}>Solicitar corrección</button><button className="btn btn-soft" disabled={busy||reason.trim().length<2} onClick={()=>void action(async()=>{await returnRequest(user,req,reason,true);setRequestAction(null);},'Solicitud rechazada.')}>Rechazar</button></div>:<form className="ed-form ed-expanded" onSubmit={e=>{e.preventDefault();if(pdf)void action(async()=>{try{await issueRequest(user,req,{policyNumber:policy.policyNumber,startDate:policy.startDate,endDate:policy.endDate,premiumCents:Math.round(Number(policy.premium)*100),currency:policy.currency},pdf,setPolicyUpload);setRequestAction(null);}finally{setPolicyUpload(null);}},'Póliza registrada; el agente recibió el resultado.');}}>
      <h4 className="ed-span">4. Registro de póliza emitida por la aseguradora</h4><label>Número de póliza del proveedor<input required maxLength={100} value={policy.policyNumber} onChange={e=>setPolicy(v=>({...v,policyNumber:e.target.value}))}/></label><label>Inicio<input required type="date" value={policy.startDate} onChange={e=>setPolicy(v=>({...v,startDate:e.target.value}))}/></label><label>Vencimiento<input required type="date" min={policy.startDate} value={policy.endDate} onChange={e=>setPolicy(v=>({...v,endDate:e.target.value}))}/></label><label>Prima<input required type="number" min="0" step="0.01" value={policy.premium} onChange={e=>setPolicy(v=>({...v,premium:e.target.value}))}/></label><label>Moneda<select value={policy.currency} onChange={e=>setPolicy(v=>({...v,currency:e.target.value as 'USD'|'NIO'}))}><option>USD</option><option>NIO</option></select></label><label>PDF original de la aseguradora<input type="file" required={!pdf} accept="application/pdf" onChange={e=>setPdf(e.target.files?.[0]||null)}/>{pdf&&<small>{pdf.name}</small>}</label><button className="btn btn-dark" disabled={busy||!pdf}>{policyUpload?'Procesando PDF…':'Registrar póliza y devolver PDF'}</button>{policyUpload&&<div className="ed-span"><div className="ed-upload-status" role="status"><LoaderCircle className="ed-spin" size={16}/>{policyUpload.phase==='preparing'?'Preparando PDF…':policyUpload.phase==='saving'?'Verificando PDF y guardando póliza…':'Subiendo PDF · '+policyUpload.percent+'%'}</div><progress className="ed-upload-progress" max={100} value={policyUpload.phase==='preparing'?undefined:policyUpload.percent}/></div>}</form>}</div>}
    {showRequest&&!req&&<div className="data-card ed-block"><FocusBack onClick={closeRequest}>Volver</FocusBack><p className="ed-muted">Expediente no disponible.</p></div>}
  </>}
 </section>;
}
