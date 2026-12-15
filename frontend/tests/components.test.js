import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
after(() => server.close());
const { Documents } = await server.ssrLoadModule("/src/Tools.tsx");
const { Vacancies } = await server.ssrLoadModule("/src/Board.tsx");
const { gaps } = await server.ssrLoadModule("/src/model.ts");
const role = { id: "a", vacancy: { title: "Example", requirements: [] } };
function render(Component, state) {
  return renderToStaticMarkup(
    createElement(
      StaticRouter,
      { location: "/" },
      createElement(Component, { state, job: role }),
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
