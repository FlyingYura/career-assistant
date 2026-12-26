// Each step also serves as a searchable Help article and an offline chat answer.
export const guides = {
  "/": [
    "Career dashboard",
    [
      ".hero-copy",
      "Getting started",
      "Use the logo to come back here. Open Help from your account menu to replay setup or any tour.",
      /getting started|start using|set up (?:my )?account/i,
    ],
    [
      ".today-strip, .inbox-launch",
      "Daily briefing",
      "Open the bell to check new matches and follow-ups. Market insights counts skills in the latest sample of listings.",
      /briefing|notifications|market insights/i,
    ],
  ],
  "/profile": [
    "Profile",
    [
      ".fields",
      "Career goals",
      "Set your target role and years of experience. Zero years limits portfolio results to entry-level roles.",
      /(?:change|set|edit|enter|update).*experience|target role|career goals|my profile/i,
    ],
    [
      ".remote-choice",
      "Preferred city",
      "Choose a city and allow remote work outside it if you want more recommendations.",
      /city|remote preference/i,
    ],
  ],
  "/library": [
    "Library",
    [
      ".grid.equal .upload",
      "Upload your résumé",
      "Use Add file under candidate to upload a PDF, TXT or Markdown résumé. Copilot uses it to check your match.",
      /(?:add|upload|import|replace).*(?:cv|résumé|resume)/i,
    ],
    [
      ".grid.equal form",
      "GitHub projects",
      "Enter a public username or use your linked GitHub account. Select repositories and sync, then confirm your own work.",
      /github|repositor|confirm.*contribution/i,
    ],
  ],
  "/discover": [
    "Discover",
    [
      ".discover > .row",
      "My portfolio",
      "Choose a category or My portfolio. If results are empty, check your profile experience, city and saved filters.",
      /recommendations|no (jobs|results|matches)|find (?:a |new )?(?:job|vacanc)|portfolio matching/i,
    ],
    [
      ".filter-category",
      "Filters",
      "Narrow by role, salary and city. Save filters to reuse the search for alerts.",
      /filters?|(?:set|change|filter).*salary/i,
    ],
    [
      ".listing, #results",
      "Save vacancy",
      "Save a listing to compare requirements and track the application in your workspace.",
      /save.*(?:job|vacanc)/i,
    ],
  ],
  "/vacancies": [
    "Vacancies",
    [
      ".context, .empty",
      "Add vacancy",
      "Choose a saved vacancy or add one manually. Paste one URL per line to import multiple roles.",
      /(?:add|load|paste|import).*vacanc/i,
    ],
    [
      ".grid .actions, .empty",
      "Check match",
      "Required skills count twice as much as optional ones. Partial evidence earns half credit. Open a requirement to see its source.",
      /compatibility|match score|evidence|check.*match/i,
    ],
  ],
  "/applications": [
    "Applications",
    [
      ".kanban, .empty",
      "Applications",
      "Save a vacancy first, then move its card through the stages as your application progresses.",
      /track.*application|application stage/i,
    ],
    [
      ".tracking, .empty a",
      "Follow-ups",
      "Select a card to add a recruiter, interview date or reminder. Due reminders appear on your dashboard.",
      /follow.?up|reminder/i,
    ],
  ],
  "/documents": [
    "Documents",
    [
      ".document-tabs, main .actions",
      "Tailor résumé",
      "Select a saved role to tailor a résumé or draft a cover letter. Without a role you can still edit a general résumé.",
      /tailor|cover letter|generate.*(?:resume|résumé|cv)/i,
    ],
    [
      ".editor-options, main .actions",
      "Save version",
      "Edit the text, save a version to keep it, then export your current edits as DOCX or PDF.",
      /export|download|edit.*(?:resume|résumé|cv)|version history/i,
    ],
  ],
  "/interview": [
    "Mock interview",
    [
      ".iv-mode",
      "Interview mode",
      "Choose a mode and an optional topic. Use GitHub project discussion to practice explaining a synced repository.",
      /interview mode|start.*interview|change.*topic/i,
    ],
    [
      ".iv-editor, .iv-start",
      "Adaptive follow-ups",
      "Type or dictate your answer and request a score. Adaptive questions use your last score to adjust difficulty.",
      /adaptive|dictat|microphone|score.*answer/i,
    ],
  ],
  "/learning": [
    "Learning roadmap",
    [
      ".study-head",
      "Build plan",
      "Build a weekly route from a topic, missing skills or weak answers. Edit the plan to change your pace.",
      /roadmap|study plan|learning plan/i,
    ],
    [
      ".study-checks, .plan-controls",
      "Learning",
      "Choose a station, study its resources and tick three steps. Submit your solution for feedback without running code.",
      /learning task|study task|complete.*topic/i,
    ],
  ],
  "/assistant": [
    "Assistant",
    [
      ".chat-title",
      "Memory",
      "Start a new chat for a separate conversation. Use Memory for notes you want available across chats.",
      /(?:assistant|copilot|chat|your) memory|(?:edit|manage|delete|clear).*memory|chat history|new chat/i,
    ],
    [
      ".chat-write",
      "Ask Copilot",
      "Ask how to use a feature, or try “Prepare me for my next interview”. Review each step before using the result.",
      /assistant|copilot/i,
    ],
  ],
  search: [
    "Universal search",
    [
      ".query-line",
      "Universal search",
      "Press Ctrl + K or ⌘ + K to search your workspace. Type / for commands or @ for saved vacancies.",
      /universal search|shortcut|command palette|semantic search/i,
    ],
    [
      ".command-filters",
      "Search",
      "Filter by section. Use ↑ and ↓ to preview, Enter to open, Tab for actions and Esc to close.",
      /search.*workspace/i,
    ],
  ],
};
export const articles = Object.entries(guides).flatMap(
  ([path, [page, ...steps]]) =>
    steps.map(([, title, body, pattern], index) => ({
      page,
      path,
      title,
      body,
      pattern,
      index,
    })),
);
export function helpFor(text) {
  if (
    !/^(?:please )?(?:how (?:can|do|to|does)|where (?:do|can|is|are)|what (?:is|does|are)|why (?:am|is|do|can)|help\b|show me how)/i.test(
      text.trim(),
    )
  )
    return;
  return (
    articles.find((a) => a.pattern.test(text)) ||
    (/^(?:help|how do i (?:start|use this))\??$/i.test(text.trim())
      ? articles[0]
      : null)
  );
}
