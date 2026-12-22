import {type AgentPayment,paymentCurrencies,paymentRows,paymentStatus} from './agentStatement.ts';
import {statementLogos} from './statementLogos.ts';
export async function agentStatementWorkbook(p:AgentPayment):Promise<Uint8Array>{
 const {default:ExcelJS}=await import('exceljs');const wb=new ExcelJS.Workbook();wb.creator='ACOS Seguros';
 const color='FF10313D',gold='FFC99C31',pale='FFEDF3F2',ink='FF163F48';
 const fill=(argb:string)=>({type:'pattern' as const,pattern:'solid' as const,fgColor:{argb}});
 const header=(row:import('exceljs').Row)=>{row.height=25;row.font={bold:true,color:{argb:'FFFFFFFF'}};row.fill=fill(color);row.alignment={vertical:'middle',wrapText:true};};
 const total=(row:import('exceljs').Row)=>{row.height=24;row.font={bold:true,color:{argb:ink}};row.fill=fill(pale);};
 const logo=(ws:import('exceljs').Worksheet,id:string,maxW:number,maxH:number)=>{const l=statementLogos[id];if(!l)return;const scale=Math.min(maxW/l.width,maxH/l.height);const i=wb.addImage({base64:'data:image/jpeg;base64,'+l.base64,extension:'jpeg'});ws.addImage(i,{tl:{col:0.1,row:0.15},ext:{width:l.width*scale,height:l.height*scale}});};
 const base=(ws:import('exceljs').Worksheet,n:number,title:string,id:string)=>{ws.views=[{showGridLines:false}];ws.getRow(1).height=48;ws.mergeCells(1,2,1,n);ws.getCell('B1').value=title;ws.getCell('B1').font={bold:true,size:16,color:{argb:ink}};ws.getCell('B1').alignment={vertical:'middle',wrapText:true};logo(ws,id,140,52);ws.mergeCells(2,1,2,n);ws.getCell('A2').value=paymentStatus(p);ws.getCell('A2').font={bold:true,color:{argb:color}};ws.getCell('A2').fill=fill('FFFFF4DB');ws.mergeCells(3,1,3,n);ws.getCell('A3').value=p.name+' · '+p.start+' al '+p.end;ws.getRow(3).height=23;};
 const s=wb.addWorksheet('Liquidación');s.columns=[{width:44},{width:24},{width:24}];base(s,3,'ACOS · Liquidación de comisiones','acos');
 const moneyRow=(label:string,amounts:Record<'USD'|'NIO',number>,isTotal=false)=>{const row=s.addRow([label,amounts.NIO/100,amounts.USD/100]);row.getCell(2).numFmt='"C$ "#,##0.00;[Red]-"C$ "#,##0.00';row.getCell(3).numFmt='"$ "#,##0.00;[Red]-"$ "#,##0.00';if(isTotal)total(row);};
 header(s.addRow(['I. PERCEPCIONES','Córdobas (NIO)','Dólares (USD)']));
 for(const g of p.groups)moneyRow(g.name,g.share);moneyRow('TOTAL PERCEPCIONES',p.perceptions,true);s.addRow([]);
 header(s.addRow(['II. DEDUCCIONES','Córdobas (NIO)','Dólares (USD)']));paymentRows(p).forEach(r=>moneyRow(r.label,r.amounts));moneyRow('TOTAL DEDUCCIONES',p.deductions,true);s.addRow([]);
 moneyRow('III. NETO A RECIBIR',p.net,true);const net=s.lastRow!;net.fill=fill(color);net.font={bold:true,color:{argb:'FFFFFFFF'},size:13};net.height=32;
 for(const c of paymentCurrencies){const r=p.rates[c];if(!r)continue;const row=s.addRow([c+': participación '+(r.basisPoints!/100)+'% · deducción '+(r.deductionBps!/100)+'% + importe fijo',r.note]);s.mergeCells(row.number,2,row.number,3);row.alignment={wrapText:true,vertical:'middle'};row.height=44;}
 s.addRow(['Montos en moneda original. No acredita transferencia.']);
 for(const [i,g] of p.groups.entries()){
  const ws=wb.addWorksheet((g.name.replace(/[\\/?*\[\]:]/g,'').slice(0,25)||'Aseguradora')+' '+(i+1));ws.columns=[{width:20},{width:36},{width:27},{width:23},{width:12},{width:17},{width:20},{width:20}];base(ws,8,g.name+' · Detalle de pólizas',g.id);header(ws.addRow(['Fecha','Cliente / asegurado','Póliza','Recibo / ref.','Moneda','Prima','Comisión recibida','Comisión agente']));ws.views=[{state:'frozen',ySplit:4,showGridLines:false}];
  for(const l of g.lines){const r=ws.addRow([l.date,l.client,l.policyNumber,l.reference,l.currency,l.premiumCents==null?'—':l.premiumCents/100,l.grossCents/100,l.shareCents/100]);r.height=23;r.alignment={vertical:'middle',wrapText:true};if(r.number%2===0)r.fill=fill('FFF5F8F7');for(let j=6;j<=8;j++)r.getCell(j).numFmt='#,##0.00;[Red]-#,##0.00';}
  ws.autoFilter={from:'A4',to:'H'+(4+g.lines.length)};for(const c of paymentCurrencies){if(!g.lines.some(l=>l.currency===c))continue;const r=ws.addRow(['Subtotal '+c,'','','',c,'',g.gross[c]/100,g.share[c]/100]);total(r);r.getCell(7).numFmt=r.getCell(8).numFmt='#,##0.00;[Red]-#,##0.00';}
 }
 const b=await wb.xlsx.writeBuffer();return new Uint8Array(b);
}
