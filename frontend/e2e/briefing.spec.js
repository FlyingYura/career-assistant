import { test, expect } from "./signed-in";
test("briefing checks feeds, displays the sample and persists hidden alerts", async ({
  page,
}) => {
  await page.goto("/#/discover");
  await page.getByRole("button", { name: "Save filters", exact: true }).click();
  await expect(page.getByText("Filters saved")).toBeVisible();
  await page.goto("/");
  const open = page.getByRole("button", { name: "View briefing" });
  await open.click();
  const panel = page.locator(".briefing-panel");
  await panel.getByText("Check now", { exact: true }).click();
  await expect(panel.locator(".notice")).toHaveCount(2);
  await panel.getByText("Market insights").click();
  await expect(panel).toContainText("unique listings");
  await expect(panel).toContainText("Python");
  await panel.getByRole("button", { name: "Today" }).click();
  await panel.getByLabel("Snooze 24 hours").first().click();
  await expect(panel.locator(".notice")).toHaveCount(1);
  await panel.getByLabel("Dismiss").click();
  await expect(panel.locator(".notice")).toHaveCount(0);
  await page.reload();
  await open.click();
  await expect(panel).toContainText("No pending notifications");
  await panel.getByText("Settings").click();
  await panel.getByLabel("Automatic checks").selectOption("12");
  await expect(panel.getByLabel("Automatic checks")).toHaveValue("12");
  await panel.getByLabel("Automatic checks").selectOption("0");
  await expect(panel.getByLabel("Automatic checks")).toHaveValue("0");
  await panel.getByText(/Restore hidden alerts/).click();
  await panel.getByRole("button", { name: "Today" }).click();
  await expect(panel.locator(".notice")).toHaveCount(2);
  await page.screenshot({
    path: "test-results/briefing.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/briefing-mobile.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open assistant" }).click();
  await page.locator(".chat-write").getByText("Daily briefing").click();
  await expect(panel).toBeVisible();
});
test("coaching highlights strong saved roles and respects snooze", async ({
  page,
}) => {
  await page.goto("/#/discover");
  await page.getByRole("button", { name: "Save vacancy" }).first().click();
  await page.getByRole("button", { name: "View saved" }).first().click();
  await page.getByText("Check match", { exact: true }).click();
  await expect(page.getByText("Recheck")).toBeVisible();
  await page.goto("/#/assistant");
  const prompt = page.locator(".coach-prompt");
  await expect(prompt).toContainText("Strong saved match");
  await prompt.click();
  const notice = page
    .locator(".notice")
    .filter({ hasText: "Strong saved match" });
  await expect(notice).toContainText("Python");
  await expect(notice.getByText("Prepare application")).toBeVisible();
  await notice.getByLabel("Snooze 24 hours").click();
  await expect(notice).toHaveCount(0);
});
