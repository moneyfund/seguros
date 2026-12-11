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

test('executive dashboard embeds official logo and native charts with filters and separate currencies',()=>{
 const x={title:'Estado de comisiones',subtitle:'Período',notes:[],headers:['Agente','Aseguradora','Moneda','Comisión registrada','Abonado acumulado','Saldo pendiente','Estado'],rows:[['Ana','A & B','USD',125,50,75,'Parcial'],['Luis','=1+1','NIO',800,800,0,'Pagada']],totals:[],summary:{count:'2 registros',columns:['Moneda','Comisión registrada','Abonado acumulado','Saldo pendiente'],rows:[['USD',125,50,75],['NIO',800,800,0]]}};
 const b=new TextDecoder().decode(workbook(x));
 assert.match(b,/xl\/media\/acos-logo\.png/);
 assert.match(b,/xl\/drawings\/drawing1\.xml/);
 assert.match(b,/<c:doughnutChart>/);
 assert.match(b,/<c:barChart>/);
 assert.match(b,/COMISIONES · USD/);
 assert.match(b,/COMISIONES · NIO/);
 assert.match(b,/<c:f>Resumen!\$D\$\d+:\$D\$\d+<\/c:f>/);
 assert.match(b,/<c:v>125<\/c:v>/);
 assert.match(b,/<c:v>800<\/c:v>/);
 assert.match(b,/A &amp; B/);
 assert.match(b,/<autoFilter ref="A5:G7"/);
 assert.ok(!b.includes('<f>'));
 const empty=new TextDecoder().decode(workbook({...x,rows:[],summary:{...x.summary,rows:[['USD',0,0,0],['NIO',0,0,0]]}}));
 assert.ok(empty.includes('SIN MOVIMIENTOS'));
 assert.ok(!empty.includes('<c:barChart>'));
 assert.ok(!empty.includes('<c:doughnutChart>'));
});
test('policy dashboard graphs real premiums separately and retains missing amounts and policy numbers',()=>{
 const x={title:'Pólizas del cliente',subtitle:'Historial',notes:[],headers:['Número de póliza','Aseguradora','Tipo de seguro','Estado de vigencia','Moneda','Prima'],rows:[['0001','A','Vehicular','Vigente','USD',25.5],['0002','A','Vehicular','Vigente','NIO',100],['0003','B','Vida','Vencida','USD','Sin registrar']],totals:[],summary:{count:'3 pólizas',columns:['Moneda','Prima total'],rows:[['USD',25.5],['NIO',100]]}};
 const b=new TextDecoder().decode(workbook(x));
 assert.match(b,/PÓLIZAS POR TIPO DE SEGURO/);
 assert.match(b,/PRIMAS POR ASEGURADORA · USD/);
 assert.match(b,/PRIMAS POR ASEGURADORA · NIO/);
 assert.match(b,/<c:v>25.5<\/c:v>/);
 assert.match(b,/<c:v>100<\/c:v>/);
 assert.match(b,/<t xml:space="preserve">0001<\/t>/);
 assert.match(b,/<t xml:space="preserve">Sin registrar<\/t>/);
});
