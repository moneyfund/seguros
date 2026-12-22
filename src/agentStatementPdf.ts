import {type AgentPayment,type PaymentAmounts,type PaymentGroup,paymentRows,paymentStatus,paymentCurrencies,statementMoney} from './agentStatement.ts';
import {statementLogos} from './statementLogos.ts';
import {pdfLiteral,textWidth,wrap} from './reportFormats.ts';

const navy='0.063 0.192 0.239',gold='0.788 0.612 0.192',ink='0.12 0.19 0.22',muted='0.32 0.40 0.42',pale='0.94 0.96 0.95',white='1 1 1',rule='0.86 0.90 0.89',warning='0.47 0.29 0.09';
const jpegHex=(s:string)=>Array.from(atob(s),ch=>ch.charCodeAt(0).toString(16).padStart(2,'0')).join('')+'>';
export function agentStatementPdf(p:AgentPayment):Uint8Array{
 const pages:{width:number;height:number;stream:string}[]=[];let ops:string[]=[],y=0,W=595,H=842;
 const imageKeys=['acos',...p.groups.map(g=>g.id).filter(id=>statementLogos[id])];
 const images=new Map(imageKeys.map((id,i)=>[id,{...statementLogos[id],key:'Im'+i}]));
 const box=(x:number,top:number,w:number,h:number,color:string)=>ops.push(color+' rg '+x+' '+(top-h)+' '+w+' '+h+' re f');
 const draw=(s:string,x:number,at:number,size=10,bold=false,color=ink)=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+color+' rg 1 0 0 1 '+x+' '+at+' Tm '+pdfLiteral(s)+' Tj ET');
 const right=(s:string,x:number,at:number,size=10,bold=false,color=ink)=>draw(s,x-textWidth(s,size,bold),at,size,bold,color);
 const text=(s:string,x:number,top:number,width:number,size=10,bold=false,color=ink,leading=size+3)=>{const a=wrap(s,width,size,bold);a.forEach((v,i)=>draw(v,x,top-size-i*leading,size,bold,color));return a.length*leading;};
 const logo=(id:string,x:number,top:number,w:number,h:number)=>{const i=images.get(id);if(!i)return;const factor=Math.min(w/i.width,h/i.height),iw=i.width*factor,ih=i.height*factor;ops.push('q '+iw+' 0 0 '+ih+' '+x+' '+(top-(h+ih)/2)+' cm /'+i.key+' Do Q');};
 const start=(landscape=false)=>{W=landscape?842:595;H=landscape?595:842;ops=[];logo('acos',32,H-22,143,40);right('ACOS  |  FINANZAS',W-32,H-35,11,true,navy);right('Estado de liquidación de comisiones',W-32,H-50,9,false,muted);box(32,H-72,W-64,2,gold);y=H-87;box(32,y,W-64,22,p.demo?'0.99 0.95 0.87':p.status==='published'?pale:'0.99 0.95 0.87');draw(paymentStatus(p),40,y-14,9,true,p.demo||p.status!=='published'?warning:navy);y-=33;};
 const finish=()=>{box(32,41,W-64,1,rule);draw('ACOS · Documento confidencial · No constituye comprobante de transferencia',32,25,8,false,muted);right('Página '+(pages.length+1),W-32,25,8,true,muted);pages.push({width:W,height:H,stream:ops.join('\n')});};
 const heading=(label:string)=>{box(32,y,531,24,navy);box(32,y,3,24,gold);draw(label,44,y-15,10,true,white);y-=24;};
 const amts=(label:string,a:PaymentAmounts,index:number,total=false)=>{box(32,y,531,22,total?pale:index%2?white:'0.98 0.98 0.98');draw(label,43,y-14,10,total,navy);right(statementMoney(a.NIO,'NIO'),426,y-14,10,total,navy);right(statementMoney(a.USD,'USD'),552,y-14,10,total,navy);y-=22;};
 const summaryHeader=()=>{box(32,y,531,22,pale);draw('Concepto',43,y-14,9,true,muted);right('Córdobas (NIO)',426,y-14,9,true,muted);right('Dólares (USD)',552,y-14,9,true,muted);y-=22;};
 start();y-=text('Liquidación individual de comisiones',32,y,531,22,true,navy,26)+4;
 y-=text('Agente: '+p.name,32,y,531,13,true,ink,16)+4;
 draw('Período: '+p.start+' al '+p.end+'  ·  '+p.count+' movimientos',32,y-10,10,false,muted);y-=24;
 heading('I. PERCEPCIONES POR ASEGURADORA');summaryHeader();
 p.groups.forEach((g,i)=>amts(g.name,g.share,i));amts('TOTAL PERCEPCIONES',p.perceptions,0,true);y-=12;
 heading('II. DEDUCCIONES AUTORIZADAS');summaryHeader();
 paymentRows(p).forEach((r,i)=>amts(r.label,r.amounts,i));amts('TOTAL DEDUCCIONES',p.deductions,0,true);y-=12;
 box(32,y,531,57,navy);box(32,y,4,57,gold);draw('III. NETO A RECIBIR',44,y-23,12,true,white);right('Córdobas (NIO)',426,y-16,8,false,white);right('Dólares (USD)',552,y-16,8,false,white);right(statementMoney(p.net.NIO,'NIO'),426,y-40,17,true,white);right(statementMoney(p.net.USD,'USD'),552,y-40,17,true,white);y-=69;
 for(const c of paymentCurrencies){const r=p.rates[c];if(!r)continue;const note=c+': participación '+(r.basisPoints!/100).toFixed(2)+'%; deducción '+(r.deductionBps!/100).toFixed(2)+'% sobre saldo positivo + '+statementMoney(r.fixedDeductionCents!,c)+(r.note?' · '+r.note:'');const h=wrap(note,531,8).length*11;if(y-h<105){finish();start();}y-=text(note,32,y,531,8,false,muted,11)+4;}
 if(y<105){finish();start();}y-=text('Montos por moneda original. No se aplica un tipo de cambio no autorizado.',32,y,531,8,false,muted,11)+12;
 const signTop=y-14;['Elaborado por','Revisado por','Autorizado por','Recibí conforme'].forEach((v,i)=>{const x=32+i*136;box(x,signTop,122,1,rule);draw(v,x,signTop-12,8,false,muted);});finish();

 const widths=[75,172,124,104,44,81,86,92];const headers=['Fecha','Cliente / asegurado','Póliza','Recibo / ref.','Moneda','Prima','Comisión recibida','Comisión agente'];
 const detailPage=()=>{start(true);draw('Detalle de pólizas por aseguradora',32,y-16,16,true,navy);y-=25;y-=text(p.name+' · '+p.start+' al '+p.end,32,y,W-64,10,true,muted,13)+9;};
 const carrierHeader=(g:PaymentGroup,continuation=false)=>{box(32,y,W-64,40,pale);box(32,y,3,40,gold);box(42,y-4,117,32,white);logo(g.id,47,y-6,107,28);draw(g.name+(continuation?' · continuación':''),174,y-16,12,true,navy);draw(g.lines.length+' movimientos · comisiones en moneda original',174,y-29,8.5,false,muted);y-=40;box(32,y,W-64,24,navy);let x=32;headers.forEach((v,i)=>{text(v,x+6,y-5,widths[i]-12,8,true,white,10);x+=widths[i];});y-=24;};
 const groupSubtotal=(g:PaymentGroup)=>{for(const c of paymentCurrencies){if(!g.lines.some(l=>l.currency===c))continue;box(32,y,W-64,20,pale);draw('Subtotal '+g.name+' · '+c,43,y-15,9,true,navy);right(statementMoney(g.gross[c],c),W-32-92-7,y-15,10,true,navy);right(statementMoney(g.share[c],c),W-40,y-15,10,true,navy);y-=20;}y-=10;};
 detailPage();
 for(const g of p.groups){
  const makeCells=(l:PaymentGroup['lines'][number])=>[l.date||'—',l.client||'—',l.policyNumber,l.reference||'—',l.currency,l.premiumCents==null?'—':statementMoney(l.premiumCents,l.currency),statementMoney(l.grossCents,l.currency),statementMoney(l.shareCents,l.currency)];
  const rowHeight=(cells:string[])=>Math.max(19,...cells.map((s,j)=>wrap(s,widths[j]-12,8.5,j===2||j===7).length*11+8));
  const groupHeight=64+g.lines.reduce((n,l)=>n+rowHeight(makeCells(l)),0)+20*paymentCurrencies.filter(c=>g.lines.some(l=>l.currency===c)).length+10;
  if(y<137||(groupHeight<=370&&y-groupHeight<56)){finish();detailPage();}
  carrierHeader(g);
  for(let i=0;i<g.lines.length;i++){
   const l=g.lines[i],cells=makeCells(l);
   const h=rowHeight(cells);
   const last=i===g.lines.length-1;const subtotalHeight=last?20*paymentCurrencies.filter(c=>g.lines.some(l=>l.currency===c)).length+10:0;
   if(y-h-subtotalHeight<56){finish();detailPage();carrierHeader(g,true);}
   box(32,y,W-64,h,i%2?white:'0.97 0.98 0.98');let x=32;
   cells.forEach((s,j)=>{const bold=j===2||j===7;if(j>=5&&textWidth(s,8.5,bold)<=widths[j]-12)right(s,x+widths[j]-6,y-13,8.5,bold,navy);else text(s,x+6,y-5,widths[j]-12,8.5,bold,ink,11);x+=widths[j];});
   y-=h;
  }
  groupSubtotal(g);
 }
 if(y<88){finish();detailPage();}
 y-=text('La prima es la informada en el documento de origen; “—” indica que no se recibió el dato. Ajustes y reversiones conservan su signo.',32,y,W-64,8.5,false,muted,12);finish();

 const objects=['<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const refs:string[]=[];for(const i of images.values()){const data=jpegHex(i.base64);objects.push('<< /Type /XObject /Subtype /Image /Width '+i.width+' /Height '+i.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+data.length+' >>\nstream\n'+data+'\nendstream');refs.push('/'+i.key+' '+objects.length+' 0 R');}
 const kids:number[]=[];for(const page of pages){const id=objects.length+1;kids.push(id);objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+page.width+' '+page.height+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << '+refs.join(' ')+' >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+page.stream.length+' >>\nstream\n'+page.stream+'\nendstream');}
 objects[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(n=>n+' 0 R').join(' ')+'] >>';
 let out='%PDF-1.4\n';const offsets=[0];objects.forEach((o,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const pos=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n';
 return new TextEncoder().encode(out);
}
