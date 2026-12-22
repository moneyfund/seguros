import {suggestColumns,type InputRow} from './commissionEngine.ts';
export type Token={text:string;x:number;y:number;width:number};
type Line={y:number;items:Token[]};
export function lines(tokens:Token[]):Line[]{
 const result:Line[]=[];
 for(const token of [...tokens].filter(t=>t.text.trim()).sort((a,b)=>a.y-b.y||a.x-b.x)){
  const last=result[result.length-1];if(last&&Math.abs(last.y-token.y)<=3)last.items.push(token);else result.push({y:token.y,items:[token]});
 }
 return result.map(l=>({...l,items:l.items.sort((a,b)=>a.x-b.x)}));
}
function segments(items:Token[]){
 const out:{text:string;x:number;end:number}[]=[];
 for(const item of items){
  const last=out[out.length-1];
  if(last&&item.x-last.end<7){last.text+=' '+item.text.trim();last.end=Math.max(last.end,item.x+item.width);}
  else out.push({text:item.text.trim(),x:item.x,end:item.x+item.width});
 }return out;
}
export function pdfGrid(pageLines:Line[],page:number,previous?:number[]){
 let boundaries=previous;
 const rows:InputRow[]=[];
 for(const [i,line] of pageLines.entries()){
  const cells=segments(line.items);
  const proposed=suggestColumns(cells.map(c=>c.text));
  if(proposed.policy>=0&&proposed.commission>=0){
    boundaries=cells.slice(1).map((c,j)=>(cells[j].end+c.x)/2);
    rows.push({location:'Pág. '+page+' · línea '+(i+1),cells:cells.map(c=>c.text)});continue;
  }
  if(boundaries){
    const columns=Array(boundaries.length+1).fill('') as string[];
    for(const item of line.items){const midpoint=item.x+item.width/2;let col=boundaries.findIndex(b=>midpoint<b);if(col<0)col=boundaries.length;columns[col]=(columns[col]+' '+item.text).trim();}
    rows.push({location:'Pág. '+page+' · línea '+(i+1),cells:columns});
  }else rows.push({location:'Pág. '+page+' · línea '+(i+1),cells:cells.map(c=>c.text)});
 }
 return {rows,boundaries};
}
