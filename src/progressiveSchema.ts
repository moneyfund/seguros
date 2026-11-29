// Version 1 is immutable once records are created. New schemas require a new version.
export const FIELD_DEFS=[
  {
    "key": "fullName",
    "label": "Nombre completo",
    "type": "text",
    "max": 120,
    "required": true,
    "group": "Cliente"
  },
  {
    "key": "documentType",
    "label": "Tipo de identificación",
    "type": "select",
    "max": 20,
    "required": true,
    "group": "Cliente",
    "options": [
      "CEDULA",
      "PASAPORTE",
      "RESIDENCIA",
      "RUC",
      "OTRO"
    ]
  },
  {
    "key": "documentNumber",
    "label": "Número de identificación",
    "type": "text",
    "max": 40,
    "required": true,
    "group": "Cliente"
  },
  {
    "key": "nationality",
    "label": "Nacionalidad",
    "type": "text",
    "max": 60,
    "required": false,
    "group": "Cliente"
  },
  {
    "key": "occupation",
    "label": "Ocupación",
    "type": "text",
    "max": 100,
    "required": false,
    "group": "Cliente"
  },
  {
    "key": "birthDate",
    "label": "Fecha de nacimiento",
    "type": "date",
    "max": 10,
    "required": false,
    "group": "Cliente"
  },
  {
    "key": "email",
    "label": "Correo del cliente",
    "type": "email",
    "max": 150,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "phone",
    "label": "Teléfono principal",
    "type": "tel",
    "max": 32,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "alternatePhone",
    "label": "Teléfono alternativo",
    "type": "tel",
    "max": 32,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "department",
    "label": "Departamento",
    "type": "text",
    "max": 80,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "city",
    "label": "Municipio / ciudad",
    "type": "text",
    "max": 100,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "address",
    "label": "Dirección",
    "type": "text",
    "max": 240,
    "required": false,
    "group": "Contacto"
  },
  {
    "key": "plate",
    "label": "Placa / referencia",
    "type": "text",
    "max": 24,
    "required": true,
    "group": "Vehículo"
  },
  {
    "key": "make",
    "label": "Marca",
    "type": "text",
    "max": 60,
    "required": true,
    "group": "Vehículo"
  },
  {
    "key": "model",
    "label": "Modelo",
    "type": "text",
    "max": 80,
    "required": true,
    "group": "Vehículo"
  },
  {
    "key": "year",
    "label": "Año",
    "type": "year",
    "max": 4,
    "required": true,
    "group": "Vehículo"
  },
  {
    "key": "color",
    "label": "Color",
    "type": "text",
    "max": 40,
    "required": true,
    "group": "Vehículo"
  },
  {
    "key": "vin",
    "label": "VIN / chasis",
    "type": "text",
    "max": 40,
    "required": false,
    "group": "Vehículo"
  },
  {
    "key": "use",
    "label": "Uso",
    "type": "select",
    "max": 20,
    "required": true,
    "group": "Vehículo",
    "options": [
      "Particular",
      "Comercial",
      "Taxi",
      "Motocicleta",
      "Otro"
    ]
  },
  {
    "key": "insurerId",
    "label": "Aseguradora",
    "type": "insurer",
    "max": 20,
    "required": true,
    "group": "Póliza",
    "options": [
      "iniser",
      "assa",
      "america",
      "lafise",
      "mapfre"
    ]
  },
  {
    "key": "policyNumber",
    "label": "Número de póliza",
    "type": "text",
    "max": 100,
    "required": true,
    "group": "Póliza"
  },
  {
    "key": "startDate",
    "label": "Inicio de vigencia",
    "type": "date",
    "max": 10,
    "required": true,
    "group": "Póliza"
  },
  {
    "key": "endDate",
    "label": "Vencimiento",
    "type": "date",
    "max": 10,
    "required": true,
    "group": "Póliza"
  },
  {
    "key": "premiumCents",
    "label": "Prima",
    "type": "money",
    "max": 20,
    "required": true,
    "group": "Póliza"
  },
  {
    "key": "currency",
    "label": "Moneda",
    "type": "select",
    "max": 3,
    "required": true,
    "group": "Póliza",
    "options": [
      "USD",
      "NIO"
    ]
  },
  {
    "key": "confirmed",
    "label": "Póliza emitida y entregada",
    "type": "select",
    "max": 2,
    "required": true,
    "group": "Póliza",
    "options": [
      "SI"
    ]
  }
] as const;
export type FieldKey=typeof FIELD_DEFS[number]['key'];
export type FieldDefinition=typeof FIELD_DEFS[number];
export type FieldEntry={key:FieldKey;value:string|number;skipped:boolean;uid:string;email:string;at?:{toDate?:()=>Date};reason:string};
export type EntryMap=Partial<Record<FieldKey,FieldEntry>>;
export type RegistrationAudit={version:1;existingClientId:string;ownerUid:string;createdBy:string;createdByEmail:string;createdAt?:{toDate?:()=>Date};count:number;fields:EntryMap;history:Record<string,FieldEntry>;helpMessage:string;requestedBy:string;requestedAt?:{toDate?:()=>Date}|null;assignedUid:string;assignedBy:string;assignedAt?:{toDate?:()=>Date}|null};
export type ProgressiveRecord=RegistrationAudit&{id:string;clientName:string;revision:number;helpStatus:'SELF'|'REQUESTED'|'ASSIGNED';updatedAt?:{toDate?:()=>Date}};
export function fieldOrder(existingClientId:string){return existingClientId?FIELD_DEFS.filter(f=>f.group==='Vehículo'||f.group==='Póliza'):FIELD_DEFS;}
export const fieldDefinition=(key:FieldKey)=>FIELD_DEFS.find(f=>f.key===key)!;
export const percent=(n:number,total:number)=>total?Math.round(1000*n/total)/10:0;
export function contribution(a:Pick<RegistrationAudit,'existingClientId'|'fields'|'count'>){
 const total=fieldOrder(a.existingClientId).length,people=new Map<string,{uid:string;email:string;count:number;provided:number;skipped:number}>();
 for(const entry of Object.values(a.fields)){if(!entry)continue;const row=people.get(entry.uid)||{uid:entry.uid,email:entry.email,count:0,provided:0,skipped:0};row.count++;if(entry.skipped)row.skipped++;else row.provided++;people.set(entry.uid,row);}
 return [...people.values()].map(p=>({...p,percent:percent(p.count,total),ofSaved:percent(p.count,a.count)})).sort((a,b)=>b.count-a.count);
}
export function validDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value;}
export function normalizeField(key:FieldKey,raw:string,skip:boolean,fields:EntryMap):string|number{
 const f=fieldDefinition(key),v=raw.trim();
 if(skip){if(f.required)throw Error('Este dato es obligatorio.');return '';}
 if(!v||v.length>f.max)throw Error('Completa '+f.label+' con un valor válido.');
 if(key==='fullName'&&v.length<2)throw Error('El nombre requiere al menos dos caracteres.');
 if(key==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw Error('Correo inválido.');
 if(f.type==='date'&&!validDate(v))throw Error('Fecha inválida.');
 if(key==='endDate'&&fields.startDate&&v<String(fields.startDate.value))throw Error('El vencimiento no puede ser anterior al inicio.');
 if(key==='startDate'&&fields.endDate&&v>String(fields.endDate.value))throw Error('El inicio no puede ser posterior al vencimiento.');
 if(f.type==='year'&&!/^\d{4}$/.test(v))throw Error('Ingresa un año de cuatro dígitos.');
 if('options' in f&&!(f.options as readonly string[]).includes(v))throw Error('Selecciona una opción válida.');
 if(key==='premiumCents'){if(!/^\d{1,8}(\.\d{1,2})?$/.test(v))throw Error('Prima inválida. Usa hasta dos decimales.');const cents=Math.round(Number(v)*100);if(cents>1000000000)throw Error('Prima fuera del rango permitido.');return cents;}
 return key==='plate'?v.toUpperCase():key==='email'?v.toLowerCase():v;
}
export function inputValue(entry:FieldEntry|undefined){return entry?.key==='premiumCents'?(Number(entry.value)/100).toFixed(2):String(entry?.value??'');}
export function registrationAudit(d:ProgressiveRecord):RegistrationAudit{return {version:1,existingClientId:d.existingClientId,ownerUid:d.ownerUid,createdBy:d.createdBy,createdByEmail:d.createdByEmail,createdAt:d.createdAt,count:d.count,fields:d.fields,history:d.history,helpMessage:d.helpMessage,requestedBy:d.requestedBy,requestedAt:d.requestedAt??null,assignedUid:d.assignedUid,assignedBy:d.assignedBy,assignedAt:d.assignedAt??null};}
export function materializeRegistration(d:ProgressiveRecord){
 if(d.count!==fieldOrder(d.existingClientId).length||d.fields.confirmed?.value!=='SI')throw Error('Completa todos los campos y confirma la emisión.');
 const v=(key:FieldKey)=>String(d.fields[key]?.value??'');
 const client={fullName:v('fullName'),email:v('email'),phone:v('phone'),city:v('city'),profile:{documentType:v('documentType'),documentNumber:v('documentNumber'),birthDate:v('birthDate'),nationality:v('nationality'),occupation:v('occupation'),department:v('department'),address:v('address'),alternatePhone:v('alternatePhone')}};
 const policy={plate:v('plate'),vehicle:{make:v('make'),model:v('model'),year:v('year'),color:v('color'),vin:v('vin'),use:v('use')},insurerId:v('insurerId'),policyNumber:v('policyNumber'),startDate:v('startDate'),endDate:v('endDate'),premiumCents:Number(d.fields.premiumCents?.value),currency:v('currency')};
 if(!validDate(policy.startDate)||!validDate(policy.endDate)||policy.endDate<policy.startDate)throw Error('Revisa las fechas de vigencia.');
 return {client,policy};
}
