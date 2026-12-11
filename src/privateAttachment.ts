/** Reads a private document through the same-origin, user-authenticated relay.
 * No bearer token or bytes are stored, logged, or put in URLs.
 */
export const ATTACHMENT_MAX = 8 * 1024 * 1024;
const CHUNK = 2 * 1024 * 1024;
export class AttachmentReadError extends Error {
 readonly code:string;
 constructor(code:string,message:string){super(message);this.code=code;}
}
export class AttachmentGatewayUnavailable extends AttachmentReadError {
 constructor(){super('storage/gateway-unavailable','No se pudo conectar con el servicio de documentos.');}
}
export async function readPrivateAttachment(requestId:string,name:string,token:string,isCurrent:()=>boolean,fetcher:typeof fetch=fetch):Promise<Blob>{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),35000);
 try{
  let total=0,offset=0,contentType='';
  const parts:ArrayBuffer[]=[];
  do{
   if(!isCurrent())throw new AttachmentReadError('storage/unauthenticated','La sesión cambió. Vuelve a abrir el expediente.');
   let res:Response;
   try{res=await fetcher('/api/acos-attachment',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({requestId,name,offset}),cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});}
   catch{throw new AttachmentGatewayUnavailable();}
   if(!res.ok){
    if(res.status===401||res.status===403)throw new AttachmentReadError('storage/unauthorized','Acceso denegado.');
    if(res.status===404)throw new AttachmentReadError('storage/object-not-found','No se encontró el archivo.');
    if(res.status===413)throw new AttachmentReadError('storage/file-too-large','El archivo supera 8 MB.');
    if(res.status===422)throw new AttachmentReadError('storage/invalid-format','Documento vacío o formato no válido.');
    throw new AttachmentGatewayUnavailable();
   }
   const size=Number(res.headers.get('X-ACOS-File-Size'));
   const type=res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()||'';
   if(!Number.isSafeInteger(size)||size<1||size>ATTACHMENT_MAX||(offset>0&&(size!==total||type!==contentType)))throw new AttachmentGatewayUnavailable();
   total=size;contentType=type;
   let bytes:ArrayBuffer;
   try{bytes=await res.arrayBuffer();}catch{throw new AttachmentGatewayUnavailable();}
   if(bytes.byteLength!==Math.min(CHUNK,total-offset))throw new AttachmentGatewayUnavailable();
   parts.push(bytes);offset+=bytes.byteLength;
  }while(offset<total);
  if(!isCurrent())throw new AttachmentReadError('storage/unauthenticated','La sesión cambió. Vuelve a abrir el expediente.');
  return new Blob(parts,{type:contentType});
 }finally{clearTimeout(timer);}
}
