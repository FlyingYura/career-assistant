export const tracks = {
  technical: "Technical",
  hr: "HR",
  behavioral: "Behavioral",
  github: "GitHub project discussion",
  vacancy: "Vacancy-specific",
  design: "System design",
  coding: "Coding",
} as const;
export type Track = keyof typeof tracks;
export type Requirement = {
  skill: string;
  kind: string;
  verdict: string;
  source: string;
  reason: string;
  evidence: string;
};
export type Template = "Modern" | "Classic" | "Compact";
export type Run = {
  text: string;
  font?: string;
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};
export type ResumeRow = {
  kind:
    | "name"
    | "section"
    | "project"
    | "bullet"
    | "body"
    | "contact"
    | "link"
    | "salutation";
  align?: "left" | "center" | "right" | "justify";
  runs: Run[];
};
export type ResumeData = {
  layout?: ResumeRow[] | null;
  resume?: string;
  template?: Template;
  versions?: {
    layout?: ResumeRow[] | null;
    text: string;
    template: Template;
    saved: string;
    evidence: string;
  }[];
  resume_version?: string;
};
export type Job = ResumeData & {
  tracking?: {
    contact: string;
    next_step: string;
    priority: string;
    interview_date: string | null;
  };
  timeline?: { previous: string; stage: string; at: string }[];
  id: string;
  stage: string;
  notes: string;
  applied: string;
  created: string;
  reminder: string;
  vacancy: {
    title: string;
    company: string;
    text: string;
    url: string;
    requirements: Requirement[];
    extraction: string;
  };
  report?: { items: Requirement[]; score: number };
  draft_id?: string;
  draft_saved?: boolean;
  stale?: boolean;
  original?: string;
  suggestions?: {
    project?: boolean;
    selected?: boolean;
    original: string;
    text: string;
    evidence: string;
    source: string;
    skill: string;
  }[];
};
export const stages = ["Saved", "Applied", "Interview", "Offer", "Closed"];
export type Workspace = {
  profile?: {
    role?: string;
    name?: string;
    salary?: number;
    city?: string;
    include_remote?: boolean;
    years?: number;
  };
  preferences?: Partial<typeof import("./Filters").defaults> & {
    portfolio?: boolean;
    manualCategory?: string;
    portfolioCategory?: string;
  };
  onboarded?: boolean;
  loaded?: number;
  jobs: Job[];
  active: string;
  language: string;
  base_resume: ResumeData;
  weekly_topics: number;
  interview: {
    current_question: string;
    track?: Track;
    project?: string;
    scores: number[];
    mode?: string;
    topic?: string;
  };
  history: {
    topic?: string;
    at?: string;
    mode?: string;
    missing?: string[];
    track?: Track;
    project?: string;
    question: string;
    answer: string;
    feedback: string;
    score: number;
    job: string;
  }[];
  practice: Record<
    string,
    { checks: string[]; feedback?: string; solution?: string; score?: number }
  >;
  learning_plan?: {
    assignment?: string;
    topic: string;
    reasons: string[];
    resources: { url: string; title: string }[];
  }[];
  letters: {
    text: string;
    job: string;
    filename?: string;
    warnings: string[];
    stale?: boolean;
  }[];
  projects: {
    name: string;
    url: string;
    summary?: string;
    languages?: Record<string, number>;
    checks?: Record<string, boolean>;
    truncated?: boolean;
    eligible?: number;
    skills?: {
      label: string;
      level: number;
      sources: { path: string; url: string; kind: string; line: number }[];
    }[];
    edges?: { source: string; target: string; kind: string }[];
    files?: {
      path: string;
      url: string;
      partial: boolean;
      cells?: number;
      symbols: { name: string; kind: string; line: number }[];
    }[];
    signals: { path: string; url: string; kind: string; label: string }[];
  }[];
};
export type Props = {
  state: Workspace;
  job?: Job;
  run: (
    action: string,
    data?: Record<string, unknown>,
    to?: string,
  ) => Promise<boolean>;
  add: () => void;
};
export function ranked(jobs: Job[]) {
  return jobs
    .filter((j) => j.report?.items.length)
    .sort((a, b) => b.report!.score - a.report!.score);
}
export function gaps(jobs: Job[]) {
  const counts = new Map<string, number>();
  for (const job of ranked(jobs))
    for (const skill of new Set(
      job
        .report!.items.filter((i) => i.verdict !== "match")
        .map((i) => i.skill),
    ))
      counts.set(skill, (counts.get(skill) || 0) + 1);
  return Array.from(counts).sort((a, b) => b[1] - a[1]);
}
