import {createContext,useContext,useLayoutEffect,type ReactNode} from 'react';
import {ArrowLeft} from 'lucide-react';

export const WorkspaceFocusContext=createContext<(title:string|null)=>void>(()=>{});

/** Only the active screen registers a title. It leaves list-level controls behind. */
export function useWorkspaceFocus(title:string|null){
 const setTitle=useContext(WorkspaceFocusContext);
 useLayoutEffect(()=>{
  if(!title)return;
  setTitle(title);
  return ()=>setTitle(null);
 },[title,setTitle]);
}

export function FocusBack({children,onClick,disabled=false}:{children:ReactNode;onClick:()=>void;disabled?:boolean}){
 return <button type="button" className="btn btn-soft acos-focus-back" disabled={disabled} onClick={onClick}><ArrowLeft size={16}/> {children}</button>;
}
