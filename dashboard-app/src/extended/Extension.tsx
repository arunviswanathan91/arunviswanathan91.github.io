import { lazy, Suspense, useEffect } from "react";
import { useRoute, type Route } from "./lib/route";
import { toneStyle, type SectionId, SECTIONS } from "./lib/sections";
import "./styles.css";
import "./redesign.css";
import "./redesign-detail.css";
import "./redesign-paper.css";
import "./redesign-planning.css";
import "./redesign-research.css";
import "./redesign-budget.css";
import "./redesign-cards.css";
import { QuickAddHost } from "./components/QuickAdd.tsx";
import { TasksView } from "./modules/tasks/TasksView.tsx";
import { SearchView } from "./modules/search/Search.tsx";
import { NotesView } from "./modules/notes/NotesView.tsx";
import { HabitsView } from "./modules/habits/HabitsView.tsx";

// Each page is its own download, fetched the first time it opens; once the
// workspace is idle the rest are fetched in the background, so opening a page
// later rarely waits. Tasks, Habits, Notes and Search stay in the main bundle:
// the shell, Quick add and the command palette use them directly.
const loadAgendaView = () => import("./modules/agenda/AgendaView.tsx");
const loadBudgetView = () => import("./modules/budget/BudgetView.tsx");
const loadDeadlinePage = () => import("./modules/deadlines/DeadlinePage.tsx");
const loadDeadlinesView = () => import("./modules/deadlines/DeadlinesView.tsx");
const loadHomeView = () => import("./modules/home/HomeView.tsx");
const loadLoansView = () => import("./modules/loans/LoansView.tsx");
const loadNetWorthView = () => import("./modules/networth/NetWorthView.tsx");
const loadMeetingPage = () => import("./modules/meetings/MeetingPage.tsx");
const loadExperimentsView = () => import("./modules/experiments/ExperimentsView.tsx");
const loadThesisView = () => import("./modules/planning/ThesisView.tsx");
const loadGoalsView = () => import("./modules/planning/GoalsView.tsx");
const loadTripsView = () => import("./modules/planning/TripsView.tsx");
const loadTripPage = () => import("./modules/planning/TripPage.tsx");
const loadFundingView = () => import("./modules/alerts/FundingView.tsx");
const loadExperimentPage = () => import("./modules/experiments/ExperimentPage.tsx");
const loadLibraryView = () => import("./modules/library/LibraryView.tsx");
const loadLibraryPage = () => import("./modules/library/LibraryPage.tsx");
const loadBenchView = () => import("./modules/bench/BenchView.tsx");
const loadMeetingsView = () => import("./modules/meetings/MeetingsView.tsx");
const loadNotePage = () => import("./modules/notes/NotePage.tsx");
const loadPaperPage = () => import("./modules/papers/PaperPage.tsx");
const loadPapersView = () => import("./modules/papers/PapersView.tsx");
const loadPrintViews = () => import("./modules/print/PrintViews.tsx");
const loadReviewView = () => import("./modules/review/ReviewView.tsx");
const loadProjectsView = () => import("./modules/projects/ProjectsView.tsx");
const loadResumeEditor = () => import("./modules/resumes/ResumeEditor.tsx");
const loadResumesView = () => import("./modules/resumes/ResumesView.tsx");
const loadWebsiteView = () => import("./modules/website/WebsiteView.tsx");
const loadFocusView = () => import("./modules/focus/FocusView.tsx");
const loadSoundsView = () => import("./modules/focus/SoundsView.tsx");
const FocusView = lazy(() => loadFocusView().then((m) => ({ default: m.FocusView })));
const SoundsView = lazy(() => loadSoundsView().then((m) => ({ default: m.SoundsView })));
const WebsiteView = lazy(() => loadWebsiteView().then((m) => ({ default: m.WebsiteView })));
const AgendaView = lazy(() => loadAgendaView().then((m) => ({ default: m.AgendaView })));
const BudgetView = lazy(() => loadBudgetView().then((m) => ({ default: m.BudgetView })));
const DeadlinePage = lazy(() => loadDeadlinePage().then((m) => ({ default: m.DeadlinePage })));
const DeadlinesView = lazy(() => loadDeadlinesView().then((m) => ({ default: m.DeadlinesView })));
// Home is the first screen, so it ships with the workspace instead of waiting on its own chunk.
import { HomeView } from "./modules/home/HomeView.tsx";
const NetWorthView = lazy(() => loadNetWorthView().then((m) => ({ default: m.NetWorthView })));
const LoansView = lazy(() => loadLoansView().then((m) => ({ default: m.LoansView })));
const ThesisView = lazy(() => loadThesisView().then((m) => ({ default: m.ThesisView })));
const GoalsView = lazy(() => loadGoalsView().then((m) => ({ default: m.GoalsView })));
const TripsView = lazy(() => loadTripsView().then((m) => ({ default: m.TripsView })));
const FundingView = lazy(() => loadFundingView().then((m) => ({ default: m.FundingView })));
const TripPage = lazy(() => loadTripPage().then((m) => ({ default: m.TripPage })));
const ExperimentsView = lazy(() => loadExperimentsView().then((m) => ({ default: m.ExperimentsView })));
const ExperimentPage = lazy(() => loadExperimentPage().then((m) => ({ default: m.ExperimentPage })));
const LibraryView = lazy(() => loadLibraryView().then((m) => ({ default: m.LibraryView })));
const LibraryPage = lazy(() => loadLibraryPage().then((m) => ({ default: m.LibraryPage })));
const BenchView = lazy(() => loadBenchView().then((m) => ({ default: m.BenchView })));
const MeetingPage = lazy(() => loadMeetingPage().then((m) => ({ default: m.MeetingPage })));
const MeetingsView = lazy(() => loadMeetingsView().then((m) => ({ default: m.MeetingsView })));
const NotePage = lazy(() => loadNotePage().then((m) => ({ default: m.NotePage })));
const PaperPage = lazy(() => loadPaperPage().then((m) => ({ default: m.PaperPage })));
const PapersView = lazy(() => loadPapersView().then((m) => ({ default: m.PapersView })));
const PrintMeetings = lazy(() => loadPrintViews().then((m) => ({ default: m.PrintMeetings })));
const PrintProtocol = lazy(() => loadPrintViews().then((m) => ({ default: m.PrintProtocol })));
const PrintProject = lazy(() => loadPrintViews().then((m) => ({ default: m.PrintProject })));
const ReviewView = lazy(() => loadReviewView().then((m) => ({ default: m.ReviewView })));
const ProjectsView = lazy(() => loadProjectsView().then((m) => ({ default: m.ProjectsView })));
const ResumeEditor = lazy(() => loadResumeEditor().then((m) => ({ default: m.ResumeEditor })));
const ResumesView = lazy(() => loadResumesView().then((m) => ({ default: m.ResumesView })));
const PAGE_LOADERS = [loadAgendaView, loadBudgetView, loadDeadlinePage, loadDeadlinesView, loadHomeView, loadLoansView, loadNetWorthView, loadMeetingPage, loadExperimentsView, loadThesisView, loadGoalsView, loadTripsView, loadTripPage, loadFundingView, loadExperimentPage, loadLibraryView, loadLibraryPage, loadBenchView, loadMeetingsView, loadNotePage, loadPaperPage, loadPapersView, loadPrintViews, loadReviewView, loadProjectsView, loadResumeEditor, loadResumesView, loadWebsiteView, loadFocusView, loadSoundsView];
let prefetched = false;
function prefetchPages() {
  if (prefetched) return;
  prefetched = true;
  const run = () => PAGE_LOADERS.forEach((load) => void load().catch(() => { prefetched = false; }));
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(run, { timeout: 4000 }); else setTimeout(run, 1500);
}
/** Shown for the moment a page's code is still downloading: same skeleton as its data. */
/** While a page's code loads, its title already stands as the page's one h1 (the greeting on Home). */
const PageLoading = ({ heading }: { heading: string }) => <section className="is-loading page-loading" aria-busy="true"><h1>{heading}</h1></section>;
const greetingNow = () => { const h = new Date().getHours(); return `${h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}, Arun`; };

function Page({ route }: { route: Route }) {
  const [section, id] = route.path;
  switch (section) {
    case "agenda": return <AgendaView />;
    case "review": return <ReviewView />;
    // One project page: the old workspace address opens it, keeping the tab.
    case "projects": if (id) { const tab = route.query.get("tab"); location.replace(`#/project/${id}${tab ? `?tab=${tab}` : ""}`); return null; } return <ProjectsView route={route} />;
    case "tasks": return <TasksView route={route} />;
    case "papers": return id ? <PaperPage id={id} /> : <PapersView route={route} />;
    case "notes": return id ? <NotePage id={id} /> : <NotesView route={route} />;
    case "thesis": return <ThesisView />;
    case "goals": return <GoalsView route={route} />;
    case "funding": return <FundingView route={route} />;
    case "trips": return id ? <TripPage id={id} /> : <TripsView route={route} />;
    case "experiments": return id ? <ExperimentPage id={id} /> : <ExperimentsView route={route} />;
    case "protocols": return id ? <LibraryPage kind="protocol" id={id} /> : <LibraryView kind="protocol" route={route} />;
    case "code": return id ? <LibraryPage kind="code" id={id} /> : <LibraryView kind="code" route={route} />;
    case "bench": return <BenchView route={route} />;
    case "meetings": return id ? <MeetingPage id={id} /> : <MeetingsView route={route} />;
    case "deadlines": return id ? <DeadlinePage id={id} /> : <DeadlinesView route={route} />;
    case "budget": return <BudgetView route={route} />;
    case "loans": return <LoansView />;
    case "networth": return <NetWorthView />;
    case "habits": return <HabitsView />;
    case "focus": return <FocusView />;
    case "sounds": return <SoundsView />;
    case "resumes": return id ? <ResumeEditor id={id} /> : <ResumesView />;
    case "website": return <WebsiteView />;
    case "search": return <SearchView route={route} />;
    case "settings": location.replace("#/settings"); return null;
    default: return <HomeView />;
  }
}


export function Extension({home=false}:{home?:boolean}){
 const current=useRoute();const route=home?{path:["home"],query:new URLSearchParams()}:current;
 const section=route.path[0];const tone=(section in SECTIONS?section:"home") as SectionId;
 useEffect(prefetchPages,[]);
 useEffect(()=>{document.body.classList.toggle("workspace-print",section==="print");return()=>document.body.classList.remove("workspace-print")},[section]);
 return <div className="extension-workspace" style={toneStyle(tone)}>
 <Suspense fallback={<PageLoading heading={section==="home"||!(section in SECTIONS)?greetingNow():SECTIONS[section as SectionId].label}/>}>{section==="print" ? route.path[1]==="meetings"?<PrintMeetings ids={(route.query.get("ids")??"").split(",").filter(Boolean)}/>:route.path[1]==="protocol"?<PrintProtocol id={route.query.get("id")??""}/>:<PrintProject id={route.query.get("id")??""}/>:<Page route={route}/>}</Suspense>
 <QuickAddHost/>
 </div>;
}
