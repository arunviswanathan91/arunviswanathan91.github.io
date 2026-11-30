import { useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react";
import { calculateBudget, fitLabels, moneyKeys, parseBudgetRange, type Basis, type Claim, type DecisionBrief, type MoneyKey, type Range } from "../../lib/decision";
import { convertedRange, type CurrencyConversion } from "../../lib/currency";
import { formatDate } from "../../lib/format";
import { Fold } from "../ui/Fold";
import { safeUrl, type OpportunityContext } from "./OpportunityContext";

const basisLabels: Record<Basis,string> = {listing:"Listing",source:"Sourced",general:"Model background · unverified",estimate:"AI estimate",unknown:"Needs checking"};
const labels: Record<string,string> = { role:"The work & requirements", contract:"Contract & funding", institution:"Institution & research environment", place:"City & neighbourhood context", population:"Population", climate:"Typical climate", transport:"Getting around", living:"Housing & everyday life", inclusion:"Inclusion & support", visa:"Visa & right to work", tax:"Tax & social contributions", career:"Career value", relocation:"Relocation checklist" };
const amountLabels: Record<MoneyKey,string> = {gross:"Gross pay",deductions:"Tax + employee contributions",rent:"Rent",essentials:"Other essentials",upfront:"One-off relocation & deposit"};
const formatAmount = (value:number,currency:string|null) => {
 if (!currency) return value.toLocaleString();
 try { return new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:0}).format(value); }
 catch { return `${currency} ${value.toLocaleString()}`; }
};
const formatRange=(range:Range|null,currency:string|null)=>range
 ? `${formatAmount(range.low,currency)}${range.low!==range.high?` – ${formatAmount(range.high,currency)}`:""}`:"Needs inputs";
/** The first sentence of a claim, for a section's one-line summary (the line itself is cut to fit). */
export const firstSentence=(text?:string|null)=>{
 const clean=String(text??"").trim();
 return clean.match(/^.+?[.!?](?=\s+[A-Z(£$€₹]|$)/)?.[0]??clean;
};
const plural=(count:number,word:string)=>`${count} ${word}${count===1?"":"s"}`;

/** Which sections of a brief are open. The swipe card drives this (expand all, collapse, each new
 *  card starting closed); the record drawer keeps its own. A key someone set wins over "all". */
export interface BriefFolds { isOpen(key:string):boolean; set(key:string,open:boolean):void }
export function useFolds(initial:Record<string,boolean>={}){
 const [state,setState]=useState<{all:boolean;keys:Record<string,boolean>}>({all:false,keys:initial});
 const values=Object.values(state.keys);
 const folds:BriefFolds={isOpen:key=>state.keys[key]??state.all,set:(key,open)=>setState(prev=>({...prev,keys:{...prev.keys,[key]:open}}))};
 return {
  folds,
  anyOpen:state.all||values.some(Boolean),
  allOpen:state.all&&!values.includes(false),
  expandAll:()=>setState({all:true,keys:{}}),
  collapseAll:()=>setState({all:false,keys:{}}),
 };
}

/** One section of the brief: its title and a one-line summary until it is opened. */
export function BriefFold({folds,k,...props}:{folds:BriefFolds;k:string;title:ReactNode;summary?:ReactNode;actions?:ReactNode;className?:string;children?:ReactNode}){
 return <Fold {...props} className={"brief-fold"+(props.className?" "+props.className:"")} open={folds.isOpen(k)} onOpenChange={open=>folds.set(k,open)}/>;
}

function Citations({ids,context}:{ids:number[];context:OpportunityContext}) {
 return <span className="brief-citations">{ids.map(id=>{
  const source=context.sources?.[id-1],url=safeUrl(source?.url);
  return url?<a key={id} href={url} target="_blank" rel="noopener noreferrer" title={source?.label}>[{id}]</a>:null;
 })}</span>;
}
function BriefClaim({name,claim,context,label=true}:{name:string;claim?:Claim;context:OpportunityContext;label?:boolean}) {
 if(!claim?.text)return null;
 const basis=<small className={`claim-basis basis-${claim.basis}`}>{basisLabels[claim.basis]??"Needs checking"}</small>;
 // Under its own section title the claim needs no heading: its basis follows the text instead.
 if(!label)return <div className="brief-claim"><p>{claim.text} <Citations ids={claim.source_ids??[]} context={context}/> {basis}</p></div>;
 return <div className="brief-claim">
  <div className="brief-claim-heading"><h4>{labels[name]??name}</h4>{basis}</div>
  <p>{claim.text} <Citations ids={claim.source_ids??[]} context={context}/></p>
 </div>;
}

function Budget({brief,context,currencyConversion,folds}:{brief:DecisionBrief;context:OpportunityContext;currencyConversion?:CurrencyConversion|null;folds:BriefFolds}) {
 const initial=()=>Object.fromEntries(moneyKeys.map(key=>[key,{low:brief.money[key]?.low?.toString()??"",high:brief.money[key]?.high?.toString()??""}])) as Record<MoneyKey,{low:string;high:string}>;
 const [values,setValues]=useState(initial);
 const [edited,setEdited]=useState(false);
 const [adjusting,setAdjusting]=useState(false);
 const ranges=Object.fromEntries(moneyKeys.map(key=>[key,parseBudgetRange(values[key].low,values[key].high)])) as Record<MoneyKey,Range|null>;
 const result=calculateBudget(ranges);
 const currency=brief.money.currency;
 const candidate=brief.currency_conversion??currencyConversion??null;
 const conversion=candidate&&currency&&candidate.fromCurrency===currency&&candidate.toCurrency!==currency?candidate:null;
 const home=(range:Range|null)=>{
  const converted=convertedRange(range,conversion);
  return converted&&conversion?`≈${formatRange(converted,conversion.toCurrency)}`:null;
 };
 const netHome=home(result.net),savingsHome=home(result.savings),upfrontHome=home(ranges.upfront),firstYearHome=home(result.firstYear);
 const set=(key:MoneyKey,bound:"low"|"high",value:string)=>{setEdited(true);setValues(prev=>({...prev,[key]:{...prev[key],[bound]:value}}))};
 const changed=(key:MoneyKey)=>values[key].low!==(brief.money[key]?.low?.toString()??"")||values[key].high!==(brief.money[key]?.high?.toString()??"");
 const shortfall=Boolean(result.savings&&result.savings.low<0);
 const summary=currency?<><span className={shortfall?"is-negative":undefined}>Savings {formatRange(result.savings,currency)} a month</span> · take-home {formatRange(result.net,currency)}</>:"Currency not established";
 const adjust=()=>{const next=!adjusting;setAdjusting(next);if(next)folds.set("budget",true)};
 return <BriefFold folds={folds} k="budget" className="brief-budget" title="What could you save?" summary={summary}
  actions={<button type="button" className={"brief-adjust"+(adjusting?" on":"")} aria-pressed={adjusting} onClick={adjust}
   aria-label="Adjust pay, taxes & living costs" title="Adjust pay, taxes & living costs"><SlidersHorizontal aria-hidden/>Adjust</button>}>
  <section className="brief-budget-body" aria-label="Monthly budget scenario">
   <p className="brief-meta">Monthly planning ranges{currency?` · ${currency}`:""} · {edited?"Your adjusted scenario":"AI-assisted scenario"}</p>
   <p className="brief-budget-assumption">{brief.money.salary_basis==="typical_estimate"?"Pay is an estimated market range, not a salary offered by this employer.":brief.money.salary_basis==="pay_scale"?"Pay uses a scale assumption; confirm grade and step with HR.":brief.money.salary_basis==="listed"?"Pay is based on the listing; confirm the final contract with HR.":"Employer pay is not established."}
    {brief.money.contract_percent!==null&&` ${brief.money.contract_percent}% guaranteed contract assumed; any possible uplift is excluded.`}
   </p>
   {conversion&&<p className="currency-rate-note">Approximate {conversion.toCurrency} comparisons use the <a href={safeUrl(conversion.sourceUrl)??undefined} target="_blank" rel="noopener noreferrer">daily exchange rate</a> dated {conversion.asOf}. The destination-currency amounts remain authoritative.</p>}
   <div className="budget-results" aria-live="polite">
    <div><span>Take-home / month</span><strong>{currency?formatRange(result.net,currency):"Currency not established"}</strong>{netHome&&<small className="currency-conversion">{netHome} in {conversion?.toCurrency}</small>}<small>Gross minus estimated payroll deductions</small></div>
    <div className={shortfall?"budget-shortfall":"budget-saving"}><span>Possible savings / month</span><strong>{currency?formatRange(result.savings,currency):"Currency not established"}</strong>{savingsHome&&<small className="currency-conversion">{savingsHome} in {conversion?.toCurrency}</small>}<small>{shortfall?"Lower scenario has a shortfall":"After rent and everyday essentials"}</small></div>
   </div>
   <p className="muted-note">These are estimates, not a payroll calculation. The lower scenario pairs lower pay with higher costs. Missing amounts are never treated as zero. Remittances, debts and optional spending are extra.</p>
   {adjusting&&<div className="budget-inputs" data-no-swipe>
    <h4>Adjust pay, taxes & living costs</h4>
    <p>Enter monthly amounts in {currency??"the destination currency (not yet established)"}. Relocation is a one-off amount. Adjustments stay in this card while you review it.</p>
    <div className="budget-input-heading"><span>Amount</span><span>Lower</span><span>Upper</span></div>
    {moneyKeys.map(key=><div className="budget-input-row" key={key}>
     <div><strong>{amountLabels[key]}</strong><small>{changed(key)?"Your input":basisLabels[brief.money[key]?.basis??"unknown"]} {!changed(key)&&<Citations ids={brief.money[key]?.source_ids??[]} context={context}/>}</small></div>
     <input className="input" type="number" inputMode="decimal" min={0} step="any" disabled={!currency} value={values[key].low} aria-label={`${amountLabels[key]} lower amount`} onChange={e=>set(key,"low",e.target.value)}/>
     <input className="input" type="number" inputMode="decimal" min={0} step="any" disabled={!currency} value={values[key].high} aria-label={`${amountLabels[key]} upper amount`} onChange={e=>set(key,"high",e.target.value)}/>
     {brief.money[key]?.note&&<p>{brief.money[key]?.note}</p>}
     {(values[key].low||values[key].high)&&!ranges[key]&&<p className="budget-error">Enter both amounts, with the upper amount at least as large as the lower.</p>}
    </div>)}
    {ranges.gross&&ranges.deductions&&ranges.deductions.high>ranges.gross.high&&<p className="budget-error">Payroll deductions exceed gross pay. Check the amounts before comparing savings.</p>}
    <button className="secondary" type="button" onClick={()=>{setValues(initial());setEdited(false)}}>Reset to assessment</button>
   </div>}
   <div className="brief-subfolds">
    {brief.money.assumptions?.length>0&&<BriefFold folds={folds} k="budget.assumptions" title="Assumptions & exclusions" summary={plural(brief.money.assumptions.length,"note")}>
     <ul>{brief.money.assumptions.map((text,i)=><li key={i}>{text}</li>)}</ul>
    </BriefFold>}
    <BriefFold folds={folds} k="budget.oneoff" title="One-off costs & 12-month comparison" summary={`Upfront ${formatRange(ranges.upfront,currency)}`}>
     <p>Upfront cash needed: <strong>{formatRange(ranges.upfront,currency)}</strong>{upfrontHome&&<> ({upfrontHome} in {conversion?.toCurrency})</>}. A rental deposit is tied-up cash, and may be refundable.</p>
     <p>Hypothetical 12-month cash remaining after upfront costs: <strong className={result.firstYear&&result.firstYear.low<0?"is-negative":undefined}>{formatRange(result.firstYear,currency)}</strong>{firstYearHome&&<> ({firstYearHome} in {conversion?.toCurrency})</>}.</p>
     <p>This assumes the same income and expenses for all 12 months. A shorter contract, tax adjustment or job gap changes the result; a possible extension is not guaranteed.</p>
    </BriefFold>
   </div>
  </section>
 </BriefFold>;
}

/** The AI decision brief, read first: a short intro, then every section as a title and a one-line
 *  summary that opens on demand. Pass `folds` to drive it from outside (the swipe card's expand
 *  and collapse); without it the brief keeps its own state and offers its own Expand all. */
export function DecisionBriefView({context,currencyConversion,folds,clampIntro=false}:{
 context:OpportunityContext;currencyConversion?:CurrencyConversion|null;folds?:BriefFolds;clampIntro?:boolean;
}) {
 const own=useFolds({fit:true});
 const brief=context.brief;
 if(!brief||brief.version<2)return null;
 const f=folds??own.folds;
 const sections=brief.sections??{};
 const verdict=brief.fit?.verdict??"unknown";
 const group=(key:string,title:string,keys:string[])=>{
  const present=keys.filter(name=>sections[name]?.text);
  if(!present.length)return null;
  return <BriefFold folds={f} k={key} title={title} summary={firstSentence(sections[present[0]].text)}>
   <div className="brief-claims">{present.map(name=><BriefClaim key={name} name={name} claim={sections[name]} context={context}/>)}</div>
  </BriefFold>;
 };
 const single=(key:string)=>sections[key]?.text?<BriefFold folds={f} k={key} title={labels[key]} summary={firstSentence(sections[key].text)}>
  <BriefClaim name={key} claim={sections[key]} context={context} label={false}/>
 </BriefFold>:null;
 const questions=brief.questions??[],steps=brief.next_steps??[];
 const sources=context.sources??[];
 const interests=brief.preferences?.interests?.join(", ");
 return <section className="decision-brief" aria-label="Opportunity decision brief: research, relocation and finances in one place">
  <div className="brief-intro">
   <p className="brief-intro-label"><span>Your opportunity brief</span>
    {context.generated_at&&<small>Assessed {formatDate(context.generated_at)}</small>}
    {!folds&&<button type="button" className="brief-expand" onClick={own.allOpen?own.collapseAll:own.expandAll}>
     {own.allOpen?<><ChevronUp aria-hidden/>Collapse all</>:<><ChevronDown aria-hidden/>Expand all</>}</button>}
   </p>
   {brief.topic&&<p className={"brief-topic"+(clampIntro?" is-clamped":"")}>{brief.topic}</p>}
  </div>
  <div className="brief-folds">
   <BriefFold folds={f} k="fit" className="brief-fit-fold" title={fitLabels[verdict]??fitLabels.unknown} summary={brief.fit?.reason}>
    {brief.fit?.reason&&<p>{brief.fit.reason}</p>}
    {(brief.fit?.strengths?.length>0||brief.fit?.gaps?.length>0)&&<div className="brief-fit-columns">
     {brief.fit?.strengths?.length>0&&<div><h4>Potential strengths</h4><ul>{brief.fit.strengths.map((s,i)=><li key={i}>{s}</li>)}</ul></div>}
     {brief.fit?.gaps?.length>0&&<div><h4>Gaps & tradeoffs</h4><ul>{brief.fit.gaps.map((s,i)=><li key={i}>{s}</li>)}</ul></div>}
    </div>}
    <p className="brief-meta">AI assessment</p>
   </BriefFold>
   {single("role")}
   {single("contract")}
   <Budget key={context.generated_at} brief={brief} context={context} currencyConversion={currencyConversion} folds={f}/>
   {group("visa","Visa, taxes & relocation",["visa","tax","relocation"])}
   {group("institution","Institution & career value",["institution","career"])}
   {group("life","Life in this city",["place","population","climate","transport","living","inclusion"])}
   {(questions.length>0||steps.length>0)&&<BriefFold folds={f} k="questions" title="Questions & next steps"
    summary={[questions.length&&plural(questions.length,"question"),steps.length&&plural(steps.length,"next step")].filter(Boolean).join(" · ")}>
    <div className="brief-fit-columns">
     {questions.length>0&&<div><h4>Ask the PI or HR</h4><ul>{questions.map((s,i)=><li key={i}>{s}</li>)}</ul></div>}
     {steps.length>0&&<div><h4>Before applying or relocating</h4><ol>{steps.map((s,i)=><li key={i}>{s}</li>)}</ol></div>}
    </div>
   </BriefFold>}
   <BriefFold folds={f} k="sources" className="brief-sources" title="Sources & assessment preferences"
    summary={[sources.length?`${plural(sources.length,"source")} read`:"No sources read",interests].filter(Boolean).join(" · ")}>
    <p>Interests: {interests||"Not specified"}. Nationality: {brief.preferences?.nationality||"Not specified"}. Residence: {brief.preferences?.residence||"Not specified"}. Household: {brief.preferences?.household??1}; {brief.preferences?.housing??"shared"} housing.</p>
    <p className="brief-meta">Preferences shown here belong to this assessment. Saving new preferences makes the card eligible for the next context backfill.</p>
    {sources.length>0&&<><h4>Sources read for this assessment</h4>
     <ol className="brief-source-list">{sources.map((source,i)=>{const url=safeUrl(source.url);return <li key={i}>{url?<a href={url} target="_blank" rel="noopener noreferrer">[{i+1}] {source.label}<ArrowUpRight aria-hidden/></a>:<span>[{i+1}] {source.label}</span>}{source.checked_at&&<small> Read {formatDate(source.checked_at)}</small>}</li>})}</ol></>}
    {(context.references??[]).length>0&&<><h4>Official guidance to check</h4><p className="brief-meta">Reference links are starting points. Only pages listed above were read; requirements may have changed.</p>
     <ul className="brief-source-list">{context.references?.map((source,i)=>{const url=safeUrl(source.url);return url?<li key={i}><a href={url} target="_blank" rel="noopener noreferrer">{source.label}<ArrowUpRight aria-hidden/></a></li>:null})}</ul></>}
   </BriefFold>
  </div>
 </section>;
}
