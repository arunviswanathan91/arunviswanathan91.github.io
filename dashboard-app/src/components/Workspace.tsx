import { useEffect, useMemo, useState } from "react";
import { AppStatus } from "./AppStatus";
import { CircleUserRound, Command, Menu, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { StoreProvider, useData, useUi } from "../lib/store";
import { loadRaw, save } from "../lib/persist";
import { useHotkeys } from "../lib/keys";
import { ENTITIES, ENTITY_ORDER } from "../entities";
import { Extension } from "../extended/Extension";
import { CHANGED, changedGroups, hydrateLoadCache } from "../extended/lib/db";
import { affects, peek, put } from "../extended/lib/pageCache";
const WORK=new Set(["work"]);
import { TasksHeader } from "../extended/modules/tasks/TasksView";
import { SECTIONS, toneStyle } from "../extended/lib/sections";
import { useRoute } from "../extended/lib/route";
import { TimerHost } from "../extended/modules/bench/timers/TimerHost";
import { FocusHost } from "../extended/modules/focus/FocusHost";
import { Sidebar } from "./Sidebar";
import { AreaTabs } from "./AreaTabs";
import { HomeView } from "./HomeView";
import { SettingsView } from "./SettingsView";
import { EntityView } from "./entity/EntityView";
import { CommandPalette } from "./CommandPalette";
import { ProjectComposer } from "./ProjectComposer";
import { ProjectView } from "./projects/ProjectView";
import { PublicationView } from "./publications/PublicationView";
import { ClippingsView } from "./ClippingsView";
import { TrashView } from "./TrashView";
import type { EntityKey } from "../entities/types";

type ProjectMembership={project_id:string;role:"editor"|"viewer"};

function Shell(){
 const {userId,projects,loading,notices,tables,refreshAll}=useData();
 // The main store holds tasks, projects, publications and their links, so it reloads
 // after saves in the work group (or unknown saves), not after a habit, budget or résumé one.
 useEffect(()=>{const refresh=(e:Event)=>{if(affects(WORK,changedGroups(e)))refreshAll()};window.addEventListener(CHANGED,refresh);return()=>window.removeEventListener(CHANGED,refresh)},[refreshAll]);
 const ui=useUi();
 const route=useRoute();
 const [navOpen,setNavOpen]=useState(false);
 const [sidebarCollapsed,setSidebarCollapsed]=useState(()=>loadRaw("sidebar-collapsed",false));
 const [projectComposer,setProjectComposer]=useState(false);
 // Remembered with the saved pages, so a returning visit draws the shell without
 // waiting for this check; it is still re-run below and corrects itself if it changed.
 // (What a collaborator may see is enforced by the database, not by this.)
 const [membership,setMembership]=useState<ProjectMembership|null|undefined>(()=>peek(`hook:membership:${userId}`) as ProjectMembership|null|undefined);

 useEffect(()=>save("sidebar-collapsed",sidebarCollapsed),[sidebarCollapsed]);

 useEffect(()=>{
  let active=true;
  if(!supabase){setMembership(null);return}
  void supabase.from("project_members").select("project_id,role")
   .eq("user_id",userId).order("created_at",{ascending:true}).limit(1).maybeSingle()
   .then(({data,error})=>{
    if(!active)return;
    const next=(data as ProjectMembership|null)??null;
    setMembership(next);
    if(!error)put(`hook:membership:${userId}`,next);
   });
  return()=>{active=false};
 },[userId]);

 const projectOnly=membership!==undefined&&membership!==null;
 // Tool pages fetch their own data, so they need not wait for the store's tables;
 // only once the membership check confirms this is the owner, not a collaborator.
 const toolPage=ui.view==="extended"&&membership===null;
 const sharedProject=membership?projects.byId.get(membership.project_id)??null:null;

 const hotkeys=useMemo(()=>({
  "mod+k":()=>{if(!projectOnly)ui.setPalette(!ui.palette)},
  "/":()=>{if(!projectOnly)ui.searchRef.current?.focus()},
  n:()=>{if(!projectOnly&&ENTITY_ORDER.includes(ui.view as EntityKey))document.dispatchEvent(new CustomEvent("dash:new",{detail:ui.view}))},
  Escape:()=>{
   if(ui.palette)ui.setPalette(false);
   else if(ui.drawer)ui.closeDrawer();
   else if(ui.selection.ids.length)ui.clearSelection();
  },
 }),[ui,projectOnly]);
 useHotkeys(hotkeys);

 const createProject=async(values:{name:string;description:string|null;color:string|null})=>{
  const row=await projects.insert({user_id:userId,status:"Active",...values});
  if(!row)return false;
  ui.openProject(row.id);return true;
 };

 const currentProject=typeof ui.scope==="string"?projects.byId.get(ui.scope):null;
 const currentPublication=ui.publicationId?tables.publications.byId.get(ui.publicationId):null;
 const sharedPublication=projectOnly&&sharedProject&&currentPublication?.project_id===sharedProject.id?currentPublication:null;
 const sectionLabel=(SECTIONS as Record<string,{label:string}|undefined>)[route.path[0]]?.label;
 const title=ui.view==="extended"?sectionLabel??"Workspace":ui.view==="clippings"?"Clippings":ui.view==="home"?"Home":ui.view==="settings"?"Settings":ui.view==="trash"?"Trash":ui.view==="project"?(currentProject?.name??"Project"):
  ui.view==="publication"?(String(currentPublication?.title??"")||"Publication"):ENTITIES[ui.view as EntityKey].plural;

 useEffect(()=>{
  if(loading||!projectOnly||!sharedProject)return;
  const projectRoute=ui.view==="project"&&ui.scope===sharedProject.id;
  const publicationRoute=ui.view==="publication"&&Boolean(sharedPublication);
  if(!projectRoute&&!publicationRoute)ui.openProject(sharedProject.id);
 },[loading,projectOnly,sharedProject,sharedPublication,ui]);

 if(membership===undefined)return <div className="shell project-only-shell"><main>
  <header className="topbar"><div className="crumb"><strong>Loading workspace…</strong></div></header>
  <div className="page"><div className="skeleton-stack">{Array.from({length:5}).map((_,i)=><div className="skeleton" key={i}/>)}</div></div>
 </main></div>;

 const pageKey=ui.view==="publication"?`publication:${ui.publicationId}`:`${ui.view}:${String(ui.scope)}`;

 return <div className={"shell"+(projectOnly?" project-only-shell":sidebarCollapsed?" sidebar-collapsed":"")}>
  {!projectOnly&&navOpen&&<div className="nav-scrim" onClick={()=>setNavOpen(false)}/>}
  {!projectOnly&&<Sidebar open={navOpen} collapsed={sidebarCollapsed} onToggleCollapsed={()=>setSidebarCollapsed(v=>!v)} onNewProject={()=>setProjectComposer(true)}/>} 
  <main>
   <header className="topbar">
    {!projectOnly&&<button className="icon-button nav-toggle" onClick={()=>setNavOpen(v=>!v)} aria-label="Toggle navigation"><Menu/></button>}
    <div className="crumb">{projectOnly?<><strong>{sharedProject?.name??"Shared project"}</strong></>:<>Workspace / <strong>{title}</strong></>}</div>
    <div className="topbar-end">
     {!projectOnly&&<button className="chip-button" onClick={()=>ui.setPalette(true)} aria-label="Open command palette">
      <Command/><span>Search & commands</span><span className="kbd-hint">K</span>
     </button>}
     <button className="icon-button" onClick={()=>void supabase?.auth.signOut({scope:"local"})} aria-label="Sign out"><CircleUserRound/></button>
    </div>
   </header>

   <div className="page">
    <AppStatus/>
    {notices.map(n=><p key={n.key} className="data-notice" role="alert">
     <span>{n.message}</span>
     <button className="icon-button" onClick={n.dismiss} aria-label="Dismiss"><X/></button>
    </p>)}

    {!projectOnly&&<AreaTabs current={ui.view==="extended"?{tool:route.path[0]}:{view:ui.view}}/>}
    <div className="page-transition" key={pageKey}>{loading&&!toolPage
     ?<div className="skeleton-stack">{Array.from({length:5}).map((_,i)=><div className="skeleton" key={i}/>)}</div>
     :projectOnly&&sharedProject&&sharedPublication?<PublicationView publicationId={sharedPublication.id}
       returnProjectId={sharedProject.id} accessRole={membership?.role}/>
     :projectOnly&&sharedProject?<ProjectView projectId={sharedProject.id} accessRole={membership?.role}/>
     :projectOnly?<div className="empty-state"><p>This shared project is unavailable.</p></div>
     :ui.view==="extended"?<Extension/>
     :ui.view==="home"?(ui.scope==="all"?<><Extension home/><HomeView compact/></>:<HomeView/>)
     :ui.view==="clippings"?<ClippingsView/>
     :ui.view==="settings"?<SettingsView/>
     :ui.view==="trash"?<TrashView/>
     :ui.view==="project"&&typeof ui.scope==="string"?<ProjectView projectId={ui.scope}/>
     :ui.view==="publication"&&ui.publicationId?<PublicationView publicationId={ui.publicationId}/>
     :ui.view==="tasks"?<>
       <div className="extension-workspace" style={toneStyle("tasks")}><TasksHeader view="board" onAdd={()=>document.dispatchEvent(new CustomEvent("dash:new",{detail:"tasks"}))}/></div>
       <EntityView key="tasks" def={ENTITIES.tasks} embedded/></>
     :<EntityView key={ui.view} def={ENTITIES[ui.view as EntityKey]}/>}</div>
   </div>
  </main>

  {!projectOnly&&<CommandPalette/>}
  {!projectOnly&&projectComposer&&<ProjectComposer onClose={()=>setProjectComposer(false)} onCreate={createProject}/>}
 </div>;
}

export function Workspace({userId}:{userId:string}){
 // Restore this account's saved pages before any page renders, so they draw at once.
 useMemo(()=>hydrateLoadCache(userId),[userId]);
 return <StoreProvider userId={userId}><Shell/><TimerHost userId={userId}/><FocusHost/></StoreProvider>;
}
