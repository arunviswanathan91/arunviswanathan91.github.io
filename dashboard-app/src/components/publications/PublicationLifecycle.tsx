import { useState, type CSSProperties } from "react";
import { EditToggle } from "../ui/EditToggle";
import { ArrowRight, Check, FolderKanban, History, Inbox, Tag } from "lucide-react";
import { PUBLICATION_STAGE } from "../../entities";
import type { Row } from "../../entities/types";
import { formatDate } from "../../lib/format";
import { useData, useUi } from "../../lib/store";
import { SelectMenu } from "../ui/SelectMenu";
import { Fold } from "../ui/Fold";

const MAIN_PATH=["Idea","Drafting","Under Review","Revision Requested","Accepted","Published"] as const;

const fallbackAction=(stage:string)=>stage==="Idea"?"Define the paper and its first analysis step":
 stage==="Drafting"?"Complete the draft and co-author review":
 stage==="Under Review"?"Wait for a decision and follow up if the review runs long":
 stage==="Revision Requested"?"Address reviewer comments and resubmit":
 stage==="Rejected"?"Choose whether to revise, resubmit elsewhere or close the paper":
 stage==="Accepted"?"Complete proofs and production requirements":
 "Record the citation and archive the final files";

const possibleOutcomes=(stage:string)=>stage==="Under Review"?"Revision requested, accepted or rejected":
 stage==="Revision Requested"?"Resubmitted, accepted or rejected":
 stage==="Rejected"?"Return to drafting or close the paper":
 stage==="Accepted"?"Published":null;

/** The paper's next action: its own, else the usual one for its stage. */
export const nextActionFor=(publication:Row)=>String(publication.next_action||"").trim()||fallbackAction(String(publication.stage||"Idea"));

/** How long the paper has been at its current stage, from its stage history (else its last edit). */
export function stageAge(publication:Row,events:Row[]){
 const stage=String(publication.stage||"Idea");
 const own=events.filter(e=>e.publication_id===publication.id).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const recorded=own.some(e=>e.to_stage===stage);
 const enteredAt=own.find(e=>e.to_stage===stage)?.created_at??publication.updated_at??publication.created_at;
 const days=enteredAt?Math.max(0,Math.floor((Date.now()-Date.parse(enteredAt))/86400000)):null;
 return {stage,days,recorded,waiting:(stage==="Under Review"||stage==="Revision Requested")&&days!==null&&days>=60};
}

/** Canonical editorial lifecycle and durable stage history. It intentionally
 * stays separate from PublicationWorkflow's freely editable paper work nodes.
 * `inPage` is the publication page, where the paper's title is already the page heading. */
export function PublicationLifecycle({publication,canEdit=true,canReassign=true,stageFollowsTrail=false,inPage=false}:{publication:Row;canEdit?:boolean;canReassign?:boolean;
 /** The stage is set by the submission trail; only Published is chosen by hand (when the paper is out). */
 stageFollowsTrail?:boolean;inPage?:boolean}){
 const {projects,tables,publicationStageEvents,tags}=useData();
 const ui=useUi();
 const [editingId,setEditingId]=useState<string|null>(null);
 const editing=editingId===publication.id&&canEdit;
 const stage=String(publication.stage||"Idea");
 const events=publicationStageEvents.rows.filter(e=>e.publication_id===publication.id)
  .sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const cameFromRevision=events.some(e=>e.to_stage==="Rejected"&&e.from_stage==="Revision Requested");
 const stages=stage==="Rejected"
  ?(["Idea","Drafting","Under Review",...(cameFromRevision?["Revision Requested"]:[]),"Rejected"] as string[])
  :[...MAIN_PATH];
 const currentIndex=Math.max(0,stages.indexOf(stage));
 const directProject=projects.byId.get(publication.project_id??"")??null;
 const paperTagIds=tags.idsFor("publication",publication.id);
 const tagProjects=projects.rows.filter(project=>project.id!==publication.project_id&&
  paperTagIds.some(tagId=>tags.idsFor("project",project.id).includes(tagId)));
 const next=nextActionFor(publication);
 const outcomes=possibleOutcomes(stage);
 const {days:daysInStage,recorded,waiting}=stageAge(publication,publicationStageEvents.rows);

 const history=events.map(event=>({
  id:event.id,
  label:event.from_stage?`Moved from ${event.from_stage} to ${event.to_stage}`:`Started at ${event.to_stage}`,
  at:event.created_at,
 }));
 if(!history.length)history.push({id:"current",label:`Current stage recorded as ${stage}`,at:publication.updated_at||publication.created_at});
 const historyCount=history.length+(publication.decision_email_url?1:0);

 const openProject=(id:string)=>{ui.closeDrawer();ui.openProject(id)};
 const headingId=`publication-lifecycle-heading-${publication.id}`;
 return <section className={"publication-lifecycle field-wide"+(inPage?" is-page":"")} aria-labelledby={headingId}>
  <header className="paper-lifecycle-head">
   <div>
    {inPage?<h2 id={headingId}>Stage</h2>:<><span className="field-label">Selected paper</span><h3 id={headingId}>{publication.title}</h3></>}
    <div className="paper-lifecycle-meta">
     {publication.venue&&<span>{publication.venue}</span>}
     <span className={directProject?"paper-project-link":"paper-project-link is-inbox"}>
      {directProject?<FolderKanban/>:<Inbox/>}
      {editing&&canReassign?<SelectMenu className="paper-project-select" value={publication.project_id??""} label="Assign paper to project"
        options={[{value:"",label:"Inbox — assign a project"},...projects.rows.filter(p=>p.status==="Active"||p.id===publication.project_id)
         .map(p=>({value:p.id,label:p.name}))]}
        onChange={projectId=>void tables.publications.update(publication.id,{project_id:projectId||null})}/>:<span>{directProject?.name??"Inbox"}</span>}
     </span>
    </div>
   </div>
   <div className="paper-lifecycle-tools">{canEdit&&<EditToggle editing={editing} onChange={value=>setEditingId(value?publication.id:null)} label="publication stage and project"/>}
   {editing&&<label className="paper-stage-control"><span>Update stage</span>
    <SelectMenu className="paper-stage-select" value={stage} label="Update publication stage" disabled={!canEdit}
     options={PUBLICATION_STAGE.filter(value=>!stageFollowsTrail||value===stage||value==="Published").map(value=>({value,label:value}))}
     onChange={value=>void tables.publications.update(publication.id,{stage:value})}/>
    {stageFollowsTrail&&<small className="muted-note">The stage follows Submissions.</small>}
   </label>}</div>
  </header>

  <div className="paper-stage-scroll">
   <ol className="paper-stage-flow" style={{"--steps":stages.length} as CSSProperties}
    aria-label={`Publication is currently ${stage}`}>
    {stages.map((value,index)=>{
     const state=index<currentIndex?"is-done":index===currentIndex?"is-current":"";
     return <li className={state} key={value} aria-current={index===currentIndex?"step":undefined}>
      <span className="paper-stage-node">{index<currentIndex?<Check/>:index+1}</span>
      <strong>{value}</strong><small>{index<currentIndex?"Completed":index===currentIndex?"Current":"Possible next"}</small>
     </li>;
    })}
   </ol>
  </div>

  <p className="paper-next-action"><ArrowRight aria-hidden/><span className="paper-next-label">Next action</span><span className="paper-next-text">{next}</span></p>
  {(daysInStage!==null||outcomes)&&<p className={"paper-stage-age"+(waiting?" is-long":"")}>
   {daysInStage!==null&&<>In {stage} for {daysInStage} day{daysInStage===1?"":"s"}{!recorded?" (since last edit)":""}{waiting?<strong> — a polite note to the editor is reasonable now.</strong>:"."}</>}
   {outcomes&&<span> Possible outcomes: {outcomes}.</span>}
  </p>}

  <div className="paper-folds">
   {canReassign&&<Fold className="paper-relations-fold" icon={<Tag/>} title="Project connections from shared tags" count={tagProjects.length}
    summary={tagProjects.length?tagProjects.map(project=>project.name).join(", "):"None yet"} persist="publication.connections">
    {tagProjects.length?<div className="paper-related-projects">{tagProjects.map(project=>{
     const shared=paperTagIds.filter(tagId=>tags.idsFor("project",project.id).includes(tagId))
      .map(tagId=>tags.byId.get(tagId)?.name).filter(Boolean);
     return <span className="paper-related-project" key={project.id}>
      <button onClick={()=>openProject(project.id)}>{project.name}</button>
      <small>{shared.join(", ")}</small>
      {editing&&<button className="link-button" onClick={()=>void tables.publications.update(publication.id,{project_id:project.id})}>Link directly</button>}
     </span>;
    })}</div>:<p className="muted-note">Give the paper and a project the same tag to relate them without moving the paper.</p>}
   </Fold>}

   <Fold className="paper-history-fold" icon={<History/>} title="Stage history" count={historyCount}
    summary={`${history[0].label} · ${formatDate(history[0].at)}`} persist="publication.history">
    <ol className="paper-history-list">
     {history.map(item=><li className="paper-history-row" key={item.id}>
      <span><i/>{item.label}</span><small>{formatDate(item.at,true)}{publication.venue?` · ${publication.venue}`:""}</small>
     </li>)}
     {publication.decision_email_url&&<li className="paper-history-row">
      <span><i/>Decision email linked</span><small>Linked to this paper</small>
     </li>}
    </ol>
    {publicationStageEvents.error
     ?<p className="paper-history-note">Stage history storage is not enabled yet. The current stage still works; run the latest Supabase schema once to start recording changes.</p>
     :!events.length&&<p className="paper-history-note">Earlier stage changes predate history tracking; new changes will be recorded automatically.</p>}
   </Fold>
  </div>
 </section>;
}
