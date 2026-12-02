import { EditToggle } from "./ui/EditToggle";
import { InstallPanel } from "./AppStatus";
import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, RefreshCw, Send, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useData } from "../lib/store";
import { TAG_COLORS } from "../lib/tags";
import { SelectMenu } from "./ui/SelectMenu";
import { useConfirmDialog } from "./ui/ConfirmDialog";
import { saveSettings } from "../extended/lib/settings";
import { BriefingSetting } from "../extended/modules/alerts/BriefingSetting";
import { BackupPanel, PreferencesPanel, MenuPanel } from "./settings/WorkspacePanels";
import { FloatSettingsPanel } from "../extended/modules/focus/float/FloatSettings";

const CODE_CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generateCode=()=>{
 const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);
 return Array.from(bytes,b=>CODE_CHARS[b%CODE_CHARS.length]).join("");
};

export function SettingsView(){
 const {userId,projects,tags,chatId,refreshTelegram,deleteProject}=useData();
 const [editing,setEditing]=useState<Record<string,boolean>>({});
 const toggle=(key:string)=> <EditToggle editing={!!editing[key]} onChange={value=>setEditing(v=>({...v,[key]:value}))} label={key}/>;
 const [code,setCode]=useState<string|null>(null);
 const [expiresAt,setExpiresAt]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [displayName,setDisplayName]=useState("");
 const [timezone,setTimezone]=useState("");
 const [zoneError,setZoneError]=useState("");
 const [trashRetention,setTrashRetention]=useState<14|30>(30);
 const [names,setNames]=useState<Record<string,string>>({});
 const {ask,confirmation}=useConfirmDialog();
 const colourOptions=[{value:"",label:"No colour"},...TAG_COLORS.map(value=>({value,label:value}))];

 useEffect(()=>{
  if(!supabase)return;
  void supabase.from("profiles").select("display_name,timezone,trash_retention_days").eq("id",userId).maybeSingle()
   .then(({data})=>{
    setDisplayName((data?.display_name as string|null)??"");
    setTimezone((data?.timezone as string|null)??Intl.DateTimeFormat().resolvedOptions().timeZone??"UTC");
    setTrashRetention(data?.trash_retention_days===14?14:30);
   });
 },[userId]);

 const saveName=async()=>{
  if(!supabase)return;
  await supabase.from("profiles").update({display_name:displayName.trim()||null}).eq("id",userId);
 };
 const saveTimezone=async()=>{
  const zone=timezone.trim();if(!zone)return;
  try{await saveSettings({timezone:zone});setZoneError("")}catch{setZoneError(`“${zone}” is not a time zone name, for example Asia/Kolkata.`)}
 };
 const saveTrashRetention=async(days:14|30)=>{
  setTrashRetention(days);
  if(!supabase)return;
  const {error}=await supabase.from("profiles").update({trash_retention_days:days}).eq("id",userId);
  if(error)setNotice(error.message);
 };

 const generate=async()=>{
  if(!supabase)return;
  setBusy(true);setNotice("");
  const now=new Date().toISOString();
  await supabase.from("telegram_link_codes").delete().eq("user_id",userId).or(`claimed_at.not.is.null,expires_at.lt.${now}`);
  const next=generateCode(),expires=new Date(Date.now()+15*60*1000).toISOString();
  const {error}=await supabase.from("telegram_link_codes").insert({user_id:userId,code:next,expires_at:expires});
  setBusy(false);
  if(error){setNotice(error.message);return}
  setCode(next);setExpiresAt(expires);
 };

 return <div className="entity-view">
  <div className="view-head">
   <div><p className="kicker">Workspace</p><h1>Settings</h1><p className="subtitle">Profile, Telegram, money, the focus widget, menu, backups, projects and tags.</p></div>
  </div>

  <div className="settings-grid">
   <section className="panel">
    <header className="panel-head"><h2>Profile</h2>{toggle("Profile")}</header>
    {editing.Profile?<>
    <div className="field">
     <label className="field-label" htmlFor="display-name">Display name</label>
     <input id="display-name" className="input" value={displayName} placeholder="Your name"
      onChange={e=>setDisplayName(e.target.value)} onBlur={()=>void saveName()}/>
    </div>
    <div className="field">
     <label className="field-label" htmlFor="timezone">Time zone</label>
     <input id="timezone" className="input" value={timezone} placeholder="Asia/Kolkata"
      onChange={e=>setTimezone(e.target.value)} onBlur={()=>void saveTimezone()}/>
     <small className="muted-note">Dates, reminders, the agenda and the bot (“due:friday”, “in 2h”) all use this zone.</small>
     {zoneError&&<p className="data-notice" role="alert">{zoneError}</p>}
    </div>
    <div className="field">
     <label className="field-label" htmlFor="trash-retention">Keep deleted items</label>
     <SelectMenu id="trash-retention" value={String(trashRetention)} label="Keep deleted items"
      options={[{value:"14",label:"14 days"},{value:"30",label:"30 days"}]}
      onChange={value=>void saveTrashRetention(value==="14"?14:30)}/>
     <small className="muted-note">Changing this also updates the removal date of items already in Trash.</small>
    </div> </>:<div className="detail-summary"><strong>{displayName||"No display name"}</strong><span>{timezone}</span><span>Deleted items kept for {trashRetention} days</span></div>}
   </section>

   <section className="panel">
    <header className="panel-head">
     <h2>Telegram</h2>
     <button className="secondary" onClick={()=>void refreshTelegram()}><RefreshCw/>Refresh</button>
    </header>
    <p className={chatId?"status-ok":"muted-note"}>{chatId?`Linked to chat #${chatId}.`:"Not linked yet."}</p>
    <button className="primary" onClick={()=>void generate()} disabled={busy}>Generate linking code</button>
    {code&&<div className="bot-command"><Send/><div><code>/link {code}</code>
     <small>Send this to your bot before {expiresAt&&new Date(expiresAt).toLocaleTimeString()}.</small></div></div>}
    {notice&&<p className="data-notice" role="alert">{notice}</p>}
    <BriefingSetting linked={!!chatId}/>
   </section>

   <PreferencesPanel/>
   <FloatSettingsPanel/>
   <BackupPanel/>
   <MenuPanel/>

   <section className="panel">
    <header className="panel-head"><h2>Projects</h2>{toggle("Projects")}</header>
    {editing.Projects?<>
    <div className="manage-list">
     {projects.rows.map(p=><div className="manage-row" key={p.id}>
      <input className="input input-compact" value={names[p.id]??p.name}
       aria-label={`Rename ${p.name}`}
       onChange={e=>setNames(v=>({...v,[p.id]:e.target.value}))}
       onBlur={()=>{const n=(names[p.id]??p.name).trim();if(n&&n!==p.name)void projects.update(p.id,{name:n})}}/>
      <SelectMenu className="input input-compact tint-select" value={p.color??""} label={`${p.name} colour`}
       options={colourOptions} onChange={value=>void projects.update(p.id,{color:value||null})}/>
      <button className="icon-button" title={p.status==="Active"?"Archive":"Restore"}
       onClick={()=>void projects.update(p.id,{status:p.status==="Active"?"Archived":"Active"})}>
       {p.status==="Active"?<Archive/>:<ArchiveRestore/>}</button>
      <button className="icon-button" title="Move project to Trash"
       onClick={()=>ask({title:"Move project to Trash?",message:`“${p.name}” and its project view can be restored from Trash. Linked work stays attached.`,confirmLabel:"Move to Trash"},()=>deleteProject(p.id))}>
       <Trash2/></button>
     </div>)}
     {!projects.rows.length&&<p className="muted-note">No projects yet.</p>}
    </div> </>:<div className="detail-summary">{projects.rows.map(p=><div key={p.id}><strong>{p.name}</strong><span className="muted-note"> · {p.status}</span></div>)}{!projects.rows.length&&<p>No projects yet.</p>}</div>}
   </section>

   <section className="panel">
    <header className="panel-head"><h2>Tags</h2>{toggle("Tags")}</header>
    {editing.Tags?<>
    <div className="manage-list">
     {tags.tags.map(t=><div className="manage-row" key={t.id}>
      <input className="input input-compact" defaultValue={t.name} aria-label={`Rename ${t.name}`}
       onBlur={e=>{const n=e.target.value.trim();if(n&&n!==t.name)void tags.rename(t.id,n)}}/>
      <SelectMenu className="input input-compact tint-select" value={t.color??""} label={`${t.name} colour`}
       options={colourOptions} onChange={value=>void tags.recolor(t.id,value||null)}/>
      <small className="muted-note">{tags.usage.get(t.id)??0} uses</small>
      <button className="icon-button" title="Move tag to Trash"
       onClick={()=>ask({title:"Move tag to Trash?",message:`“${t.name}” can be restored with its record connections intact.`,confirmLabel:"Move to Trash"},()=>tags.destroy(t.id).then(()=>{}))}>
       <Trash2/></button>
     </div>)}
     {!tags.tags.length&&<p className="muted-note">No tags yet — add one from any record.</p>}
    </div> </>:<div className="detail-summary">{tags.tags.map(t=><div key={t.id}><strong>{t.name}</strong><span className="muted-note"> · {tags.usage.get(t.id)??0} uses</span></div>)}{!tags.tags.length&&<p>No tags yet.</p>}</div>}
   </section>
   <InstallPanel/>
  </div>
 {confirmation}</div>;
}
