import { Calculator, CalendarDays, GraduationCap, Hourglass, Wallet, Workflow, type LucideIcon } from "lucide-react";
import { ENTITIES, ENTITY_ORDER } from "../entities";
import { SECTIONS, type SectionId } from "../extended/lib/sections";

// The areas of the workspace, as in the redesign demo: related pages clubbed together. The folded
// sidebar shows one icon per area, and every page shows its area's pages as tabs along the top.
export interface AreaItem { id: string; label: string; href: string; tool?: SectionId; view?: string }
export interface Area { id: string; label: string; icon: LucideIcon; items: AreaItem[] }

const tool = (id: SectionId): AreaItem => ({ id, label: SECTIONS[id].label, href: `#/tools/${id}`, tool: id });
const view = (id: string, label: string): AreaItem => ({ id, label, href: `#/${id}`, view: id });

export const AREAS: Area[] = [
  { id: "planning", label: "Planning", icon: CalendarDays, items: (["agenda", "tasks", "deadlines", "meetings", "review", "goals", "trips"] as SectionId[]).map(tool) },
  { id: "research", label: "Research", icon: GraduationCap, items: (["projects", "thesis", "papers", "notes", "experiments", "protocols", "code", "funding", "resumes", "website"] as SectionId[]).map(tool) },
  { id: "bench", label: "Bench", icon: Calculator, items: [tool("bench")] },
  { id: "money", label: "Money", icon: Wallet, items: (["budget", "loans", "networth"] as SectionId[]).map(tool) },
  { id: "personal", label: "Personal", icon: Hourglass, items: (["focus", "sounds", "habits"] as SectionId[]).map(tool) },
  { id: "workflows", label: "Workflows", icon: Workflow, items: [
    ...ENTITY_ORDER.filter((k) => k !== "tasks").map((k) => view(k, ENTITIES[k].plural)),
    view("clippings", "Clippings"),
  ] },
];

/** The page that is open: a workspace tool (#/tools/<id>) or a main view (#/<view>). */
export interface Current { tool?: string; view?: string }

export const isCurrent = (item: AreaItem, cur: Current) =>
  (item.tool !== undefined && item.tool === cur.tool) || (item.view !== undefined && item.view === cur.view) ||
  // the main Tasks list is the Planning area's Tasks page too
  (item.tool === "tasks" && cur.view === "tasks") ||
  // a single publication belongs with the Publications list
  (item.view === "publications" && cur.view === "publication");

export const areaOf = (cur: Current): Area | undefined => AREAS.find((a) => a.items.some((i) => isCurrent(i, cur)));
