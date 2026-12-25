export type Requirement = {
  skill: string;
  kind: string;
  verdict: string;
  source: string;
  reason: string;
  evidence: string;
};
export type Job = {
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
  resume?: string;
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
  interview: { current_question: string; scores: number[] };
  history: {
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
