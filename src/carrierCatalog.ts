/**
 * Catálogo operativo ACOS — documento "NOMBRE SEGUROS SEGUN LOS RAMOS Y COMPAÑIA (1).docx", 20-12-2026.
 * Se normalizan erratas ortográficas y espacios; se conservan los nombres comerciales y siglas.
 * El catálogo comercial de la web pública es independiente.
 */
export type CarrierProduct = {id:string;name:string;ramo:string;requirementKey:string;flow:'vehicle-mandatory'|'review'};
type Group = readonly [key:string,ramo:string,names:readonly string[]];
const groups:Readonly<Record<string,readonly Group[]>>={
 lafise:[
  ['VEHICLE_MANDATORY','Obligatorio',['Seguro obligatorio de automóvil (SOA)']],
  ['AUTO','Automóvil',['Automóvil Seguro Plus']],
  ['LIFE','Vida',['Vida Seguro','Vida Seguro Plus (VSP)','Vida Seguro Gold (VSG)']],
  ['PERSONAL_ACCIDENT','Accidentes',['Accidente personal individual (API)','Accidente personal escolar (APE)','Accidentes personales familiares (APF)','Accidente personal colectivo (APC)','Accidentes personales de viaje (APV)','Accidente personal de transporte (APT)']],
  ['HEALTH','Salud',['Gastos médicos','Gastos médicos colectivos']],
  ['FIRE','Incendio',['Incendio y líneas aliadas (INC)','Todo riesgo de incendio (TRI)']],
  ['HOME','Hogar',['Seguro de incendio hogar (IH)']],
  ['CARGO','Transporte',['Transporte de mercancías','Transporte terrestre']],
  ['EQUIPMENT_TREC','Equipo',['Equipo electrónico','Equipo contratista (EC)']],
  ['LIABILITY','Responsabilidad civil',['Responsabilidad civil general (RCG)','Responsabilidad civil profesional (RCP)']],
  ['SURETY','Fianzas',['Fianza de mantenimiento de oferta (GO)','Fianza de garantía de cumplimiento (GC)','Fianza de garantía de adelanto (GA)','Fianza de garantía de vicios ocultos (FVO)']],
  ['OTHER','Otros patrimoniales',['Robo','Rotura de maquinaria','Riesgos diversos']],
 ],
 america:[
  ['VEHICLE_MANDATORY','Obligatorio',['Responsabilidad civil obligatoria (RCO)','Accidentes personales de transporte (APT)']],
  ['AUTO','Automóvil',['Seguro de auto o riesgos nombrados']],
  ['LIFE','Vida',['Vida individual','Vida colectivo','Saldo deudor']],
  ['PERSONAL_ACCIDENT','Accidentes',['Accidentes personales individual']],
  ['HEALTH','Salud',['Gastos médicos individuales','Gastos médicos colectivos']],
  ['FIRE','Incendio',['Incendio y líneas aliadas']],
  ['HOME','Hogar',['Seguro de hogar']],
  ['CARGO','Transporte',['Transporte de mercancías']],
  ['EQUIPMENT_TREC','Equipo',['Equipo electrónico','Equipo contratista (RETC)']],
  ['LIABILITY','Responsabilidad civil',['Responsabilidad civil general']],
  ['SURETY','Fianzas',['Fianza de cumplimiento','Fianza de mantenimiento de oferta','Fianza de adelanto','Fianza de vicios ocultos']],
  ['OTHER','Otros patrimoniales',['Todo riesgo de construcción (TRC)']],
 ],
 iniser:[
  ['VEHICLE_MANDATORY','Obligatorio',['Seguro obligatorio de automóvil (SOA)','Responsabilidad civil accidente de transporte público (RCAP)','Responsabilidad civil por daños a terceros para vehículo de matrícula extranjera (RCVE)','Responsabilidad civil de vehículo automotor (APTR)']],
  ['AUTO','Automóvil',['Automóvil individual (AUTO)']],
  ['LIFE','Vida',['Vida individual','Vida colectivo','Gastos funerarios familiares','Colectivo de gastos funerarios']],
  ['PERSONAL_ACCIDENT','Accidentes',['Accidentes personales (API)','Accidente colectivo (APC)','Accidentes personales escolares (APE)','Accidentes personales automáticos (APA)']],
  ['HEALTH','Salud',['Gastos médicos']],
  ['FIRE','Incendio',['Incendio y líneas aliadas (ILA)','Todo riesgo de incendio (TRI)']],
  ['HOME','Hogar',['Incendio hogar']],
  ['CARGO','Transporte',['Transporte de mercancías']],
  ['EQUIPMENT_TREC','Equipo',['Equipo electrónico','Equipo contratista']],
  ['LIABILITY','Responsabilidad civil',['Responsabilidad civil general (RCG)','Responsabilidad civil de propietarios y arrendatarios (RCPA)','Responsabilidad civil de construcción (RCCF)']],
  ['SURETY','Fianzas',['Fianza de cumplimiento','Fianza de mantenimiento de oferta','Fianza de adelanto','Fianza de vicios ocultos','Fianza riesgos profesionales']],
  ['AGRICULTURE','Agrícola',['Seguro agrícola']],
  ['OTHER','Otros patrimoniales',['Todo riesgo de construcción (TRC)']],
 ],
 mapfre:[
  ['VEHICLE_MANDATORY','Obligatorio',['Seguro obligatorio de responsabilidad civil de vehículo (SORCV)','Seguro obligatorio de vehículo de matrícula extranjera']],
  ['AUTO','Automóvil',['Seguro de automóvil (AU)','Mundial Auto Tradicional (MAU)']],
  ['LIFE','Vida',['Vida individual','Vida colectivo']],
  ['HEALTH','Salud',['Gastos médicos individual','Gastos médicos colectivos']],
  ['PERSONAL_ACCIDENT','Accidentes',['Accidentes personales individual (API)','Accidentes personales colectivo (APC)']],
  ['FIRE','Incendio',['Incendio hogar (IH)','Incendio y líneas aliadas (ILA)','Todo riesgo de incendio (TRI)']],
  ['CARGO','Transporte',['Transporte de mercancías']],
  ['EQUIPMENT_TREC','Equipo',['Equipo electrónico','Equipo contratista (EQC)']],
  ['LIABILITY','Responsabilidad civil',['Responsabilidad civil general (RCG)','Responsabilidad civil de construcción (RC)']],
  ['SURETY','Fianzas',['FMO Fianza de mantenimiento de oferta','FC Fianza de cumplimiento','FA Fianza de adelanto','FVO Fianza de vicios ocultos']],
  ['OTHER','Otros patrimoniales',['Seguros patrimoniales y riesgos diversos']],
 ],
 assa:[
  ['VEHICLE_MANDATORY','Obligatorio',['02BR']],
  ['AUTO','Automóvil',['Seguro de automóvil']],
  ['LIFE','Vida',['Vida individual']],
  ['LIFE','Vida colectivo',['Seguro colectivo de vida']],
  ['PERSONAL_ACCIDENT','Accidentes',['Accidentes personales']],
  ['HEALTH','Salud',['Colectivo de gastos médicos']],
  ['FIRE','Incendio',['Incendio y líneas aliadas']],
  ['SURETY','Fianzas',['Fianzas']],
  ['LIABILITY','Responsabilidad civil',['Responsabilidad civil']],
  ['OTHER','Misceláneos',['Seguros misceláneos y riesgos diversos']],
 ],
};
// The existing persistence contract represents one general mandatory vehicle product per carrier.
// Additional mandatory products and other ramos are available for review without creating mislabeled policies.
export const carrierProducts:Readonly<Record<string,readonly CarrierProduct[]>>=Object.fromEntries(
 Object.entries(groups).map(([carrier,rows])=>[carrier,rows.flatMap(([key,ramo,names],group)=>names.map((name,index):CarrierProduct=>({
  id:carrier+'-'+(group+1)+'-'+(index+1),name,ramo,requirementKey:key==='HOME'?'FIRE':key,
  flow:key==='VEHICLE_MANDATORY'&&index===0?'vehicle-mandatory':'review',
 })))])
);
export function productsForCarrier(carrier:string):readonly CarrierProduct[]{return Object.prototype.hasOwnProperty.call(carrierProducts,carrier)?carrierProducts[carrier]:[];}
export function productForCarrier(carrier:string,id:string){return productsForCarrier(carrier).find(p=>p.id===id);}
export function productGroupsForCarrier(carrier:string){
 const products=productsForCarrier(carrier);
 return [...new Set(products.map(p=>p.ramo))].map(ramo=>({ramo,products:products.filter(p=>p.ramo===ramo)}));
}
export function isCarrierProductName(carrier:string,name:string){return productsForCarrier(carrier).some(p=>p.name===name);}
