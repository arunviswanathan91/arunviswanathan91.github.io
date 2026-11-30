import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { groupValue } from "../../entities/types";
import { SubmissionTrail } from "../publications/SubmissionTrail";
import { FieldValue } from "./FieldValue";
import { QuickActions } from "./QuickActions";
import { salaryDisplayFor } from "../../lib/currency";
import type { ValueCtx } from "./FieldValue";
import type { EntityDef, FieldDef, QuickAction, Row } from "../../entities/types";

export const CARD_MIME="application/x-dash-card";

/** Clicks and drags that start on one of these belong to the control, not to the card. */
const CONTROL="a,button,select,input,textarea,label,dialog,[data-no-open]";

const isEmpty=(v:unknown)=>v==null||v===""||v===false;
/** "Remind me to follow up" reads as "Follow up", "Remind me at" as "Remind me", "Read at" as "Read". */
const shortLabel=(label:string)=>{const s=label.replace(/^remind me to /i,"").replace(/ at$/i,"");return s.charAt(0).toUpperCase()+s.slice(1)};
/** A bare number on a card means nothing without its name ("Match 72"); words speak for themselves. */
const needsLabel=(v:unknown)=>/^\s*-?\d+(\.\d+)?\s*%?\s*$/.test(String(v??""));
/** Stages that finish a thing: its past dates are history, not overdue. Expired and Rejected are not
 *  here, they are negative states in their own right. */
const FINISHED=new Set(["Done","Accepted","Published","Read","Tracked","Dismissed","Closed"]);

/** A read-first card: the title, one line of context, the project, then one line each for where the
 *  thing stands and what happens next, with the date and the stage at the foot. Fields are slotted by
 *  their `card` value and their kind, so no entity needs a branch of its own (the paper's submission
 *  trail is the one exception, and its editing stays closed behind "Update" until asked for). */
export function BoardCard({def,row,ctx,selected,selecting,onToggle,onOpen,onDragEnd,onQuickAction}:{
 def:EntityDef;row:Row;ctx:ValueCtx;selected:boolean;selecting:boolean;
 onToggle():void;onOpen():void;onDragEnd?():void;onQuickAction(action:QuickAction):void;
}){
 const [dragging,setDragging]=useState(false);
 const fromControl=useRef(false);
 const slot=(name:string)=>def.fields.filter(f=>f.card===name);
 const cell=(f:FieldDef,mode:"card"|"cell"="card")=><FieldValue key={f.key} field={f} row={row} ctx={ctx} mode={mode}/>;
 // As FieldValue reads it: the salary line includes its converted amount.
 const valueOf=(f:FieldDef)=>f.key==="salary_display"?salaryDisplayFor(row):row[f.key];
 // Falls through the searchable fields, so a Read with no title still shows its URL.
 const title=def.searchFields.map(k=>String(row[k]??"").trim()).find(Boolean)||`Untitled ${def.singular}`;

 // The priority, fit or done mark: a neutral pill that says what it is ("High priority", "Strong fit",
 // "Completed"), never a bare dot or icon.
 const accent=slot("accent").map(f=>{
  if(f.kind==="bool")return row[f.key]?<span key={f.key} className="badge card-accent-pill">{f.trueLabel??f.label}</span>:null;
  if(f.kind!=="enum")return cell(f);
  const v=groupValue(f,row);
  return v?<span key={f.key} className="badge card-accent-pill">{v} {f.label.toLowerCase()}</span>:null;
 });
 const finished=row.done===true||slot("badge").some(f=>f.kind==="enum"&&FINISHED.has(groupValue(f,row)));
 // One line of context. Long notes and links read as text here (a snippet, a hostname), not as icons.
 const subtitle=slot("subtitle").filter(f=>!isEmpty(valueOf(f))).map(f=>cell(f,f.kind==="longtext"||f.kind==="url"?"cell":"card"));
 // The project, tags and the like as they are; plain words as quiet text, a bare number with its name.
 const meta=slot("meta").map(f=>f.kind!=="text"?cell(f):isEmpty(valueOf(f))?null
  :<span key={f.key} className="card-meta-text">{needsLabel(valueOf(f))&&<span className="card-label">{f.label} </span>}{String(valueOf(f))}</span>);
 // The footer slot splits by kind: words become their own line ("Next action ..."), dates sit at the foot.
 const foot=slot("footer");
 const lines=foot.filter(f=>(f.kind==="text"||f.kind==="longtext")&&!isEmpty(valueOf(f)));
 const dates=foot.filter(f=>f.kind==="date"&&!isEmpty(valueOf(f)));
 const links=foot.filter(f=>f.kind!=="date"&&f.kind!=="text"&&f.kind!=="longtext");

 return <article className={"card-item"+(selected?" selected":"")+(dragging?" is-dragging":"")} data-closed={finished||undefined} draggable
  onPointerDownCapture={e=>{fromControl.current=!!(e.target as HTMLElement).closest?.(CONTROL)}}
  onDragStart={e=>{
   // A drag that starts in a field or a button is text selection or a press, not a move.
   if(fromControl.current){e.preventDefault();return}
   e.dataTransfer.setData(CARD_MIME,row.id);e.dataTransfer.effectAllowed="move";setDragging(true);
  }}
  onDragEnd={()=>{setDragging(false);onDragEnd?.()}}
  onClick={e=>{if((e.target as HTMLElement).closest(CONTROL))return;onOpen()}}
  // Only when the card itself has focus: typing "x" in a journal field or pressing Enter on a button
  // inside the card must do what that control does.
  onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="Enter"){e.preventDefault();onOpen()}if(e.key==="x"){e.preventDefault();onToggle()}}}
  tabIndex={0} aria-label={title}>
  {/* Deliberately not role="button": the card contains its own checkbox, links and
      selects, and nesting interactive elements inside a button role is invalid. */}
  <div className="card-top">
   <h3 className="card-title clamp-2">{title}</h3>
   <label className={"card-check"+(selecting||selected?" shown":"")} onClick={e=>e.stopPropagation()}>
    <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${title}`}/>
   </label>
   <span className="card-grip" aria-hidden="true"><GripVertical/></span>
  </div>
  {subtitle.length>0&&<p className="card-sub">{subtitle}</p>}
  <div className="card-meta">{accent}{meta}</div>
  {def.key==="publications"&&<SubmissionTrail publication={row} canEdit compact/>}
  {lines.map(f=><p key={f.key} className="card-line"><span className="card-label">{f.label}</span> <span className="card-line-value">{cell(f,"cell")}</span></p>)}
  <QuickActions actions={def.quickActions} row={row} onRun={onQuickAction}/>
  <footer className="card-foot">
   <div className="card-foot-left">{dates.map(f=><span key={f.key} className="card-date"><span className="card-label">{shortLabel(f.label)}</span> {cell(f)}</span>)}</div>
   <div className="card-foot-right">{links.map(f=>cell(f))}{slot("badge").map(f=>cell(f))}</div>
  </footer>
 </article>;
}
