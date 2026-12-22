import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,findHeader,importRows,parseDelimited,reconcile,sourceBalance,suggestColumns} from '../src/commissionEngine.ts';
import {createDemoStore,demoChecks,demoDocuments,demoExpected,demoMembers,demoPolicies,demoExpectedCounts,newDemoCut,resolveDemo} from '../src/commissionDemo.ts';
import {makeDemoFile} from '../src/commissionDemoFiles.ts';
import {lines,pdfGrid} from '../src/commissionPdfGrid.ts';
import ExcelJS from 'exceljs';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

async function extractFixture(){
 const sources=[],movements=[];
 for(const d of demoDocuments){
  const f=await makeDemoFile(d);
  const bytes=await f.arrayBuffer();
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  let rows=[];
  if(d.format==='pdf'){
   const doc=await getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true}).promise;
   try{let bounds;for(let p=1;p<=doc.numPages;p++){const page=await doc.getPage(p),vp=page.getViewport({scale:1});const content=await page.getTextContent();const l=lines(content.items.filter(i=>'str'in i&&i.str.trim()).map(i=>({text:i.str,x:i.transform[4],y:vp.height-i.transform[5],width:i.width})));const grid=pdfGrid(l,p,bounds);bounds=grid.boundaries;rows.push(...grid.rows);}}finally{await doc.destroy();}
  }else if(d.format==='csv')rows=parseDelimited(new TextDecoder().decode(bytes));
  else {const wb=new ExcelJS.Workbook();await wb.xlsx.load(bytes);wb.worksheets[0].eachRow((r,i)=>rows.push({location:'Hoja · fila '+i,cells:Array.from({length:r.cellCount},(_,j)=>r.getCell(j+1).text)}));}
  const h=findHeader(rows),map=suggestColumns(rows[h].cells);
  const s={id,name:d.name,insurerId:d.insurerId,currency:d.currency,expectedCents:d.expectedCents};
  const parsed=importRows(rows,s,map,h+1);
  assert.equal(parsed.issues.length,0,d.name+JSON.stringify(parsed.issues));assert.equal(parsed.movements.length,d.rows.length,d.name);
  assert.deepEqual(parsed.movements.map(m=>[m.policyNumber,m.reference,m.grossCents,m.premiumCents]),d.rows.map(r=>[r.policy,r.reference,r.grossCents,r.premiumCents]),d.name);
  sources.push(s);movements.push(...parsed.movements);
 }
 return reconcile({...newDemoCut(),sources,movements},demoPolicies);
}
test('five generated PDF/CSV/XLSX files parse correctly and the original errors block publication',async()=>{
 const cut=await extractFixture();
 assert.equal(demoPolicies.length,demoExpectedCounts.policies);
 assert.equal(demoMembers.length,5);
 assert.equal(cut.sources.length,5);assert.equal(cut.movements.length,105);
 assert.equal(cut.movements.filter(m=>m.decision==='pending').length,5);
 assert.equal(sourceBalance(cut,cut.sources[0]).difference,2500);
 assert.ok(calculate(cut,demoPolicies).errors.length);
 assert.ok(cut.movements.some(m=>m.grossCents===-1800));
 assert.ok(cut.movements.some(m=>m.grossCents===0));
 assert.equal(cut.movements.filter(m=>m.reference==='REC-MF-ADICIONAL')[0].decision,'policy');
});
test('guided resolution, independent control, sandbox approval & double import lock',async()=>{
 const initial=await extractFixture(),cut=resolveDemo(initial);
 assert.equal(cut.movements.filter(m=>m.decision==='excluded').length,1);
 assert.equal(cut.movements.filter(m=>m.decision==='brokerage').length,1);
 assert.equal(cut.movements.filter(m=>m.decision==='pending').length,0);
 const result=calculate(cut,demoPolicies);assert.deepEqual(result.errors,[]);
 assert.equal(result.statements.filter(s=>s.uid!=='__brokerage__').length,10);
 assert.ok(demoChecks(cut,result.statements).every(c=>c.passed));
 for(const currency of ['USD','NIO'])for(const [field,value] of Object.entries(demoExpected[currency]))assert.equal(result.statements.filter(s=>s.currency===currency).reduce((n,s)=>n+s[field],0),value,currency+' '+field);
 const store=createDemoStore(),saved=await store.saveCut(cut,'demo-user'),published=await store.publishCut(saved,result.statements,'demo-user');
 assert.equal(published.status,'published');assert.equal((await store.getPublished(published)).length,11);
 const next=await store.saveCut({...cut,id:'simulacion-other',revision:0},'demo-user');
 await assert.rejects(store.publishCut(next,result.statements,'demo-user'),/ya está liquidado/);
 await assert.rejects(store.saveCut({...cut,id:'production-test'},'demo-user'),/solo admite/);
 const fresh=createDemoStore();assert.deepEqual(await fresh.listCuts(),[]);
});
