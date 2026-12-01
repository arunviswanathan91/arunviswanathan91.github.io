import { EditToggle } from "../ui/EditToggle";
import { useEffect, useMemo, useRef, useState } from "react";
import {
 ArrowLeft, ArrowRight, BookMarked, CalendarClock, CircleCheck, ExternalLink,
 FileDown, FlaskConical, FolderKanban, Mail, Pencil, Pin, Plus, Send, Trash2, UserRound, Users,
} from "lucide-react";
import { ENTITIES, TASK_STATUS } from "../../entities";
import { dayDelta, formatDate } from "../../lib/format";
import { TAG_COLORS } from "../../lib/tags";
import { useData, useUi } from "../../lib/store";
import { Composer } from "../entity/Composer";
import { Drawer } from "../entity/Drawer";
import { Modal } from "../ui/Modal";
import { SelectMenu } from "../ui/SelectMenu";
import { useConfirmDialog } from "../ui/ConfirmDialog";
import { TagChips, TagEditor } from "../ui/TagChips";
import type { EntityKey, Row } from "../../entities/types";
import type { Person, Project, ProjectStage } from "../../lib/store";
import { ProjectSection, type ProjectSectionTab } from "../../extended/modules/projects/ProjectSections";
import { DateInput } from "../ui/DateInput";
import { PROJECT_PHASES, phaseLabel, phasePatch, rememberProjectTab, takeProjectTab } from "../../lib/projectPhase";
import { paperOfProject, summarise, type Submission } from "../../lib/submissions";
import { today } from "../../extended/lib/dates";
import { SubmissionTrail, useSubmissions } from "../publications/SubmissionTrail";
import { publishedLink, publishedOf, publishedSource } from "../../lib/published";

type ProjectTab="overview"|"work"|"publications"|ProjectSectionTab|"reads"|"people";
const PROJECT_TABS:ProjectTab[]=["overview","work","publications","papers","notes","experiments","meetings","deadlines","trips","goals","reads","files","people"];
// Old workspace links say ?tab=tasks for the work board.
const tabFromHash=():ProjectTab=>{const t=new URLSearchParams(location.hash.split("?")[1]??"").get("tab");return t==="tasks"?"work":PROJECT_TABS.includes(t as ProjectTab)?t as ProjectTab:"overview"};
const AREAS=[["research","Research"],["personal","Personal"],["teaching","Teaching"],["administration","Administration"],["career","Career"],["other","Other"]].map(([value,label])=>({value,label}));
type ProjectEntityKey="tasks"|"publications"|"reads";
type ComposerState={key:ProjectEntityKey;seed:Record<string,unknown>}|null;
const TASK_MIME="application/x-science-project-task";
const options=(values:readonly string[])=>values.map(value=>({value,label:phaseLabel(value)}));
const isClosed=(p:Project)=>p.phase==="Completed";

const cleanTelegram=(value:string|null)=>value?.trim().replace(/^@/,"")||null;
const safeHttp=(value:string)=>{try{const u=new URL(value);return u.protocol==="http:"||u.protocol==="https:"?u.toString():null}catch{return null}};
/** "a, b or c": the empty facts of a section, offered as one "Add …" line. */
const listOr=(items:string[])=>items.length<2?items.join(""):`${items.slice(0,-1).join(", ")} or ${items.at(-1)}`;
/** Past its date and still open: the one state shown in the danger colour. */
const isLate=(iso:unknown,open=true)=>open&&typeof iso==="string"&&dayDelta(iso)<0;
const byDue=(a:Row,b:Row)=>(a.due_at?Date.parse(a.due_at):Infinity)-(b.due_at?Date.parse(b.due_at):Infinity)||String(a.title).localeCompare(String(b.title));
/** A tab bar that scrolls sideways (phones) says which edges hide more tabs, so the fade is drawn only there. */
const markTabEdges=(nav:HTMLElement)=>{
 const more=nav.scrollWidth-nav.clientWidth>1;
 nav.dataset.fadeStart=String(more&&nav.scrollLeft>1);
 nav.dataset.fadeEnd=String(more&&nav.scrollLeft<nav.scrollWidth-nav.clientWidth-1);
};

/** The project heading: a plain <h1> for viewers, click-to-edit for anyone who can edit.
    The <h1> is kept as the page heading; the edit control is a button inside it, so heading
    semantics and keyboard/touch access both hold. Commits on Enter or blur; Escape cancels. */
function EditableTitle({value,canEdit,onSave}:{value:string;canEdit:boolean;onSave(name:string):void}){
 const [editing,setEditing]=useState(false);
 const inputRef=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{if(editing){const el=inputRef.current;el?.focus();el?.select()}},[editing]);
 if(!canEdit)return <h1 className="project-title">{value}</h1>;
 if(editing){
  // A title is one line of prose: collapse any pasted newlines, keep it an in-place edit of the heading.
  const commit=()=>{const next=(inputRef.current?.value??"").replace(/\s+/g," ").trim();if(next&&next!==value)onSave(next);setEditing(false)};
  return <h1 className="project-title"><textarea ref={inputRef} className="project-title-input" rows={1} defaultValue={value} aria-label="Project name"
   onBlur={commit} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();commit()}else if(e.key==="Escape"){e.preventDefault();setEditing(false)}}}/></h1>;
 }
 return <h1 className="project-title"><button type="button" className="project-title-edit" title="Rename project" onClick={()=>setEditing(true)}>
  <span>{value}</span><Pencil aria-hidden/></button></h1>;
}

export function ProjectView({projectId,accessRole}:{projectId:string;accessRole?:"editor"|"viewer"}){
 const data=useData(),ui=useUi();
 const project=data.projects.byId.get(projectId)??null;
 // Coming back from a publication reopens the tab it was opened from.
 const [tab,setTab]=useState<ProjectTab>(()=>{const back=takeProjectTab(projectId);return back&&PROJECT_TABS.includes(back as ProjectTab)&&tabFromHash()==="overview"?back as ProjectTab:tabFromHash()});
 const [composer,setComposer]=useState<ComposerState>(null);
 const [manageStages,setManageStages]=useState(false);
 const [closing,setClosing]=useState(false);
 const [person,setPerson]=useState<{person:Person|"new";membershipId?:string}|null>(null);

 const projectTasks=useMemo(()=>data.tables.tasks.rows.filter(r=>r.project_id===projectId),[data.tables.tasks.rows,projectId]);
 const stages=useMemo(()=>data.projectStages.rows.filter(s=>s.project_id===projectId)
  .sort((a,b)=>a.position-b.position||a.name.localeCompare(b.name)),[data.projectStages.rows,projectId]);
 const directPapers=useMemo(()=>data.tables.publications.rows.filter(r=>r.project_id===projectId),[data.tables.publications.rows,projectId]);
 const projectTagIds=data.tags.idsFor("project",projectId);
 const relatedPapers=useMemo(()=>data.tables.publications.rows.filter(r=>r.project_id!==projectId&&
  projectTagIds.some(tag=>data.tags.idsFor("publication",r.id).includes(tag))),
  [data.tables.publications.rows,data.tags,projectId,projectTagIds.join("|")]);
 const projectReads=useMemo(()=>data.tables.reads.rows.filter(r=>r.project_id===projectId),[data.tables.reads.rows,projectId]);
 const projectPersonIds=useMemo(()=>new Set(data.projectPeople.rows.filter(row=>row.project_id===projectId).map(row=>row.person_id)),[data.projectPeople.rows,projectId]);
 const projectPeople=useMemo(()=>data.people.rows.filter(person=>projectPersonIds.has(person.id)),[data.people.rows,projectPersonIds]);
 const submissions=useSubmissions().data;
 // The open tab is always in view: a deep link such as ?tab=people scrolls the bar to it on a phone.
 const tabsRef=useRef<HTMLElement>(null);
 useEffect(()=>{
  const nav=tabsRef.current,active=nav?.querySelector<HTMLElement>("button.active");
  if(!nav)return;
  if(active&&nav.scrollWidth>nav.clientWidth){
   const n=nav.getBoundingClientRect(),a=active.getBoundingClientRect(),room=40;
   if(a.left<n.left+room)nav.scrollLeft-=n.left+room-a.left;
   else if(a.right>n.right-room)nav.scrollLeft+=a.right-(n.right-room);
  }
  markTabEdges(nav);
 },[tab,!!project]);
 useEffect(()=>{
  const nav=tabsRef.current;if(!nav||typeof ResizeObserver==="undefined")return;
  const ro=new ResizeObserver(()=>markTabEdges(nav));ro.observe(nav);return()=>ro.disconnect();
 },[!!project]);

 if(!project)return <div className="empty-state"><FolderKanban/><p>This project is unavailable or was deleted.</p>
  <button className="primary" onClick={()=>ui.setView("home")}>Return home</button></div>;

 const isOwner=project.user_id===data.userId;
 const canEdit=isOwner||accessRole==="editor";
 const newEntity=(key:ProjectEntityKey,preset:Record<string,unknown>={})=>
  setComposer({key,seed:{...ENTITIES[key].newDefaults({userId:String(project.user_id),projectId}),...preset}});
 const submitEntity=async(values:Record<string,unknown>,tagIds:string[])=>{
  if(!composer)return false;
  const key=composer.key,def=ENTITIES[key];
  const clean=Object.fromEntries(Object.entries(values).filter(([,v])=>v!==""&&v!==undefined));
  const row=await data.tables[key].insert(clean);
  if(!row)return false;
  if(tagIds.length&&def.tagEntity)await data.tags.setFor(def.tagEntity,row.id,tagIds);
  return true;
 };
 // The paper that speaks for the project (its output publication, else its only one) and where it stands.
 const paperId=isOwner?paperOfProject(project,data.tables.publications.rows):null;
 const paperTrail=paperId&&submissions?summarise(submissions.filter(s=>s.publication_id===paperId),today()):null;
 const openPaper=(id:string)=>{rememberProjectTab(projectId,tab);ui.openPublication(id)};
 const drawer=ui.drawer;
 const drawerRow=drawer?data.tables[drawer.entity].byId.get(drawer.id)??null:null;

 const tabs:{key:ProjectTab;label:string;count?:number}[]=[
  {key:"overview",label:"Overview"},{key:"work",label:"Work board",count:projectTasks.length},
  {key:"publications",label:"Publications",count:directPapers.length+relatedPapers.length},
  {key:"papers",label:"Papers"},{key:"notes",label:"Notes"},{key:"experiments",label:"Experiments"},{key:"meetings",label:"Meetings"},{key:"deadlines",label:"Deadlines"},{key:"trips",label:"Trips"},{key:"goals",label:"Goals"},
  {key:"reads",label:"Reads",count:projectReads.length},{key:"files",label:"Files"},{key:"people",label:"People"},
 ];

 // The heading reads as one line of facts: phase, area and the dates the project runs between.
 const area=AREAS.find(a=>a.value===(project.area||"research"))?.label;
 const targetLate=isLate(project.target_date,!isClosed(project)&&project.phase!=="Archived");

 return <div className="project-view">
  <header className="project-head">
   <div className="project-head-main"><p className="kicker">Scientific project</p>
    <EditableTitle value={project.name} canEdit={canEdit} onSave={name=>void data.projects.update(projectId,{name})}/>
    <p className="project-facts">
     <span className="project-phase">{phaseLabel(project.phase)}</span>
     {area&&<span>{area}</span>}
     {project.start_date&&<span>{dayDelta(project.start_date)>0?"Starts":"Started"} {formatDate(project.start_date)}</span>}
     {project.target_date&&<span className={targetLate?"is-late":undefined}>Target {formatDate(project.target_date)}{targetLate&&" (passed)"}</span>}
    </p>
    {project.description&&<p className="project-lede">{project.description}</p>}</div>
   <div className="project-head-actions">
    {isOwner&&<button className={"icon-button"+(project.pinned?" active":"")} aria-pressed={!!project.pinned} title={project.pinned?"Unpin":"Pin to the top of Projects"}
     onClick={()=>void data.projects.update(projectId,{pinned:!project.pinned})}><Pin/></button>}
    <a className="secondary" href={`#/tools/print/project?id=${projectId}`}><FileDown/>PDF summary</a>
    {canEdit&&<button className="secondary" onClick={()=>setManageStages(true)}><FolderKanban/>Manage stages</button>}
    {isOwner&&!isClosed(project)&&project.phase!=="Archived"&&<button className="secondary" onClick={()=>setClosing(true)}><CircleCheck/>Close project</button>}
    {/* The page's one grain action: on tabs with their own "New …" it steps back to a quiet button. */}
    {canEdit&&<button className={tab==="overview"||tab==="work"?"primary":"secondary"} onClick={()=>newEntity("tasks",{stage_id:stages[0]?.id})}><Plus/>Add work</button>}
   </div>
  </header>

  {paperId&&paperTrail?.current&&!isClosed(project)&&<p className="project-paper-line"><span><span className="project-line-label">Paper</span> <button className="link-button" onClick={()=>openPaper(paperId)}>{paperTrail.headline}</button></span>
   {paperTrail.current.status==="accepted"&&project.phase!=="Archived"&&<button className="secondary" onClick={()=>setClosing(true)}><CircleCheck/>Paper accepted: close this project?</button>}</p>}
  {isClosed(project)&&<ClosedBanner project={project} isOwner={isOwner} onOpen={openPaper}/>}
  {closing&&<CloseProjectDialog project={project} onClose={()=>setClosing(false)}/>}

  <nav ref={tabsRef} className="project-tabs" aria-label="Project sections" onScroll={e=>markTabEdges(e.currentTarget)}>
   {tabs.map(t=><button key={t.key} className={tab===t.key?"active":""} aria-current={tab===t.key?"page":undefined}
    onClick={()=>setTab(t.key)}>{t.label}{t.count!==undefined&&<span>{t.count}</span>}</button>)}
  </nav>

  {tab==="overview"&&<ProjectOverview key={project.id} project={project} canEdit={canEdit} isOwner={isOwner}
   tasks={projectTasks} direct={directPapers} related={relatedPapers} submissions={isOwner?submissions??null:null}
   onOpenTask={id=>ui.openDrawer("tasks",id)} onOpenPaper={openPaper} onTab={setTab}
   onAddWork={()=>newEntity("tasks",{stage_id:stages[0]?.id})} onAddPaper={()=>newEntity("publications")}/>}
  {tab==="work"&&<ProjectBoard project={project} stages={stages} tasks={projectTasks}
   canEdit={canEdit} onAdd={stageId=>newEntity("tasks",{stage_id:stageId})} onOpen={id=>ui.openDrawer("tasks",id)} onManage={()=>setManageStages(true)}/>}
  {tab==="publications"&&<ProjectPublications project={project} direct={directPapers} related={relatedPapers}
   canEdit={canEdit} isOwner={isOwner} onAdd={()=>newEntity("publications")} onOpen={openPaper}/>}
  {(tab==="papers"||tab==="notes"||tab==="experiments"||tab==="meetings"||tab==="deadlines"||tab==="trips"||tab==="goals"||tab==="files")&&<ProjectSection key={tab} id={projectId} tab={tab}/>}
  {tab==="reads"&&<ProjectReads project={project} rows={projectReads}
   canEdit={canEdit} isOwner={isOwner} onAdd={()=>newEntity("reads")} onOpen={id=>ui.openDrawer("reads",id)}/>}
  {tab==="people"&&<ProjectPeople projectId={projectId} isOwner={isOwner} onAdd={()=>setPerson({person:"new"})}
   onEdit={(selected,membershipId)=>setPerson({person:selected,membershipId})}/>}

  {manageStages&&canEdit&&<StageManager project={project} stages={stages} tasks={projectTasks} isOwner={isOwner} onClose={()=>setManageStages(false)}/>}
  {person&&isOwner&&<PersonEditor projectId={projectId} person={person.person} membershipId={person.membershipId} onClose={()=>setPerson(null)}/>}
  {composer&&canEdit&&<Composer def={ENTITIES[composer.key]} seed={composer.seed} hiddenFields={isOwner?[]:["project_id","tags"]}
   people={projectPeople} onClose={()=>setComposer(null)} onSubmit={submitEntity}/>}
  {drawer&&drawerRow&&<Drawer def={ENTITIES[drawer.entity]} row={drawerRow} canEdit={canEdit} canDelete={isOwner}
   people={projectPeople} hiddenFields={isOwner?[]:["project_id","tags"]} onClose={ui.closeDrawer}/>}
 </div>;
}

/** Your publications as choices for a project's output: this project's own first. */
const outputOptions=(rows:Row[],projectId:string)=>[{value:"",label:"None"},
 ...[...rows].sort((a,b)=>Number(b.project_id===projectId)-Number(a.project_id===projectId)||String(a.title).localeCompare(String(b.title)))
  .map(r=>({value:String(r.id),label:String(r.title)+(r.project_id===projectId?"":" (another project)")}))];

/** Authors, year, journal and DOI of the output paper, once its published version has been fetched. */
function OutputReference({paper}:{paper:Row}){
 const p=publishedOf(paper);
 if(!p)return <small className="output-reference">No published version yet: add the final DOI on the publication page.</small>;
 const link=publishedLink(p);
 return <small className="output-reference">{publishedSource(p)}{link&&<> · <a href={link} target="_blank" rel="noopener noreferrer">{p.doi?`doi:${p.doi}`:"Open"}</a></>}</small>;
}

function ClosedBanner({project,isOwner,onOpen}:{project:Project;isOwner:boolean;onOpen(id:string):void}){
 const {projects,tables}=useData();
 const output=project.output_publication_id?tables.publications.byId.get(project.output_publication_id)??null:null;
 return <p className="project-closed-banner" role="status">
  <span><CircleCheck aria-hidden/> Closed{project.completed_on?` on ${formatDate(project.completed_on)}`:""}
   {output&&<> · Output: <button className="link-button" onClick={()=>onOpen(String(output.id))}>{publishedOf(output)?.title??String(output.title)}</button></>}
   {output&&<OutputReference paper={output}/>}
   <small> Everything in this project is kept and can still be edited.</small></span>
  {isOwner&&<button className="secondary" onClick={()=>void projects.update(project.id,phasePatch("Active"))}>Reopen</button>}
 </p>;
}

function CloseProjectDialog({project,onClose}:{project:Project;onClose():void}){
 const {projects,tables}=useData();
 const [output,setOutput]=useState(project.output_publication_id??paperOfProject(project,tables.publications.rows)??"");
 const close=async()=>{await projects.update(project.id,{...phasePatch("Completed"),output_publication_id:output||null});onClose()};
 return <Modal kicker="Project" title="Close this project" onClose={onClose}
  footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" onClick={()=>void close()}>Close project</button></>}>
  <p style={{marginBottom:"var(--s-3)"}}>Closing marks the project as finished and lists it after your open projects. Nothing is deleted: its tasks, notes, experiments, files and links stay, and you can reopen it at any time.</p>
  <div className="field"><label className="field-label" htmlFor="close-output">Output publication (optional)</label>
   <SelectMenu id="close-output" value={output} label="Output publication" searchable options={outputOptions(tables.publications.rows,project.id)} onChange={setOutput}/>
   <span className="muted-note">The paper this project produced.</span></div>
 </Modal>;
}

function ProjectOverview({project,canEdit,isOwner,tasks,direct,related,submissions,onOpenTask,onOpenPaper,onTab,onAddWork,onAddPaper}:{
 project:Project;canEdit:boolean;isOwner:boolean;tasks:Row[];direct:Row[];related:Row[];submissions:Submission[]|null;
 onOpenTask(id:string):void;onOpenPaper(id:string):void;onTab(tab:ProjectTab):void;onAddWork():void;onAddPaper():void;
}){
 const {projects,projectLinks,projectFields,tables,tags}=useData();
 const {openDrawer,openPublication}=useUi();
 const {ask,confirmation}=useConfirmDialog();
 const output=project.output_publication_id?tables.publications.byId.get(project.output_publication_id)??null:null;
 const [overviewEdit,setOverviewEdit]=useState(false);
 const [linksEdit,setLinksEdit]=useState(false);
 const [fieldsEdit,setFieldsEdit]=useState(false);
 const links=projectLinks.rows.filter(l=>l.project_id===project.id).sort((a,b)=>a.position-b.position);
 const fields=projectFields.rows.filter(f=>f.project_id===project.id).sort((a,b)=>a.position-b.position);
 const documents=tables.documents.rows.filter(r=>r.project_id===project.id);
 const selectedTags=tags.idsFor("project",project.id);
 const [linkLabel,setLinkLabel]=useState(""),[linkUrl,setLinkUrl]=useState("");
 const [fieldLabel,setFieldLabel]=useState(""),[fieldValue,setFieldValue]=useState("");
 const save=(patch:Record<string,unknown>)=>{if(canEdit)void projects.update(project.id,patch)};
 const addLink=async()=>{
  const label=linkLabel.trim(),url=linkUrl.trim();if(!label||!safeHttp(url))return;
  await projectLinks.insert({user_id:project.user_id,project_id:project.id,label,url,position:(links.at(-1)?.position??-1)+1});
  setLinkLabel("");setLinkUrl("");
 };
 const addField=async()=>{
  const label=fieldLabel.trim();if(!label)return;
  await projectFields.insert({user_id:project.user_id,project_id:project.id,label,value:fieldValue.trim()||null,
   field_type:"text",position:(fields.at(-1)?.position??-1)+1});
  setFieldLabel("");setFieldValue("");
 };
 // Read first: what is still open, sooner due first, and where each paper stands.
 const open=tasks.filter(t=>ENTITIES.tasks.openWhen?.(t)??true).sort(byDue);
 const papers=[...direct.map(p=>({p,related:false})),...related.map(p=>({p,related:true}))];
 const headline=(id:string)=>submissions?summarise(submissions.filter(s=>s.publication_id===id),today()).headline:null;
 // Empty facts are not listed; they are offered as one "Add …" line that opens the editor.
 // Only the owner can set the output publication and the tags, so only the owner is offered them.
 const missing=[!project.objective&&"objective",!project.description&&"description",!project.start_date&&"start date",
  !project.target_date&&"target date",isOwner&&!output&&"output publication",isOwner&&!selectedTags.length&&"tags"].filter(Boolean) as string[];
 const SHOWN=5;

 return <><div className="project-overview-grid">
  <section className="panel project-main-panel" aria-label="Work and publications">
   <section className="project-block">
    <header className="project-block-head"><h2>Next up</h2><span className="project-count">{open.length}</span>
     <button type="button" className="link-button" onClick={()=>onTab("work")}>Work board<ArrowRight aria-hidden/></button></header>
    {open.length?<ul className="project-rows">{open.slice(0,SHOWN).map(task=>{
     const late=isLate(task.due_at);
     return <li key={task.id}><button type="button" className="project-row-title" onClick={()=>onOpenTask(task.id)}>{task.title}</button>
      <span className={"project-row-meta"+(late?" is-late":"")}>{task.due_at?`${late?"Overdue · ":"Due "}${formatDate(task.due_at)}`:String(task.status??"")}</span></li>;
    })}</ul>
    :<p className="project-empty">Nothing open in this project.{canEdit&&<> <button type="button" className="link-button" onClick={onAddWork}>Add work</button></>}</p>}
    {open.length>SHOWN&&<button type="button" className="link-button project-more" onClick={()=>onTab("work")}>{open.length-SHOWN} more on the work board</button>}
   </section>

   <section className="project-block">
    <header className="project-block-head"><h2>Publications</h2><span className="project-count">{papers.length}</span>
     <button type="button" className="link-button" onClick={()=>onTab("publications")}>All publications<ArrowRight aria-hidden/></button></header>
    {papers.length?<ul className="project-rows">{papers.map(({p,related})=>{
     const line=[p.venue,related?"related by tag":null,headline(p.id)].filter(Boolean).join(" · ");
     return <li key={p.id}><span className="project-row-main"><button type="button" className="project-row-title" onClick={()=>onOpenPaper(p.id)}>{p.title}</button>
      {line&&<small>{line}</small>}</span>
      <span className={"badge project-stage"+(p.stage==="Rejected"?" is-neg":"")}>{p.stage}</span></li>;
    })}</ul>
    :<p className="project-empty">No publications yet.{canEdit&&<> <button type="button" className="link-button" onClick={onAddPaper}>Add publication</button></>}</p>}
   </section>
  </section>

  <aside className="panel project-side-panel" aria-label="Project details">
   <section className="project-block project-summary-panel">
    <header className="project-block-head"><h2>Details</h2>{canEdit&&<EditToggle editing={overviewEdit} onChange={setOverviewEdit} label="project overview"/>}</header>
    {overviewEdit&&canEdit?<>
    <div className="field"><label className="field-label" htmlFor="project-objective">Objective</label>
     <textarea id="project-objective" className="input" rows={3} defaultValue={project.objective??""}
      placeholder="What result should this project produce?" disabled={!canEdit}
      onBlur={e=>{if(e.target.value!==project.objective)save({objective:e.target.value.trim()||null})}}/></div>
    <div className="field"><label className="field-label" htmlFor="project-description">Description</label>
     <textarea id="project-description" className="input" rows={3} defaultValue={project.description??""}
      placeholder="Scientific context, scope and decisions" disabled={!canEdit}
      onBlur={e=>{if(e.target.value!==project.description)save({description:e.target.value.trim()||null})}}/></div>
    <div className="project-detail-grid">
     <div className="field"><label className="field-label" htmlFor="project-phase">Project phase</label>
      <SelectMenu id="project-phase" value={project.phase||"Planning"} label="Project phase" disabled={!canEdit}
       options={options(PROJECT_PHASES)} onChange={phase=>{if(phase!==project.phase)save(phasePatch(phase))}}/>
     </div>
     <div className="field"><label className="field-label" htmlFor="project-area">Area</label>
      <SelectMenu id="project-area" value={project.area||"research"} label="Area" disabled={!canEdit}
       options={AREAS} onChange={area=>{if(area!==project.area)save({area})}}/>
     </div>
     <div className="field"><label className="field-label" htmlFor="project-start">Start date</label>
      <DateInput id="project-start" className="input" type="date" value={project.start_date??""} disabled={!canEdit} onChange={e=>save({start_date:e.target.value||null})}/></div>
     <div className="field"><label className="field-label" htmlFor="project-target">Target date</label>
      <DateInput id="project-target" className="input" type="date" value={project.target_date??""} disabled={!canEdit} onChange={e=>save({target_date:e.target.value||null})}/></div>
    </div>
    <div className="field field-wide"><label className="field-label" htmlFor="project-output">Output publication</label>
     <SelectMenu id="project-output" value={project.output_publication_id??""} label="Output publication" disabled={!isOwner} searchable
      options={outputOptions(tables.publications.rows,project.id)} onChange={id=>{if(id!==(project.output_publication_id??""))save({output_publication_id:id||null})}}/>
     <span className="muted-note">The paper this project produced.{!isOwner&&" Set by the project owner."}</span></div>
    <div className="field field-wide"><span className="field-label">Project tags</span>
     {isOwner?<TagEditor tags={tags.tags} selected={selectedTags} label="Project tags"
       onToggle={id=>void tags.setFor("project",project.id,selectedTags.includes(id)?selectedTags.filter(x=>x!==id):[...selectedTags,id])}
       onCreate={async name=>{const tag=await tags.create(name);if(tag)void tags.setFor("project",project.id,[...selectedTags,tag.id])}}/>
      :<><TagChips ids={selectedTags} byId={tags.byId}/><span className="muted-note">Project tags are managed by the owner.</span></>}
    </div>
    </>:<div className="detail-summary">
     {project.objective&&<div className="project-objective"><span className="field-label">Objective</span><p>{project.objective}</p></div>}
     {(output||selectedTags.length>0)&&<dl className="project-facts-list">
      {output&&<div><dt>Output publication</dt><dd><button type="button" className="link-button" onClick={()=>openPublication(output.id)}>{publishedOf(output)?.title??String(output.title)}</button><OutputReference paper={output}/></dd></div>}
      {selectedTags.length>0&&<div><dt>Project tags</dt><dd><TagChips ids={selectedTags} byId={tags.byId}/></dd></div>}
     </dl>}
     {canEdit&&missing.length>0&&<button type="button" className="project-add-line" onClick={()=>setOverviewEdit(true)}><Plus aria-hidden/>Add {listOr(missing)}</button>}
     {!canEdit&&!project.objective&&!output&&!selectedTags.length&&<p className="project-empty">No objective, output publication or tags yet.</p>}
    </div>}
   </section>

   <section className="project-block">
    <header className="project-block-head"><h2>Links</h2>{links.length>0&&<span className="project-count">{links.length}</span>}
     {canEdit&&(links.length>0||linksEdit)&&<EditToggle editing={linksEdit} onChange={setLinksEdit} label="project links"/>}</header>
    {links.length>0&&<div className="resource-list">
     {links.map(link=><div className="resource-row" key={link.id}>
      <a href={safeHttp(link.url)??undefined} target="_blank" rel="noopener noreferrer"><ExternalLink/><span>{link.label}</span></a>
      {linksEdit&&isOwner&&<button className="icon-button" onClick={()=>ask({title:"Move project link to Trash?",message:`“${link.label}” can be restored from Trash.`,confirmLabel:"Move to Trash"},()=>projectLinks.remove(link.id).then(()=>{}))} aria-label={`Move ${link.label} to Trash`}><Trash2/></button>}
     </div>)}
    </div>}
    {!links.length&&!linksEdit&&<p className="project-empty">No links yet.{canEdit&&<> <button type="button" className="link-button" title="Drive folders, repositories, protocols or datasets" onClick={()=>setLinksEdit(true)}>Add a link</button></>}</p>}
    {linksEdit&&canEdit&&!links.length&&<p className="project-empty">Add Drive folders, repositories, protocols or datasets.</p>}
    {linksEdit&&canEdit&&<div className="compact-add-grid">
     <input className="input input-compact" value={linkLabel} placeholder="Label, e.g. Drive folder" aria-label="Link label" onChange={e=>setLinkLabel(e.target.value)}/>
     <input className="input input-compact" type="url" value={linkUrl} placeholder="https://…" aria-label="Link URL" onChange={e=>setLinkUrl(e.target.value)}/>
     <button className="secondary" disabled={!linkLabel.trim()||!safeHttp(linkUrl.trim())} onClick={()=>void addLink()}><Plus/>Add</button>
    </div>}
   </section>

   <section className="project-block">
    <header className="project-block-head"><h2>Custom details</h2>{fields.length>0&&<span className="project-count">{fields.length}</span>}
     {canEdit&&(fields.length>0||fieldsEdit)&&<EditToggle editing={fieldsEdit} onChange={setFieldsEdit} label="custom details"/>}</header>
    {fields.length>0&&(fieldsEdit&&canEdit?<div className="resource-list">
     {fields.map(field=><div className="custom-field-row" key={field.id}>
      <input className="input input-compact" defaultValue={field.label} aria-label="Custom field name"
       disabled={!canEdit}
       onBlur={e=>{const label=e.target.value.trim();if(label&&label!==field.label)void projectFields.update(field.id,{label})}}/>
      <input className="input input-compact" defaultValue={field.value??""} aria-label={`${field.label} value`}
       disabled={!canEdit}
       onBlur={e=>{const value=e.target.value.trim()||null;if(value!==field.value)void projectFields.update(field.id,{value})}}/>
      {isOwner&&<button className="icon-button" onClick={()=>ask({title:"Move custom detail to Trash?",message:`“${field.label}” can be restored from Trash.`,confirmLabel:"Move to Trash"},()=>projectFields.remove(field.id).then(()=>{}))} aria-label={`Move ${field.label} to Trash`}><Trash2/></button>}
     </div>)}
    </div>:<dl className="project-facts-list">
     {fields.map(field=><div key={field.id}><dt>{field.label}</dt><dd className={field.value?undefined:"is-empty"}>{field.value||"Not filled in"}</dd></div>)}
    </dl>)}
    {!fields.length&&!fieldsEdit&&<p className="project-empty">No custom details yet.{canEdit&&<> <button type="button" className="link-button" onClick={()=>setFieldsEdit(true)}>Add a detail</button></>}</p>}
    {fieldsEdit&&canEdit&&<div className="compact-add-grid">
     <input className="input input-compact" value={fieldLabel} placeholder="Field name" aria-label="New custom field name" onChange={e=>setFieldLabel(e.target.value)}/>
     <input className="input input-compact" value={fieldValue} placeholder="Value" aria-label="New custom field value" onChange={e=>setFieldValue(e.target.value)}/>
     <button className="secondary" disabled={!fieldLabel.trim()} onClick={()=>void addField()}><Plus/>Add</button>
    </div>}
   </section>

   <section className="project-block">
    <header className="project-block-head"><h2>Documents</h2>{documents.length>0&&<span className="project-count">{documents.length}</span>}</header>
    {documents.length>0&&<div className="resource-list">{documents.slice(0,5).map(doc=>{
     // A document with a Drive link opens it; one without opens its details, where the link can be added.
     const url=safeHttp(String(doc.drive_url??""));
     return url?<a className="resource-button" key={doc.id} href={url} target="_blank" rel="noopener noreferrer" title="Open in a new tab"><span>{doc.title}</span><small>{doc.kind}</small></a>
      :<button className="resource-button" key={doc.id} title="Open document details" onClick={()=>openDrawer("documents",doc.id)}><span>{doc.title}</span><small>{doc.kind}</small></button>;
    })}</div>}
    {!documents.length&&<p className="project-empty">No project documents yet. <button type="button" className="link-button" onClick={()=>onTab("files")}>Open files</button></p>}
   </section>
  </aside>
 </div>{confirmation}</>;
}

function ProjectBoard({project,stages,tasks,canEdit,onAdd,onOpen,onManage}:{
 project:Project;stages:ProjectStage[];tasks:Row[];canEdit:boolean;onAdd(stageId:string|null):void;onOpen(id:string):void;onManage():void;
}){
 const {tables,people,projectPeople}=useData();
 const memberIds=new Set(projectPeople.rows.filter(row=>row.project_id===project.id).map(row=>row.person_id));
 const peopleById=new Map(people.rows.filter(person=>memberIds.has(person.id)).map(p=>[p.id,p]));
 const publicationsById=new Map(tables.publications.rows.map(p=>[p.id,p]));
 const stageIds=new Set(stages.map(s=>s.id));
 const unassigned=tasks.filter(t=>!t.stage_id||!stageIds.has(t.stage_id));
 const columns=[...stages,...(unassigned.length?[{id:"",name:"Unsorted",color:"slate",position:999,category:"Backlog"} as ProjectStage]:[])];
 const move=(id:string,stageId:string)=>void tables.tasks.update(id,{stage_id:stageId||null});

 return <section className="project-workspace">
  <div className="project-section-head"><div><h2>Custom workflow</h2><p className="subtitle">Each column belongs only to {project.name}.</p></div>
   {canEdit&&<button className="secondary" onClick={onManage}><FolderKanban/>Add or reorder stages</button>}</div>
  <div className="project-board">
   {columns.map(stage=>{
    const rows=tasks.filter(t=>stage.id?t.stage_id===stage.id:!t.stage_id||!stageIds.has(t.stage_id));
    return <section className="project-column" key={stage.id||"unsorted"}
     onDragOver={e=>{if(canEdit&&stage.id&&e.dataTransfer.types.includes(TASK_MIME)){e.preventDefault();e.dataTransfer.dropEffect="move"}}}
     onDrop={e=>{if(!canEdit)return;e.preventDefault();const id=e.dataTransfer.getData(TASK_MIME);if(stage.id&&tasks.some(t=>t.id===id))move(id,stage.id)}}>
     <header className="project-column-head"><span className={"project-dot tint-"+(stage.color??"slate")} aria-hidden/><span className="column-name">{stage.name}</span><b>{rows.length}</b>
      {canEdit&&stage.id&&<button className="icon-button" onClick={()=>onAdd(stage.id)} aria-label={`Add work to ${stage.name}`}><Plus/></button>}</header>
     <div className="project-task-list">
      {rows.map(task=>{
       const assigned=peopleById.get(task.assignee_id??"");
       const paper=publicationsById.get(task.publication_id??"");
       const handle=cleanTelegram(assigned?.telegram_handle??null);
       return <article className="project-task" key={task.id} draggable={canEdit} onDragStart={e=>{if(!canEdit)return;e.dataTransfer.setData(TASK_MIME,task.id);e.dataTransfer.effectAllowed="move"}}
        onClick={e=>{if(!(e.target as HTMLElement).closest("a,button,select,input"))onOpen(task.id)}}>
        <button className="project-task-title" onClick={()=>onOpen(task.id)}>{task.title}</button>
        {paper&&<span className="project-task-paper"><FlaskConical/>{paper.title}</span>}
        {assigned&&<span className="project-task-meta"><UserRound/>{assigned.name}{assigned.role?` · ${assigned.role}`:""}</span>}
        {task.due_at&&<span className={"project-task-meta"+(isLate(task.due_at,task.status!=="Done")?" is-late":"")}><CalendarClock/>{isLate(task.due_at,task.status!=="Done")?"Overdue · due":"Due"} {formatDate(task.due_at,false)}</span>}
        {task.follow_up_at&&<span className="follow-up-meta"><Send/>Follow up {formatDate(task.follow_up_at,true)}</span>}
        <div className="project-task-actions">
         <SelectMenu className="input input-compact" value={task.stage_id??""} label={`Move ${task.title}`} disabled={!canEdit}
          options={[{value:"",label:"Unsorted"},...stages.map(s=>({value:s.id,label:s.name}))]} onChange={value=>move(task.id,value)}/>
         {assigned?.email&&<a className="icon-button" href={`mailto:${assigned.email}`} aria-label={`Email ${assigned.name}`}><Mail/></a>}
         {handle&&<a className="icon-button" href={`https://t.me/${handle}`} target="_blank" rel="noopener noreferrer" aria-label={`Open Telegram for ${assigned?.name}`}><Send/></a>}
        </div>
       </article>;
      })}
      {!rows.length&&<p className="column-empty">Nothing here</p>}
     </div>
    </section>;
   })}
  </div>
 </section>;
}

function ProjectPublications({project,direct,related,canEdit,isOwner,onAdd,onOpen}:{
 project:Project;direct:Row[];related:Row[];canEdit:boolean;isOwner:boolean;onAdd():void;onOpen(id:string):void;
}){
 const {tables,publicationNodes,tags}=useData();
 const card=(paper:Row,relation:"project"|"tag")=>{
  const nodes=publicationNodes.rows.filter(n=>n.publication_id===paper.id);
  const done=nodes.filter(n=>n.status==="Done").length;
  const tagIds=tags.idsFor("publication",paper.id);
  return <article className="project-paper" key={paper.id} onClick={e=>{if(!(e.target as HTMLElement).closest("button,a,input,select,textarea,label"))onOpen(paper.id)}}>
   <div className="project-paper-head"><span className={"badge project-stage"+(paper.stage==="Rejected"?" is-neg":"")}>{paper.stage}</span>
    {paper.id===project.output_publication_id&&<span className="badge project-stage">Output</span>}
    {relation==="tag"&&<span className="badge project-stage is-quiet">Related by tag</span>}</div>
   <button className="project-paper-title" onClick={()=>onOpen(paper.id)}>{paper.title}</button>
   {paper.venue&&<p className="subtitle">{paper.venue}</p>}
   {tagIds.length>0&&<TagChips ids={tagIds} byId={tags.byId} max={4}/>}
   {isOwner&&<SubmissionTrail publication={paper} canEdit={isOwner} compact/>}
   <div className="paper-progress"><span>{nodes.length?`${done} of ${nodes.length} custom steps complete`:"No custom steps yet"}</span>
    {relation==="tag"&&isOwner&&<button className="link-button" onClick={()=>void tables.publications.update(paper.id,{project_id:project.id})}>Link directly</button>}</div>
  </article>;
 };
 const any=direct.length+related.length>0;
 return <section className="project-workspace">
  <div className="project-section-head"><div><h2>Publications</h2><p className="subtitle">Direct project papers and papers related through shared tags.</p></div>
   {canEdit&&any&&<button className="primary" onClick={onAdd}><Plus/>New publication</button>}</div>
  {any&&<div className="project-paper-grid">{direct.map(p=>card(p,"project"))}{related.map(p=>card(p,"tag"))}</div>}
  {!any&&<p className="project-empty project-empty-line"><FlaskConical aria-hidden/>No publications are linked to this project or its tags.{canEdit&&<> <button className="link-button" onClick={onAdd}>Add publication</button></>}</p>}
 </section>;
}

function ProjectReads({project,rows,canEdit,isOwner,onAdd,onOpen}:{project:Project;rows:Row[];canEdit:boolean;isOwner:boolean;onAdd():void;onOpen(id:string):void}){
 const {tables}=useData();
 const [existing,setExisting]=useState("");
 const inbox=tables.reads.rows.filter(r=>!r.project_id);
 return <section className="project-workspace">
  <div className="project-section-head"><div><h2>Project Reads</h2><p className="subtitle">Links saved from the web or Telegram for {project.name}.</p></div>
   {canEdit&&rows.length>0&&<button className="primary" onClick={onAdd}><Plus/>New Read</button>}</div>
  {isOwner&&inbox.length>0&&<div className="assign-read"><SelectMenu value={existing} onChange={setExisting} label="Choose an Inbox read"
   options={[{value:"",label:"Assign an existing Inbox Read…"},...inbox.map(r=>({value:r.id,label:String(r.title||r.url)}))]}/>
   <button className="secondary" disabled={!existing} onClick={async()=>{if(await tables.reads.update(existing,{project_id:project.id}))setExisting("")}}>Assign</button></div>}
  {rows.length>0&&<div className="project-read-list">
   {rows.map(read=><article className="project-read" key={read.id} onClick={e=>{if(!(e.target as HTMLElement).closest("a,button"))onOpen(read.id)}}>
    <BookMarked/><button onClick={()=>onOpen(read.id)}>{read.title||read.url}</button>
    <a href={safeHttp(read.url)??undefined} target="_blank" rel="noopener noreferrer" aria-label="Open Read"><ExternalLink/></a>
   </article>)}
  </div>}
  {!rows.length&&<p className="project-empty project-empty-line"><BookMarked aria-hidden/>No Reads assigned to this project yet.{canEdit&&<> <button className="link-button" onClick={onAdd}>New Read</button></>}</p>}
 </section>;
}

function ProjectPeople({projectId,isOwner,onAdd,onEdit}:{projectId:string;isOwner:boolean;onAdd():void;onEdit(person:Person,membershipId:string):void}){
 const {people,projectPeople,tables,publicationNodes}=useData();
 const projectTasks=tables.tasks.rows.filter(r=>r.project_id===projectId);
 const paperIds=new Set(tables.publications.rows.filter(r=>r.project_id===projectId).map(r=>r.id));
 const counts=new Map<string,number>();
 for(const task of projectTasks)if(task.assignee_id)counts.set(task.assignee_id,(counts.get(task.assignee_id)??0)+1);
 for(const node of publicationNodes.rows)if(paperIds.has(node.publication_id)&&node.assignee_id)counts.set(node.assignee_id,(counts.get(node.assignee_id)??0)+1);
 const memberships=projectPeople.rows.filter(row=>row.project_id===projectId);
 const membershipByPerson=new Map(memberships.map(row=>[row.person_id,row]));
 const ordered=memberships.map(row=>people.byId.get(row.person_id)).filter((person):person is Person=>Boolean(person))
  .sort((a,b)=>(counts.get(b.id)??0)-(counts.get(a.id)??0)||a.name.localeCompare(b.name));
 return <section className="project-workspace">
  <div className="project-section-head"><div><h2>Private people directory</h2><p className="subtitle">These are labels and contact details only. No invitation is sent and they cannot see the workspace.</p></div>
   {isOwner&&ordered.length>0&&<button className="primary" onClick={onAdd}><Plus/>Add person</button>}</div>
  {ordered.length>0&&<div className="people-grid">{ordered.map(person=>{
   const handle=cleanTelegram(person.telegram_handle);
   return <article className="person-card" key={person.id}>
    <div className="person-avatar">{person.name.slice(0,2).toUpperCase()}</div><div className="person-main"><strong>{person.name}</strong>
     <span>{[person.role,person.organization].filter(Boolean).join(" · ")||"Private contact"}</span>
     <small>{counts.get(person.id)??0} assigned item(s) in this project</small></div>
    <div className="person-actions">{isOwner&&<button className="icon-button" onClick={()=>onEdit(person,membershipByPerson.get(person.id)!.id)} aria-label={`Edit ${person.name}`}><Pencil/></button>}
     {person.email&&<a className="icon-button" href={`mailto:${person.email}`} aria-label={`Email ${person.name}`}><Mail/></a>}
     {handle&&<a className="icon-button" href={`https://t.me/${handle}`} target="_blank" rel="noopener noreferrer" aria-label={`Open Telegram for ${person.name}`}><Send/></a>}</div>
   </article>})}</div>}
  {!ordered.length&&<p className="project-empty project-empty-line"><Users aria-hidden/>{isOwner?<>No people in this project yet. <button className="link-button" onClick={onAdd}>Add person</button></>:"No people are assigned to work in this project yet."}</p>}
 </section>;
}

function StageManager({project,stages,tasks,isOwner,onClose}:{project:Project;stages:ProjectStage[];tasks:Row[];isOwner:boolean;onClose():void}){
 const {projectStages}=useData();
 const {ask,confirmation}=useConfirmDialog();
 const [name,setName]=useState(""),[category,setCategory]=useState<string>("In progress"),[color,setColor]=useState("slate");
 const add=async()=>{const title=name.trim();if(!title)return;
  const row=await projectStages.insert({user_id:project.user_id,project_id:project.id,name:title,category,color,position:(stages.at(-1)?.position??-1)+1});
  if(row)setName("");
 };
 const move=async(index:number,delta:number)=>{const stage=stages[index],other=stages[index+delta];if(!stage||!other)return;
  const position=stage.position;await projectStages.update(stage.id,{position:other.position});await projectStages.update(other.id,{position});
 };
 return <><Modal kicker="Project workflow" title={`Stages for ${project.name}`} size="lg" onClose={onClose}
  footer={close=><button type="button" className="primary" onClick={close}>Done</button>}>
  <p className="stage-help">Names are fully custom. The behaviour keeps the global Tasks page compatible when a card moves.</p>
  <div className="stage-list">{stages.map((stage,index)=>{
   const used=tasks.filter(t=>t.stage_id===stage.id).length;
   return <div className="stage-row" key={stage.id}>
    <span className={"project-dot tint-"+(stage.color??"slate")}/>
    <input className="input input-compact" defaultValue={stage.name} aria-label="Stage name"
     onBlur={e=>{const value=e.target.value.trim();if(value&&value!==stage.name)void projectStages.update(stage.id,{name:value})}}/>
    <SelectMenu className="input input-compact" value={stage.category} label={`${stage.name} behaviour`}
     options={options(TASK_STATUS)} onChange={category=>void projectStages.update(stage.id,{category})}/>
    <SelectMenu className="input input-compact" value={stage.color??"slate"} label={`${stage.name} colour`}
     options={options(TAG_COLORS)} onChange={color=>void projectStages.update(stage.id,{color})}/>
    <span className="muted-note">{used} card{used===1?"":"s"}</span>
    <button className="icon-button" disabled={index===0} onClick={()=>void move(index,-1)} aria-label={`Move ${stage.name} left`}><ArrowLeft/></button>
    <button className="icon-button" disabled={index===stages.length-1} onClick={()=>void move(index,1)} aria-label={`Move ${stage.name} right`}><ArrowRight/></button>
    {isOwner&&<button className="icon-button" disabled={used>0} title={used?"Move its cards before deleting":"Move stage to Trash"}
     onClick={()=>ask({title:"Move stage to Trash?",message:`“${stage.name}” can be restored from Trash.`,confirmLabel:"Move to Trash"},()=>projectStages.remove(stage.id).then(()=>{}))} aria-label={`Move ${stage.name} to Trash`}><Trash2/></button>}
   </div>})}</div>
  <div className="stage-add">
   <input className="input" value={name} placeholder="New stage, e.g. Wet lab" aria-label="New stage name" onChange={e=>setName(e.target.value)}
    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void add()}}}/>
   <SelectMenu value={category} label="New stage behaviour" options={options(TASK_STATUS)} onChange={setCategory}/>
   <SelectMenu value={color} label="New stage colour" options={options(TAG_COLORS)} onChange={setColor}/>
   <button type="button" className="secondary" disabled={!name.trim()} onClick={()=>void add()}><Plus/>Add stage</button>
  </div>
 </Modal>{confirmation}</>;
}

function PersonEditor({projectId,person,membershipId,onClose}:{projectId:string;person:Person|"new";membershipId?:string;onClose():void}){
 const {userId,people,projectPeople}=useData();
 const {ask,confirmation}=useConfirmDialog();
 const current=person==="new"?null:person;
 const memberIds=new Set(projectPeople.rows.filter(row=>row.project_id===projectId).map(row=>row.person_id));
 const availablePeople=people.rows.filter(candidate=>!memberIds.has(candidate.id))
  .sort((a,b)=>a.name.localeCompare(b.name));
 const [addMode,setAddMode]=useState<"existing"|"new">(availablePeople.length?"existing":"new");
 const [selectedPersonIds,setSelectedPersonIds]=useState<string[]>([]);
 const [values,setValues]=useState({name:current?.name??"",role:current?.role??"",organization:current?.organization??"",
  email:current?.email??"",telegram_handle:current?.telegram_handle??"",notes:current?.notes??""});
 const set=(key:keyof typeof values,value:string)=>setValues(v=>({...v,[key]:value}));
 const addExisting=async(close:()=>void)=>{
  const ids=selectedPersonIds.filter(id=>availablePeople.some(candidate=>candidate.id===id));
  if(!ids.length)return;
  const failed:string[]=[];
  for(const personId of ids){
   const saved=await projectPeople.insert({user_id:userId,project_id:projectId,person_id:personId});
   if(!saved)failed.push(personId);
  }
  if(failed.length)setSelectedPersonIds(failed);else close();
 };
 const togglePerson=(personId:string)=>setSelectedPersonIds(ids=>
  ids.includes(personId)?ids.filter(id=>id!==personId):[...ids,personId]);
 const save=async(close:()=>void)=>{
  const name=values.name.trim();if(!name)return;
  const payload={name,role:values.role.trim()||null,organization:values.organization.trim()||null,email:values.email.trim()||null,
   telegram_handle:cleanTelegram(values.telegram_handle),notes:values.notes.trim()||null};
  let saved=false;
  if(current)saved=await people.update(current.id,payload);
  else{
   const created=await people.insert({user_id:userId,...payload});
   saved=Boolean(created&&await projectPeople.insert({user_id:userId,project_id:projectId,person_id:created.id}));
  }
 if(saved)close();
 };
 return <><Modal kicker="Private contact" title={current?`Edit ${current.name}`:"Add person"} onClose={onClose}
  footer={close=><><button type="button" className="secondary" onClick={close}>Cancel</button>
   {current&&membershipId&&<button type="button" className="danger-button" onClick={()=>ask({title:"Remove person from this project?",
    message:`${current.name} will be removed only from this project. Other projects and assignments are unchanged. You can restore this membership from Trash.`,confirmLabel:"Remove from project"},
    async()=>{if(await projectPeople.remove(membershipId))close()})}><Trash2/>Remove from project</button>}
   {!current&&addMode==="existing"
    ?<button type="button" className="primary" disabled={!selectedPersonIds.length} onClick={()=>void addExisting(close)}>
      {"Add selected"+(selectedPersonIds.length?" ("+selectedPersonIds.length+")":"")}
     </button>
    :<button type="button" className="primary" disabled={!values.name.trim()} onClick={()=>void save(close)}>Save</button>}</>}>
  <div className="private-note"><Users/><span>This person is a private label in your workspace. No invitation or message will be sent.</span></div>
  {!current&&availablePeople.length>0&&<div className="seg person-add-mode" role="tablist" aria-label="Add person method">
   <button type="button" role="tab" aria-selected={addMode==="existing"} className={addMode==="existing"?"active":""}
    onClick={()=>setAddMode("existing")}>Existing person</button>
   <button type="button" role="tab" aria-selected={addMode==="new"} className={addMode==="new"?"active":""}
    onClick={()=>setAddMode("new")}>New person</button>
  </div>}
  {!current&&addMode==="existing"?<div className="existing-person-picker">
   <div className="person-picker-head"><span className="field-label">People from your workspace</span>
    {availablePeople.length>1&&<button type="button" className="link-button" onClick={()=>
     setSelectedPersonIds(selectedPersonIds.length===availablePeople.length?[]:availablePeople.map(candidate=>candidate.id))}>
     {selectedPersonIds.length===availablePeople.length?"Clear":"Select all"}
    </button>}
   </div>
   <div className="person-picker-list">
    {availablePeople.map(candidate=>{
     const checked=selectedPersonIds.includes(candidate.id);
     return <label className={"person-picker-row"+(checked?" selected":"")} key={candidate.id}>
      <input type="checkbox" checked={checked} onChange={()=>togglePerson(candidate.id)}/>
      <span className="person-avatar">{candidate.name.slice(0,2).toUpperCase()}</span>
      <span className="person-picker-copy"><strong>{candidate.name}</strong>
       <small>{[candidate.role,candidate.organization].filter(Boolean).join(" · ")||candidate.email||"Private contact"}</small></span>
     </label>;
    })}
    {!availablePeople.length&&<p className="subtitle">Everyone in your private directory is already linked to this project.</p>}
   </div>
   <p className="subtitle">Choose one or more people. They will be linked together without creating duplicate contacts.</p>
  </div>:<div className="field-grid">
   <div className="field field-wide"><label className="field-label" htmlFor="person-name">Name</label><input id="person-name" className="input" autoFocus value={values.name} onChange={e=>set("name",e.target.value)}/></div>
   <div className="field"><label className="field-label" htmlFor="person-role">Role</label><input id="person-role" className="input" value={values.role} placeholder="PI, collaborator…" onChange={e=>set("role",e.target.value)}/></div>
   <div className="field"><label className="field-label" htmlFor="person-org">Organisation</label><input id="person-org" className="input" value={values.organization} onChange={e=>set("organization",e.target.value)}/></div>
   <div className="field"><label className="field-label" htmlFor="person-email">Email</label><input id="person-email" className="input" type="email" value={values.email} onChange={e=>set("email",e.target.value)}/></div>
   <div className="field"><label className="field-label" htmlFor="person-telegram">Telegram handle</label><input id="person-telegram" className="input" value={values.telegram_handle} placeholder="username" onChange={e=>set("telegram_handle",e.target.value)}/></div>
   <div className="field field-wide"><label className="field-label" htmlFor="person-notes">Notes</label><textarea id="person-notes" className="input" rows={3} value={values.notes} onChange={e=>set("notes",e.target.value)}/></div>
  </div>}
 </Modal>{confirmation}</>;
}
