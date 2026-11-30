import type { ReactNode } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { formatDate } from "../../lib/format";
import { currencyConversionFor } from "../../lib/currency";
import type { Row } from "../../entities/types";
import type { DecisionBrief } from "../../lib/decision";
import { BriefFold, DecisionBriefView, firstSentence, useFolds, type BriefFolds } from "./DecisionBrief";

export interface OpportunityContext {
 institution?:string;
 place?:string;
 population?:string;
 climate?:string;
 transport?:string;
 living?:string;
 inclusion?:string;
 sources?:{label?:string;url?:string;checked_at?:string}[];
 generated_at?:string;
 brief?:DecisionBrief;
 references?:{label:string;url:string;kind:string}[];
}
const UNKNOWN_CONTEXT="Not enough reliable information collected.";
const contextFields=["institution","place","population","climate","transport","living","inclusion"] as const;

export const safeUrl=(value:unknown)=>{
 try{const url=new URL(String(value??""));return url.protocol==="http:"||url.protocol==="https:"?url.toString():null}
 catch{return null}
};

export const contextFor=(row:Row):OpportunityContext=>{
 const score=row.score_breakdown;
 if(!score||typeof score!=="object"||!score.context||typeof score.context!=="object")return {};
 const context={...(score.context as OpportunityContext)};
 for(const field of contextFields)if(context[field]?.trim()===UNKNOWN_CONTEXT)delete context[field];
 return context;
};

/** The older, brief-less context (institution, place, city facts and sources), read first: each part
 *  a title and a one-line summary that opens on demand. `why` is the ranking's own reason, shown
 *  first when given; `pending` is the line shown when the pipeline has not described the place yet. */
export function ContextFolds({context,folds,why,pending}:{context:OpportunityContext;folds:BriefFolds;why?:string|null;pending?:ReactNode}){
 const sources=(context.sources??[]).filter(source=>safeUrl(source.url));
 const facts=([["Population",context.population],["Typical climate",context.climate],["Public transport",context.transport]] as [string,string|undefined][])
  .filter((fact):fact is [string,string]=>Boolean(fact[1]));
 const life=context.place||context.living||facts.length>0;
 return <div className="brief-folds context-folds">
  {why&&<BriefFold folds={folds} k="why" title="Why it matched" summary={firstSentence(why)}><p className="context-copy">{why}</p></BriefFold>}
  {context.institution&&<BriefFold folds={folds} k="institution" title="Institution" summary={firstSentence(context.institution)}>
   <p className="context-copy">{context.institution}</p></BriefFold>}
  {life&&<BriefFold folds={folds} k="life" title="Place & everyday life" summary={firstSentence(context.place||context.living||facts[0]?.[1])}>
   {context.place&&<ContextSection label="Place" value={context.place}/>}
   {context.living&&<ContextSection label="Why consider living there" value={context.living}/>}
   {facts.length>0&&<dl className="context-facts">{facts.map(([label,value])=><div key={label} className="context-fact"><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
  </BriefFold>}
  {context.inclusion&&<BriefFold folds={folds} k="inclusion" title="Inclusion and safety context" summary={firstSentence(context.inclusion)}>
   <p className="context-copy">{context.inclusion}</p></BriefFold>}
  {sources.length>0&&<BriefFold folds={folds} k="sources" title="Context sources" summary={`${sources.length} source${sources.length===1?"":"s"} read`}>
   <ul className="brief-source-list">{sources.map((source,index)=><li key={(source.url??"")+index}><a href={safeUrl(source.url)??undefined}
    target="_blank" rel="noopener noreferrer">{source.label||new URL(String(source.url)).hostname}<ArrowUpRight aria-hidden/></a>
    {source.checked_at&&<small> Read {formatDate(source.checked_at)}</small>}</li>)}</ul>
  </BriefFold>}
  {pending&&<p className="context-pending">{pending}</p>}
 </div>;
}

export function OpportunityContextDetails({row}:{row:Row}){
 const context=contextFor(row);
 const own=useFolds();
 if(Number(context.brief?.version??0)>=2)return <div className="field-wide"><DecisionBriefView key={row.id} context={context} currencyConversion={currencyConversionFor(row)}/></div>;
 const ready=Boolean(context.institution||context.place||context.living||context.inclusion);
 return <section className="opportunity-context-details field-wide" aria-label="AI decision context">
  <p className="brief-intro-label"><span>AI decision context</span>
   {context.generated_at&&<small>Updated {formatDate(context.generated_at,true)}</small>}
   {ready&&<button type="button" className="brief-expand" onClick={own.allOpen?own.collapseAll:own.expandAll}>
    {own.allOpen?<><ChevronUp aria-hidden/>Collapse all</>:<><ChevronDown aria-hidden/>Expand all</>}</button>}
  </p>
  {!ready?<p className="context-pending">
   Context has not been generated yet. AI briefs are generated in small batches by a background worker,
   not on demand — dispatch the "AI context backfill" GitHub Actions workflow (mode: backfill) to generate one
   for this opportunity, or wait for the next scheduled run. If briefs never appear, confirm GEMINI_API_KEY,
   GROQ_API_KEY or OPENROUTER_API_KEY is set for the discovery worker.
  </p>:<>
   <p className="brief-meta">Evidence-backed institution and local information</p>
   <ContextFolds context={context} folds={own.folds}/>
  </>}
 </section>;
}

function ContextSection({label,value}:{label:string;value?:string}){
 if(!value)return null;
 return <div className="context-section"><h4>{label}</h4><p className="context-copy">{value}</p></div>;
}

export function ContextFact({icon,label,value}:{icon:ReactNode;label:string;value?:string}){
 if(!value)return null;
 return <div className="context-fact"><span>{icon}{label}</span><p>{value}</p></div>;
}
