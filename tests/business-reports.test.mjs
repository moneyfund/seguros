import test from 'node:test';
import assert from 'node:assert/strict';
import {pdf,workbook} from '../src/reportFormats.ts';
const report={title:'Expediente de José',subtitle:'Período 2026',notes:['Confidencial'],profile:[['Nombre','José García']],headers:['Póliza','Prima'],rows:[['=1+1',15.25],...Array.from({length:100},(_,i)=>['P-'+i,i])],totals:['USD 15.25']};
test('PDF is paginated, uses byte offsets and does not interpolate malicious text',()=>{
 const content=new TextDecoder().decode(pdf(report));
 assert.ok(content.startsWith('%PDF-1.4'));
 assert.ok(Number(content.match(/\/Count (\d+) /)[1])>1);
 const offset=Number(content.match(/startxref\n(\d+)/)[1]);assert.equal(content.slice(offset,offset+4),'xref');
 assert.ok(!content.includes('=1+1'));
});
test('XLSX is a real ZIP and keeps user text as inline string, not formula',()=>{
 const bytes=workbook(report);const text=new TextDecoder().decode(bytes);
 assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);
 assert.ok(text.includes('xl/worksheets/sheet2.xml'));
 assert.ok(/t="inlineStr"(?: s="\d+")?><is><t xml:space="preserve">=1\+1/.test(text));
 assert.ok(text.includes('<v>15.25</v>'));
 assert.ok(!text.includes('<f>'));
});
test('date filtering is inclusive, supports open endpoints, and rejects impossible dates',async()=>{
 const {readFileSync}=await import('node:fs');
 const math=readFileSync(new URL('../src/operationMath.ts',import.meta.url),'utf8');
 const {stripTypeScriptTypes}=await import('node:module');
 const helper=readFileSync(new URL('../src/reportPeriod.ts',import.meta.url),'utf8').replace("import {dateOnly} from './operationMath';",math);
 const {validPeriod,overlaps}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(helper)).toString('base64'));
 assert.equal(validPeriod({from:'2026-02-30',to:''}),false);
 assert.equal(validPeriod({from:'2026-12-31',to:'2026-01-01'}),false);
 assert.equal(overlaps('2026-01-01','2026-12-31',{from:'2026-12-31',to:'2027-01-01'}),true);
 assert.equal(overlaps('2026-01-01','2026-12-30',{from:'2026-12-31',to:''}),false);
 assert.equal(overlaps('2026-01-01','2026-03-01',{from:'',to:'2026-01-01'}),true);
});

test('professional reports preserve numeric summary, styled rows and frozen filtered details',()=>{
 const r={...report,metadata:[['Período','2026']],summary:{count:'101 registros',columns:['Moneda','Comisión','Abonado','Saldo'],rows:[['USD',20.25,5,15.25],['NIO',0,0,0]]}};
 const book=new TextDecoder().decode(workbook(r));
 assert.match(book,/<mergeCells count="/);
 assert.match(book,/<pane ySplit="5" topLeftCell="A6"/);
 assert.match(book,/<autoFilter ref="A5:B106"/);
 assert.match(book,/<v>20.25<\/v>/);
 assert.match(book,/showGridLines="0"/);
 assert.match(new TextDecoder().decode(pdf(r)),/0\.144 0 0 -0\.144/);
});
