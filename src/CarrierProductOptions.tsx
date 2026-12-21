import {productGroupsForCarrier} from './carrierCatalog';
/** Shared carrier-filtered choices; the main wizard uses stable IDs, older registers store the exact supplied name. */
export function CarrierProductOptions({carrier,valueType='id'}:{carrier:string;valueType?:'id'|'name'}){
 return <>{productGroupsForCarrier(carrier).map(group=><optgroup key={group.ramo} label={group.ramo}>{group.products.map(p=><option key={p.id} value={valueType==='id'?p.id:p.name}>{p.name}</option>)}</optgroup>)}</>;
}
