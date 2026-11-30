import { PublicationNotes } from "./PublicationNotes";
import { EditToggle } from "../ui/EditToggle";
import { FieldValue } from "../entity/FieldValue";
import { ArrowLeft, ExternalLink, ListTodo, Mail, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ENTITIES } from "../../entities";
import { isEditable } from "../../entities/types";
import { formatDate, hostname, isOverdue } from "../../lib/format";
import { useData, useUi } from "../../lib/store";
import { FieldInput } from "../entity/FieldInput";
import { GmailLinkPicker } from "../entity/GmailLinkPicker";
import { useEntityCtx } from "../entity/ctx";
import { PublicationLifecycle, nextActionFor, stageAge } from "./PublicationLifecycle";
import { PublicationLinked } from "./PublicationLinked";
import { PublishedVersion } from "./PublishedVersion";
import { SubmissionTrail, useSubmissions } from "./SubmissionTrail";
import { inOrder, summarise } from "../../lib/submissions";
import { today } from "../../extended/lib/dates";
import { publishedOf } from "../../lib/published";
import { PublicationWorkflow } from "./PublicationWorkflow";
import { ReviewTasks } from "./ReviewTasks";
import { Fold } from "../ui/Fold";
import { useConfirmDialog } from "../ui/ConfirmDialog";
import type { FieldDef } from "../../entities/types";

const def=ENTITIES.publications;

/** "a, b or c" */
const orList=(items:string[])=>items.length<2?items.join(""):`${items.slice(0,-1).join(", ")} or ${items.at(-1)}`;
/** A field's label as it reads mid-sentence: "Due" → "due date", "DOI" stays "DOI". */
const inSentence=(f:FieldDef)=>f.key==="due_at"?"due date":f.key==="venue"?"journal":/^[A-Z]{2,}/.test(f.label)?f.label:f.label.toLowerCase();

/** A publication has enough state of its own to be a workspace, not a narrow
 * drawer: editorial lifecycle, custom work nodes, links and manuscript notes.
 * It reads first: where the paper is now and what comes next sit under the title;
 * the editing controls of each part open on demand. */
export function PublicationView({publicationId,returnProjectId,accessRole}:{
 publicationId:string;returnProjectId?:string;accessRole?:"editor"|"viewer";
}){
 const {userId,tables,tags,projects,publicationNodes,publicationStageEvents}=useData();
 const ui=useUi();
 const {inputCtx,valueCtx}=useEntityCtx(def);
 const [editingId,setEditingId]=useState<string|null>(null);
 const [gmailFieldKey,setGmailFieldKey]=useState<string|null>(null);
 const {ask,confirmation}=useConfirmDialog();
 const publication=tables.publications.byId.get(publicationId)??null;
 const submissions=useSubmissions().data;

 const goBack=()=>{
  if(returnProjectId&&projects.byId.has(returnProjectId)){ui.openProject(returnProjectId);return}
  if(typeof ui.scope==="string"&&projects.byId.has(ui.scope))ui.openProject(ui.scope);
  else ui.setView("publications");
 };

 if(!publication)return <div className="empty-state">
  <def.icon/><p>This publication is unavailable or was deleted.</p>
  <button className="primary" onClick={()=>ui.setView("publications")}>Return to publications</button>
 </div>;

 const isOwner=publication.user_id===userId;
 const canEdit=isOwner||accessRole==="editor";
 const editing=editingId===publicationId&&canEdit;
 // Journal and rejection type follow the submission trail once there is one, and the DOI the published
 // version; reviews and decision letters are kept per journal. Those fields leave this panel then.
 const own=(submissions??[]).filter(s=>s.publication_id===publication.id);
 const trail=inOrder(own);
 const latest=trail.at(-1)??null;
 const published=publishedOf(publication);
 const derived=new Set([...(trail.length?["venue","rejection_type"]:[]),...(published?["doi"]:[]),"decision_email_url","review_comments"]);
 const editable=def.fields.filter(f=>f.drawer!==false&&isEditable(f)&&f.key!=="stage"&&f.key!=="project_id"&&(isOwner||f.kind!=="tags")&&!derived.has(f.key));
 const earlier={comments:String(publication.review_comments??"").trim(),email:String(publication.decision_email_url??"").trim()};
 // Reviewer comments become tasks from the current journal's reviews, else from the paper's earlier notes.
 const reviewText=(latest?.review_comments||"").trim()||earlier.comments;
 const stamps=def.fields.filter(f=>f.kind==="stamp"&&f.drawer!==false);
 const valueOf=(f:FieldDef)=>f.kind==="tags"&&def.tagEntity?tags.idsFor(def.tagEntity,publication.id):publication[f.key];
 const safeUrl=(f:FieldDef)=>{
  if(f.kind!=="url")return null;
  const value=String(publication[f.key]??"").trim();
  try{const url=new URL(value);return url.protocol==="http:"||url.protocol==="https:"?url.toString():null}catch{return null}
 };
 const commit=(f:FieldDef,value:any)=>{
  if(!canEdit)return;
  if(f.kind==="tags"&&def.tagEntity)void tags.setFor(def.tagEntity,publication.id,value as string[]);
  else void tables.publications.update(publication.id,{[f.key]:value});
 };
 const remove=()=>ask({title:"Move publication to Trash?",message:"The publication and its project connection can be restored before permanent removal.",confirmLabel:"Move to Trash"},
  async()=>{if(await tables.publications.remove(publication.id))goBack()});

 // Where the paper is now: its journal and days there once it has been submitted, else its stage and days in it.
 const age=stageAge(publication,publicationStageEvents.rows);
 const stageLine=age.days!==null?`In ${age.stage} for ${age.days} day${age.days===1?"":"s"}.`:"";
 const whereNow=isOwner&&submissions&&trail.length?summarise(own,today()).headline
  :isOwner&&submissions&&!trail.length?`Not submitted anywhere yet. ${stageLine}`:stageLine;
 const due=publication.due_at?String(publication.due_at):null;
 const dueLate=!!due&&publication.stage!=="Published"&&isOverdue(due);

 // Read mode lists only what has a value; the empty fields collapse into one "Add …" line.
 const isEmpty=(f:FieldDef)=>{const v=valueOf(f);return Array.isArray(v)?v.length===0:v===null||v===undefined||String(v).trim()===""};
 const shown=editable.filter(f=>f.key!=="title"&&!isEmpty(f));
 const missing=editable.filter(f=>f.key!=="title"&&f.key!=="rejection_type"&&isEmpty(f));
 const readValue=(f:FieldDef)=>{
  if(f.kind==="longtext")return <span className="pub-dl-prose">{String(publication[f.key])}</span>;
  if(f.kind==="url"){const url=safeUrl(f);
   return url?<a className="pub-dl-link" href={url} target="_blank" rel="noopener noreferrer" title={url} aria-label={`Open ${f.label}`}>{hostname(url)}<ExternalLink aria-hidden/></a>
    :<span>{String(publication[f.key])}</span>}
  return <FieldValue field={f} row={publication} ctx={valueCtx} mode="cell"/>;
 };

 const nodes=publicationNodes.rows.filter(n=>n.publication_id===publication.id).sort((a,b)=>a.position-b.position);
 const doneNodes=nodes.filter(n=>n.status==="Done").length;
 const nextNode=nodes.find(n=>n.status!=="Done");

 return <div className="publication-page">
  <header className="publication-page-head">
   <button className="link-button publication-back" onClick={goBack}><ArrowLeft/>Back</button>
   <p className="kicker">Publication workspace</p>
   <h1>{publication.title||"Untitled publication"}</h1>
   <p className="pub-now">
    <span className="project-phase">{publication.stage||"Idea"}</span>
    {whereNow&&<span className={"pub-now-where"+(isOwner&&latest&&(latest.status==="desk_rejected"||latest.status==="rejected")?" is-negative":"")}>{whereNow}</span>}
   </p>
   <p className="pub-now-next"><span className="pub-now-label">Next</span> {nextActionFor(publication)}{due&&<span className={dueLate?"pub-now-due is-late":"pub-now-due"}> · {dueLate?"was due":"due"} {formatDate(due)}</span>}</p>
  </header>

  <div className="publication-page-grid">
   <main className="publication-page-main">
    {isOwner&&<SubmissionTrail key={`st-${publication.id}`} publication={publication} canEdit={isOwner}/>}
    <PublicationLifecycle publication={publication} canEdit={canEdit} canReassign={isOwner} stageFollowsTrail={trail.length>0} inPage/>
    <section className="panel pub-work" aria-label="Work on this paper">
     <Fold className="pub-fold publication-workflow-panel" icon={<ListTodo/>} title="Paper steps" count={nodes.length} persist="publication.steps"
      summary={nodes.length?`${doneNodes} of ${nodes.length} done${nextNode?` · next: ${nextNode.title}`:""}`:"None yet"}>
      <PublicationWorkflow publicationId={publication.id} canEdit={canEdit} canDelete={isOwner} heading={false}/>
     </Fold>
     {canEdit&&reviewText&&<ReviewTasks key={`rt-${publication.id}-${latest?.id??""}`} publication={{...publication,review_comments:reviewText}}/>}
     <PublishedVersion key={`pv-${publication.id}`} publication={publication} canEdit={canEdit}/>
     <PublicationLinked publicationId={publication.id}/>
     <PublicationNotes key={publication.id} publicationId={publication.id} canEdit={canEdit} canDelete={isOwner}/>
    </section>
   </main>

   <aside className="panel publication-details" aria-labelledby="publication-details-heading">
    <header className="panel-head"><h2 id="publication-details-heading">Paper details</h2>{canEdit&&<EditToggle editing={editing} onChange={value=>setEditingId(value?publication.id:null)} label="paper details"/>}</header>
    {editing?<>
     <div className="publication-details-grid">
      {editable.map(f=><div key={f.key} className={"field"+(f.wide||f.kind==="tags"||f.kind==="longtext"?" field-wide":"")}>
       <label className="field-label">{f.label}{f.required&&<span className="req" aria-hidden="true">*</span>}</label>
       <div className="field-with-action">
        <FieldInput field={f} value={valueOf(f)} ctx={inputCtx} disabled={!canEdit} onCommit={value=>commit(f,value)}/>
        {safeUrl(f)&&<a className="icon-button" href={safeUrl(f)!} target="_blank" rel="noopener noreferrer"
         title="Open link" aria-label={`Open ${f.label}`}><ExternalLink/></a>}
        {f.kind==="url"&&f.gmailSearch&&<button type="button" className="icon-button" title="Find in Gmail"
         aria-label="Find in Gmail" onClick={()=>setGmailFieldKey(f.key)}><Mail/></button>}
       </div>
      </div>)}
     </div>
     {(trail.length>0||published)&&<p className="muted-note">{trail.length>0&&<>Journal: <strong>{latest!.journal}</strong>{publication.rejection_type?` · ${publication.rejection_type}`:""} (from Submissions). </>}{published&&<>DOI: {published.doi??"none"} (from the published version).</>}</p>}
    </>:<>
     <dl className="pub-dl">
      {trail.length>0&&<div><dt>Journal</dt><dd>{latest!.journal} <small>from Submissions</small></dd></div>}
      {trail.length>0&&publication.rejection_type&&<div><dt>Rejection type</dt><dd>{publication.rejection_type} <small>from Submissions</small></dd></div>}
      {shown.map(f=><div key={f.key} className={f.kind==="longtext"?"is-prose":undefined}><dt>{f.key==="due_at"?"Due":f.label}</dt><dd>{readValue(f)}</dd></div>)}
      {published&&<div><dt>DOI</dt><dd>{published.doi??"None"} <small>from the published version</small></dd></div>}
     </dl>
     {canEdit&&missing.length>0&&<button type="button" className="link-button pub-add-line" onClick={()=>setEditingId(publication.id)}>
      <Plus aria-hidden/>Add {orList(missing.map(inSentence))}</button>}
    </>}
    {(earlier.comments||earlier.email)&&<div className="publication-earlier"><span className="field-label">Earlier notes</span>
     {/^https?:\/\//i.test(earlier.email)&&<p><a href={earlier.email} target="_blank" rel="noopener noreferrer">Decision email</a></p>}
     {earlier.comments&&<p>{earlier.comments}</p>}
     <span className="muted-note">Recorded before reviews were kept per journal. New ones go on the journal's entry under Submissions.</span></div>}
    <footer className="publication-details-foot">
     <div className="stamp-row">{stamps.map(f=>publication[f.key]?<span key={f.key}>{f.label} {formatDate(publication[f.key],true)}</span>:null)}</div>
     {isOwner&&<button className="danger-button" onClick={remove}><Trash2/>Move to Trash</button>}
    </footer>
   </aside>
  </div>

  {gmailFieldKey&&(()=>{
   const field=def.fields.find(f=>f.key===gmailFieldKey);
   if(!field||field.kind!=="url"||!field.gmailSearch)return null;
   return <GmailLinkPicker initialQuery={field.gmailSearch(publication)}
    onPick={url=>commit(field,url)} onClose={()=>setGmailFieldKey(null)}/>;
  })()}
  {confirmation}
 </div>;
}
