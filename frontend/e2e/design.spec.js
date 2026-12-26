import { test, expect } from "./signed-in";

test("preview listings and return to filtered results", async ({ page }) => {
  await page.goto("/#/discover");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Compact view").click();
  await button("Preview").first().click();
  const preview = page.getByRole("dialog");
  await expect(preview).toContainText("AI/ML Engineer");
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(button("Compact view")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Preview").first()).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".show-jobs").click();
  await expect(page.locator(".controls")).toBeHidden();
  await page.locator(".filter-toggle").click();
  await expect(page.locator(".controls")).toBeVisible();
});

test("saved roles, stage undo and calendar use the same workspace", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Add vacancy").first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "Python Engineer\nBuild reliable Python services with Docker and PostgreSQL. Kubernetes experience preferred.",
    );
  await button("Load vacancy").click();
  const search = page.getByLabel("Search saved roles");
  await search.fill("no match");
  await expect(page.locator(".role-list button")).toHaveCount(0);
  await search.fill("python");
  await expect(page.locator(".role-list button")).toHaveCount(1);
  await page.getByRole("link", { name: "Applications", exact: true }).click();
  const stage = page.getByLabel(/Stage for/);
  await stage.selectOption("Applied");
  await button("Undo").click();
  await expect(stage).toHaveValue("Saved");
  await expect(page.getByLabel("Application date")).toHaveValue("");
  const date = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  await page.getByLabel("Interview date").fill(date);
  await button("Save notes").click();
  await expect(button("Save notes")).toBeDisabled();
  await button("Table").click();
  await expect(page.locator(".tracker-table")).toContainText(date);
  await button("Calendar").click();
  const event = page.locator(".month-grid button");
  await expect(event).toContainText("Python Engineer");
  await button("Next month").click();
  await expect(event).toHaveCount(0);
  await button("Today").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await event.click();
  await expect(page.locator("#tracking-detail")).toBeFocused();
});
