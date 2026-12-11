// Dependency-free, local-only report formats. Untrusted strings stay text in Excel.
export type Cell = string | number;
export type Report = {title:string;subtitle:string;notes:string[];profile?:[string,string][];headers:string[];rows:Cell[][];totals:string[]};
const enc=new TextEncoder();
const xml=(v:string)=>v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function crc32(b:Uint8Array){let c=0xffffffff;for(const n of b){c^=n;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zip(files:Record<string,string>){
 const parts:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
 for(const [name,value] of Object.entries(files)){const n=enc.encode(name),b=enc.encode(value),crc=crc32(b);const h=new Uint8Array(30+n.length),c=new Uint8Array(46+n.length),d=new DataView(h.buffer),e=new DataView(c.buffer);
 d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint32(14,crc,true);d.setUint32(18,b.length,true);d.setUint32(22,b.length,true);d.setUint16(26,n.length,true);h.set(n,30);
 e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint32(16,crc,true);e.setUint32(20,b.length,true);e.setUint32(24,b.length,true);e.setUint16(28,n.length,true);e.setUint32(42,offset,true);c.set(n,46);
 parts.push(h,b);central.push(c);offset+=h.length+b.length;centralSize+=c.length;
 }
 const end=new Uint8Array(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,central.length,true);d.setUint16(10,central.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
 const result=new Uint8Array(offset+centralSize+22);let at=0;for(const b of [...parts,...central,end]){result.set(b,at);at+=b.length;}return result;
}
const col=(i:number):string=>i<26?String.fromCharCode(65+i):col(Math.floor(i/26)-1)+col(i%26);
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
function sheet(rows:Cell[][],header:number){const count=Math.max(...rows.map(r=>r.length));return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="'+ns+'"><cols>'+Array.from({length:count},(_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(header<0&&i===0?110:Math.min(48,Math.max(15,...rows.slice(0,1000).map(r=>String(r[i]??'').length+3))))+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{const ref=col(j)+(i+1),style=i===header?' s="1"':'';return typeof v==='number'&&Number.isFinite(v)?'<c r="'+ref+'"'+style+'><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+xml(String(v))+'</t></is></c>';}).join('')+'</row>').join('')+'</sheetData>'+(header===0&&rows.length>1?'<autoFilter ref="A1:'+col(count-1)+rows.length+'"/>':'')+'</worksheet>';}
export function workbook(r:Report){
 const overview:Cell[][]=[['ACOS | Correduría de Seguros y Fianzas'],[r.title],[r.subtitle],...r.notes.map(x=>[x]),...r.totals.map(x=>[x])];
 // Personal data is included only if explicitly supplied by the dossier report.
 if(r.profile)overview.push([], ...r.profile);
 const rel='http://schemas.openxmlformats.org/package/2006/relationships', office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 return zip({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+office+'"><sheets><sheet name="Resumen" sheetId="1" r:id="rId1"/><sheet name="Detalle" sheetId="2" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+office+'/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="'+office+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123D43"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0"/><xf fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':sheet(overview,-1),'xl/worksheets/sheet2.xml':sheet([r.headers,...r.rows],0)});
}
// PDF uses standard Helvetica/WinAnsi with octal-escaped text and ASCII byte offsets.
function pdfLiteral(value:string){return '('+Array.from(value.normalize('NFC')).map(c=>{let n=c.codePointAt(0)!;if(n===0x20ac)n=128;if(n===0x2013||n===0x2014)n=45;if(n<32||n>255)n=63;return '\\'+n.toString(8).padStart(3,'0');}).join('')+')';}
function wrap(text:string,max=94){const a:string[]=[];let s=text.replace(/\s+/g,' ').trim();while(s.length>max){let i=s.lastIndexOf(' ',max);if(i<1)i=max;a.push(s.slice(0,i));s=s.slice(i).trimStart();}a.push(s);return a;}
export function pdf(r:Report){
 const pages:string[]=[];let ops:string[]=[],y=0;
 const draw=(s:string,x:number,at:number,size=10,bold=false,color='0.13 0.18 0.20')=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+color+' rg 1 0 0 1 '+x+' '+at+' Tm '+pdfLiteral(s)+' Tj ET');
 const start=()=>{ops=['0.05 0.19 0.23 rg 0 736 595 106 re f','0.77 0.59 0.23 rg 36 755 3 52 re f'];draw('ACOS',48,791,26,true,'1 1 1');draw('CORREDURÍA DE SEGUROS Y FIANZAS',48,769,9,false,'1 1 1');draw('DOCUMENTO CONFIDENCIAL',365,785,9,true,'1 1 1');y=710;};
 const finish=()=>{ops.push('0.77 0.59 0.23 RG 36 45 m 559 45 l S');draw('ACOS | Uso autorizado · Página '+(pages.length+1),36,27,9);pages.push(ops.join('\n'));};
 const line=(s:string,size=10,bold=false)=>{for(const part of wrap(s,size>14?30:size>10?43:52)){if(y<65){finish();start();}draw(part,36,y,size,bold);y-=size+6;}};
 start();line(r.title,17,true);line(r.subtitle,10,true);for(const n of r.notes)line(n);y-=8;
 if(r.profile){line('DATOS DEL CLIENTE',12,true);for(const [k,v] of r.profile)line(k+': '+v);y-=10;}
 line('RESUMEN',12,true);for(const t of r.totals)line(t);y-=10;line('DETALLE DE REGISTROS',12,true);
 if(!r.rows.length)line('Sin registros para esta selección.');
 r.rows.forEach((row,i)=>{if(y<155){finish();start();}line('Registro '+(i+1),11,true);row.forEach((v,j)=>line(r.headers[j]+': '+String(v)));y-=10;});
 finish();
 const objs:string[]=['<< /Type /Catalog /Pages 2 0 R >>',''];objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 const kids:number[]=[];for(const p of pages){const id=objs.length+1;kids.push(id);objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'\nendstream');}
 objs[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(n=>n+' 0 R').join(' ')+'] >>';
 let out='%PDF-1.4\n',offsets=[0];objs.forEach((o,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const xref=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return enc.encode(out);
}
export function downloadReport(report:Report,format:'pdf'|'xlsx',filename:string){
 const bytes=format==='pdf'?pdf(report):workbook(report);const blob=new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename+'.'+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
