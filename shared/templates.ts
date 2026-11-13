// Architecture description templates a system knowledge base can follow.
// The page sets themselves are defined by the prompts in server/prompts.ts; this file
// holds what both sides need: ids for validation and the texts the UI shows.

export const ARCH_TEMPLATES = [
  {
    id: "c4",
    name: "C4 model",
    summary: "Zoom levels: the system in its context, then the parts as containers and the contracts between them.",
    pages: ["System context", "Containers", "Integration", "Flows"],
  },
  {
    id: "arc42",
    name: "arc42",
    summary: "The twelve-section documentation template: goals, constraints, context, building blocks, runtime, deployment, concepts, decisions, risks.",
    pages: ["Goals", "Constraints", "Context", "Strategy", "Building blocks", "Runtime", "Deployment", "Concepts", "Decisions", "Quality", "Risks", "Glossary"],
  },
  {
    id: "4plus1",
    name: "4+1 views",
    summary: "Kruchten's view model: logical, process, development and physical views, tied together by scenarios.",
    pages: ["Logical view", "Process view", "Development view", "Physical view", "Scenarios"],
  },
] as const;

export type ArchTemplate = (typeof ARCH_TEMPLATES)[number]["id"];

export const DEFAULT_TEMPLATE: ArchTemplate = "c4";

export const TEMPLATE_IDS = ARCH_TEMPLATES.map((t) => t.id) as [ArchTemplate, ...ArchTemplate[]];

export const templateName = (id: ArchTemplate | null | undefined): string =>
  ARCH_TEMPLATES.find((t) => t.id === id)?.name ?? ARCH_TEMPLATES[0].name;
