import { EditToggle } from "../ui/EditToggle";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useData } from "../../lib/store";
import { formatDate, fromInput, isOverdue, toInput } from "../../lib/format";
import { SelectMenu } from "../ui/SelectMenu";
import { useConfirmDialog } from "../ui/ConfirmDialog";
import { DateInput } from "../ui/DateInput";

const NODE_STATUS=["Pending","In progress","Waiting","Done"] as const;

/** Paper-specific work sequence. The canonical editorial stage remains on the
 * publication itself; these nodes are the custom scientific/submission steps.
 * `heading={false}` when a surrounding Fold already names the section. */
export function PublicationWorkflow({publicationId,canEdit=true,canDelete=true,heading=true}:{publicationId:string;canEdit?:boolean;canDelete?:boolean;heading?:boolean}){
 const {userId,people,projectPeople,publicationNodes,tables}=useData();
 const {ask,confirmation}=useConfirmDialog();
 const [editingId,setEditingId]=useState<string|null>(null);
 const editing=editingId===publicationId&&canEdit;
 const [title,setTitle]=useState("");
 const publication=tables.publications.byId.get(publicationId)??null;
 const nodes=useMemo(()=>publicationNodes.rows.filter(n=>n.publication_id===publicationId)
  .sort((a,b)=>a.position-b.position||a.created_at.localeCompare(b.created_at)),[publicationNodes.rows,publicationId]);
 const assignees=useMemo(()=>{
  if(!publication?.project_id)return people.rows;
  const ids=new Set(projectPeople.rows.filter(row=>row.project_id===publication.project_id).map(row=>row.person_id));
  return people.rows.filter(person=>ids.has(person.id));
 },[people.rows,projectPeople.rows,publication?.project_id]);

 const add=async()=>{
  const name=title.trim();if(!name)return;
  await publicationNodes.insert({user_id:publication?.user_id??userId,publication_id:publicationId,title:name,status:"Pending",
   position:(nodes.at(-1)?.position??-1)+1});
  setTitle("");
 };
 const move=async(index:number,delta:number)=>{
  const other=nodes[index+delta],node=nodes[index];if(!other||!node)return;
  const position=node.position;
  await publicationNodes.update(node.id,{position:other.position});
  await publicationNodes.update(other.id,{position});
 };
 const setStatus=(id:string,status:string)=>void publicationNodes.update(id,{
  status,completed_at:status==="Done"?new Date().toISOString():null,
 });

 return <><section className={"publication-workflow field-wide"+(heading?"":" is-bare")} {...heading?{"aria-labelledby":`publication-workflow-heading-${publicationId}`}:{"aria-label":"Custom paper nodes"}}>
  <div className="workflow-heading">
   <div>{heading&&<span className="field-label" id={`publication-workflow-heading-${publicationId}`}>Custom paper nodes</span>}
    <p className="muted-note">Add, assign, date and reorder the work steps specific to this paper.</p></div>
   {canEdit&&<EditToggle editing={editing} onChange={value=>setEditingId(value?publicationId:null)} label="paper steps"/>}
  </div>
  <div className="publication-nodes">
   {nodes.map((node,index)=><article className={"publication-node"+(editing?" is-editing":" is-reading")+" node-"+node.status.toLowerCase().replaceAll(" ","-")} key={node.id}>
    {editing?<>
    <div className="publication-node-head">
     <input className="node-title" defaultValue={node.title} aria-label="Step name"
      disabled={!canEdit}
      onBlur={e=>{const value=e.target.value.trim();if(value&&value!==node.title)void publicationNodes.update(node.id,{title:value})}}/>
     <div className="node-actions">
      <button className="icon-button" disabled={!canEdit||index===0} onClick={()=>void move(index,-1)} aria-label="Move step left"><ArrowLeft/></button>
      <button className="icon-button" disabled={!canEdit||index===nodes.length-1} onClick={()=>void move(index,1)} aria-label="Move step right"><ArrowRight/></button>
      {canDelete&&<button className="icon-button" onClick={()=>ask({title:"Move paper step to Trash?",message:`“${node.title}” can be restored from Trash.`,confirmLabel:"Move to Trash"},()=>publicationNodes.remove(node.id).then(()=>{}))} aria-label="Move step to Trash"><Trash2/></button>}
     </div>
    </div>
    <SelectMenu className="input input-compact" value={node.status} label={`${node.title} status`} disabled={!canEdit}
     options={NODE_STATUS.map(value=>({value,label:value}))} onChange={value=>setStatus(node.id,value)}/>
    <SelectMenu className="input input-compact" value={node.assignee_id??""} label={`${node.title} assignee`} disabled={!canEdit}
     options={[{value:"",label:"Unassigned"},...assignees.map(p=>({value:p.id,label:p.name+(p.role?` · ${p.role}`:"")}))]}
     onChange={value=>void publicationNodes.update(node.id,{assignee_id:value||null})}/>
    <DateInput className="input input-compact" type="date" value={toInput(node.due_at,false)} aria-label={`${node.title} due date`} disabled={!canEdit}
     onChange={e=>void publicationNodes.update(node.id,{due_at:fromInput(e.target.value,false)})}/>
    <input className="input input-compact node-notes" defaultValue={node.notes??""} placeholder="Notes or expected output" disabled={!canEdit}
     aria-label={`${node.title} notes`} onBlur={e=>{const notes=e.target.value.trim()||null;if(notes!==node.notes)void publicationNodes.update(node.id,{notes})}}/>
    {node.status==="Done"&&<span className="node-done"><Check/>Complete</span>}
    </>:<div className="detail-summary paper-step">
     <span className="paper-step-mark" aria-hidden>{node.status==="Done"&&<Check/>}</span>
     <strong>{node.title}</strong>
     <span className="paper-step-meta"><span className="paper-step-status">{node.status}</span>
      {people.byId.get(node.assignee_id??"")?.name&&<span>{people.byId.get(node.assignee_id??"")!.name}</span>}
      {node.due_at&&<span className={node.status!=="Done"&&isOverdue(node.due_at)?"is-overdue":undefined}>Due {formatDate(node.due_at)}</span>}</span>
     {node.notes&&<p>{node.notes}</p>}
    </div>}
   </article>)}
   {!nodes.length&&<p className="workflow-empty">No custom steps yet. Examples: analysis, figures, co-author review, preprint and submission.
    {canEdit&&!editing&&<> <button type="button" className="link-button" onClick={()=>setEditingId(publicationId)}><Plus aria-hidden/>Add a step</button></>}</p>}
  </div>
  {editing&&<div className="workflow-add">
   <input className="input" value={title} placeholder="Add a custom step…" aria-label="New paper step"
    onChange={e=>setTitle(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void add()}}}/>
   <button type="button" className="secondary" disabled={!title.trim()} onClick={()=>void add()}><Plus/>Add step</button>
  </div>}
 </section>{confirmation}</>;
}
