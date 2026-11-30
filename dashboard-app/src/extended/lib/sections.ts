// Each section's name, icon and colour, used by the menu, page headers, badges, cards and search.
// Colours are CSS variables (see styles.css: --sec-<id>, --sec-<id>-soft, --sec-<id>-ink).
import {
  Calculator, CalendarClock, CalendarDays, CheckSquare, ClipboardCheck, ClipboardList, CodeXml, FileText, Headphones, Hourglass, FileUser, FlaskConical, Globe, GraduationCap, Landmark, Plane, Target, Folder, HandCoins, Home, NotebookPen, Repeat, Search, Settings, TrendingUp, Users, Wallet, type LucideIcon,
} from "lucide-react";

export type SectionId =
  | "home" | "agenda" | "review" | "projects" | "tasks" | "papers" | "notes" | "experiments" | "protocols" | "code" | "bench" | "thesis" | "trips" | "funding" | "goals" | "meetings" | "deadlines" | "budget" | "loans" | "networth" | "habits" | "focus" | "sounds" | "resumes" | "website" | "search" | "settings";

export interface Section {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** CSS colour family; budget and loans share one. */
  tone: string;
}

export const SECTIONS: Record<SectionId, Section> = {
  home: { id: "home", label: "Dashboard", icon: Home, tone: "home" },
  agenda: { id: "agenda", label: "Agenda", icon: CalendarDays, tone: "deadlines" },
  review: { id: "review", label: "Weekly review", icon: ClipboardCheck, tone: "home" },
  projects: { id: "projects", label: "Projects", icon: Folder, tone: "projects" },
  tasks: { id: "tasks", label: "Tasks", icon: CheckSquare, tone: "tasks" },
  papers: { id: "papers", label: "Papers", icon: FileText, tone: "papers" },
  notes: { id: "notes", label: "Notes", icon: NotebookPen, tone: "notes" },
  experiments: { id: "experiments", label: "Experiments", icon: FlaskConical, tone: "lab" },
  protocols: { id: "protocols", label: "Protocols", icon: ClipboardList, tone: "lab" },
  code: { id: "code", label: "Code", icon: CodeXml, tone: "notes" },
  bench: { id: "bench", label: "Bench", icon: Calculator, tone: "lab" },
  thesis: { id: "thesis", label: "Thesis", icon: GraduationCap, tone: "projects" },
  trips: { id: "trips", label: "Conferences & trips", icon: Plane, tone: "deadlines" },
  goals: { id: "goals", label: "Goals", icon: Target, tone: "home" },
  funding: { id: "funding", label: "Funding", icon: Landmark, tone: "money" },
  meetings: { id: "meetings", label: "Meetings", icon: Users, tone: "meetings" },
  deadlines: { id: "deadlines", label: "Deadlines", icon: CalendarClock, tone: "deadlines" },
  budget: { id: "budget", label: "Budget", icon: Wallet, tone: "money" },
  loans: { id: "loans", label: "Loans & cards", icon: HandCoins, tone: "money" },
  networth: { id: "networth", label: "Net worth", icon: TrendingUp, tone: "money" },
  habits: { id: "habits", label: "Habits", icon: Repeat, tone: "habits" },
  focus: { id: "focus", label: "Focus", icon: Hourglass, tone: "deadlines" },
  sounds: { id: "sounds", label: "Soundscapes", icon: Headphones, tone: "notes" },
  resumes: { id: "resumes", label: "Resumes", icon: FileUser, tone: "papers" },
  website: { id: "website", label: "Website", icon: Globe, tone: "projects" },
  search: { id: "search", label: "Search", icon: Search, tone: "home" },
  settings: { id: "settings", label: "Settings", icon: Settings, tone: "home" },
};

/** Inline style for a section's page. The redesign drops the per-section colours: every page
 *  uses ink and the neutral surface, and colour is kept for the grain on what is selected. */
export function toneStyle(_id: SectionId): React.CSSProperties {
  return {
    ["--tone" as string]: "var(--text)",
    ["--tone-soft" as string]: "var(--surface-2)",
    ["--tone-ink" as string]: "var(--text)",
  };
}

