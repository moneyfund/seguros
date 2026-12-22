import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,reconcile,importRows,suggestColumns} from '../src/commissionEngine.ts';
import {demoDocuments,demoPolicies,newDemoCut,demoMembers,resolveDemo,demoExpected} from '../src/commissionDemo.ts';
import {buildAgentPayment,groupSettlements,paymentStatus} from '../src/agentStatement.ts';
import {agentStatementPdf} from '../src/agentStatementPdf.ts';
import {agentStatementWorkbook} from '../src/agentStatementWorkbook.ts';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import ExcelJS from 'exceljs';
import {writeFileSync} from 'node:fs';
function scenario(){
 const sources=[],movements=[];const headers=['Fecha','Poliza','Cliente','Recibo','Prima','Comision'];
 for(const d of demoDocuments){const s={id:d.name,name:d.name,insurerId:d.insurerId,currency:d.currency,expectedCents:d.expectedCents};sources.push(s);const rows=d.rows.map((r,i)=>({location:String(i+1),cells:[r.date,r.policy,r.client,r.reference,String(r.premiumCents/100),String(r.grossCents/100)]}));movements.push(...importRows(rows,s,suggestColumns(headers),0).movements);}
 const cut=resolveDemo(reconcile({...newDemoCut(),sources,movements},demoPolicies));const result=calculate(cut,demoPolicies);assert.deepEqual(result.errors,[]);return {cut,statements:result.statements};
}
test('one agent payment combines both currencies and groups by insurer, without losing reversals or original premiums',()=>{
 const {cut,statements}=scenario();const groups=groupSettlements(statements).filter(g=>g[0].uid!=='__brokerage__');assert.equal(groups.length,5);
 const payments=groups.map(g=>buildAgentPayment(cut,g,demoMembers.find(m=>m.uid===g[0].uid).displayName,true));
 for(const p of payments){assert.equal(p.groups.length,5);assert.deepEqual(p.groups.map(g=>g.id),['iniser','america','lafise','assa','mapfre']);assert.ok(p.groups.every(g=>g.lines.every(l=>l.insurerId===g.id&&typeof l.premiumCents==='number')));assert.match(paymentStatus(p),/NO VÁLIDO PARA PAGO/);}
 for(const c of ['USD','NIO']){assert.equal(payments.reduce((n,p)=>n+p.net[c],0),demoExpected[c].netCents);assert.equal(payments.reduce((n,p)=>n+p.deductions[c],0),demoExpected[c].deductionCents);assert.equal(payments.reduce((n,p)=>n+p.perceptions[c],0),demoExpected[c].shareCents);}
 assert.equal(payments.reduce((n,p)=>n+p.count,0),103);assert.ok(payments.some(p=>p.groups.some(g=>g.lines.some(l=>l.grossCents<0))));
 assert.throws(()=>buildAgentPayment(cut,[groups[0][0],groups[1][0]],'Invalido',true));
});
test('PDF uses the three-part order, both currencies, five insurer logos, and preserves policy details',async()=>{
 const {cut,statements}=scenario();const p=buildAgentPayment(cut,statements.filter(s=>s.uid===demoMembers[0].uid),demoMembers[0].displayName,true);
 const bytes=agentStatementPdf(p);if(process.env.ACOS_PREVIEW_PDF)writeFileSync(process.env.ACOS_PREVIEW_PDF,bytes);
 const doc=await getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true}).promise;try{assert.ok(doc.numPages>=2);const pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const c=await page.getTextContent();pages.push(c.items.filter(x=>'str'in x).map(x=>x.str).join(' '));}
 const first=pages[0];assert.ok(first.indexOf('I. PERCEPCIONES')<first.indexOf('II. DEDUCCIONES'));assert.ok(first.indexOf('II. DEDUCCIONES')<first.indexOf('III. NETO A RECIBIR'));assert.match(first,/Córdobas/);assert.match(first,/Dólares/);
 const detail=pages.slice(1).join(' ');for(const g of p.groups){assert.ok(detail.includes(g.name));for(const l of g.lines){assert.ok(detail.includes(l.policyNumber),l.policyNumber);}}assert.ok(pages.every(v=>v.includes('NO VÁLIDO PARA PAGO')));assert.equal((new TextDecoder().decode(bytes).match(/\/Subtype \/Image/g)||[]).length,6);
 }finally{await doc.destroy();}
});
test('Excel includes the payment order and numeric NIO/USD amounts, with a logo and detail sheet per insurer',async()=>{
 const {cut,statements}=scenario();const p=buildAgentPayment(cut,statements.filter(s=>s.uid===demoMembers[1].uid),demoMembers[1].displayName,true);
 const buffer=await agentStatementWorkbook(p);const wb=new ExcelJS.Workbook();await wb.xlsx.load(buffer);assert.equal(wb.worksheets.length,6);assert.equal(wb.worksheets[0].getImages().length,1);
 const sheet=wb.worksheets[0];const row=sheet.getRows(1,sheet.rowCount).find(r=>r.getCell(1).text==='III. NETO A RECIBIR');assert.equal(row.getCell(2).value,p.net.NIO/100);assert.equal(row.getCell(3).value,p.net.USD/100);
 for(const ws of wb.worksheets.slice(1))assert.equal(ws.getImages().length,1);
});
