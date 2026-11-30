import { useId, useState } from "react";
import { ChevronDown, Pencil, Route, Send, Trash2 } from "lucide-react";
import { insert, list, remove, update, useLoad } from "../../extended/lib/db";
import { today } from "../../extended/lib/dates";
import { formatDate } from "../../lib/format";
import { useData } from "../../lib/store";
import { SUBMISSION_STATUS, daysAt, daysInStep, decidedOnPatch, isDecided, isOver, nextSteps, paperOfProject, projectPhaseFor, publicationPatch, stepPatch, submittedOnPatch, summarise,
 type Submission, type SubmissionStatus } from "../../lib/submissions";
import { phasePatch } from "../../lib/projectPhase";
import { useConfirmDialog } from "../ui/ConfirmDialog";
import type { Row } from "../../entities/types";

/** Every submission of every paper, loaded once and shared by the tiles and the publication page. */
export const useSubmissions=()=>useLoad(()=>list<Submission>("publication_submissions",{order:[["position"],["submitted_on"]]}),[]);

/** Moves a project's phase when the paper that speaks for it is submitted, sent back or accepted. */
export function useFollowPaper(){
 const {projects,tables,userId}=useData();
 return async(paper:{id:string;project_id?:unknown},status:SubmissionStatus)=>{
  const project=projects.byId.get(String(paper.project_id??""));
  if(!project||project.user_id!==userId)return;
  const papers=tables.publications.byId.has(paper.id)?tables.publications.rows:[...tables.publications.rows,paper];
  if(paperOfProject(project,papers)!==paper.id)return;
  const next=projectPhaseFor(project.phase,status);
  if(next)await projects.update(project.id,phasePatch(next));
 };
}

const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
const safeLink=(value:string)=>{try{const u=new URL(value);return u.protocol==="http:"||u.protocol==="https:"?u.toString():null}catch{return null}};
/** A journal that turned the paper down: the only outcome shown in the danger colour. */
const isRejection=(s:SubmissionStatus)=>s==="desk_rejected"||s==="rejected";

/** Where the paper is now, in a few plain words ("Submitted to Bioinformatics, 3 days"), plus the
 *  detail a full page has room for ("10 days in this step", "Not at a journal now"). */
function standing(current:Submission|null,now:string):{text:string;detail:string;negative:boolean}{
 if(!current)return {text:"Not submitted yet",detail:"",negative:false};
 const {journal,status}=current;
 const atJournal=plural(daysAt(current,now),"day","days");
 if(status==="accepted")return {text:`Accepted at ${journal}`,detail:`${atJournal} from submission to acceptance`,negative:false};
 if(status==="withdrawn")return {text:`Withdrawn from ${journal}`,detail:"Not at a journal now",negative:false};
 if(isOver(status))return {text:`${SUBMISSION_STATUS[status]} at ${journal}`,detail:"Not at a journal now",negative:true};
 if(status==="submitted")return {text:`Submitted to ${journal}, ${atJournal}`,detail:"",negative:false};
 return {text:`${SUBMISSION_STATUS[status]} at ${journal}, ${atJournal}`,detail:`${plural(daysInStep(current,now),"day","days")} in this step`,negative:false};
}

/** Where a paper has been sent and what happened there. `compact` is the version on a board card and
 *  a project's publication tile: where the paper stands and the journals tried, read at a glance, with
 *  recording a step, editing and removing one behind "Update". The full version is the publication
 *  page's panel, where every step's dates, notes and links are shown and the controls are always out. */
export function SubmissionTrail({publication,canEdit,compact=false}:{publication:Row;canEdit:boolean;compact?:boolean}){
 const {tables}=useData();
 const {data,error,loading}=useSubmissions();
 const {ask,confirmation}=useConfirmDialog();
 const followProject=useFollowPaper();
 const [journal,setJournal]=useState(""),[on,setOn]=useState(today());
 const [editing,setEditing]=useState<string|null>(null);
 const [updating,setUpdating]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const bodyId=useId();
 const now=today();
 const trail=summarise((data??[]).filter(s=>s.publication_id===publication.id),now);
 const {rows,current}=trail;
 const open=current&&!isDecided(current.status)?current:null;
 const where=standing(current,now);

 const run=async(work:()=>Promise<unknown>)=>{setBusy(true);setMessage("");try{await work()}catch(e){setMessage(e instanceof Error?e.message:"That could not be saved.")}finally{setBusy(false)}};
 // The publication's own venue, stage and rejection type follow the latest submission.
 const follow=async(name:string,status:SubmissionStatus)=>{
  await tables.publications.update(publication.id,publicationPatch(name,status));
  await followProject(publication,status);
 };
 const record=(sub:Submission,status:SubmissionStatus)=>run(async()=>{
  await update("publication_submissions",sub.id,stepPatch(sub,status,on||now));
  if(sub.id===current?.id)await follow(sub.journal,status);
 });
 const submit=()=>run(async()=>{
  const name=journal.trim();if(!name)return;
  const day=on||now;
  await insert("publication_submissions",{publication_id:publication.id,journal:name,position:(rows.at(-1)?.position??-1)+1,
   status:"submitted",submitted_on:day,history:[{status:"submitted",on:day}]});
  await follow(name,"submitted");
  setJournal("");
 });
 const save=(sub:Submission,patch:Partial<Submission>)=>run(async()=>{
  await update("publication_submissions",sub.id,patch);
  if(patch.journal&&sub.id===current?.id)await tables.publications.update(publication.id,{venue:patch.journal});
 });
 const drop=(sub:Submission)=>ask({title:"Remove this submission?",message:`${sub.journal} will be removed from this paper's submission history.`,confirmLabel:"Remove"},
  ()=>run(async()=>{
   await remove("publication_submissions",{id:sub.id});
   // The paper then follows whichever journal is now the latest.
   const left=rows.filter(r=>r.id!==sub.id).at(-1);
   if(sub.id===current?.id&&left)await follow(left.journal,left.status);
  }));

 const counts=[
  trail.deskRejections.length&&`${plural(trail.deskRejections.length,"desk rejection","desk rejections")} (${trail.deskRejections.map(s=>s.journal).join(", ")})`,
  trail.reviewRejections.length&&`${plural(trail.reviewRejections.length,"rejection after review","rejections after review")} (${trail.reviewRejections.map(s=>s.journal).join(", ")})`,
  trail.withdrawn.length&&`${trail.withdrawn.length} withdrawn (${trail.withdrawn.map(s=>s.journal).join(", ")})`,
 ].filter(Boolean) as string[];

 // Recording what happens next: the outcome buttons while a journal has the paper, else the next journal.
 const canAct=canEdit&&(!!open||current?.status!=="accepted");
 const actionLabel=open?`What happened at ${open.journal}?`:rows.length?"Submit to the next journal":"Record a submission";
 const actions=canAct&&<div className="submission-actions" role="group" aria-label={actionLabel}>
  <p className="submission-actions-label">{actionLabel}</p>
  {open&&nextSteps(open.status).map(step=><button key={step.status} type="button" className={"chip-button"+(isRejection(step.status)?" is-negative":"")} disabled={busy} onClick={()=>void record(open,step.status)}>{step.label}</button>)}
  {!open&&<>
   <input className="input input-compact" value={journal} onChange={e=>setJournal(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void submit()}}}
    placeholder={rows.length?"Next journal":"Journal submitted to"} aria-label={rows.length?"Next journal":"Journal submitted to"}/>
   <button type="button" className="chip-button" disabled={busy||!journal.trim()} onClick={()=>void submit()}><Send aria-hidden/>{rows.length?"Submit to next journal":"Record submission"}</button>
  </>}
  <label className="submission-on">on <input type="date" className="input input-compact" value={on} max={now} onChange={e=>setOn(e.target.value)} aria-label="Date of this step"/></label>
 </div>;

 const tools=(s:Submission)=><span className="submission-tools">
  <button type="button" className="icon-button" aria-label={`Edit ${s.journal}`} aria-pressed={editing===s.id} onClick={()=>setEditing(editing===s.id?null:s.id)}><Pencil/></button>
  <button type="button" className="icon-button" aria-label={`Remove ${s.journal}`} onClick={()=>drop(s)}><Trash2/></button>
 </span>;

 const editor=(s:Submission)=><div className="submission-edit">
  <label>Journal<input className="input" defaultValue={s.journal} onBlur={e=>{const v=e.target.value.trim();if(v&&v!==s.journal)void save(s,{journal:v})}}/></label>
  <label>Submitted<input type="date" className="input" defaultValue={s.submitted_on} max={s.decided_on??now} onBlur={e=>{if(e.target.value&&e.target.value!==s.submitted_on)void save(s,submittedOnPatch(s,e.target.value))}}/></label>
  {s.decided_on&&<label>Decided<input type="date" className="input" defaultValue={s.decided_on} min={s.submitted_on} max={now} onBlur={e=>{if(e.target.value&&e.target.value!==s.decided_on)void save(s,decidedOnPatch(s,e.target.value))}}/></label>}
  <label>Manuscript number<input className="input" defaultValue={s.manuscript_ref} onBlur={e=>{if(e.target.value!==s.manuscript_ref)void save(s,{manuscript_ref:e.target.value.trim()})}}/></label>
  <label className="submission-edit-wide">Decision email link<input className="input" type="url" defaultValue={s.decision_email_url} placeholder="Link to the editor's decision letter" onBlur={e=>{if(e.target.value!==s.decision_email_url)void save(s,{decision_email_url:e.target.value.trim()})}}/></label>
  <label className="submission-edit-wide">Review comments<textarea className="input" rows={4} defaultValue={s.review_comments} placeholder="What this journal's reviewers said"
   onBlur={e=>{if(e.target.value!==s.review_comments)void save(s,{review_comments:e.target.value.trim()})}}/></label>
  <label className="submission-edit-wide">Notes<textarea className="input" rows={2} defaultValue={s.notes} placeholder="Editor's reason, reviewer themes, what to change before the next journal"
   onBlur={e=>{if(e.target.value!==s.notes)void save(s,{notes:e.target.value.trim()})}}/></label>
 </div>;

 // The confirmation is a native dialog rendered in place; inside a card its clicks, keys and drags stay its own.
 const dialog=confirmation&&<span className="submission-confirm" data-no-open onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>{confirmation}</span>;
 const alert=message&&<p className="muted-note submission-error" role="alert">{message}</p>;

 if(error&&compact)return null;
 if(compact){
  // The trail is listed once there is more than one journal (one journal is the status line itself),
  // and always while updating, so each step can be edited or removed.
  const listed=updating&&canEdit?rows:rows.length>1?rows:[];
  const toggle=()=>{setUpdating(!updating);if(updating)setEditing(null)};
  // While open, the whole trail owns its clicks: a click on a step, a label or the gap between the
  // editor's fields must never reach the card or tile around it and open the paper mid-edit. Closed,
  // the status line and the journals listed are part of the card and open it as before.
  return <div className={"submission-trail is-compact"+(updating?" is-updating":"")}
   data-no-open={updating||undefined} onClick={updating?e=>e.stopPropagation():undefined}>
   <div className="submission-head">
    <p className={"submission-status"+(where.negative?" is-negative":"")}>{loading&&!data?"Checking submissions…":where.text}</p>
    {canEdit&&<button type="button" className="submission-update-toggle" aria-expanded={updating} aria-controls={bodyId} onClick={toggle}>
     Update<ChevronDown aria-hidden/></button>}
   </div>
   {listed.length>0&&<ol className="submission-steps">{listed.map((s,i)=><li key={s.id} className={s.id===current?.id?"is-current":""}>
    <div className="submission-step">
     <span className="submission-n">{i+1}</span>
     <span className="submission-journal">{s.journal}</span>
     <span className={"submission-outcome"+(isRejection(s.status)?" is-negative":"")}>{SUBMISSION_STATUS[s.status]}</span>
     {updating&&canEdit&&tools(s)}
    </div>
    {updating&&canEdit&&editing===s.id&&editor(s)}
   </li>)}</ol>}
   {canEdit&&<div className="submission-update" id={bodyId} data-open={updating||undefined} data-no-open>
    <div className="submission-update-inner">
     {counts.length>0&&<p className="muted-note submission-counts">{counts.join(" · ")}</p>}
     {actions}
     {!canAct&&<p className="muted-note">Accepted: nothing left to record.</p>}
    </div>
   </div>}
   {alert}
   {dialog}
  </div>;
 }

 return <section className="panel submission-trail">
  <header className="panel-head"><h2><Route aria-hidden/> Submissions</h2>{rows.length>0&&<span className="muted-note">{plural(rows.length,"journal","journals")} tried</span>}</header>
  {error?<p className="muted-note" role="alert">The submission history could not be loaded: {error}</p>:<>
  <div className="submission-summary">
   <p className={"submission-headline"+(where.negative?" is-negative":"")}>{where.text}</p>
   {(where.detail||counts.length>0)&&<p className="submission-detail">{[where.detail,...counts].filter(Boolean).join(" · ")}</p>}
  </div>
  {rows.length>0&&<ol className="submission-list">{rows.map((s,i)=><li key={s.id} className={s.id===current?.id?"is-current":""}>
   <div className="submission-row">
    <span className="submission-n">{i+1}</span>
    <div className="submission-main">
     <strong>{s.journal}</strong>
     <small>Submitted {formatDate(s.submitted_on)}{s.decided_on?` · decided ${formatDate(s.decided_on)}`:""} · {plural(daysAt(s,now),"day","days")}{s.decided_on?"":" so far"}{s.manuscript_ref?` · ${s.manuscript_ref}`:""}</small>
     {s.history.length>1&&<small>{s.history.map(h=>`${SUBMISSION_STATUS[h.status]} ${formatDate(h.on)}`).join(" → ")}</small>}
     {s.notes&&editing!==s.id&&<p className="submission-notes">{s.notes}</p>}
     {editing!==s.id&&(s.review_comments||safeLink(s.decision_email_url))&&<small>{s.review_comments?"Review comments recorded":""}{s.review_comments&&safeLink(s.decision_email_url)?" · ":""}{safeLink(s.decision_email_url)&&<a href={safeLink(s.decision_email_url)!} target="_blank" rel="noopener noreferrer">Decision email</a>}</small>}
    </div>
    <span className={"badge submission-pill"+(isRejection(s.status)?" is-negative":"")}>{SUBMISSION_STATUS[s.status]}</span>
    {canEdit&&tools(s)}
   </div>
   {editing===s.id&&canEdit&&editor(s)}
  </li>)}</ol>}
  {actions}
  {alert}
  </>}
  {dialog}
 </section>;
}
