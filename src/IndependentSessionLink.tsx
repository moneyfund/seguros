import {ArrowUpRight,Monitor} from 'lucide-react';
import {independentSessionUrl,isIndependentSession} from './sessionMode';
import './independent-session.css';
export function IndependentSessionLink({destination='portal',label='Abrir otra sesión'}:{destination?:'portal'|'admin';label?:string}){
 return <a className="acos-independent-link" href={independentSessionUrl(window.location,destination)} target="_blank" rel="noopener noreferrer"><Monitor size={16} aria-hidden="true"/><span>{label}</span><ArrowUpRight size={13} aria-hidden="true"/></a>;
}
export function IndependentSessionNotice(){
 return isIndependentSession(window.location.search)?<div className="acos-independent-notice" role="status"><Monitor size={17}/><div><strong>Sesión independiente</strong><small>Esta ventana utiliza su propia cuenta. Cerrar sesión aquí no cambia las otras sesiones de ACOS.</small></div></div>:null;
}
