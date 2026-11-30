import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** A section that reads first and opens on demand: the title and a one-line summary (or a count)
 *  are always visible; the body slides open below. The body stays in the page when closed, so
 *  nothing is lost and find-in-page still works; it is hidden from focus and screen readers
 *  until opened. Use `open`/`onOpenChange` to control it (an "expand all" switch), or leave it
 *  alone and give `persist` a stable key to remember the reader's choice on this device. */
export function Fold({title,summary,count,actions,icon,defaultOpen=false,open,onOpenChange,persist,className,children}:{
 title:ReactNode;summary?:ReactNode;count?:number;actions?:ReactNode;icon?:ReactNode;
 defaultOpen?:boolean;open?:boolean;onOpenChange?(open:boolean):void;persist?:string;className?:string;children?:ReactNode;
}){
 const key=persist?`dash.fold.${persist}`:null;
 const [own,setOwn]=useState(()=>{
  if(key){try{const v=localStorage.getItem(key);if(v==="1")return true;if(v==="0")return false}catch{/* storage off */}}
  return defaultOpen;
 });
 const isOpen=open??own;
 useEffect(()=>{if(key&&open===undefined){try{localStorage.setItem(key,own?"1":"0")}catch{/* storage off */}}},[key,own,open]);
 const toggle=()=>{const next=!isOpen;if(open===undefined)setOwn(next);onOpenChange?.(next)};
 const body=useId();
 return <section className={"fold"+(className?" "+className:"")} data-open={isOpen||undefined}>
  <div className="fold-head">
   <button type="button" className="fold-toggle" aria-expanded={isOpen} aria-controls={body} onClick={toggle}>
    {icon&&<span className="fold-icon" aria-hidden>{icon}</span>}
    <span className="fold-title">{title}</span>
    {count!==undefined&&<span className="fold-count">{count}</span>}
    {summary&&!isOpen&&<span className="fold-summary">{summary}</span>}
    <ChevronDown className="fold-chev" aria-hidden/>
   </button>
   {actions&&<div className="fold-actions">{actions}</div>}
  </div>
  <div className="fold-body" id={body}><div className="fold-inner">{children}</div></div>
 </section>;
}
