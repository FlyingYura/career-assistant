import { test, expect } from "./signed-in";

test("Learning tracks each step", async ({ page }) => {
  await page.goto("/#/learning");
  await page.getByPlaceholder("Optional topic").fill("Docker");
  await page.getByRole("button", { name: "Build plan" }).click();
  const line = page.locator(".path-progress").first();
  const checks = page.locator(".task input[type=checkbox]");
  await expect(line).toHaveAttribute("stroke-dashoffset", "3");
  for (let i = 0; i < 3; i++) {
    await checks.nth(i).click();
    await expect(line).toHaveAttribute("stroke-dashoffset", String(2 - i));
  }
  await expect(page.locator(".station").first()).toHaveAttribute(
    "data-done",
    "true",
  );
  await checks.first().click();
  await expect(line).toHaveAttribute("stroke-dashoffset", "1");
});

test("Keyboard selection opens the inline workspace on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/state?*", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const learning_plan = ["Docker", "SQL"].map((topic) => ({
      topic,
      reasons: ["Career goal"],
      resources: [],
      assignment: topic,
    }));
    await route.fulfill({
      response,
      json: { ...body, learning_plan, practice: {} },
    });
  });
  await page.goto("/#/learning");
  const stations = page.locator(".station");
  const draft = page.locator(".task textarea");
  await draft.fill("Draft one");
  await draft.press("Escape");
  await expect(stations.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("li .task h2")).toHaveText("SQL");
  await expect(draft).toHaveValue("");
  await stations.first().click();
  await expect(draft).toHaveValue("Draft one");
});
