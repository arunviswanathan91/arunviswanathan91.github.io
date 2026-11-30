import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { supabase } from "./supabase";
import { useTable } from "./useTable";
import { useTags } from "./tags";
import { defaultQuery } from "./query";
import { save, loadRaw } from "./persist";
import { ENTITIES, ENTITY_ORDER } from "../entities";
import type { TableStore } from "./useTable";
import type { TagStore } from "./tags";
import type { Query, Scope } from "./query";
import type { EntityKey, Row } from "../entities/types";

export interface Project extends Row{
 id:string;name:string;description:string|null;objective:string|null;status:string;phase:string;
 ws_status?:string;area?:string;pinned?:boolean;completed_on?:string|null;
 /** The paper this project produced. */
 output_publication_id?:string|null;
 color:string|null;start_date:string|null;target_date:string|null;created_at:string;updated_at:string;
}
export interface Person extends Row{
 id:string;name:string;role:string|null;organization:string|null;email:string|null;
 telegram_handle:string|null;notes:string|null;created_at:string;updated_at:string;
}
export interface ProjectPerson extends Row{
 id:string;project_id:string;person_id:string;created_at:string;updated_at:string;
}
export interface ProjectStage extends Row{
 id:string;project_id:string;name:string;color:string|null;position:number;category:string;created_at:string;updated_at:string;
}
export interface ProjectLink extends Row{
 id:string;project_id:string;label:string;url:string;kind:string|null;position:number;created_at:string;updated_at:string;
}
export interface ProjectField extends Row{
 id:string;project_id:string;label:string;value:string|null;field_type:string;position:number;created_at:string;updated_at:string;
}
export interface PublicationNode extends Row{
 id:string;publication_id:string;title:string;status:string;assignee_id:string|null;due_at:string|null;
 position:number;notes:string|null;completed_at:string|null;created_at:string;updated_at:string;
}
export interface PublicationStageEvent extends Row{
 id:string;publication_id:string;from_stage:string|null;to_stage:string;created_at:string;
}
export interface TrashItem extends Row{
 id:string;user_id:string;source_table:string;record_id:string;item_type:string;
 title:string;batch_id:string|null;deleted_at:string;purge_at:string;
}
export interface TrashBatch extends Row{
 id:string;user_id:string;batch_type:string;title:string;item_count:number;
 metadata:Record<string,unknown>;deleted_at:string;purge_at:string;
}
export type ViewKey=EntityKey|"extended"|"clippings"|"home"|"project"|"publication"|"settings"|"trash";
export type Theme="system"|"light"|"dark";
export interface NoticeItem{key:string;message:string;dismiss():void}

const PROJECT_SELECT="id,user_id,name,description,objective,status,phase,ws_status,area,pinned,completed_on,output_publication_id,color,start_date,target_date,created_at,updated_at";
interface DataValue{
 userId:string;
 tables:Record<EntityKey,TableStore>;
 projects:TableStore<Project>;
 people:TableStore<Person>;
 projectPeople:TableStore<ProjectPerson>;
 projectStages:TableStore<ProjectStage>;
 projectLinks:TableStore<ProjectLink>;
 projectFields:TableStore<ProjectField>;
 publicationNodes:TableStore<PublicationNode>;
 publicationStageEvents:TableStore<PublicationStageEvent>;
 trashItems:TableStore<TrashItem>;
 trashBatches:TableStore<TrashBatch>;
 tags:TagStore;
 loading:boolean;
 notices:NoticeItem[];
 refreshAll():void;
 chatId:number|null;
 refreshTelegram():Promise<void>;
 deleteProject(id:string):Promise<void>;
 restoreTrashItem(id:string):Promise<string|null>;
 purgeTrashItem(id:string):Promise<string|null>;
 restoreTrashBatch(id:string):Promise<string|null>;
 purgeTrashBatch(id:string):Promise<string|null>;
 emptyTrash():Promise<string|null>;
}
interface UiValue{
 view:ViewKey;setView(v:ViewKey):void;openProject(id:string):void;
 publicationId:string|null;openPublication(id:string):void;
 scope:Scope;setScope(s:Scope):void;
 queries:Record<EntityKey,Query>;
 setQuery(k:EntityKey,patch:Partial<Query>):void;
 drawer:{entity:EntityKey;id:string}|null;
 openDrawer(entity:EntityKey,id:string):void;closeDrawer():void;
 selection:{entity:EntityKey|null;ids:string[]};
 toggleSelect(entity:EntityKey,id:string):void;
 setSelection(entity:EntityKey,ids:string[]):void;
 clearSelection():void;
 palette:boolean;setPalette(v:boolean):void;
 theme:Theme;setTheme(t:Theme):void;
 searchRef:RefObject<HTMLInputElement>;
}

const Data=createContext<DataValue|null>(null);
const Ui=createContext<UiValue|null>(null);
export const useData=()=>useContext(Data)!;
export const useUi=()=>useContext(Ui)!;
export const useEntityTable=(key:EntityKey)=>useData().tables[key];

export function applyTheme(theme:Theme){
 const el=document.documentElement;
 if(theme==="system")el.removeAttribute("data-theme"); else el.setAttribute("data-theme",theme);
 // The phone's status and navigation bars take the page ground, so no colour band shows
 // above or below the app. A chosen theme wins over the system one.
 const GROUND={light:"#f7f7f6",dark:"#0f0f0f"};
 document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m=>{
  const scheme=(m.media.match(/(light|dark)/)?.[1]??"light") as "light"|"dark";
  m.content=GROUND[theme==="system"?scheme:theme];
 });
}

const initialRoute=():{view:ViewKey;scope:Scope;publicationId:string|null}=>{
 const hash=location.hash.replace(/^#\/?/,"").replace(/\?.*$/,"");
 if(hash.startsWith("tools/"))return {view:"extended",scope:"all",publicationId:null};
 const project=hash.match(/^project\/([0-9a-f-]+)(?:\?.*)?$/i);
 if(project)return {view:"project",scope:project[1],publicationId:null};
 const publication=hash.match(/^publication\/([0-9a-f-]+)$/i);
 if(publication)return {view:"publication",scope:"all",publicationId:publication[1]};
 const view=(hash&&(hash==="clippings"||hash==="home"||hash==="settings"||hash==="trash"||ENTITY_ORDER.includes(hash as EntityKey))?hash:"home") as ViewKey;
 return {view,scope:"all",publicationId:null};
};

export function StoreProvider({userId,children}:{userId:string;children:ReactNode}){
 const tasks=useTable(ENTITIES.tasks.table,ENTITIES.tasks.select,ENTITIES.tasks.defaultSort);
 const publications=useTable(ENTITIES.publications.table,ENTITIES.publications.select,ENTITIES.publications.defaultSort);
 const documents=useTable(ENTITIES.documents.table,ENTITIES.documents.select,ENTITIES.documents.defaultSort);
 const jobs=useTable(ENTITIES.jobs.table,ENTITIES.jobs.select,ENTITIES.jobs.defaultSort);
 const reminders=useTable(ENTITIES.reminders.table,ENTITIES.reminders.select,ENTITIES.reminders.defaultSort);
 const reads=useTable(ENTITIES.reads.table,ENTITIES.reads.select,ENTITIES.reads.defaultSort);
 const opportunities=useTable(ENTITIES.opportunities.table,ENTITIES.opportunities.select,ENTITIES.opportunities.defaultSort);
 const projects=useTable<Project>("projects",PROJECT_SELECT,{key:"name",dir:"asc"});
 const people=useTable<Person>("people","id,user_id,name,role,organization,email,telegram_handle,notes,created_at,updated_at",{key:"name",dir:"asc"});
 const projectPeople=useTable<ProjectPerson>("project_people","id,user_id,project_id,person_id,created_at,updated_at",{key:"created_at",dir:"asc"});
 const projectStages=useTable<ProjectStage>("project_stages","id,user_id,project_id,name,color,position,category,created_at,updated_at",{key:"position",dir:"asc"});
 const projectLinks=useTable<ProjectLink>("project_links","id,user_id,project_id,label,url,kind,position,created_at,updated_at",{key:"position",dir:"asc"});
 const projectFields=useTable<ProjectField>("project_fields","id,user_id,project_id,label,value,field_type,position,created_at,updated_at",{key:"position",dir:"asc"});
 const publicationNodes=useTable<PublicationNode>("publication_nodes","id,user_id,publication_id,title,status,assignee_id,due_at,position,notes,completed_at,created_at,updated_at",{key:"position",dir:"asc"});
 const publicationStageEvents=useTable<PublicationStageEvent>("publication_stage_events","id,user_id,publication_id,from_stage,to_stage,created_at",{key:"created_at",dir:"desc"});
 const trashItems=useTable<TrashItem>("trash_items","id,user_id,source_table,record_id,item_type,title,batch_id,deleted_at,purge_at",{key:"deleted_at",dir:"desc"},{softDelete:false});
 const trashBatches=useTable<TrashBatch>("trash_batches","id,user_id,batch_type,title,item_count,metadata,deleted_at,purge_at",{key:"deleted_at",dir:"desc"},{softDelete:false});
 const tags=useTags(userId);

 const tables=useMemo(()=>({tasks,publications,documents,jobs,reminders,reads,opportunities}),
  [tasks,publications,documents,jobs,reminders,reads,opportunities]);

 const [chatId,setChatId]=useState<number|null>(null);
 const refreshTelegram=useCallback(async()=>{
  if(!supabase)return;
  const {data}=await supabase.from("profiles").select("telegram_chat_id").eq("id",userId).maybeSingle();
  setChatId((data?.telegram_chat_id as number|null)??null);
 },[userId]);
 useEffect(()=>{
  if(!supabase)return;
  void(async()=>{
   await supabase!.from("profiles").upsert({id:userId},{onConflict:"id"});
   // The bot resolves "due:friday" and "in 2h" in this zone; without it dates land in UTC.
   const {data}=await supabase!.from("profiles").select("timezone").eq("id",userId).maybeSingle();
   if(!data?.timezone){
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    if(zone)await supabase!.from("profiles").update({timezone:zone}).eq("id",userId);
   }
   await refreshTelegram();
   // Service-role sweeps also purge globally; this covers an expired item
   // immediately when its owner returns to the dashboard.
   await supabase!.rpc("purge_expired_trash");
  })();
 },[userId,refreshTelegram]);

 const loading=tasks.loading||publications.loading||documents.loading||jobs.loading||reminders.loading||reads.loading||opportunities.loading||
  projects.loading||people.loading||projectPeople.loading||projectStages.loading||projectLinks.loading||projectFields.loading||publicationNodes.loading||publicationStageEvents.loading||trashItems.loading||trashBatches.loading||tags.loading;

 const notices=useMemo(()=>{
  const all:NoticeItem[]=[];
  for(const key of ENTITY_ORDER){const t=tables[key];if(t.error)all.push({key,message:t.error,dismiss:t.dismissError})}
  if(projects.error)all.push({key:"projects",message:projects.error,dismiss:projects.dismissError});
  for(const [key,t] of [["people",people],["project people",projectPeople],["project stages",projectStages],["project links",projectLinks],
   ["project fields",projectFields],["publication nodes",publicationNodes]] as const)
   if(t.error)all.push({key,message:t.error,dismiss:t.dismissError});
  if(tags.error)all.push({key:"tags",message:tags.error,dismiss:tags.dismissError});
  return all;
 },[tables,projects.error,projects.dismissError,people,projectPeople,projectStages,projectLinks,projectFields,publicationNodes,publicationStageEvents,tags.error,tags.dismissError]);

 const refreshAll=useCallback(()=>{
  for(const key of ENTITY_ORDER)void tables[key].refetch(true);
  void projects.refetch(true);
 void people.refetch(true);void projectPeople.refetch(true);void projectStages.refetch(true);void projectLinks.refetch(true);
  void projectFields.refetch(true);void publicationNodes.refetch(true);void publicationStageEvents.refetch(true);
  void tags.refetch();
 },[tables,projects,people,projectPeople,projectStages,projectLinks,projectFields,publicationNodes,publicationStageEvents,tags]);

 useEffect(()=>{
  const refresh=()=>{void trashItems.refetch(true);void trashBatches.refetch(true)};
  window.addEventListener("dash:trash-changed",refresh);
  return()=>window.removeEventListener("dash:trash-changed",refresh);
 },[trashItems.refetch,trashBatches.refetch]);

 const restoreTrashItem=useCallback(async(id:string)=>{
  if(!supabase)return "Supabase is not configured.";
  const {error}=await supabase.rpc("restore_trash_item",{p_trash_id:id});
  if(error)return error.message;
  await trashItems.refetch(true);refreshAll();return null;
 },[trashItems,refreshAll]);
 const purgeTrashItem=useCallback(async(id:string)=>{
  if(!supabase)return "Supabase is not configured.";
  const {error}=await supabase.rpc("delete_trash_item",{p_trash_id:id});
  if(error)return error.message;
  await trashItems.refetch(true);return null;
 },[trashItems]);
 const restoreTrashBatch=useCallback(async(id:string)=>{
  if(!supabase)return "Supabase is not configured.";
  const {error}=await supabase.rpc("restore_trash_batch",{p_batch_id:id});
  if(error)return error.message;
  await Promise.all([trashItems.refetch(true),trashBatches.refetch(true)]);refreshAll();return null;
 },[trashItems,trashBatches,refreshAll]);
 const purgeTrashBatch=useCallback(async(id:string)=>{
  if(!supabase)return "Supabase is not configured.";
  const {error}=await supabase.rpc("delete_trash_batch",{p_batch_id:id});
  if(error)return error.message;
  await Promise.all([trashItems.refetch(true),trashBatches.refetch(true)]);return null;
 },[trashItems,trashBatches]);
 const emptyTrash=useCallback(async()=>{
  if(!supabase)return "Supabase is not configured.";
  const {error}=await supabase.rpc("empty_trash");
  if(error)return error.message;
  await Promise.all([trashItems.refetch(true),trashBatches.refetch(true)]);return null;
 },[trashItems,trashBatches]);

 const deleteProject=useCallback(async(id:string)=>{
  await projects.remove(id);
 },[projects]);

 const dataValue=useMemo(()=>({userId,tables,projects,people,projectPeople,projectStages,projectLinks,projectFields,publicationNodes,publicationStageEvents,
  trashItems,trashBatches,tags,loading,notices,refreshAll,chatId,refreshTelegram,deleteProject,restoreTrashItem,purgeTrashItem,restoreTrashBatch,purgeTrashBatch,emptyTrash}),
  [userId,tables,projects,people,projectPeople,projectStages,projectLinks,projectFields,publicationNodes,publicationStageEvents,trashItems,trashBatches,tags,loading,notices,refreshAll,chatId,refreshTelegram,deleteProject,restoreTrashItem,purgeTrashItem,restoreTrashBatch,purgeTrashBatch,emptyTrash]);

 // ---- UI state ----
 const initial=initialRoute();
 const [view,setViewState]=useState<ViewKey>(initial.view);
 const [scope,setScope]=useState<Scope>(initial.scope);
 const [publicationId,setPublicationId]=useState<string|null>(initial.publicationId);
 const [drawer,setDrawer]=useState<{entity:EntityKey;id:string}|null>(null);
 const [selection,setSelectionState]=useState<{entity:EntityKey|null;ids:string[]}>({entity:null,ids:[]});
 const [palette,setPalette]=useState(false);
 const [theme,setThemeState]=useState<Theme>(()=>loadRaw<Theme>("theme","system"));
 const searchRef=useRef<HTMLInputElement>(null);
 const [queries,setQueries]=useState<Record<EntityKey,Query>>(()=>{
  const base=Object.fromEntries(ENTITY_ORDER.map(k=>[k,defaultQuery(ENTITIES[k])])) as Record<EntityKey,Query>;
  const stored=loadRaw<Partial<Record<EntityKey,Partial<Query>>>>("queries",{});
  for(const k of ENTITY_ORDER)if(stored[k])base[k]={...base[k],...stored[k],q:""};   // never restore a stale search
  return base;
 });

 const setView=useCallback((v:ViewKey)=>{
  setViewState(v);if(v!=="publication")setPublicationId(null);
  location.hash="/"+v;setSelectionState({entity:null,ids:[]});
 },[]);
 const openProject=useCallback((id:string)=>{
  setScope(id);setPublicationId(null);setViewState("project");location.hash="/project/"+id;setSelectionState({entity:null,ids:[]});
 },[]);
 const openPublication=useCallback((id:string)=>{
  setPublicationId(id);setViewState("publication");location.hash="/publication/"+id;setSelectionState({entity:null,ids:[]});
 },[]);
 useEffect(()=>{const onHash=()=>{const route=initialRoute();setViewState(route.view);setPublicationId(route.publicationId);if(route.view==="project")setScope(route.scope)};
  window.addEventListener("hashchange",onHash);return()=>window.removeEventListener("hashchange",onHash)},[]);

 // Navigation is an explicit freshness boundary. This removes the old need to
 // reload after Telegram or another tab changed a row less than 15 seconds ago.
 useEffect(()=>{
  if(view==="project"||view==="publication"){
   void tasks.refetch(true);void publications.refetch(true);void documents.refetch(true);void reminders.refetch(true);void reads.refetch(true);
   void projects.refetch(true);void people.refetch(true);void projectPeople.refetch(true);void projectStages.refetch(true);void projectLinks.refetch(true);
   void projectFields.refetch(true);void publicationNodes.refetch(true);void publicationStageEvents.refetch(true);
  }else if(view==="trash"){void trashItems.refetch(true);void trashBatches.refetch(true)}
  else if(ENTITY_ORDER.includes(view as EntityKey))void tables[view as EntityKey].refetch(true);
 },[view,scope,tasks.refetch,publications.refetch,documents.refetch,reminders.refetch,reads.refetch,projects.refetch,
  people.refetch,projectPeople.refetch,projectStages.refetch,projectLinks.refetch,projectFields.refetch,publicationNodes.refetch,publicationStageEvents.refetch,trashItems.refetch,trashBatches.refetch]);

 const setQuery=useCallback((k:EntityKey,patch:Partial<Query>)=>setQueries(v=>({...v,[k]:{...v[k],...patch}})),[]);
 useEffect(()=>{
  const t=setTimeout(()=>{
   const strip=Object.fromEntries(ENTITY_ORDER.map(k=>{const {q,...rest}=queries[k];return [k,rest]}));
   save("queries",strip);
  },300);
  return()=>clearTimeout(t);
 },[queries]);

 useEffect(()=>{applyTheme(theme);save("theme",theme)},[theme]);
 const setTheme=useCallback((t:Theme)=>setThemeState(t),[]);

 const openDrawer=useCallback((entity:EntityKey,id:string)=>setDrawer({entity,id}),[]);
 const closeDrawer=useCallback(()=>setDrawer(null),[]);
 const clearSelection=useCallback(()=>setSelectionState({entity:null,ids:[]}),[]);
 const setSelection=useCallback((entity:EntityKey,ids:string[])=>setSelectionState({entity,ids}),[]);
 const toggleSelect=useCallback((entity:EntityKey,id:string)=>setSelectionState(s=>{
  if(s.entity!==entity)return {entity,ids:[id]};
  return {entity,ids:s.ids.includes(id)?s.ids.filter(x=>x!==id):[...s.ids,id]};
 }),[]);

 const uiValue=useMemo(()=>({view,setView,openProject,publicationId,openPublication,scope,setScope,queries,setQuery,drawer,openDrawer,closeDrawer,
  selection,toggleSelect,setSelection,clearSelection,palette,setPalette,theme,setTheme,searchRef}),
  [view,setView,openProject,publicationId,openPublication,scope,queries,setQuery,drawer,openDrawer,closeDrawer,selection,toggleSelect,setSelection,clearSelection,palette,theme,setTheme]);

 return <Data.Provider value={dataValue}><Ui.Provider value={uiValue}>{children}</Ui.Provider></Data.Provider>;
}
