import { EditToggle } from "../ui/EditToggle";
import { FieldValue } from "../entity/FieldValue";
import { useState } from "react";
import { BriefcaseBusiness, ExternalLink, Mail, Plus, Trash2 } from "lucide-react";
import { useData, useEntityTable, useUi } from "../../lib/store";
import { groupValue, isEditable } from "../../entities/types";
import { dayDelta, formatDate, hostname } from "../../lib/format";
import { Modal } from "../ui/Modal";
import { useConfirmDialog } from "../ui/ConfirmDialog";
import { FieldInput } from "./FieldInput";
import { GmailLinkPicker } from "./GmailLinkPicker";
import { DoiFetch } from "./DoiFetch";
import { useEntityCtx } from "./ctx";
import { PublicationLifecycle } from "../publications/PublicationLifecycle";
import { PublicationWorkflow } from "../publications/PublicationWorkflow";
import { OpportunityContextDetails } from "./OpportunityContext";
import type { EntityDef, FieldDef, Row } from "../../entities/types";
import type { Person } from "../../lib/store";

/** The only states drawn in the danger colour: everything else reads as a neutral pill. */
const NEGATIVE=new Set(["Overdue","Rejected","Expired"]);
const sentence=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
/** "Linked paper" reads as "linked paper" mid-sentence; "DOI" and "URL" keep their capitals. */
const midSentence=(s:string)=>/^[A-Z][a-z]/.test(s)?s.charAt(0).toLowerCase()+s.slice(1):s;
const listOr=(items:string[])=>items.length<2?items.join(""):`${items.slice(0,-1).join(", ")} or ${items.at(-1)}`;
/** The dates a record is late against. A past start, follow-up or "read at" date is just a date. */
const DUE_KEYS=new Set(["due_at","deadline","remind_at"]);

/** Existing records use the same centered, modal interaction as the create composer.
 *  The historical component name is retained so callers and UI state stay compatible.
 *  Read first: the record opens as a list of the facts it has, its long notes as prose and
 *  every empty field gathered into one "Add …" line; Edit turns the same fields into inputs. */
export function Drawer({def,row,onClose,canEdit=true,canDelete=true,hiddenFields=[],people}:{
 def:EntityDef;row:Row;onClose():void;canEdit?:boolean;canDelete?:boolean;hiddenFields?:string[];people?:Person[];
}){
 const table=useEntityTable(def.key);
 const {tags,tables}=useData();
 const ui=useUi();
 // An opportunity that was tracked has its own job application: one click opens it.
 const application=def.key==="opportunities"&&row.job_application_id?tables.jobs.byId.get(String(row.job_application_id))??null:null;
 const {inputCtx,valueCtx}=useEntityCtx(def);
 const [editingId,setEditingId]=useState<string|null>(null);
 const editing=editingId=== row.id && canEdit;
 const scopedInputCtx=people?{...inputCtx,people}:inputCtx;
 const {ask,confirmation}=useConfirmDialog();
 const [gmailFieldKey,setGmailFieldKey]=useState<string|null>(null);

 const editable=def.fields.filter(f=>f.drawer!==false&&isEditable(f)&&!hiddenFields.includes(f.key));
 const stamps=def.fields.filter(f=>f.kind==="stamp"&&f.drawer!==false);
 const title=String(row[def.titleField]??"")||`Untitled ${def.singular}`;

 const valueOf=(f:FieldDef)=>f.kind==="tags"?(def.tagEntity?tags.idsFor(def.tagEntity,row.id):[]):row[f.key];
 const safeUrl=(f:FieldDef)=>{
  if(f.kind!=="url")return null;
  const value=String(row[f.key]??"").trim();
  try{
   const url=new URL(value);
   return url.protocol==="http:"||url.protocol==="https:"?url.toString():null;
  }catch{return null}
 };
 const commit=(f:FieldDef,v:any)=>{
  if(!canEdit)return;
  if(f.kind==="tags"){if(def.tagEntity)void tags.setFor(def.tagEntity,row.id,v as string[])}
  else void table.update(row.id,{[f.key]:v});
 };
 const remove=(close:()=>void)=>ask({title:`Move ${def.singular} to Trash?`,
  message:"You can restore it before its scheduled permanent removal date.",confirmLabel:"Move to Trash"},
  async()=>{if(await table.remove(row.id))close()});

 // Read mode: the title is the heading, long text reads as prose, and empty fields are not listed.
 const isEmpty=(f:FieldDef)=>{
  if(f.kind==="bool")return false;
  const v=valueOf(f);
  return Array.isArray(v)?v.length===0:v==null||String(v).trim()==="";
 };
 const facts=editable.filter(f=>f.key!==def.titleField&&f.kind!=="longtext"&&!isEmpty(f));
 const prose=editable.filter(f=>f.kind==="longtext"&&!isEmpty(f));
 const missing=editable.filter(f=>isEmpty(f)&&(f.key!==def.titleField||!row[def.titleField]));
 // Late means an open record whose due date is a past calendar day: the same test as the
 // project overview and the work board, so all three agree on what reads as overdue.
 const recordOpen=def.openWhen?.(row)??true;
 const isLate=(f:FieldDef)=>recordOpen&&f.kind==="date"&&DUE_KEYS.has(f.key)&&typeof row[f.key]==="string"&&dayDelta(String(row[f.key]))<0;
 const openLink=(f:FieldDef)=>safeUrl(f)&&<a className="icon-button" href={safeUrl(f)!} target="_blank" rel="noopener noreferrer"
  title="Open link" aria-label={`Open ${f.label}`}><ExternalLink/></a>;
 const factValue=(f:FieldDef)=>{
  if(f.kind==="bool")return row[f.key]?(f.trueLabel??"Yes"):"No";
  // A link reads as its site; the one button beside it opens it.
  if(f.kind==="url")return safeUrl(f)?<span title={String(row[f.key])}>{hostname(safeUrl(f)!)}</span>:String(row[f.key]);
  return <FieldValue field={f} row={row} ctx={valueCtx} mode="cell"/>;
 };

 return <>
  <Modal kicker={sentence(def.singular)} title={title} onClose={onClose} footer={close=>
   <div className="record-edit-footer">
    <div className="stamp-row">
     {stamps.map(f=>row[f.key]?<span key={f.key}>{f.label} {formatDate(row[f.key],true)}</span>:null)}
    </div>
    {canDelete&&<button type="button" className="danger-button" onClick={()=>remove(close)}><Trash2/>Move to Trash</button>}
   </div>}>
   <div className={"record"+(editing?" is-editing":"")}>
   <div className="panel-head record-toolbar"><h3>{editing?"Editing details":"Details"}</h3>{canEdit&&<EditToggle editing={editing} onChange={value=>setEditingId(value?row.id:null)} label="record details"/>}</div>
   {def.key==="publications"&&<PublicationLifecycle publication={row} canEdit={canEdit} canReassign={canDelete}/>}
   {editing?<div className="record-edit-grid">
    {def.key==="reads"&&canEdit&&<DoiFetch currentId={row.id} onFill={fill=>{
     const patch:Record<string,unknown>={};
     if(fill.title)patch.title=fill.title;
     if(fill.url)patch.url=fill.url;
     if(fill.notes&&!String(row.notes??"").trim())patch.notes=fill.notes;
     if(Object.keys(patch).length)void table.update(row.id,patch);
    }}/>}
    {application&&<div className="field field-wide">
     <label className="field-label">Job application</label>
     <div className="field-with-action">
      <div className="detail-value">{[application.role,application.organization].filter(Boolean).join(" · ")||"Application"}{application.stage?` (${application.stage})`:""}</div>
      <button type="button" className="secondary" onClick={()=>{ui.setView("jobs");ui.openDrawer("jobs",application.id)}}><BriefcaseBusiness/>Open application</button>
     </div>
    </div>}
    {editable.map(f=><div key={f.key} className={"field"+(f.wide||f.kind==="tags"||f.kind==="longtext"?" field-wide":"")}>
     <label className="field-label">{f.label}{f.required&&<span className="req" aria-hidden="true">*</span>}</label>
     <div className="field-with-action">
      <FieldInput field={f} value={valueOf(f)} ctx={scopedInputCtx} disabled={!canEdit} onCommit={v=>commit(f,v)}/>
      {openLink(f)}
      {f.kind==="url"&&f.gmailSearch&&
       <button type="button" className="icon-button" title="Find in Gmail" aria-label="Find in Gmail"
        onClick={()=>setGmailFieldKey(f.key)}><Mail/></button>}
     </div>
    </div>)}
   </div>:<>
    {(application||facts.length>0)&&<dl className="record-facts">
     {application&&<div className="record-fact"><dt>Job application</dt>
      <dd><span className="record-fact-text">{[application.role,application.organization].filter(Boolean).join(" · ")||"Application"}{application.stage?` (${application.stage})`:""}</span>
       <button type="button" className="secondary" onClick={()=>{ui.setView("jobs");ui.openDrawer("jobs",application.id)}}><BriefcaseBusiness/>Open application</button></dd></div>}
     {facts.map(f=>{
      const negative=f.kind==="enum"&&NEGATIVE.has(groupValue(f,row));
      const late=isLate(f);
      return <div key={f.key} className="record-fact" data-kind={f.kind} data-key={f.key}><dt>{f.label}</dt>
       <dd data-neg={negative||undefined} data-late={late||undefined}><span className="record-fact-text">{late&&"Overdue · "}{factValue(f)}</span>{openLink(f)}</dd></div>;
     })}
    </dl>}
    {canEdit&&missing.length>0&&<button type="button" className="record-add-line" onClick={()=>setEditingId(row.id)}>
     <Plus aria-hidden/>Add {listOr(missing.map(f=>midSentence(f.label)))}</button>}
    {prose.map(f=><section key={f.key} className="record-prose"><h4>{f.label}</h4><p>{String(row[f.key])}</p></section>)}
    {!canEdit&&!facts.length&&!prose.length&&!application&&<p className="record-empty">Nothing else recorded yet.</p>}
   </>}
   {def.key==="publications"&&<PublicationWorkflow publicationId={row.id} canEdit={canEdit} canDelete={canDelete}/>}
   {def.key==="opportunities"&&<OpportunityContextDetails row={row}/>}
   </div>
  </Modal>
  {gmailFieldKey&&(()=>{
   const f=def.fields.find(x=>x.key===gmailFieldKey);
   if(!f||f.kind!=="url"||!f.gmailSearch)return null;
   return <GmailLinkPicker initialQuery={f.gmailSearch(row)}
    onPick={url=>commit(f,url)} onClose={()=>setGmailFieldKey(null)}/>;
  })()}
  {confirmation}
 </>;
}
