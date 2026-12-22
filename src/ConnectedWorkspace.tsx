import {IndependentSessionLink,IndependentSessionNotice} from './IndependentSessionLink';
import {isIndependentSession,preserveIndependentSession} from './sessionMode';
import XarconCredit from './XarconCredit';
import AdminNavigation from './AdminNavigation';
import AdminTrash from './AdminTrash';
import {Trash2} from 'lucide-react';
import {policyValidity,localToday} from './operationMath';
import BrandLogo from './BrandLogo';
import AcosMail from './AcosMail';
import AcademyAdmin from './AcademyAdmin';
import {GraduationCap} from 'lucide-react';
import {Mail,MailCheck} from 'lucide-react';
import {MobileHeader,MobileHome,MobileNavigation,buildActivity,useMobileTableLabels,useMobileKeyboard,type MobileItem} from './MobileWorkspace';
import type {RequestRecord} from './enterpriseTrial';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, reload, sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User } from 'firebase/auth';
import { getDoc, onSnapshot } from 'firebase/firestore';
import {
  Activity, ArrowLeft, ArrowRight, Bell, CalendarClock, Camera, Check, CheckCircle2, ChevronRight,
  Clock3, CloudUpload, Database, FileText, Headphones, LayoutDashboard, LockKeyhole,
  LogOut, Menu, Plus, RefreshCw, Search, ShieldCheck, UserRound, Users, Wallet, X, type LucideIcon,
} from 'lucide-react';
import { auth, isVerifiedInitialAdminToken } from './firebase';
import {
  addLead, advanceLead, approveRequest, createTicket, memberFor, pendingRequests,
  memberRef, registerPolicy, requestAccess, requestRef, resolveTicket, subscribeRecords,
  uploadDocument, type AccessRequest, type EnterpriseRole, type LiveCollection, type LiveRecord
} from './backend';
import { money, navigationByRole, roles, type Section } from './data';
import InsuranceCatalogBrowser, { ProductOptions } from './InsuranceCatalogBrowser';

import { nicaraguanInsurers, insurerFromText } from './insurers';
import {CarrierProductOptions} from './CarrierProductOptions';

import EnterpriseDesk from './EnterpriseDesk';
import {FocusBack,WorkspaceFocusContext} from './WorkspaceFocus';
import EnterpriseDocumentCenter from './EnterpriseDocumentCenter';
import CommissionCutDesk from './CommissionCutDesk';
import SmartCommissionDesk,{SmartStatements} from './SmartCommissionDesk';
import {demoPolicies,demoMembers} from './commissionDemo';
import TrialFinance from './TrialFinance';
import {OperationOverview,ServiceDesk} from './OperationModules';
import {permissions,useEnterpriseRecords,unseen} from './enterpriseTrial';
import { StaffApplicationForm, StaffApprovalCenter, StaffMembersCenter } from './StaffExperience';
import type { StaffMember } from './staff';
import { AccessFlowGuide, RegistrationPreview, RoleViewPreview } from './AccessRoutes';

const sections: Record<Section, { label: string; icon: LucideIcon }> = {
  resumen: { label: 'Vista general', icon: LayoutDashboard },
  prospectos: { label: 'Oportunidades', icon: Activity },
  polizas: { label: 'Pólizas y expedientes', icon: ShieldCheck },
  clientes: { label: 'Clientes', icon: Users },
  solicitudes: { label: 'Solicitudes', icon: Headphones },
  finanzas: { label: 'Comisiones', icon: Wallet },
  equipo: { label: 'Equipo y permisos', icon: UserRound },
  documentos: { label: 'Documentos', icon: FileText },
  configuracion: { label: 'Configuración', icon: Database }
};
const companyRoles: EnterpriseRole[] = ['direccion','ventas','operaciones','servicio','finanzas','supervision','cliente'];
const loadingText = 'Cargando entorno seguro…';
const adminHost = window.location.hostname === 'admin.acosseguros.com';
const portalHost = window.location.hostname === 'portal.acosseguros.com';
const cleanHost = adminHost || portalHost;
const departments: EnterpriseRole[] = ['ventas','operaciones','finanzas','servicio','supervision'];
const readRoute = () => {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  let path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const fromHash = window.location.hash.startsWith('#/');
  if (fromHash) path = hash;
  const original = path;
  if (/^(demo|dashboard|workspace)(\/|$)/.test(path)) path = 'acceso';
  if (path === 'admin' || path.startsWith('admin/')) path = 'direccion';
  if (fromHash && cleanHost) {
    window.history.replaceState(window.history.state, '', '/' + path + window.location.search);
  } else if (fromHash && path !== original) {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + '#/' + path);
  }
  return path || (adminHost ? 'direccion' : 'acceso');
};

const readable = (value: unknown): string =>
  typeof value === 'number' ? new Intl.NumberFormat('es-NI').format(value)
  : typeof value === 'string' ? value : '—';
function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('auth/invalid-credential')) return 'Correo o contraseña incorrectos.';
  if (message.includes('auth/email-already-in-use')) return 'Ese correo ya tiene una cuenta.';
  if (message.includes('auth/weak-password')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (message.includes('auth/operation-not-allowed')) return 'Activa el método Correo/Contraseña en Firebase Authentication.';
  if (message.includes('auth/unauthorized-domain')) return 'Este dominio debe autorizarse en Firebase Authentication.';
  if (message.includes('permission-denied') || message.includes('storage/unauthorized')) return 'Acceso rechazado: verifica que publicaste las reglas y que tu perfil esté autorizado.';
  if (message.includes('storage/retry-limit-exceeded')) return 'La carga no pudo completarse. Revisa Storage y la conexión.';
  return message;
}
function AuthBox({ user, stage, onRetry, onRequest, onBack, registrationMode, adminRouteBlocked }:{
 user: User | null;
 stage: 'signed-out'|'verify'|'request'|'pending'|'rejected';
 onRetry:()=>Promise<void>;
 onRequest:(name:string,role:EnterpriseRole)=>Promise<void>;
 onBack:()=>void;
 registrationMode:boolean;
 adminRouteBlocked:boolean;
}) {
 const [register,setRegister]=useState(registrationMode);
 useEffect(()=>{setRegister(registrationMode);},[registrationMode]);
 const googleLogin=()=>action(async()=>{const provider=new GoogleAuthProvider();if(isIndependentSession(window.location.search))provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);});
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [name,setName]=useState('');
 const [area,setArea]=useState<EnterpriseRole>('ventas');
 async function action(work:()=>Promise<unknown>) {
   setBusy(true);setError('');
   try { await work(); } catch(e) { setError(friendlyError(e)); }
   finally { setBusy(false); }
 }
 async function authSubmit(e:FormEvent) {
   e.preventDefault();
   await action(async()=>{
     if(register) {
       const created=await createUserWithEmailAndPassword(auth,email.trim(),password);
       if(name.trim()) await updateProfile(created.user,{displayName:name.trim().slice(0,90)});
       await sendEmailVerification(created.user);
     } else {
       await signInWithEmailAndPassword(auth,email.trim(),password);
     }
   });
 }
 return <div className="live-auth-screen">
  <nav className="acos-auth-escape-bar" aria-label="Navegación de acceso">
    <button type="button" onClick={onBack}><ArrowLeft size={16}/> Sitio público</button>
    <button type="button" onClick={()=>{window.location.hash='#/accesos';}}><ShieldCheck size={16}/> Guía de accesos</button>
    {user&&<button type="button" className="acos-auth-switch" onClick={()=>void action(async()=>{await signOut(auth);})}><LogOut size={16}/> Cambiar cuenta</button>}
  </nav>
  <div className="live-auth-decoration"><div className="live-auth-orbit"/><ShieldCheck size={72} strokeWidth={1}/></div><div className="live-auth-card">
  <button className="live-back" onClick={onBack}><ArrowLeft size={16}/> Volver a la web</button>
  <div className="live-auth-brand acos-auth-logo"><BrandLogo variant="primary" /><span>ÁREA EMPRESARIAL SEGURA</span></div><IndependentSessionNotice/>
  {adminRouteBlocked&&<div className="acos-admin-guard" role="status">
    <LockKeyhole size={19}/>
    <div><strong>{user?'Esta cuenta no tiene acceso a Dirección.':'Acceso exclusivo de Dirección'}</strong>
    <p>{user?'Estás usando '+(user.email||'una cuenta sin permisos')+'. Para entrar a la bandeja de aprobaciones, elegí «Cambiar cuenta» e iniciá sesión con el administrador autorizado.':'Ingresá con una cuenta administrativa autorizada para consultar y aprobar solicitudes.'}</p></div>
  </div>}
  {adminRouteBlocked && user && stage!=='verify' ? <div className="acos-admin-restricted">
    <LockKeyhole size={33}/>
    <h2>Tu sesión no está autorizada para Dirección.</h2>
    <p>Este apartado es exclusivo de las cuentas administrativas. No es necesario llenar un formulario de colaborador para entrar aquí.</p>
    <button className="btn btn-dark full" disabled={busy} type="button" onClick={()=>void action(async()=>{await signOut(auth);})}><LogOut size={16}/> Cambiar a cuenta administradora</button>
    <button className="btn btn-soft full" type="button" onClick={onBack}><ArrowLeft size={16}/> Volver al sitio público</button>
  </div> : <>
  {stage==='signed-out'&&<><div className="live-auth-title"><span>ACCESO EMPRESARIAL</span><h1>{register?'Solicita tu cuenta.':'Bienvenido de nuevo.'}</h1><p>{register?'Crea una cuenta y solicita autorización. Ninguna cuenta obtiene permisos automáticamente.':'Ingresa con tu correo empresarial y credenciales autorizadas.'}</p></div><form className="live-form" onSubmit={authSubmit}>
   {register&&<label>Nombre y apellido<input required autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Nombre completo"/></label>}
   <label>Correo electrónico<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nombre@empresa.com"/></label>
   <label>Contraseña<input type="password" minLength={6} autoComplete={register?'new-password':'current-password'} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo 6 caracteres"/></label>
   {error&&<p className="live-error">{error}</p>}
   <button disabled={busy} className="btn btn-dark full" type="submit">{busy?'Procesando…':register?'Crear cuenta':'Iniciar sesión'} <ArrowRight size={16}/></button>
  </form><a className="access-guide-entry" href="#/accesos"><ShieldCheck size={15}/> Ver acceso de empleados, dirección y colaboradores <ArrowRight size={15}/></a><div className="live-google-divider">o accede con tu cuenta Google</div><button disabled={busy} className="live-google-btn" onClick={googleLogin}><span className="google-g">G</span> Continuar con Google <ArrowRight size={16}/></button><button className="live-switch" onClick={()=>{setRegister(!register);setError('');}}>{register?'¿Ya tienes una cuenta? Inicia sesión':'¿Aún no tienes acceso? Solicitar cuenta'}</button></>}
  {stage==='verify'&&<div className="live-auth-title"><span>VERIFICACIÓN OBLIGATORIA</span><h1>Revisa tu correo.</h1><p>Te enviamos un enlace de verificación a <strong>{user?.email}</strong>. Confírmalo y después actualiza tu acceso.</p><button disabled={busy} className="btn btn-dark full" onClick={()=>action(onRetry)}>Ya verifiqué mi correo <RefreshCw size={16}/></button><button className="live-switch" onClick={()=>action(async()=>{if(user)await sendEmailVerification(user);})}>Reenviar correo de verificación</button>{error&&<p className="live-error">{error}</p>}</div>}
  {stage==='request'&&<StaffApplicationForm user={user} onSubmitted={onRetry}/>}
  {stage==='rejected'&&<div className="live-auth-title"><span>SOLICITUD RECHAZADA</span><h1>No se habilitó tu acceso.</h1><p>Comunícate con dirección para revisar el resultado de tu solicitud. No adjuntes nuevamente documentos hasta que se autorice otra evaluación.</p></div>}
  {stage==='pending'&&<div className="live-auth-title"><span>ACCESO POR APROBAR</span><h1>Tu solicitud está en revisión.</h1><p>La dirección de la empresa debe autorizar tu perfil. Podrás entrar cuando se apruebe tu cuenta.</p><button disabled={busy} className="btn btn-dark full" onClick={()=>action(onRetry)}>Comprobar acceso <RefreshCw size={16}/></button>{error&&<p className="live-error">{error}</p>}</div>}
  </>}
  {user&&<button className="live-switch" onClick={()=>void signOut(auth)}>Cerrar sesión · {user.email}</button>}
  <div className="acos-independent-auth-links"><IndependentSessionLink destination={adminHost?'admin':'portal'} label="Abrir sesión independiente"/><small>Para utilizar otra cuenta sin cerrar tu sesión habitual, abre este enlace en una pestaña nueva.</small></div><div className="live-auth-foot"><LockKeyhole size={14}/> Tus permisos se validan en Firebase, no en la interfaz.</div>
 </div><p className="live-auth-copyright">ACOS · PLATAFORMA EMPRESARIAL · <XarconCredit/> 2026</p></div>;
}
type EntryModal = 'lead' | 'ticket' | 'policy' | 'file' | null;
const recordNames:LiveCollection[]=['leads','policies','tickets','commissions','documents','members'];
function accessibleCollections(role:EnterpriseRole,admin:boolean):LiveCollection[] {
  if(admin)return recordNames;
  switch(role) {
   case 'direccion':return recordNames.filter(n=>n!=='members');
   case 'ventas':return ['leads','policies','documents','commissions'];
   case 'operaciones':return ['policies','tickets','documents'];
   case 'servicio':return ['policies','tickets','documents'];
   case 'finanzas':return ['policies','commissions','documents'];
   case 'supervision':return ['leads','tickets','documents','members'];
   case 'cliente':return ['policies','tickets','documents'];
  }
}
export function LivePanel({user,role,admin,grantedRoles,grantedSections,onPublic,route}:{
 user:User;role:EnterpriseRole;admin:boolean;grantedRoles:EnterpriseRole[];grantedSections:Section[]|null;onPublic:()=>void;route:string;
}) {
 const [section,setSection]=useState<Section|'roles-preview'|'registro-preview'|'sin-acceso'|'mail'|'mail-supervision'|'academy-admin'|'papelera'>('resumen');
 const [mobile,setMobile]=useState(false);
 const [commissionDemo,setCommissionDemo]=useState(false);
 useEffect(()=>{if(section!=='finanzas')setCommissionDemo(false);},[section]);
 const [sheet,setSheet]=useState<'more'|'activity'|null>(null);
 const [focusedTitle,setFocusedTitle]=useState<string|null>(null);
 const [catalogOpen,setCatalogOpen]=useState(false);
 const [navigationKey,setNavigationKey]=useState(0);
 const [focusRequest,setFocusRequest]=useState<{id:string}|null>(null);
 const shellRef=useRef<HTMLDivElement>(null);
 useMobileTableLabels(shellRef);
 useMobileKeyboard(shellRef);
 const [search,setSearch]=useState('');
 const [rows,setRows]=useState<Partial<Record<LiveCollection,LiveRecord[]>>>({});
 const [pending,setPending]=useState<AccessRequest[]>([]);
 const [modal,setModal]=useState<EntryModal>(null);
 const [submitting,setSubmitting]=useState(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const [roleSelections,setRoleSelections]=useState<Record<string,EnterpriseRole>>({});
 const fileInput=useRef<HTMLInputElement>(null);
 const [form,setForm]=useState({name:'',product:'',amount:'',channel:'Web',type:'Consulta',detail:'',insurer:''});
 const canMail=admin||role!=='cliente';
 const activeTabs=admin?navigationByRole.direccion:(grantedSections!==null?grantedSections:navigationByRole[role]);
 const enterpriseAccess=permissions(admin,grantedRoles.length?grantedRoles:[role],activeTabs);
 const enterprise=useEnterpriseRecords(user.uid,enterpriseAccess.canView,enterpriseAccess.wide,admin);
 const enterpriseMode=route==='modulo/clientes/emision'?'issuance':route==='modulo/polizas/renovaciones'?'renewals':route==='modulo/polizas'?'policies':'clients';
 const enterpriseCount=enterprise.requests.filter(r=>unseen(r,user.uid)||(enterpriseAccess.operator&&r.status==='SUBMITTED')).length;
 const collections=useMemo(()=>{
   const viewFor:Partial<Record<LiveCollection,Section>>={
     leads:'prospectos',policies:'polizas',tickets:'solicitudes',
     commissions:'finanzas',documents:'documentos',members:'equipo'
   };
   const rolesForMember=grantedRoles.length?grantedRoles:[role];
   return [...new Set(rolesForMember.flatMap(r=>accessibleCollections(r,admin)))].filter(name=>{
     const view=viewFor[name];
     return !view || admin || activeTabs.includes(view);
   });
 },[role,admin,grantedRoles,activeTabs]);
 useEffect(()=>{
   setRows({});
   const cleanups=collections.map(name=>subscribeRecords(name, data=>{
     setRows(prev=>({...prev,[name]:data}));
   },e=>setError('No pudimos consultar '+name+': '+friendlyError(e)),role==='cliente'&&['policies','tickets','documents'].includes(name)
      ? { field: 'clientUid' as const, uid: user.uid }
      : name==='leads'&&!admin&&!grantedRoles.some(r=>r==='direccion'||r==='supervision')
      ? { field: 'assignedToUid' as const, uid: user.uid }
      : name==='policies'&&!admin&&!([role,...grantedRoles].some(r=>['direccion','operaciones','servicio','finanzas','supervision'].includes(r)))
      ? { field: 'assignedToUid' as const, uid: user.uid }
      : name==='commissions'&&!admin&&!([role,...grantedRoles].some(r=>['direccion','finanzas'].includes(r)))
      ? { field:'agentUid' as const, uid:user.uid }
      : name==='documents'&&!admin
      ? { field: 'uploaderUid' as const, uid: user.uid }
      : undefined));
   return ()=>cleanups.forEach(fn=>fn());
 },[collections,role,user.uid,admin,grantedRoles]);
 const refreshRequests=useCallback(async()=>{if(!admin)return;try{setPending(await pendingRequests());}catch(e){setError(friendlyError(e));}},[admin]);
 useEffect(()=>{if(admin)void refreshRequests();},[admin,refreshRequests]);
 const leads=rows.leads||[];
 const policies=rows.policies||[];
 const tickets=rows.tickets||[];
 const commissions=rows.commissions||[];
 const documents=rows.documents||[];
 const members=rows.members||[];
 const matches=(row:LiveRecord)=>JSON.stringify(row).toLowerCase().includes(search.toLowerCase());
 const filtered=(items:LiveRecord[])=>items.filter(matches);
 const name=roles.find(r=>r.id===role)?.label||role;
 const displaySection=section==='papelera'?'Papelera':section==='academy-admin'?'ACOS Academy':section==='mail'?'ACOS Mail':section==='mail-supervision'?'Supervisión de correo':section==='polizas'&&enterpriseMode==='renewals'?'Vigencias y renovaciones':section==='clientes'&&enterpriseMode==='issuance'?'Historial de pólizas':section==='roles-preview'?'Vista de colaboradores':section==='registro-preview'?'Registro de empleados':section==='sin-acceso'?'Acceso restringido':section==='equipo'&&route==='direccion/solicitudes'?'Solicitudes de incorporación':sections[section].label;
 const modalTitle=modal==='lead'?'Nueva oportunidad':modal==='ticket'?'Nueva solicitud':modal==='policy'?'Expediente preliminar':'Adjuntar documento';
 const displayTitle=catalogOpen?'Catálogo de seguros':modal?modalTitle:focusedTitle||displaySection;
 const focused=!!focusedTitle||catalogOpen||!!modal;
 useEffect(()=>{window.scrollTo(0,0);shellRef.current?.querySelector('.app-main')?.scrollTo(0,0);},[displayTitle,route]);
 const hasStaffRole=(allowed:EnterpriseRole[])=>admin||grantedRoles.some(r=>allowed.includes(r));
 const canSales=activeTabs.includes('prospectos')&&hasStaffRole(['direccion','ventas','supervision']);
 const canOperate=activeTabs.includes('polizas')&&hasStaffRole(['direccion','operaciones']);
 const canService=activeTabs.includes('solicitudes')&&hasStaffRole(['direccion','servicio','operaciones']);
 const canUpload=admin||activeTabs.includes('documentos');
 const canManage=admin;
 const go=(tab:Section)=>{
   if(!admin&&!activeTabs.includes(tab))return;
   setSection(tab);setMobile(false);setSheet(null);setSearch('');setError('');setCatalogOpen(false);setNavigationKey(n=>n+1);setModal(null);
   window.scrollTo(0,0);
   window.location.hash='#/modulo/'+tab;
 };
 const special=(destination:string)=>{
   setMobile(false);setSheet(null);setError('');setNotice('');setSearch('');setCatalogOpen(false);setNavigationKey(n=>n+1);setModal(null);
   window.location.hash='#/'+destination;
   window.scrollTo(0,0);
 };
 useEffect(()=>{
   if(route==='modulo/correo'){setSection(canMail?'mail':'sin-acceso');return;}
   if(route==='direccion/papelera'){setSection(admin?'papelera':'sin-acceso');return;}
   if(route==='direccion/academy'){setSection(admin?'academy-admin':'sin-acceso');return;}
   if(route==='direccion/correo'){setSection(admin?'mail-supervision':'sin-acceso');return;}
   if(admin && route==='direccion/solicitudes'){setSection('equipo');return;}
   // Both founders must land on the actual dashboard through #/mi-panel.
   // The role simulation is *only* at #/direccion/vistas.
   if(admin && route==='direccion/vistas'){setSection('roles-preview');return;}
   if(route==='mi-panel'){setSection(activeTabs.includes('resumen')?'resumen':activeTabs[0]||'resumen');return;}
   if(!admin && route.startsWith('direccion/')){setSection('sin-acceso');return;}
   if(admin && route==='registro'){setSection('registro-preview');return;}
   // The retired laboratory URL falls back to the authorized operational home.
   if(route==='laboratorio'){setSection(activeTabs.includes('resumen')?'resumen':activeTabs[0]||'resumen');return;}
   if(route==='modulo/polizas/renovaciones'){setSection(activeTabs.includes('polizas')&&enterpriseAccess.canView?'polizas':activeTabs[0]||'resumen');return;}
   if(route==='modulo/clientes/nuevo'||route==='modulo/clientes/emision'){setSection(activeTabs.includes('clientes')?'clientes':activeTabs[0]||'resumen');return;}
   if(route.startsWith('modulo/')){
     const tab=route.slice('modulo/'.length) as Section;
     setSection(activeTabs.includes(tab)?tab:activeTabs[0]||'resumen');return;
   }
   setSection(activeTabs.includes('resumen')?'resumen':activeTabs[0]||'resumen');
 },[route,admin,activeTabs,enterpriseAccess.canView,canMail]);
 function clearForm(){setForm({name:'',product:'',amount:'',channel:'Web',type:'Consulta',detail:'',insurer:''});setModal(null);}
 async function submit(e:FormEvent) {
   e.preventDefault();setSubmitting(true);setError('');
   try {
     if(modal==='lead')await addLead({name:form.name,product:form.product,value:Number(form.amount),channel:form.channel},user);
     if(modal==='ticket')await createTicket({subject:form.name,detail:form.detail,type:form.type},user,role);
     if(modal==='policy')await registerPolicy({clientName:form.name,insurer:form.insurer,product:form.product,premium:Number(form.amount)},user);
     setNotice('Registro guardado.');
     clearForm();
   }catch(e){setError(friendlyError(e));}finally{setSubmitting(false);}
 }
 async function pickFile(files:FileList|null) {
   if(!files?.length)return;
   setSubmitting(true);setError('');
   try {await uploadDocument(files[0],user,role);setNotice('Documento guardado.');setModal(null);}
   catch(e){setError(friendlyError(e));}finally{setSubmitting(false);}
 }
 async function approve(item:AccessRequest) {
   setSubmitting(true);setError('');
   try{await approveRequest(item,roleSelections[item.id]||'ventas');setNotice('Perfil autorizado. El usuario debe actualizar su sesión.');await refreshRequests();}
   catch(e){setError(friendlyError(e));}finally{setSubmitting(false);}
 }
 const openFromActivity=(r:RequestRecord)=>{setFocusRequest({id:r.id});special('modulo/clientes/emision');};
 const activityRows=buildActivity({records:enterprise,uid:user.uid,canIssue:enterpriseAccess.issuance,operator:enterpriseAccess.operator,tickets:activeTabs.includes('solicitudes')?tickets:[],leads:activeTabs.includes('prospectos')?leads:[],go,openRequest:openFromActivity});
 const attention=activityRows.filter(r=>r.attention).length;
 const mobileCount=(tab:Section)=>tab==='clientes'?enterprise.clients.length:tab==='solicitudes'?tickets.filter(t=>t.status!=='Resuelto').length:tab==='polizas'?(enterpriseAccess.canView?enterprise.requests.filter(r=>r.status==='ISSUED').length:policies.length):0;
 const menuItems:MobileItem[]=activeTabs.map(tab=>({key:tab,label:sections[tab].label,icon:sections[tab].icon,onClick:()=>go(tab),count:tab==='prospectos'?leads.length:tab==='documentos'?documents.length:mobileCount(tab),active:section===tab&&!(tab==='clientes'&&enterpriseMode==='issuance')&&!(tab==='polizas'&&enterpriseMode==='renewals')&&!(tab==='equipo'&&route==='direccion/solicitudes')}));
 if(enterpriseAccess.issuance){menuItems.push({key:'emision',label:'Historial de pólizas',icon:Bell,onClick:()=>special('modulo/clientes/emision'),count:enterpriseCount,active:section==='clientes'&&enterpriseMode==='issuance'},{key:'renovaciones',label:'Vigencias y renovaciones',icon:CalendarClock,onClick:()=>special('modulo/polizas/renovaciones'),active:section==='polizas'&&enterpriseMode==='renewals'});}
 if(admin)menuItems.push({key:'aprobaciones',label:'Solicitudes de personal',icon:UserRound,onClick:()=>special('direccion/solicitudes'),active:route==='direccion/solicitudes'},{key:'vistas',label:'Vista de colaboradores',icon:LayoutDashboard,onClick:()=>special('direccion/vistas'),active:section==='roles-preview'},{key:'registro',label:'Ver proceso de registro',icon:ShieldCheck,onClick:()=>special('registro'),active:section==='registro-preview'});
 if(canMail)menuItems.push({key:'correo',label:'ACOS Mail',icon:Mail,onClick:()=>special('modulo/correo'),active:section==='mail'});
 if(admin)menuItems.push({key:'correo-supervision',label:'Supervisión de correo',icon:MailCheck,onClick:()=>special('direccion/correo'),active:section==='mail-supervision'});
 if(admin)menuItems.push({key:'papelera',label:'Papelera',icon:Trash2,onClick:()=>special('direccion/papelera'),active:section==='papelera'});
 if(admin)menuItems.push({key:'academy',label:'ACOS Academy',icon:GraduationCap,onClick:()=>special('direccion/academy'),active:section==='academy-admin'});
 menuItems.push({key:'guia',label:'Guía de accesos',icon:LockKeyhole,onClick:()=>special('accesos')});
 const preferred:Section[]=role==='finanzas'?['resumen','finanzas','polizas']:role==='servicio'?['resumen','clientes','solicitudes']:role==='cliente'?['resumen','polizas','solicitudes']:['resumen','clientes','polizas'];
 const navTabs=[...new Set([...preferred,...activeTabs])].filter(tab=>activeTabs.includes(tab)).slice(0,3);
 const shortLabels:Partial<Record<Section,string>>={resumen:'Inicio',clientes:'Clientes',polizas:'Pólizas',finanzas:'Comisiones',solicitudes:'Solicitudes',prospectos:'Ventas',documentos:'Archivos',equipo:'Equipo',configuracion:'Ajustes'};
 const bottomItems:MobileItem[]=navTabs.map(tab=>({...menuItems.find(item=>item.key===tab)!,label:shortLabels[tab]||sections[tab].label}));
 const quickItems:MobileItem[]=[];
 if(canMail)quickItems.push({key:'correo',label:'ACOS Mail',icon:Mail,onClick:()=>special('modulo/correo')});
 if(enterpriseAccess.sales)quickItems.push({key:'new-client',label:'Registrar cliente y póliza',icon:Plus,onClick:()=>special('modulo/clientes/nuevo')});
 if(enterpriseAccess.issuance)quickItems.push({key:'emision',label:'Historial de pólizas',icon:FileText,onClick:()=>special('modulo/clientes/emision')});
 if(canSales)quickItems.push({key:'new-lead',label:'Nueva oportunidad',icon:Plus,onClick:()=>{go('prospectos');setModal('lead');}});
 if(activeTabs.includes('solicitudes'))quickItems.push({key:'new-ticket',label:'Nueva solicitud',icon:Headphones,onClick:()=>{go('solicitudes');setModal('ticket');}});
 const quickOrder=role==='finanzas'?['finanzas','polizas','documentos']:['clientes','polizas','finanzas','documentos','solicitudes','renovaciones','equipo'];
 quickOrder.forEach(key=>{const item=menuItems.find(m=>m.key===key);if(item&&!quickItems.some(q=>q.key===item.key))quickItems.push({...item,label:key==='polizas'?'Pólizas':item.label});});
 const metrics:{label:string;value:number|string;onClick:()=>void}[]=[];
 const trialReady=enterprise.enabled&&!enterprise.loading&&!enterprise.error;
 if(enterpriseAccess.canView)metrics.push({label:'Clientes',value:trialReady?enterprise.clients.length:'—',onClick:()=>go('clientes')});
 if(activeTabs.includes('polizas'))metrics.push({label:'Pólizas',value:enterpriseAccess.canView?(trialReady?enterprise.requests.filter(r=>r.status==='ISSUED').length:'—'):(rows.policies?policies.length:'—'),onClick:()=>go('polizas')});
 if(enterpriseAccess.issuance)metrics.push({label:'Por vencer',value:trialReady?enterprise.requests.filter(r=>r.status==='ISSUED'&&policyValidity(r.startDate,r.endDate,localToday())==='due').length:'—',onClick:()=>special('modulo/polizas/renovaciones')});
 else if(activeTabs.includes('finanzas'))metrics.push({label:'Comisiones',value:rows.commissions?commissions.length:'—',onClick:()=>go('finanzas')});
 else if(activeTabs.includes('solicitudes'))metrics.push({label:'Pendientes',value:rows.tickets?tickets.filter(t=>t.status!=='Resuelto').length:'—',onClick:()=>go('solicitudes')});
 if(!metrics.length&&activeTabs.includes('prospectos'))metrics.push({label:'Oportunidades',value:rows.leads?leads.length:'—',onClick:()=>go('prospectos')});
 const firstName=(user.displayName||user.email?.split('@')[0]||'bienvenido').trim().split(/\s+/)[0];
 return <WorkspaceFocusContext.Provider value={setFocusedTitle}><div className="app-shell live-shell" ref={shellRef}>
  {mobile&&<button className="sidebar-scrim" onClick={()=>setMobile(false)} aria-label="Cerrar menú"/>}
  <aside className={'sidebar '+(mobile?'sidebar-open':'')}>
   <div className="sidebar-top"><div className="acos-sidebar-brand"><BrandLogo variant="negative" /></div><button className="mobile-close" onClick={()=>setMobile(false)} aria-label="Cerrar menú"><X size={19}/></button></div>
   <div className="sidebar-group-label">MÓDULOS</div>
   <nav className="sidebar-nav" aria-label="Áreas del sistema">{admin?<AdminNavigation items={menuItems}/>:<>{activeTabs.flatMap(tab=>{const Icon=sections[tab].icon;const count=tab==='prospectos'?leads.length:tab==='polizas'?(enterpriseAccess.canView?enterprise.requests.filter(r=>r.status==='ISSUED').length:policies.length):tab==='solicitudes'?tickets.filter(t=>t.status!=='Resuelto').length:tab==='documentos'?documents.length:tab==='clientes'?enterprise.clients.length:0;const item=<button key={tab} className={'sidebar-item '+(section===tab&&!(tab==='clientes'&&enterpriseMode==='issuance')?'active':'')} onClick={()=>go(tab)}><Icon size={18}/><span>{sections[tab].label}</span>{count>0&&<i>{count}</i>}</button>;return tab==='clientes'&&enterpriseAccess.canView&&enterpriseAccess.issuance?[item,<button key="emision" className={'sidebar-item '+(section==='clientes'&&enterpriseMode==='issuance'?'active':'')} onClick={()=>special('modulo/clientes/emision')}><Bell size={18}/><span>Historial de pólizas</span>{enterpriseCount>0&&<i>{enterpriseCount}</i>}</button>]:[item];})}{canMail&&<button className={'sidebar-item '+(section==='mail'?'active':'')} onClick={()=>special('modulo/correo')}><Mail size={18}/><span>ACOS Mail</span></button>}</>}</nav>
   <div className="sidebar-spacer"/>
   <div className="live-sidebar-links"><IndependentSessionLink/>{!admin&&<button onClick={()=>special('accesos')}><ShieldCheck size={16}/> Guía de accesos</button>}<button onClick={onPublic}><ArrowLeft size={16}/> Sitio público</button><button onClick={()=>void signOut(auth)}><LogOut size={16}/> Cerrar sesión</button></div>
   <div className="sidebar-bottom"><strong className="live-brand-sign">X</strong><div><strong>ACOS · POWERED BY <XarconCredit/></strong><small>Gestión profesional de seguros</small></div></div>
  </aside>
  <div className="app-main">
   <MobileHeader title={displayTitle} home={section==='resumen'} initials={(user.displayName||user.email||'AC').slice(0,2).toUpperCase()} attention={attention} onActivity={()=>setSheet('activity')} onMore={()=>setSheet('more')}/>
   <header className="app-topbar"><div className="breadcrumbs"><button className="mobile-menu" onClick={()=>setMobile(true)} aria-label="Abrir menú"><Menu size={23}/></button><span>Empresa</span><ChevronRight size={14}/><strong>{displayTitle}</strong></div><div className="topbar-right"><span className="demo-top-note"><span/> {isIndependentSession(window.location.search)?'SESIÓN INDEPENDIENTE':'SESIÓN VERIFICADA'}</span><button className="live-top-docs" title="Ir al centro documental" onClick={()=>go('documentos')}><FileText size={16}/><span>Documentos</span></button><button className="live-top-signout" title="Cerrar sesión" onClick={()=>void signOut(auth)}><LogOut size={15}/></button><span className="topbar-avatar">{(user.displayName||user.email||'US').slice(0,2).toUpperCase()}</span></div></header>
   <main className="workspace live-workspace">

    <div className={"live-title-row "+(section==="resumen"?"acos-home-title":"")}><div><h1>{displayTitle}</h1></div><div className="live-actions" hidden={focused}>{section==='prospectos'&&canSales&&<button className="btn btn-dark" onClick={()=>setModal('lead')}><Plus size={16}/> Nueva oportunidad</button>}{section==='solicitudes'&&<button className="btn btn-dark" onClick={()=>setModal('ticket')}><Plus size={16}/> Nueva solicitud</button>}{section==='documentos'&&canUpload&&<button className="btn btn-dark" onClick={()=>setModal('file')}><CloudUpload size={16}/> Subir archivo</button>}</div></div>
    {error&&<div className="live-error-banner"><LockKeyhole size={16}/><span>{error}</span><button onClick={()=>setError('')} aria-label="Cerrar error"><X size={16}/></button></div>}
    {notice&&<div className="live-success-banner"><CheckCircle2 size={17}/><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Cerrar aviso"><X size={16}/></button></div>}
    {catalogOpen&&<div className="data-card ed-block"><FocusBack onClick={()=>setCatalogOpen(false)}>Volver a {displaySection.toLocaleLowerCase()}</FocusBack><InsuranceCatalogBrowser internal/></div>}
    <div className="live-body acos-focus-screen" hidden={catalogOpen||!!modal}>
     {section==='papelera'&&admin&&<AdminTrash user={user} records={enterprise}/>}
     {section==='roles-preview'&&admin&&<RoleViewPreview/>}
     {section==='registro-preview'&&admin&&<RegistrationPreview/>}
     {section==='sin-acceso'&&!admin&&<div className="data-card live-narrow"><div className="live-empty"><LockKeyhole size={32}/><strong>Acceso reservado a Dirección</strong><p>Esta cuenta no tiene permisos administrativos. Tu panel muestra únicamente las vistas aprobadas para tu usuario.</p><button className="btn btn-dark" onClick={()=>special('mi-panel')}>Abrir mi panel <ArrowRight size={16}/></button></div></div>}
     {section==='resumen'&&<><MobileHome name={firstName} role={name} items={quickItems} metrics={metrics} rows={activityRows} loading={enterpriseAccess.canView&&enterprise.loading} onActivity={()=>setSheet('activity')}/><div className="acos-desktop-home" style={{display:'contents'}}>
      <div className="metric-grid live-metric-grid">
       {[
         {label:role==='cliente'?'Mis pólizas':'Oportunidades',count:role==='cliente'?policies.length:leads.length,sub:role==='cliente'?'Coberturas asociadas':'Prospectos registrados',icon:Activity,tab:(role==='cliente'?'polizas':'prospectos') as Section},
         {label:'Pólizas en cartera',count:enterpriseAccess.canView?enterprise.requests.filter(r=>r.status==='ISSUED').length:policies.length,sub:enterpriseAccess.canView?'Emitidas':'Expedientes visibles',icon:ShieldCheck,tab:'polizas' as Section},
         {label:'Solicitudes abiertas',count:tickets.filter(t=>t.status!=='Resuelto').length,sub:'En seguimiento',icon:Headphones,tab:'solicitudes' as Section},
         {label:'Archivos digitales',count:documents.length+(enterpriseAccess.canView?enterprise.requests.reduce((n,r)=>n+Object.values(r.files).filter(Boolean).length+(r.pdf?1:0),0):0),sub:'Documentos disponibles',icon:FileText,tab:'documentos' as Section}
       ].filter(metric=>activeTabs.includes(metric.tab)).map(metric=><button key={metric.label} className="metric live-metric-button" onClick={()=>go(metric.tab)}><span className="live-metric-label">{metric.label}<metric.icon size={19}/></span><strong>{metric.count}</strong><small>{metric.sub}<ArrowRight size={13}/></small></button>)}
      </div>
      {enterpriseAccess.canView&&<OperationOverview records={enterprise} canIssue={enterpriseAccess.issuance} canRenew={enterpriseAccess.issuance} open={special}/>}
      <div className="live-work-panels"><section className="data-card live-workqueue"><div className="data-card-head"><div><span className="live-card-eyebrow">PRIORIDADES</span><h3>Actividad de la operación</h3><p>Tareas y registros que requieren seguimiento.</p></div><Clock3 size={18}/></div><div className="live-work-items">
       {([
         {key:'polizas' as Section,icon:ShieldCheck,label:'Pólizas en seguimiento',detail:enterpriseAccess.canView?'Pólizas emitidas':policies.length?'Expedientes disponibles':'Sin expedientes',count:enterpriseAccess.canView?enterprise.requests.filter(r=>r.status==='ISSUED').length:policies.length},
         {key:'solicitudes' as Section,icon:Headphones,label:'Atención al asegurado',detail:tickets.length?tickets.filter(t=>t.status!=='Resuelto').length+' casos pendientes':'Ninguna solicitud pendiente',count:tickets.filter(t=>t.status!=='Resuelto').length},
         {key:'documentos' as Section,icon:FileText,label:'Centro documental',detail:documents.length?documents.length+' archivos cargados':'Documentos privados y organizados',count:documents.length}
       ]).filter(item=>activeTabs.includes(item.key)).map(item=><button key={item.key} onClick={()=>go(item.key)}><span className="live-work-icon"><item.icon size={18}/></span><span><strong>{item.label}</strong><small>{item.detail}</small></span><span className="live-work-count">{item.count.toString().padStart(2,'0')}</span><ChevronRight size={17}/></button>)}
       </div></section>
       <section className="data-card live-quick-panel"><div className="data-card-head"><div><span className="live-card-eyebrow">ACCESOS RÁPIDOS</span><h3>Tu espacio de trabajo</h3><p>Herramientas disponibles según tus permisos.</p></div></div><div className="live-quick-grid">
       {activeTabs.filter(x=>x!=='resumen'&&x!=='configuracion').slice(0,6).map(x=>{const Icon=sections[x].icon;return <button key={x} onClick={()=>go(x)}><Icon size={20}/><span>{sections[x].label}</span><ArrowRight size={14}/></button>})}
       </div></section>
      </div></div></>}
     
     {section!=='papelera'&&section!=='academy-admin'&&section!=='mail'&&section!=='mail-supervision'&&section!=='resumen'&&section!=='configuracion'&&section!=='roles-preview'&&section!=='registro-preview'&&section!=='sin-acceso'&&!(section==='equipo'&&route==='direccion/solicitudes')&&<>
      {!focused&&(section==='prospectos'||section==='polizas'||section==='clientes')&&role!=='cliente'&&<button type="button" className="data-card ac-catalog-workspace acos-catalog-launch" onClick={()=>setCatalogOpen(true)}>Catálogo de seguros ACOS <span>Por aseguradora y ramo <ChevronRight size={15}/></span></button>}
      {!focused&&section!=='finanzas'&&<div className="live-search-row"><label><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar registros…" /></label></div>}
      {(section==='prospectos'||section==='polizas'&&!enterpriseAccess.canView||section==='documentos')&&(()=>{
        const kind:LiveCollection=section==='prospectos'?'leads':section==='polizas'?'policies':'documents';
        const data=filtered(rows[kind]||[]);
        return <div className="data-card live-list"><div className="data-card-head"><div><h3>{displaySection}</h3><p>Registros asociados a tu nivel de acceso.</p></div><span className="table-count">{data.length} registros</span></div>
        {data.length===0?<div className="live-empty"><Database size={29}/><strong>Sin registros disponibles</strong><p>Todavía no hay registros para esta sección. Puedes comenzar con una nueva operación cuando tu perfil tenga autorización.</p></div>:<div className="table-wrap"><table><thead><tr><th>REFERENCIA</th><th>DETALLE</th><th>CLASIFICACIÓN</th><th>VALOR / TAMAÑO</th><th>ESTADO</th><th/></tr></thead><tbody>{data.map(record=><tr key={record.id}>
          <td className="td-id">{record.id.slice(0,11)}</td>
          <td className="strong-cell">{readable(record.name||record.clientName||record.subject||record.fileName||record.policyId)}</td>
          <td>{readable(record.product||record.type||record.insurer||record.contentType)}</td>
          <td>{kind==='leads'?money(Number(record.estimatedPremium)||0):kind==='policies'?money(Number(record.premium)||0):kind==='documents'?Math.round(Number(record.bytes||0)/1024)+' KB':'—'}</td>
          <td><span className="live-status">{readable(record.status||'Registrado')}</span></td>
          <td>{kind==='leads'&&canSales&&record.status!=='Ganado'&&<button className="live-row-button" title="Avanzar etapa" onClick={async()=>{try{await advanceLead(record);}catch(e){setError(friendlyError(e));}}}>Siguiente <ArrowRight size={14}/></button>}</td>
         </tr>)}</tbody></table></div>}</div>;
      })()}
     </>}
     {section==='documentos'&&enterpriseAccess.canView&&<EnterpriseDocumentCenter records={enterprise} search={search} user={user} admin={admin}/>}
     {section==='solicitudes'&&<ServiceDesk rows={filtered(tickets)} canResolve={canService} onResolve={resolveTicket}/>}
     {section==='finanzas'&&<>{admin&&<section className="data-card sc-mode-switch"><div><strong>{commissionDemo?'Modo simulación activo':'Laboratorio de liquidaciones'}</strong><small>{commissionDemo?'Los registros de esta pantalla son ficticios y no se guardan en la operación real.':'Demuestra el motor con 100 pólizas y 5 aseguradoras sin registrar datos reales.'}</small></div><button className="btn btn-soft" onClick={()=>{if(window.confirm(commissionDemo?'¿Salir de la simulación? Se descartarán todos sus resultados locales.':'¿Abrir el modo simulación? Guarda antes cualquier borrador real que tengas abierto.'))setCommissionDemo(!commissionDemo);}}>{commissionDemo?'Salir de simulación':'Abrir simulación'}</button></section>}{admin&&commissionDemo?<SmartCommissionDesk key={user.uid+'-demo'} policies={demoPolicies} members={demoMembers} user={user} ready demo/>:<>{admin&&<SmartCommissionDesk key={user.uid+'-real'} policies={enterprise.requests} members={members} user={user} ready={enterprise.reportsReady}/>}{admin?<details className="data-card ed-block"><summary>Liquidaciones anteriores publicadas a agentes</summary><SmartStatements rows={commissions} members={members} user={user} own={false}/></details>:<SmartStatements rows={commissions} members={[]} user={user} own={!([role,...grantedRoles].some(r=>['direccion','finanzas'].includes(r)))}/>}<details className="data-card ed-block"><summary>Comisiones y registros manuales anteriores</summary><TrialFinance rows={filtered(commissions)} records={enterprise} user={user} admin={admin}/><div className="acos-focus-screen" hidden={!!focusedTitle}><CommissionCutDesk rows={filtered(commissions).filter(r=>r.source!=='SMART_SETTLEMENT')} admin={admin} members={admin?members:[]} reportsReady={!!rows.commissions&&!error} own={!admin&&!([role,...grantedRoles].some(r=>['direccion','finanzas'].includes(r)))}/></div></details></>}</>}
     {enterpriseAccess.canView&&<div className="acos-enterprise-pane" hidden={section!=='clientes'&&section!=='polizas'}><EnterpriseDesk key={user.uid} members={admin?members:[]} visible={!catalogOpen&&!modal&&(section==='clientes'||section==='polizas')} navigationKey={navigationKey} user={user} admin={admin} records={enterprise} access={enterpriseAccess} mode={enterpriseMode} openNewClient={route==='modulo/clientes/nuevo'} focusRequest={focusRequest} onChangeMode={mode=>special(mode==='issuance'?'modulo/clientes/emision':mode==='policies'?'modulo/polizas':mode==='renewals'?'modulo/polizas/renovaciones':'modulo/clientes')} search={search}/></div>}
     {section==='clientes'&&!enterpriseAccess.canView&&<div className="data-card ed-note">Este perfil no tiene acceso al expediente general.</div>}
     {!focused&&section==='polizas'&&enterpriseMode==='policies'&&enterpriseAccess.canView&&policies.length>0&&<details className="data-card ed-block"><summary>Registros preliminares anteriores ({policies.length}) · no son pólizas emitidas</summary><div className="table-wrap"><table><thead><tr><th>Cliente de referencia</th><th>Aseguradora</th><th>Producto</th><th>Estado anterior</th></tr></thead><tbody>{filtered(policies).map(r=><tr key={r.id}><td>{readable(r.clientName)}</td><td>{readable(r.insurer)}</td><td>{readable(r.product)}</td><td>{readable(r.status)}</td></tr>)}</tbody></table></div></details>}
     {section==='equipo'&&<>
      {canManage?(route==='direccion/solicitudes'?<StaffApprovalCenter user={user}/>:<StaffMembersCenter members={members as unknown as StaffMember[]}/>):<div className="data-card live-list"><div className="data-card-head"><div><h3>Equipo autorizado</h3><p>Consulta de miembros según tu nivel de acceso.</p></div></div>
      {members.length===0?<div className="live-empty"><Users size={28}/><strong>Sin miembros disponibles</strong></div>:<div className="table-wrap"><table><thead><tr><th>COLABORADOR</th><th>ÁREA</th><th>ESTADO</th></tr></thead><tbody>{filtered(members).map(m=><tr key={m.id}><td>{readable(m.displayName)}</td><td>{readable(m.department||m.role)}</td><td>{m.active===true?'Activo':'Inactivo'}</td></tr>)}</tbody></table></div>}</div>}
     </>}
     {section==='academy-admin'&&admin&&<AcademyAdmin/>}
     {section==='mail'&&canMail&&<AcosMail key={user.uid+':mail'} user={user} admin={admin} members={[]} oversight={false}/>}
     {section==='mail-supervision'&&admin&&<AcosMail key={user.uid+':supervision'} user={user} admin={admin} members={members} oversight/>}
     {section==='configuracion'&&<div className="data-card live-narrow"><div className="live-feature-details"><h3>Sesión ACOS autorizada</h3><IndependentSessionNotice/><IndependentSessionLink/>{admin&&<p><ShieldCheck size={16}/> Administración general · Acceso completo</p>}<p><LockKeyhole size={16}/> {user.email}</p><p><ShieldCheck size={16}/> {name}</p><p><CheckCircle2 size={16}/> Correo verificado</p></div></div>}
    </div>
   </main>
  </div>
  <MobileNavigation admin={admin} items={bottomItems} moreItems={menuItems} activity={activityRows} attention={attention} sheet={sheet} setSheet={setSheet} onPublic={onPublic} onSignOut={()=>void signOut(auth)}/>
  {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)clearForm();}}><div className="modal" role="dialog" aria-modal="true"><div className="modal-header"><div><span className="eyebrow">REGISTRO</span><h2>{modal==='lead'?'Nueva oportunidad':modal==='ticket'?'Nueva solicitud':modal==='policy'?'Expediente preliminar':'Adjuntar documento'}</h2><p>Registro interno de cartera.</p></div><button className="icon-btn" onClick={clearForm} aria-label="Cerrar"><X size={18}/></button></div>{modal==='file'?<div className="live-file-form"><p>PDF o imagen · Máximo 8 MB.</p><button className="btn btn-dark full" disabled={submitting} onClick={()=>fileInput.current?.click()}><CloudUpload size={16}/> {submitting?'Subiendo…':'Elegir desde el dispositivo'}</button><input ref={fileInput} hidden type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={e=>{void pickFile(e.target.files);e.target.value='';}}/><button className="btn btn-soft full" disabled={submitting} onClick={()=>document.getElementById('live-camera-input')?.click()}><Camera size={16}/> Abrir cámara</button><input hidden id="live-camera-input" type="file" accept="image/*" capture="environment" onChange={e=>{void pickFile(e.target.files);e.target.value='';}}/></div>:<form className="modal-form" onSubmit={e=>void submit(e)}>
      <label>{modal==='lead'?'Nombre del prospecto':modal==='policy'?'Nombre de referencia del cliente':'Asunto de la solicitud'}<input required minLength={2} value={form.name} onChange={e=>setForm(s=>({...s,name:e.target.value}))} placeholder={modal==='ticket'?'Ej. Solicitud de seguimiento':'Nombre de ejemplo'}/></label>
      {modal==='ticket'?<><label>Tipo<select value={form.type} onChange={e=>setForm(s=>({...s,type:e.target.value}))}><option>Consulta</option><option>Modificación</option><option>Renovación</option><option>Siniestro</option></select></label><label>Detalle<textarea required maxLength={2000} rows={4} value={form.detail} onChange={e=>setForm(s=>({...s,detail:e.target.value}))}/></label></>:<>{modal==='policy'&&<><label>Aseguradora registrada ante SIBOIF<select required value={form.insurer} onChange={e=>setForm(s=>({...s,insurer:e.target.value,product:''}))}><option value="">Seleccionar aseguradora…</option>{nicaraguanInsurers.map(i=><option key={i.id} value={i.displayName}>{i.displayName}</option>)}</select></label><p className="ins-policy-ref"><ShieldCheck size={15}/> Registro interno de referencia. No emite pólizas oficiales ni consulta aseguradoras.</p></>}<label>Producto<select required disabled={modal==='policy'&&!form.insurer} value={form.product} onChange={e=>setForm(s=>({...s,product:e.target.value}))}><option value="">{modal==='policy'&&!form.insurer?'Selecciona primero la aseguradora':'Seleccionar seguro…'}</option>{modal==='policy'?<CarrierProductOptions carrier={insurerFromText(form.insurer)?.id||''} valueType="name"/>:<ProductOptions/>}</select></label>{modal==='lead'&&<label>Origen<select value={form.channel} onChange={e=>setForm(s=>({...s,channel:e.target.value}))}><option>Web</option><option>WhatsApp</option><option>Referido</option><option>Redes</option></select></label>}<label>{modal==='lead'?'Prima estimada (USD)':'Prima de referencia (USD)'}<input type="number" min={0} required value={form.amount} onChange={e=>setForm(s=>({...s,amount:e.target.value}))}/></label></>}
      {error&&<p className="live-error">{error}</p>}
      <button type="submit" className="btn btn-dark full" disabled={submitting}>{submitting?'Guardando…':'Guardar registro'} <ArrowRight size={16}/></button>
    </form>}</div></div>}
 </div></WorkspaceFocusContext.Provider>;
}
export default function ConnectedWorkspace({onPublic}:{onPublic:()=>void}){
 useEffect(()=>{const link=document.createElement('link');link.rel='manifest';link.href='/private.webmanifest';document.head.appendChild(link);const viewport=document.querySelector<HTMLMetaElement>('meta[name=viewport]');const original=viewport?.content;if(viewport&&original&&!original.includes('viewport-fit'))viewport.content=original+', viewport-fit=cover';return()=>{link.remove();if(viewport&&original)viewport.content=original;};},[]);
 const [user,setUser]=useState<User|null>(null);
 const [route,setRoute]=useState(readRoute);
 useEffect(()=>{
   const update=()=>setRoute(readRoute());
   window.addEventListener('hashchange',update);
   window.addEventListener('popstate',update);
   return()=>{window.removeEventListener('hashchange',update);window.removeEventListener('popstate',update);};
 },[]);
 const [stage,setStage]=useState<'loading'|'signed-out'|'verify'|'request'|'pending'|'rejected'|'active'>('loading');
 const [role,setRole]=useState<EnterpriseRole>('ventas');
 const [admin,setAdmin]=useState(false);
 const [grantedRoles,setGrantedRoles]=useState<EnterpriseRole[]>([]);
 const [grantedSections,setGrantedSections]=useState<Section[]|null>(null);
 const [error,setError]=useState('');
 const sync=useCallback(async(nextUser:User|null)=>{
   setUser(nextUser);setError('');
   if(!nextUser){
     setAdmin(false);setGrantedRoles([]);setGrantedSections(null);
     setStage('signed-out');return;
   }
   setStage('loading');
   try{
     // Match Firestore's server-side owner rules: the *verified ID token*
     // is authoritative, not an old local profile or a member's limited views.
     const token=await nextUser.getIdTokenResult(true);
     if(token.claims.email_verified !== true){
       setAdmin(false);setGrantedRoles([]);setGrantedSections(null);
       setStage('verify');return;
     }
     if(isVerifiedInitialAdminToken(token.claims)){
       setAdmin(true);setRole('direccion');
       setGrantedRoles(['direccion']);setGrantedSections(null);
       setStage('active');return;
     }
     const member=await memberFor(nextUser);
     if(member){setAdmin(false);setRole(member.role);setGrantedRoles(member.roles?.length?member.roles:[member.role]);setGrantedSections(member.allowedSections!==undefined?member.allowedSections:null);setStage('active');return;}
     const request=await getDoc(requestRef(nextUser.uid));
     setAdmin(false);setStage(!request.exists() || request.data()?.status==='draft' ? 'request' : request.data()?.status==='rejected' ? 'rejected' : 'pending');
   }catch(e){setAdmin(false);setGrantedRoles([]);setGrantedSections(null);setError(friendlyError(e));setStage('pending');}
 },[]);
 useEffect(()=>onAuthStateChanged(auth,u=>{void sync(u);},e=>{setError(friendlyError(e));setStage('signed-out');}),[sync]);
 // Revocations and role/view changes propagate while employees are online.
 useEffect(()=>{
   if(!user||admin||stage!=='active')return;
   return onSnapshot(memberRef(user.uid),snapshot=>{
     const current=snapshot.data();
     if(!current || current.active!==true){setStage('pending');setGrantedRoles([]);setGrantedSections([]);return;}
     const accepted:EnterpriseRole[]=['direccion','ventas','operaciones','servicio','finanzas','supervision','cliente'];
     const granted=Array.isArray(current.roles)?current.roles.filter((r:unknown):r is EnterpriseRole=>accepted.includes(r as EnterpriseRole)):[];
     if(accepted.includes(current.role))setRole(current.role);
     setGrantedRoles(granted.length?granted:[current.role as EnterpriseRole]);
     if(Array.isArray(current.allowedSections))setGrantedSections(
       current.allowedSections.filter((v:unknown):v is Section=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(sections,v))
     );
     else setGrantedSections(null);
   },e=>{setError(friendlyError(e));setStage('pending');});
 },[user?.uid,admin,stage]);

 async function retry(){
   if(auth.currentUser){await reload(auth.currentUser);await auth.currentUser.getIdToken(true);await sync(auth.currentUser);}
 }
 async function sendRequest(name:string,requestedRole:EnterpriseRole){
   const u=auth.currentUser;if(!u)return;await requestAccess(u,name,requestedRole);await sync(u);
 }
 const authorizedRoles = grantedRoles.length ? grantedRoles : [role];
 const requestedDepartment = route.split('/')[0] as EnterpriseRole;
 const departmentBlocked = portalHost && departments.includes(requestedDepartment) && !admin && !authorizedRoles.includes(requestedDepartment);
 const adminRequired = adminHost || route==='direccion' || route.startsWith('direccion/');
 const clientBlocked = portalHost && role==='cliente';
 useEffect(()=>{
   if(stage!=='active'||!user||!portalHost||admin||clientBlocked)return;
   if(['acceso','workspace','mi-panel'].includes(route)&&departments.includes(role)){
     window.history.replaceState(window.history.state,'','/'+role+window.location.search);
     setRoute(role);
   }
 },[stage,user,admin,clientBlocked,route,role]);
 if(route==='accesos')return <AccessFlowGuide onPublic={onPublic}/>;
 if(stage==='active'&&user&&((adminRequired&&!admin)||departmentBlocked||clientBlocked)){
   return <div className="live-auth-screen"><div className="live-auth-card"><BrandLogo variant="primary"/><div className="live-auth-title"><span>ACOS · ACCESO RESTRINGIDO</span><h1>Acceso no autorizado</h1><p>Tu cuenta no tiene los permisos requeridos para este entorno.</p></div><button className="btn btn-dark full" onClick={()=>void signOut(auth)}>Cambiar cuenta</button><button className="btn btn-soft full" onClick={()=>window.location.assign(preserveIndependentSession(clientBlocked?'https://clientes.acosseguros.com':'https://portal.acosseguros.com/acceso',window.location.search))}>Ir a mi espacio</button><button className="live-switch" onClick={onPublic}>Volver al sitio público</button></div></div>;
 }
 return stage==='loading'?<div className="live-loading"><ShieldCheck size={40}/><span>{loadingText}</span></div>
 :stage==='active'&&user?<LivePanel key={user.uid} user={user} role={role} admin={admin} grantedRoles={grantedRoles} grantedSections={grantedSections} onPublic={onPublic} route={route}/>
 :<><AuthBox user={user} stage={stage==='active'?'signed-out':stage} onRetry={retry} onRequest={sendRequest} onBack={onPublic} registrationMode={route==='registro'} adminRouteBlocked={adminRequired}/>{error&&<div className="live-fatal">{error}</div>}</>;
}
