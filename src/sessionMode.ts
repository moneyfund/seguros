export const INDEPENDENT_APP_NAME='acos-independent-session';
export function isIndependentSession(search:string){return new URLSearchParams(search).get('sesion')==='independiente';}
export function independentSessionUrl(location:{hostname:string;origin:string},destination:'portal'|'admin'='portal'){
 const official=location.hostname==='acosseguros.com'||location.hostname.endsWith('.acosseguros.com');
 const target=new URL(official?'https://'+destination+'.acosseguros.com'+(destination==='admin'?'/':'/acceso'):location.origin+'/');
 target.searchParams.set('sesion','independiente');
 if(!official)target.hash=destination==='admin'?'#/direccion':'#/acceso';
 return target.href;
}
export function preserveIndependentSession(url:string,search:string){const target=new URL(url);if(isIndependentSession(search))target.searchParams.set('sesion','independiente');return target.href;}
