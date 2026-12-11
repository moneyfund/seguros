import {dateOnly} from './operationMath';
export type ReportPeriod={from:string;to:string};
export const validPeriod=({from,to}:ReportPeriod)=>(!from||dateOnly(from)!==null)&&(!to||dateOnly(to)!==null)&&(!from||!to||from<=to);
export function overlaps(start:string,end:string,p:ReportPeriod){return (!p.from&&!p.to)||(dateOnly(start)!==null&&dateOnly(end)!==null&&start<=end&&(!p.from||end>=p.from)&&(!p.to||start<=p.to));}
