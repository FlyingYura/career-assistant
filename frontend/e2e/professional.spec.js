import { test, expect } from "./signed-in";
test("edit, export and restore a general resume", async ({ page }) => {
  await page.goto("/#/documents");
  await page.getByRole("button", { name: "Source text" }).click();
  const final = page.getByLabel("Final version");
  await page.getByText("Load from Library").click();
  await expect(final).not.toHaveValue("");
  async function exportTemplate(name) {
    const pending = page.waitForEvent("download");
    await page.getByText("DOCX", { exact: true }).click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe("Resume.docx");
    await file.saveAs("test-results/" + name + ".docx");
  }
  await final.fill(
    "Ada Lee\nada@example.com\n\n## Skills\nPython\n\n## Experience\n- Built a tracker",
  );
  await page.getByRole("button", { name: "Classic", exact: true }).click();
  await expect(page.locator(".paper.Classic")).toContainText("Ada Lee");
  await page.getByText("Full preview").click();
  await expect(final).toBeHidden();
  await expect(page.locator("article.paper.Classic")).toBeVisible();
  await page.getByText("Back to editor").click();
  await exportTemplate("Classic");
  await page.getByText("Save version").click();
  await expect(
    page.getByText("Version history", { exact: false }),
  ).toBeVisible();
  await page.getByText("Reorder sections").click();
  await page.getByLabel("Move down").first().click();
  await expect(page.locator(".paper .section").first()).toContainText(
    "Experience",
  );
  await page.getByLabel("Section title").fill("Education");
  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await page.getByText("Save version").click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".paper.Compact")).toContainText("Education");
  await exportTemplate("Compact");
  await page.getByText(/Version history/).click();
  await page.getByText("Load into editor").last().click();
  await expect(page.locator(".paper.Classic")).not.toContainText("Education");
  await expect(page.locator(".paper.Classic")).toContainText("Python");
  await page.screenshot({ path: "test-results/editor.png", fullPage: true });
  await page.getByText("Save version").click();
  await expect(page.getByText(/Version history/)).toContainText("3");
  await page.setViewportSize({ width: 375, height: 755 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
test("track a recruiter and interview date", async ({ page }) => {
  await page.goto("/#/vacancies");
  await page
    .getByRole("button", { name: "Add vacancy", exact: true })
    .first()
    .click();
  await page
    .locator("textarea")
    .last()
    .fill(
      "Junior Python Engineer\nBuild reliable Python services with Docker and PostgreSQL. Kubernetes experience preferred.",
    );
  await page.getByText("Load vacancy").click();
  await page.getByRole("link", { name: "Applications", exact: true }).click();
  await page.getByLabel(/Stage for/).selectOption("Interview");
  await expect(page.locator(".event")).toContainText("Interview");
  await page.getByLabel("Recruiter contact").fill("Alex");
  await page.getByLabel("Interview date").fill("2035-05-20");
  await page
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("High");
  await page.getByLabel("Next action").fill("Prepare examples");
  await page.getByText("Save notes").click();
  await expect(page.getByText("Save notes")).toBeDisabled();
  await page.reload();
  await page.getByText("Upcoming interviews", { exact: true }).click();
  await expect(page.locator(".kanban")).toContainText("Prepare examples");
  await page.getByLabel("Search applications").fill("Alex");
  await expect(page.locator(".lane article")).toHaveCount(1);
});
test("adaptive interview and weekly plan", async ({ page }) => {
  await page.goto("/#/interview");
  await page.getByText("Start interview").click();
  await page.getByPlaceholder("Your answer").fill("I would check an example");
  await page.getByText("Score answer").click();
  await expect(page.locator(".metrics")).toContainText("7.0/10");
  await page.getByText("Start interview").click();
  await expect(page.getByText(/Apply your answer/)).toBeVisible();
  await page.goto("/#/learning");
  const controls = page.locator(".plan-controls");
  const dimensions = await controls
    .locator(":scope > *")
    .evaluateAll((items) =>
      items.map((item) => [item.offsetTop, item.offsetHeight]),
    );
  expect(dimensions).toHaveLength(3);
  expect(dimensions[1]).toEqual(dimensions[0]);
  expect(dimensions[2]).toEqual(dimensions[0]);
  await controls.screenshot({ path: "test-results/pace.png" });
  await page.setViewportSize({ width: 375, height: 760 });
  await controls.screenshot({ path: "test-results/pace-mobile.png" });
  expect(
    await controls.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.getByPlaceholder("Optional topic").fill("Docker");
  await page.getByLabel("Topics per week").selectOption("1");
  await page.getByText("Build plan").click();
  await expect(page.locator(".weeks")).toContainText("Week 1");
  await page.locator(".task input[type=checkbox]").first().click();
  await expect(
    page.locator(".task input[type=checkbox]").first(),
  ).toBeChecked();
  await page.reload();
  await expect(page.getByLabel("Topics per week")).toHaveValue("1");
  await expect(
    page.locator(".task input[type=checkbox]").first(),
  ).toBeChecked();
});
