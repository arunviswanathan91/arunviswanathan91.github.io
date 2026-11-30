import { useState } from "react";
import { Plus } from "lucide-react";
import { groupValue } from "../../entities/types";
import { BoardCard, CARD_MIME } from "./BoardCard";
import type { ValueCtx } from "./FieldValue";
import type { EntityDef, FieldDef, QuickAction, Row } from "../../entities/types";

/** Columns of a fixed width that scroll sideways together; a card never grows wider than its column.
 *  The column head is the stage in plain ink with its count; a column lights up while a card is
 *  dragged over it, unless it is derived (Reminders' Overdue/Today/...), which takes no drops. */
export function Board({def,groupField,rows,ctx,selection,selecting,onToggle,onOpen,onMove,onAdd,onQuickAction}:{
 def:EntityDef;groupField:FieldDef;rows:Row[];ctx:ValueCtx;
 selection:string[];selecting:boolean;
 onToggle(id:string):void;onOpen(id:string):void;
 onMove(id:string,value:string):void;onAdd(value:string):void;
 onQuickAction(row:Row,action:QuickAction):void;
}){
 const derived=groupField.kind==="enum"&&!!groupField.derive;
 const options=groupField.kind==="enum"?groupField.options:[];
 const byId=new Map(rows.map(r=>[r.id,r]));
 const [over,setOver]=useState<string|null>(null);

 return <div className={`board board-${def.key}`+(derived?" is-derived":"")}>{options.map(value=>{
  const items=rows.filter(r=>groupValue(groupField,r)===value);
  return <section className={"column"+(over===value?" is-over":"")} key={value}
   onDragOver={e=>{if(!derived&&e.dataTransfer.types.includes(CARD_MIME)){e.preventDefault();e.dataTransfer.dropEffect="move";if(over!==value)setOver(value)}}}
   onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOver(o=>o===value?null:o)}}
   onDrop={e=>{
    setOver(null);
    if(derived)return;
    e.preventDefault();
    // Custom MIME + a membership check: stray files and foreign text can't reach the DB.
    const id=e.dataTransfer.getData(CARD_MIME);
    if(id&&byId.has(id))onMove(id,value);
   }}>
   <div className="column-head">
    <span className="column-dot" aria-hidden="true"/>
    <h2 className="column-name">{value}</h2>
    <b>{items.length}</b>
    {!derived&&<button type="button" className="icon-button column-add" onClick={()=>onAdd(value)} aria-label={`New ${def.singular} in ${value}`}><Plus/></button>}
   </div>
   <div className="column-body">
    {items.map(row=><BoardCard key={row.id} def={def} row={row} ctx={ctx}
     selected={selection.includes(row.id)} selecting={selecting}
     onToggle={()=>onToggle(row.id)} onOpen={()=>onOpen(row.id)}
     onDragEnd={()=>setOver(null)}
     onQuickAction={action=>onQuickAction(row,action)}/>)}
    {!items.length&&<p className="column-empty">Nothing here{!derived&&<>{" · "}<button type="button" className="link-button column-empty-add"
     onClick={()=>onAdd(value)} aria-label={`Add a ${def.singular} to ${value}`}>Add</button></>}</p>}
   </div>
  </section>;
 })}</div>;
}
