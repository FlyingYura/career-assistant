import { test, expect } from "./signed-in";
test("interactive desktop and mobile dashboard", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("Career dashboard")).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/dashboard.png" });
  await page.getByLabel("Pause motion").click();
  await page.getByLabel("Account menu").click();
  await page.getByRole("button", { name: "Personalization" }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: "test-results/mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByLabel("Menu", { exact: true }).click();
  await page
    .getByRole("link", { name: "Learning", exact: true })
    .first()
    .click();
  await expect(page.getByText("Learning roadmap")).toBeVisible();
  expect(errors).toEqual([]);
});
test("save, compare, track and restore a vacancy", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Add vacancy", { exact: true }).first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "Junior Python Engineer\nBuild reliable Python services with Docker and PostgreSQL. Kubernetes experience preferred.",
    );
  await page.getByText("Load vacancy").click();
  await page.getByText("Check match").click();
  await expect(page.getByText("Recheck")).toBeVisible();
  await expect(page.getByLabel("Active vacancy")).toBeVisible();
  const addVacancy = page.getByRole("button", { name: "Add vacancy" });
  await expect(addVacancy).toBeVisible();
  for (const name of [
    "Interview",
    "Learning",
    "Discover",
    "Library",

    "Applications",
  ]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(addVacancy).toHaveCount(0);
    await expect(page.getByLabel("Active vacancy")).toHaveCount(
      ["Interview", "Learning"].includes(name) ? 1 : 0,
    );
  }
  await page.getByLabel(/Stage for/).selectOption("Applied");
  await expect(page.getByLabel("Application date")).not.toHaveValue("");
  await page.reload();
  await expect(page.getByLabel(/Stage for/)).toHaveValue("Applied");
  await page.getByRole("link", { name: "Documents" }).click();
  await page.getByText("Tailor résumé").click();
  await expect(
    page.getByText("Review suggestions against your original evidence."),
  ).toHaveCount(0);
  await page.locator(".picks summary").click();
  await expect(page.locator(".paper")).toContainText("BookIndex");
  await page.screenshot({
    path: "test-results/documents.png",
    animations: "disabled",
  });
  const paper = page.locator(".paper");
  await expect(
    paper.locator(".section", { hasText: "Relevant projects" }),
  ).toHaveCount(1);
  await expect(paper).not.toContainText("GitHub projects");
  await expect(paper).toContainText("City Map");
  await expect(paper).toContainText("Developed a searchable catalogue");
  await expect(paper).toContainText("author and title filters");
  await expect(paper).not.toContainText("development server");
  await page.getByRole("checkbox", { name: "BookIndex" }).uncheck();
  await expect(page.locator(".paper")).not.toContainText("BookIndex");
  await page.getByRole("checkbox", { name: "BookIndex" }).check();
  await expect(paper).not.toContainText("github.com");
  await expect(paper).not.toContainText("Technologies:");
  await page.getByText("Save version").click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.locator(".picks summary").click();
  await expect(page.getByRole("checkbox", { name: "BookIndex" })).toBeChecked();
  await page.evaluate(
    () =>
      (window.print = () =>
        (window.printed = document.querySelector("#print").cloneNode(true))),
  );
  await page.getByText("Print / PDF").click();
  await page.evaluate(() => document.body.append(window.printed));
  await page.pdf({
    path: "test-results/resume.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  await page.evaluate(() => document.querySelector("#print").remove());
  const file = page.waitForEvent("download");
  await page.getByText("DOCX").click();
  await (await file).saveAs("test-results/resume.docx");
  expect((await file).suggestedFilename()).toBe("Resume.docx");
  await page.getByRole("button", { name: "Cover letters" }).click();
  await page.getByText("Generate letter").click();
  await expect(page.getByText("Review required")).toBeVisible();
  await page
    .locator("textarea")
    .last()
    .fill("Dear Hiring Team, I work with Python.");
  await page.getByText("Check and save").click();
  await expect(page.getByText("Saved letter")).toBeVisible();
  await page.getByRole("link", { name: "Learning" }).click();
  await page.getByText("Build plan").click();
  await page.getByText("Study a resource").first().click();
  await expect(page.getByText("1/3").first()).toBeVisible();
  await page.getByText("Follow-up interview").first().click();
  await page
    .getByPlaceholder("Your answer")
    .fill("I wrote an integration test.");
  await page.getByText("Score answer").click();
  await expect(page.getByText(/7\/10 · How/)).toBeVisible();
});

test("comparison, stale evidence and application notes", async ({ page }) => {
  await page.goto("/");
  for (const title of ["Python Developer", "React Developer"]) {
    await page.getByText("Add vacancy", { exact: true }).first().click();
    await page
      .getByLabel("Vacancy source")
      .fill(
        title +
          "\nWe are hiring for our growing team. You will build and maintain reliable software for our clients.",
      );
    await page.getByText("Load vacancy").click();
    await page.getByText("Check match").click();
    await expect(page.getByText("Recheck")).toBeVisible();
  }
  await expect(page.locator(".jobrow").first()).toContainText(
    "Python Developer",
  );
  await page.locator(".jobrow").first().click();
  await expect(
    page.getByRole("heading", { name: "Python Developer" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "extra.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("React project"),
    });
  await expect(page.getByText("extra.md", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Vacancies" }).click();
  await expect(page.getByText("Check match")).toBeVisible();
  await expect(page.locator(".jobrow")).toHaveCount(0);
  await page.getByRole("link", { name: "Applications", exact: true }).click();
  await page.getByLabel("Notes").fill("Follow up");
  await page.getByText("Save notes").click();
  await expect(page.getByText("Save notes")).toBeDisabled();
  await page.reload();
  await expect(page.getByLabel("Notes")).toHaveValue("Follow up");
});

test("batch import retains successful links and reports failed ones", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Add vacancy", { exact: true }).first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "https://example.org/first\nhttps://example.org/broken\nhttps://example.org/last",
    );
  await page.getByText("Load vacancies").click();
  await expect(page.getByLabel("Vacancy source")).toHaveValue(
    "https://example.org/broken",
  );
  await page.getByText("Dismiss").click();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("link", { name: "Vacancies", exact: true }).click();
  await expect(page.getByLabel("Active vacancy").locator("option")).toHaveCount(
    2,
  );
});
test("interface uses the chosen language after reload", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Account menu").click();
  await page.getByRole("button", { name: "Settings" }).click();
  for (const [lang, title] of [
    ["German", "Karriereportal"],
    ["Spanish", "Panel de carrera"],
    ["Polish", "Panel kariery"],
    ["Ukrainian", "Панель кар’єри"],
  ]) {
    await page.locator(".dialog select").selectOption(lang);
    await expect(page.locator("h1")).toContainText(title);
  }
  await page.reload();
  await expect(page.getByText("Додати вакансію").first()).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/uk.png" });
});
test("dictation survives pauses and browser restarts until manually stopped", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.mic = this;
        window.starts = (window.starts || 0) + 1;
      }
      stop() {
        this.onend();
      }
      abort() {}
    };
  });
  await page.goto("/#/interview");
  await page.getByText("Start interview").click();
  await page.getByPlaceholder("Your answer").fill("First.");
  await page.getByText("Dictate", { exact: true }).click();
  await page.evaluate(() => {
    const mic = window.mic;
    for (const [transcript, isFinal] of [
      ["The", false],
      ["The steps", false],
      ["The steps of RAG", true],
      ["The steps of RAG", true],
    ]) {
      const result = Object.assign([{ transcript }], { isFinal });
      mic.onresult({ results: [result] });
    }
  });
  await expect(page.getByPlaceholder("Your answer")).toHaveValue(
    "First. The steps of RAG",
  );
  await expect(page.getByText("Stop dictation")).toBeVisible();
  await page.evaluate(() => {
    const mic = window.mic;
    if (!mic.continuous) throw Error("Continuous mode required");
    mic.onspeechend?.();
    mic.onend();
  });
  await page.waitForFunction(() => window.starts === 2);
  await page.evaluate(() => {
    const results = ["Next sentence.", "Another thought."].map((transcript) =>
      Object.assign([{ transcript }], { isFinal: true }),
    );
    window.mic.onresult({ results });
    window.mic.onresult({ results });
  });
  await expect(page.getByPlaceholder("Your answer")).toHaveValue(
    "First. The steps of RAG Next sentence. Another thought.",
  );
  await page.getByText("Stop dictation").click();
  await expect(page.getByText("Dictate", { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.starts)).toBe(2);
});
