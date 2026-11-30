import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from "react";
import {
 Banknote, BriefcaseBusiness, Building2, CalendarDays, ChevronDown, ChevronUp, ExternalLink,
 MapPin, RotateCcw, Shuffle, ThumbsDown, ThumbsUp,
} from "lucide-react";
import { formatDate } from "../../lib/format";
import { currencyConversionFor, salaryDisplayFor } from "../../lib/currency";
import { shuffleIds } from "../../lib/shuffle";
import type { Row } from "../../entities/types";
import { ContextFolds, contextFor, safeUrl } from "./OpportunityContext";
import { DecisionBriefView, useFolds } from "./DecisionBrief";
const fitFor=(score:number)=>score>=70?"Strong":score>=50?"Good":score>=30?"Maybe":"Weak";
type Direction="left"|"right";

/** Keys the deck leaves alone: typing, links, menus, open dialogs, and buttons other than its own. */
const ignoreKey=(event:KeyboardEvent)=>{
 const target=event.target as HTMLElement|null;
 return Boolean(event.ctrlKey||event.metaKey||event.altKey
  ||target?.closest("input,textarea,select,a,summary,[data-no-swipe],[role=listbox],[contenteditable=true]")
  ||(target?.closest("button")&&!target.closest(".swipe-controls,.swipe-card-foot,.swipe-card .fold-toggle"))
  ||document.querySelector("dialog[open]"));
};
const reducedMotion=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;

export function OpportunitySwipe({rows,onDecision,onUndo}:{
 rows:Row[];
 onDecision(row:Row,status:"Shortlisted"|"Dismissed"):Promise<boolean>;
 onUndo(row:Row):Promise<boolean>;
}){
 const available=useMemo(()=>rows.filter(row=>row.status==="New"),[rows]);
 const [order,setOrder]=useState<string[]>([]);
 const review=useMemo(()=>{
  if(!order.length)return available;
  const byId=new Map(available.map(row=>[row.id,row]));
  const ordered=order.flatMap(id=>{const row=byId.get(id);if(!row)return [];byId.delete(id);return [row]});
  return [...ordered,...byId.values()];
 },[available,order]);
 const [history,setHistory]=useState<Row[]>([]);
 const [leaving,setLeaving]=useState<{id:string;direction:Direction}|null>(null);
 const busy=useRef(false);
 const current=review[0]??null;

 const decide=async(direction:Direction)=>{
  if(!current||busy.current)return;
  busy.current=true;setLeaving({id:current.id,direction});
  await new Promise(resolve=>window.setTimeout(resolve,150));
  const saved=await onDecision(current,direction==="right"?"Shortlisted":"Dismissed");
  if(saved)setHistory(items=>[...items,current]);
  setLeaving(null);busy.current=false;
 };
 const undo=async()=>{
  const previous=history.at(-1);if(!previous||busy.current)return;
  busy.current=true;
  if(await onUndo(previous)){
   setHistory(items=>items.slice(0,-1));
   setOrder(ids=>[previous.id,...ids.filter(id=>id!==previous.id)]);
  }
  busy.current=false;
 };
 const shuffle=()=>{
  if(review.length<2||busy.current)return;
  setOrder(shuffleIds(review.map(row=>row.id)));
 };

 // One listener for the page's life; it always calls the latest render's handlers.
 const keys=useRef<(event:KeyboardEvent)=>void>(()=>{});
 keys.current=event=>{
  if(ignoreKey(event))return;
  const pressed=event.key.toLowerCase();
  if(event.key==="ArrowLeft"||pressed==="a"){event.preventDefault();void decide("left")}
  else if(event.key==="ArrowRight"||pressed==="d"||pressed==="f"){event.preventDefault();void decide("right")}
  else if(pressed==="b"||event.key==="Backspace"){event.preventDefault();void undo()}
  else if(pressed==="s"){event.preventDefault();shuffle()}
 };
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>keys.current(event);
  window.addEventListener("keydown",key);
  return()=>window.removeEventListener("keydown",key);
 },[]);

 if(!current)return <section className="swipe-finished" aria-label="Opportunity swipe review">
  <h2>Review complete</h2><p>No New opportunities remain in this view.</p>
  {history.length>0&&<button className="secondary" onClick={()=>void undo()}><RotateCcw/>Undo last decision</button>}
 </section>;

 return <section className="swipe-review" aria-label="Opportunity swipe review">
  <div className="swipe-progress"><span><strong>{review.length}</strong> New opportunities remaining</span>
   <div className="swipe-progress-actions">
    <button className="secondary swipe-shuffle" disabled={review.length<2} onClick={shuffle}><Shuffle/>Shuffle <kbd>S</kbd></button>
    <span className="desktop-swipe-help">Keys: <kbd>←</kbd> dismiss · <kbd>→</kbd> shortlist · <kbd>↑</kbd> expand · <kbd>B</kbd> back</span>
    <span className="mobile-swipe-help">Swipe left to dismiss · right to shortlist · up to read more</span>
   </div></div>
  <div className="swipe-stack" data-next={review.length>1||undefined}>
   {review.length>1&&<div className="swipe-next" aria-hidden="true"/>}
   <SwipeCard key={current.id} row={current} leaving={leaving?.id===current.id?leaving.direction:null}
    busy={()=>busy.current} onDecide={direction=>void decide(direction)}/>
  </div>
  <div className="swipe-controls">
   <button className="secondary swipe-back" aria-keyshortcuts="B" disabled={!history.length} onClick={()=>void undo()}><span>Back</span><kbd aria-hidden>B</kbd></button>
   <button className="swipe-choice swipe-dismiss" aria-keyshortcuts="ArrowLeft" onClick={()=>void decide("left")}><span>Dismiss</span><kbd aria-hidden>←</kbd></button>
   <button className="swipe-choice swipe-like primary" aria-keyshortcuts="ArrowRight" onClick={()=>void decide("right")}><span>Shortlist</span><kbd aria-hidden>→</kbd></button>
  </div>
 </section>;
}

/** Past this many pixels a drag picks its axis; past the others it commits. */
const DEAD_ZONE=10,DECIDE_AT=72,EXPAND_AT=56;
type Drag={id:number;x:number;y:number;dy:number;axis:null|"x"|"up"|"down"};

/** One opportunity. Compact first (the facts, a short brief, every section as one line); swipe up,
 *  Expand or ArrowUp opens every section and lets the card scroll; swipe down, Collapse, ArrowDown
 *  or Escape folds it again. Sideways drags dismiss or shortlist. Keyed by row, so each card starts
 *  compact. */
function SwipeCard({row,leaving,busy,onDecide}:{row:Row;leaving:Direction|null;busy():boolean;onDecide(direction:Direction):void}){
 const context=contextFor(row);
 const hasBrief=Number(context.brief?.version??0)>=2;
 const fold=useFolds();
 const [expanded,setExpanded]=useState(false);
 const [atTop,setAtTop]=useState(true);
 const [offset,setOffset]=useState({x:0,y:0});
 const offsetRef=useRef({x:0,y:0});
 const card=useRef<HTMLElement>(null),scroller=useRef<HTMLDivElement>(null);
 const drag=useRef<Drag|null>(null),suppressClick=useRef(false),touch=useRef<{x:number;y:number}|null>(null);
 const shown=useRef(expanded);
 const place=(next:{x:number;y:number})=>{offsetRef.current=next;setOffset(next)};

 const expand=()=>{fold.expandAll();setExpanded(true)};
 const collapse=()=>{fold.collapseAll();setExpanded(false);setAtTop(true);scroller.current?.scrollTo({top:0})};
 // Expanding brings the whole card under the top bar; folding it keeps its top on screen.
 useEffect(()=>{
  if(shown.current===expanded)return;
  shown.current=expanded;
  // After a drag the card is still easing back into place for .15s; measure once it has settled.
  const timer=window.setTimeout(()=>{
   const el=card.current;if(!el)return;
   if(expanded||el.getBoundingClientRect().top<0)el.scrollIntoView({block:"start",behavior:reducedMotion()?"auto":"smooth"});
  },170);
  return()=>window.clearTimeout(timer);
 },[expanded]);
 // The pull-on-the-card pushes the next card forward a little.
 useEffect(()=>{card.current?.parentElement?.style.setProperty("--pull",String(Math.min(Math.abs(offset.x)/120,1)))},[offset.x]);

 const vertical=useRef<(event:KeyboardEvent)=>void>(()=>{});
 vertical.current=event=>{
  if(ignoreKey(event)||document.querySelector("[role=dialog]"))return;
  if(event.key==="ArrowUp"&&(!expanded||!fold.allOpen)){event.preventDefault();expand()}
  else if((event.key==="ArrowDown"||event.key==="Escape")&&(expanded||fold.anyOpen)){event.preventDefault();collapse()}
 };
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>vertical.current(event);
  window.addEventListener("keydown",key);
  return()=>window.removeEventListener("keydown",key);
 },[]);

 const pointerDown=(event:ReactPointerEvent<HTMLElement>)=>{
  suppressClick.current=false;
  const target=event.target as HTMLElement;
  if(busy()||event.button!==0||target.closest("a,input,select,textarea,summary,label,[data-no-swipe],[contenteditable=true]")
   ||target.closest("button:not(.fold-toggle)"))return;
  const scroll=scroller.current;
  if(scroll&&target===scroll&&event.nativeEvent.offsetX>=scroll.clientWidth)return; // its scrollbar
  drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,dy:0,axis:null};
 };
 const pointerMove=(event:ReactPointerEvent<HTMLElement>)=>{
  const start=drag.current;
  if(!start||start.id!==event.pointerId||busy())return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(!start.axis){
   if(Math.max(Math.abs(dx),Math.abs(dy))<DEAD_ZONE)return;
   // The dominant direction picks the axis once; a vertical drag can never become a decision.
   if(Math.abs(dx)>Math.abs(dy))start.axis="x";
   else if(dy<0&&!expanded)start.axis="up";
   else if(dy>0&&expanded&&(scroller.current?.scrollTop??0)<=0)start.axis="down";
   else{drag.current=null;return} // scrolling or selecting text: not ours
   event.currentTarget.setPointerCapture(event.pointerId);
   window.getSelection()?.removeAllRanges();
   suppressClick.current=true;
  }
  event.preventDefault();
  if(start.axis==="x")place({x:Math.max(-180,Math.min(180,dx)),y:0});
  else{
   start.dy=start.axis==="up"?Math.max(-200,Math.min(0,dy)):Math.max(0,Math.min(200,dy));
   place({x:0,y:start.dy*.35});
  }
 };
 const pointerEnd=(event:ReactPointerEvent<HTMLElement>)=>{
  const start=drag.current;
  drag.current=null;
  if(!start||start.id!==event.pointerId)return;
  const x=offsetRef.current.x;
  place({x:0,y:0});
  if(event.type!=="pointerup"||!start.axis)return;
  if(start.axis==="x"){if(x<=-DECIDE_AT)onDecide("left");else if(x>=DECIDE_AT)onDecide("right")}
  else if(start.axis==="up"&&start.dy<=-EXPAND_AT)expand();
  else if(start.axis==="down"&&start.dy>=EXPAND_AT)collapse();
 };
 // Browsers without direction-limited touch panning (Safari) scroll an expanded card natively at
 // its top, so a long pull down there is read from the touch itself.
 const touchStart=(event:ReactTouchEvent)=>{
  const t=event.touches[0];
  touch.current=expanded&&event.touches.length===1&&(scroller.current?.scrollTop??0)<=0?{x:t.clientX,y:t.clientY}:null;
 };
 const touchEnd=(event:ReactTouchEvent)=>{
  const start=touch.current;touch.current=null;
  const t=event.changedTouches[0];
  if(!start||!t||!expanded||(scroller.current?.scrollTop??0)>0)return;
  const dx=t.clientX-start.x,dy=t.clientY-start.y;
  if(dy>=90&&dy>Math.abs(dx)*2)collapse();
 };

 const score=Number(row.match_score??0);
 const listing=safeUrl(row.url),apply=safeUrl(row.apply_url),organisation=safeUrl(row.organization_url);
 const deadline=row.deadline?new Date(String(row.deadline)):null;
 const daysLeft=deadline&&!Number.isNaN(deadline.getTime())?Math.ceil((deadline.getTime()-Date.now())/864e5):null;
 const salary=row.salary_display?salaryDisplayFor(row):"";
 const summary=String(row.summary??"").trim()||String(row.fit_reason??"").trim();
 const dragging=offset.x!==0||offset.y!==0;
 const style:CSSProperties|undefined=dragging?{
  transform:`translate(${offset.x}px,${offset.y}px) rotate(${offset.x/75}deg)`,opacity:1-Math.min(Math.abs(offset.x)/500,.22),
 }:undefined;
 const armed=offset.y<=-EXPAND_AT*.35?"up":offset.y>=EXPAND_AT*.35?"down":null;
 return <article ref={card} className={"swipe-card"+(leaving?" swipe-"+leaving:"")+(dragging?" is-dragging":"")
  +(expanded?" is-expanded":"")+(expanded&&atTop?" at-top":"")+(armed?" armed-"+armed:"")}
  style={style} aria-label={row.role+(row.organization?` at ${row.organization}`:"")}
  onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
  onTouchStart={touchStart} onTouchEnd={touchEnd}
  onClickCapture={event=>{if(suppressClick.current){suppressClick.current=false;event.preventDefault();event.stopPropagation()}}}>
  <div className={"swipe-drag-cue dismiss"+(offset.x<-24?" visible":"")}><ThumbsDown/>Dismiss</div>
  <div className={"swipe-drag-cue shortlist"+(offset.x>24?" visible":"")}><ThumbsUp/>Shortlist</div>
  <div className="swipe-card-scroll" ref={scroller} onScroll={event=>{const top=event.currentTarget.scrollTop<=0;if(top!==atTop)setAtTop(top)}}>
   <header className="swipe-card-head">
    <div className="swipe-card-top">
     <span className="swipe-score" title={`Search score ${score} of 100`}>{fitFor(score)} · search score {score}</span>
     {(listing||apply||organisation)&&<div className="swipe-links">
      {listing&&<a href={listing} target="_blank" rel="noopener noreferrer"><ExternalLink/>Listing</a>}
      {apply&&apply!==listing&&<a href={apply} target="_blank" rel="noopener noreferrer"><ExternalLink/>Apply</a>}
      {organisation&&<a href={organisation} target="_blank" rel="noopener noreferrer"><Building2/>Institute</a>}
     </div>}
    </div>
    <h2>{row.role}</h2>
    <p className="swipe-org">{row.organization||"Organisation not specified"}{row.department?" · "+row.department:""}</p>
    <ul className="swipe-facts">
     <li><MapPin aria-hidden/>{row.location||[row.city,row.country].filter(Boolean).join(", ")||"Location unavailable"}</li>
     <li className={daysLeft!==null&&daysLeft<0?"is-overdue":undefined}><CalendarDays aria-hidden/>
      {row.deadline?<>Deadline {formatDate(row.deadline)}{daysLeft!==null&&daysLeft>=0&&daysLeft<=14
       ?<small>{daysLeft===0?" · closes today":` · ${daysLeft} day${daysLeft===1?"":"s"} left`}</small>:daysLeft!==null&&daysLeft<0?<small> · closed</small>:null}</>:"No deadline listed"}</li>
     <li><BriefcaseBusiness aria-hidden/>{row.opportunity_type||"Research role"}</li>
     {salary&&<li><Banknote aria-hidden/>{salary}</li>}
    </ul>
   </header>
   {hasBrief
    ?<DecisionBriefView context={context} currencyConversion={currencyConversionFor(row)} folds={fold.folds} clampIntro={!expanded}/>
    :<section className="decision-brief" aria-label="AI decision context">
     {summary&&<div className="brief-intro">
      <p className="brief-intro-label"><span>{row.summary?"Role overview":"Why it matched"}</span>
       {context.generated_at&&<small>Updated {formatDate(context.generated_at)}</small>}</p>
      <p className={"brief-topic"+(expanded?"":" is-clamped")}>{summary}</p>
     </div>}
     <ContextFolds context={context} folds={fold.folds} why={row.summary?row.fit_reason:null}
      pending={!context.institution&&!context.place?"Detailed institution and place context will appear after the discovery pipeline enriches this listing.":null}/>
    </section>}
  </div>
  <div className="swipe-card-foot">
   {!(expanded&&fold.allOpen)&&<button type="button" className="swipe-more" onClick={expand}>
    <ChevronUp aria-hidden/>{armed==="up"?"Release to expand":fold.anyOpen?"Expand all":"Expand"}<kbd>↑</kbd></button>}
   {(expanded||fold.anyOpen)&&<button type="button" className="swipe-more" onClick={collapse}>
    <ChevronDown aria-hidden/>{armed==="down"?"Release to collapse":"Collapse"}<kbd>↓</kbd></button>}
  </div>
 </article>;
}
