import type {DemoDocument} from './commissionDemo';
export const demoHeaders=['Fecha','Poliza','Cliente','Recibo','Prima','Comision'];
export const demoCells=(d:DemoDocument)=>d.rows.map(r=>[r.date,r.policy,r.client,r.reference,(r.premiumCents/100).toFixed(2),(r.grossCents/100).toFixed(2)]);
// Simple text-table source PDF, not a counterfeit insurer document. Explicitly marked fictitious.
export function demoPdf(d:DemoDocument){
 const escape=(s:string)=>s.replace(/([\\()])/g,'\\$1');
 const text=(s:string,x:number,y:number,n=10)=>'BT /F1 '+n+' Tf 1 0 0 1 '+x+' '+y+' Tm ('+escape(s)+') Tj ET';
 const x=[30,121,246,405,530,650],ops=[text('SIMULACION ACOS - DATOS FICTICIOS - NO VALIDO',30,560,17),text(d.insurerId.toUpperCase()+' / '+d.currency+' / Periodo noviembre 2026 / Total declarado: '+(d.expectedCents/100).toFixed(2),30,534,11)];
 ops.push('0.92 0.95 0.95 rg 24 494 790 25 re f 0 0 0 rg');
 demoHeaders.forEach((v,i)=>ops.push(text(v,x[i],504,11)));
 demoCells(d).forEach((r,i)=>{const y=482-i*20;if(i%2===0)ops.push('0.96 0.97 0.97 rg 24 '+(y-5)+' 790 19 re f 0 0 0 rg');r.forEach((v,j)=>ops.push(text(v,x[j],y)));});
 const stream=ops.join('\n'),objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let out='%PDF-1.4\n';const offsets=[0];objects.forEach((obj,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});const position=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+position+'\n%%EOF\n';
 return new TextEncoder().encode(out);
}
export async function makeDemoFile(d:DemoDocument):Promise<File>{
 if(d.format==='pdf')return new File([demoPdf(d)],d.name,{type:'application/pdf'});
 if(d.format==='csv')return new File([[['Aseguradora',d.insurerId],['Moneda',d.currency],['Total declarado',(d.expectedCents/100).toFixed(2)],demoHeaders,...demoCells(d)].map(r=>r.join(';')).join('\r\n')],d.name,{type:'text/csv'});
 const {default:ExcelJS}=await import('exceljs');
 const wb=new ExcelJS.Workbook();wb.created=new Date('2026-11-30T00:00:00Z');wb.modified=wb.created;wb.creator='ACOS - SIMULACION';const ws=wb.addWorksheet('SIMULACION NO VALIDA');
 ws.addRow(['ACOS - SIMULACION - DATOS FICTICIOS - NO VALIDA']);ws.addRow(['Total declarado',d.expectedCents/100,d.currency]);ws.addRow(demoHeaders);
 for(const r of demoCells(d))ws.addRow(r);
 ws.getRow(3).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF164851'}};ws.columns.forEach((c,i)=>{c.width=[16,25,28,25,14,14][i]||15;});
 const bytes=await wb.xlsx.writeBuffer();return new File([new Uint8Array(bytes)],d.name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export function downloadDemoFile(file:File){const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
