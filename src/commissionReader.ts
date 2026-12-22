import {parseDelimited,suggestColumns,hasAgentSettlement,type InputRow,type InputTable} from './commissionEngine';
import {lines,pdfGrid,type Token} from './commissionPdfGrid';
const MAX_BYTES=12*1024*1024;
const MAX_ROWS=5000;
export async function readCommissionFile(file:File,onProgress:(s:string)=>void,signal:AbortSignal):Promise<{id:string;tables:InputTable[];warning:string;agentSettlement:boolean;ocrUsed:boolean}>{
 if(file.size>MAX_BYTES||file.size===0)throw Error('Selecciona un archivo de hasta 12 MB.');
 const bytes=await file.arrayBuffer();
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const check=()=>{if(signal.aborted)throw new DOMException('Cancelado','AbortError');};
 const tables:InputTable[]=[];let warning='',agentSettlement=false,ocrUsed=false;
 const ext=file.name.toLowerCase().split('.').pop();
 if(ext==='csv'||ext==='tsv'||ext==='txt'){
  tables.push({name:'Datos',rows:parseDelimited(new TextDecoder().decode(bytes))});
 }else if(ext==='xlsx'){
  onProgress('Leyendo hojas de cálculo…');
  const {default:ExcelJS}=await import('exceljs');
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(bytes);
  for(const sheet of wb.worksheets){
   const rows:InputRow[]=[];
   sheet.eachRow((row,i)=>{if(i>MAX_ROWS||row.cellCount>80)throw Error('La hoja supera 5.000 filas o 80 columnas. Divide el archivo.');const cells=Array.from({length:row.cellCount},(_,index)=>{const cell=row.getCell(index+1);return typeof cell.value==='number'&&Number.isSafeInteger(cell.value)&&/^0{2,30}$/.test(cell.numFmt||'')?String(cell.value).padStart(cell.numFmt.length,'0'):cell.text;});if(cells.some(Boolean))rows.push({location:sheet.name+' · fila '+i,cells});});
   if(rows.length)tables.push({name:sheet.name,rows});
  }
 }else if(ext==='pdf'){
  const pdf=await import('pdfjs-dist');const workerUrl=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdf.GlobalWorkerOptions.workerSrc=workerUrl;
  const doc=await pdf.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true}).promise;
  let ocr:import('tesseract.js').Worker|undefined;
  const cancel=()=>{void ocr?.terminate().catch(()=>{});void doc.destroy().catch(()=>{});};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    if(doc.numPages>60)throw Error('El límite es 60 páginas por documento. Divide el PDF.');
    const rows:InputRow[]=[];let boundaries:number[]|undefined;
    for(let p=1;p<=doc.numPages;p++){
      check();onProgress('Leyendo PDF · página '+p+' de '+doc.numPages);
      const page=await doc.getPage(p),viewport=page.getViewport({scale:1});
      const content=await page.getTextContent();
      let tokens:Token[]=content.items.flatMap(item=>'str'in item&&item.str.trim()?[{text:item.str,x:item.transform[4],y:viewport.height-item.transform[5],width:item.width}]:[]);
      if(tokens.map(t=>t.text).join('').trim().length<20){
       onProgress('OCR local · página '+p+' de '+doc.numPages);
       if(!ocr){const {createWorker,OEM,PSM}=await import('tesseract.js');const base=new URL('/ocr/',window.location.origin).href;ocr=await createWorker('spa',OEM.LSTM_ONLY,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',workerBlobURL:false,cacheMethod:'none'});await ocr.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});}
       const scale=Math.min(2.5,2400/Math.max(viewport.width,viewport.height));const vp=page.getViewport({scale});
       const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
       const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar OCR.');
       try {await page.render({canvasContext:ctx,viewport:vp}).promise;check();const {data}=await ocr.recognize(canvas,{}, {blocks:true,text:true});
        tokens=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words.map(w=>({text:w.text,x:w.bbox.x0/scale,y:w.bbox.y1/scale,width:(w.bbox.x1-w.bbox.x0)/scale})))));ocrUsed=true;warning='Se utilizó OCR local. Comprueba cada póliza y cada importe contra el original.';
        if(!tokens.length)throw Error('OCR no pudo leer la página '+p+'. Importa una versión legible o Excel.');
       }finally{canvas.width=0;canvas.height=0;}
      }
      const pageLines=lines(tokens);
      agentSettlement ||= hasAgentSettlement(pageLines.map((l,i)=>({location:String(i),cells:l.items.map(t=>t.text)})));
      const grid=pdfGrid(pageLines,p,boundaries);boundaries=grid.boundaries;rows.push(...grid.rows);page.cleanup();
    }
    tables.push({name:'Tabla PDF',rows});
    warning=warning||'Comprueba las columnas y totales del PDF; los formatos de cada aseguradora pueden variar.';
  }finally{signal.removeEventListener('abort',cancel);await ocr?.terminate().catch(()=>{});await doc.destroy().catch(()=>{});}
 }else throw Error('Formato no admitido. Usa PDF, XLSX, CSV o TSV.');
 check();
 if(!tables.length||tables.some(t=>t.rows.length>MAX_ROWS))throw Error('No hay filas legibles o se superó el límite de 5.000 filas.');
 agentSettlement ||= tables.some(t=>hasAgentSettlement(t.rows));
 return {id,tables,warning,agentSettlement,ocrUsed};
}
