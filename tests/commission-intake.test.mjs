import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDocuments,demoPolicies,newDemoCut,resolveDemo,demoExpected} from '../src/commissionDemo.ts';
import {makeDemoFile} from '../src/commissionDemoFiles.ts';
import {parseDelimited,reconcile,calculate,sourceBalance} from '../src/commissionEngine.ts';
import {proposeDocument,proposalIssues,acceptProposal} from '../src/commissionIntake.ts';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {lines,pdfGrid} from '../src/commissionPdfGrid.ts';
import ExcelJS from 'exceljs';
test('all five synthetic documents detect insurer, currency, total and columns automatically, then yield the expected close',async()=>{
 const sources=[],movements=[];
 for(const d of demoDocuments){
  const f=await makeDemoFile(d);const bytes=await f.arrayBuffer();let rows=[];
  if(d.format==='pdf'){const doc=await getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true}).promise;try{let bounds;for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),v=p.getViewport({scale:1}),c=await p.getTextContent();const g=pdfGrid(lines(c.items.filter(i=>'str'in i&&i.str.trim()).map(i=>({text:i.str,x:i.transform[4],y:v.height-i.transform[5],width:i.width}))),n,bounds);bounds=g.boundaries;rows.push(...g.rows);}}finally{await doc.destroy();}}
  else if(d.format==='csv')rows=parseDelimited(new TextDecoder().decode(bytes));
  else {const wb=new ExcelJS.Workbook();await wb.xlsx.load(bytes);wb.worksheets[0].eachRow((r,i)=>rows.push({location:'Hoja · fila '+i,cells:Array.from({length:r.cellCount},(_,j)=>r.getCell(j+1).text)}));}
  const p=proposeDocument(d.name,{id:d.name,tables:[{name:'Datos',rows}],warning:'',agentSettlement:false,ocrUsed:false});
  assert.deepEqual(proposalIssues(p),[],d.name+JSON.stringify({p,issues:proposalIssues(p)}));const a=acceptProposal(p);assert.equal(a.source.insurerId,d.insurerId);assert.equal(a.source.currency,d.currency);assert.equal(a.source.expectedCents,d.expectedCents);assert.equal(a.movements.length,d.rows.length);sources.push(a.source);movements.push(...a.movements);
 }
 let cut=reconcile({...newDemoCut(),sources,movements},demoPolicies);assert.equal(cut.movements.filter(m=>m.decision==='pending').length,5);assert.equal(cut.movements.filter(m=>m.decision==='policy').length,100);assert.equal(calculate(cut,demoPolicies).errors.length>0,true);
 cut=resolveDemo(cut);const calc=calculate(cut,demoPolicies);assert.deepEqual(calc.errors,[]);assert.equal(new Set(calc.statements.filter(s=>s.uid!=='__brokerage__').map(s=>s.uid)).size,5);assert.equal(calc.statements.filter(s=>s.currency==='USD').reduce((n,s)=>n+s.netCents,0),demoExpected.USD.netCents);assert.ok(sources.every(s=>sourceBalance(cut,s).difference===0));
});
const file=(rows,extra={})=>({id:'fixture',tables:[{name:'Datos',rows:rows.map((cells,i)=>({location:'Fila '+i,cells}))}],warning:'',agentSettlement:false,...extra});
test('missing totals or currencies are never replaced by the sum of parsed values; confirm only missing fields',()=>{
 const p=proposeDocument('reporte-INISER.csv',file([['Fecha','Póliza','Comisión'],['2026-12-01','POL-001','25']]));
 assert.equal(p.insurerId,'iniser');assert.equal(p.expected,'');assert.equal(p.currency,'');assert.ok(proposalIssues(p).length);assert.throws(()=>acceptProposal(p));
 const q={...p,expected:'25',currency:'USD'};assert.equal(acceptProposal(q).source.expectedCents,2500);
});
test('agent statements, mixed currencies and uncertain commission columns cannot be silently accepted',()=>{
 const p=proposeDocument('INISER-USD.csv',file([['Total declarado','25'],['Póliza','Comisión','Comisión pagada'],['POL-001','25','25']]));
 assert.ok(proposalIssues(p).some(x=>x.includes('columnas')));
 const q=proposeDocument('INISER.csv',file([['Total declarado','25'],['Póliza','Comisión'],['POL-001','$25'],['POL-002','C$30']]));
 assert.ok(q.metadataConflict);assert.throws(()=>acceptProposal({...q,currency:'USD'}));
 const r=proposeDocument('INISER-USD.csv',file([['Total declarado','25'],['Póliza','Comisión'],['POL-001','25']],{agentSettlement:true}));
 assert.throws(()=>acceptProposal(r),/liquidación de agente/);
});
test('OCR and unexplained omitted rows require explicit review; footer totals are read from commission not premium',()=>{
 const p=proposeDocument('INISER-USD.csv',file([['Póliza','Prima','Comisión'],['POL-001','125','25'],['Total','125','25']],{ocrUsed:true}));
 assert.equal(p.expected,'25.00');assert.throws(()=>acceptProposal(p),/Verifica/);
 const q=acceptProposal({...p,confirmed:true,reason:'Comparado con documento original'});assert.equal(q.movements.length,1);assert.equal(q.source.expectedCents,2500);
});
