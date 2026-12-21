import {useState} from 'react';
import {ArrowUpRight,Search,ArrowLeft} from 'lucide-react';
import {insuranceCatalog,normalizeCatalogText} from './insuranceCatalog';
import {nicaraguanInsurers,insurerById} from './insurers';
import {productsForCarrier,type CarrierProduct} from './carrierCatalog';
import './insurance-catalog.css';
// Generic product interest for prospects without a chosen insurer; not used to register policies.
export function ProductOptions(){return <>{insuranceCatalog.map(p=><option key={p.id} value={p.name}>{p.name}</option>)}</>;}
export default function InsuranceCatalogBrowser({internal=true}:{internal?:boolean}){
 const [carrier,setCarrier]=useState(''),[query,setQuery]=useState(''),[selected,setSelected]=useState<CarrierProduct|null>(null);
 const tokens=normalizeCatalogText(query).split(' ').filter(Boolean);
 const products=productsForCarrier(carrier).filter(p=>tokens.every(t=>normalizeCatalogText(p.name+' '+p.ramo).includes(t)));
 return <div className="ac-catalog-internal">
  {!selected&&<><div className="ac-catalog-controls"><label className="ac-catalog-carrier">Aseguradora<select value={carrier} onChange={e=>{setCarrier(e.target.value);setQuery('');setSelected(null);}}><option value="">Seleccionar aseguradora…</option>{nicaraguanInsurers.map(i=><option value={i.id} key={i.id}>{i.displayName}</option>)}</select></label>{carrier&&<label className="ac-catalog-search"><Search size={16}/><input aria-label="Buscar seguro" placeholder="Buscar seguro o ramo…" value={query} onChange={e=>setQuery(e.target.value)}/></label>}</div>
  {!carrier?<p>Selecciona una aseguradora para consultar su catálogo.</p>:<div className="ac-catalog-list">{products.map(p=><button key={p.id} type="button" onClick={()=>setSelected(p)}><span>{p.name}<small>{p.ramo}</small></span><ArrowUpRight size={15}/></button>)}{!products.length&&<p>No hay seguros que coincidan.</p>}</div>}</>}
  {selected&&<div className="ac-catalog-selected"><div><h4>{selected.name}</h4><p>{insurerById(carrier)?.displayName} · Ramo: {selected.ramo}</p><small>{selected.flow==='vehicle-mandatory'?'Registro vehicular disponible.':'Registro detallado en revisión.'}</small></div><button type="button" aria-label="Volver al catálogo" onClick={()=>setSelected(null)}><ArrowLeft size={18}/></button></div>}
 </div>;
}
