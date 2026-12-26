import test, { after } from "node:test";
import assert from "node:assert/strict";
import { workflowIntent, refineHunt } from "../src/intent.js";

test("role feedback, job discovery, career gaps and general questions stay distinct", () => {
  for (const [message, expected] of [
    ["what can i improve at for this job", "fit"],
    ["Show me what I am missing for this position", "fit"],
    [
      "Which skills and projects from my portfolio best match this role?",
      "fit",
    ],
    ["Am I qualified for this job?", "fit"],
    ["Can you check my match?", "fit"],
    ["What skills am I missing?", "fit"],
    ["What skills do I lack for it?", "fit"],
    ["Any junior Python jobs?", "hunt"],
    ["Looking for a senior .NET developer in Kyiv", "hunt"],
    ["Don't find me jobs", undefined],
    ["Show my saved vacancies", undefined],
    ["How do I find a job?", undefined],
    ["How can I become a senior developer?", undefined],
    ["Show me job interview tips", undefined],
    ["Which skills am I missing across my saved jobs?", "gaps"],
    ["Compare my saved vacancies", "rank"],
    ["Prepare me for my next interview", "prep"],
    ["Prepare application", "package"],
    ["Tailor my resume for this role", "tailor"],
    ["How do I upload a resume?", undefined],
    ["Show me the job at https://example.org/job", undefined],
    ["Find me a senior ML job in Lviv", "hunt"],
    ["How do I improve my SQL queries?", undefined],
  ])
    assert.equal(workflowIntent(message, true), expected, message);
  const previous = {
    kind: "hunt",
    criteria: {},
    steps: ["search", "shortlist"],
    step: 2,
  };
  assert.equal(refineHunt("Only remote", previous), true);
  assert.equal(refineHunt("Only remote", { ...previous, step: 1 }), false);
  assert.equal(refineHunt("Only remote", undefined), false);
  assert.equal(refineHunt("How do I study remotely?", previous), false);
  assert.equal(workflowIntent("What skills am I missing?", false), "gaps");
});
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
after(() => server.close());
const { Documents, repairLayout } =
  await server.ssrLoadModule("/src/Tools.tsx");
const { blocks } = await server.ssrLoadModule("/src/Export.tsx");
const { Vacancies } = await server.ssrLoadModule("/src/Board.tsx");
const { gaps } = await server.ssrLoadModule("/src/model.ts");
const role = { id: "a", vacancy: { title: "Example", requirements: [] } };
function render(Component, state) {
  return renderToStaticMarkup(
    createElement(
      StaticRouter,
      { location: "/" },
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(Component, { state, job: role }),
      ),
    ),
  );
}

test("review warnings and inactive roles never enable letter exports", () => {
  const draft = {
    job: "a",
    text: "Unsupported",
    warnings: ["Check unsupported skill Rust"],
  };
  const other = {
    job: "b",
    filename: "letter.txt",
    text: "Other role",
    warnings: [],
  };
  const html = render(Documents, { letters: [draft, other] });
  assert.match(html, /Review required/);
  assert.doesNotMatch(html, /DOCX|Other role/);
  assert.match(
    render(Documents, { letters: [{ ...other, job: "a" }] }),
    /DOCX/,
  );
});
test("repair only untouched PDF prefixes, retaining extra projects", () => {
  const raw = "LEE\nADA\nBuilds tools.\nPROFILE\nLANGUAGES";
  const fixed =
    "# LEE ADA\n## Contact\nEmail: a@example.org\nKyiv\n## Profile\nBuilds tools.\n## Relevant projects\n### Web\n- Built an app.\n## Languages\n- English";
  const extra = "\n\n## Relevant projects\n### CLI\n- Built a tool.";
  const result = repairLayout(raw + extra, raw, fixed);
  const rows = blocks(result);
  assert.equal(rows[0].value, "LEE ADA");
  assert.equal(rows[1].kind, "contact");
  assert.deepEqual(
    rows.filter((r) => r.kind === "section").map((r) => r.value),
    ["Profile", "Relevant projects", "Languages"],
  );
  assert.deepEqual(
    rows.filter((r) => r.kind === "project").map((r) => r.value),
    ["Web", "CLI"],
  );
  assert.ok(result.indexOf("### CLI") < result.indexOf("## Languages"));
  const edited = raw.replace("tools", "bridges");
  assert.equal(repairLayout(edited, raw, fixed), edited);
});

test("comparison orders checked roles and excludes unchecked roles", () => {
  const item = { skill: "SQL", verdict: "partial", kind: "must" };
  const jobs = [
    role,
    ...[50, 90].map((score) => ({
      id: String(score),
      vacancy: { title: "Role " + score },
      report: { items: [item], score },
    })),
  ];
  const html = render(Vacancies, { jobs });
  assert.ok(
    html.indexOf("Role 90") >= 0 &&
      html.indexOf("Role 90") < html.indexOf("Role 50"),
  );
  assert.deepEqual(gaps(jobs), [["SQL", 2]]);
});
