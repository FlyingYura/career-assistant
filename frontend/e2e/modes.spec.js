import { test, expect } from "./signed-in";
test("mode changes, context requirements and adaptive session", async ({
  page,
}) => {
  await page.goto("/#/interview");
  const picker = page.getByLabel("Interview mode");
  await expect(picker.locator("option")).toHaveCount(7);
  for (const mode of ["github", "vacancy"]) {
    await picker.selectOption(mode);
    await expect(page.getByText("Start interview")).toBeDisabled();
  }
  await picker.selectOption("hr");
  await page.getByText("Start interview").click();
  await expect(page.locator(".iv-kicker")).toContainText("HR");
  await picker.selectOption("coding");
  await page.getByPlaceholder("Topic or automatic").fill("SQL");
  await page.getByText("Change mode").click();
  await expect(page.locator(".iv-question")).toContainText("SQL");
  await page.reload();
  await expect(picker).toHaveValue("coding");
  await page
    .getByPlaceholder("Your answer")
    .fill("SELECT email FROM users GROUP BY email HAVING count(*) > 1");
  await page.getByText("Score answer").click();
  await expect(page.locator(".iv-result")).toBeVisible();
  await page.getByText("Start interview").click();
  await expect(page.locator(".iv-kicker")).toContainText("Apply");
});
