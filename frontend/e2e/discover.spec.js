import { test, expect } from "./signed-in";
test("discover, filter, match portfolio and save a vacancy", async ({
  page,
}) => {
  await page.goto("/#/discover");
  const jobs = page.locator("article.listing");
  await expect(jobs).toHaveCount(2);
  await page.screenshot({ path: "test-results/discover.png" });
  await page.getByRole("combobox", { name: "Category" }).selectOption("Python");
  await expect(jobs.first()).toContainText("Python Engineer");
  await page.getByRole("slider").first().fill("3");
  await expect(jobs).toHaveCount(1);
  await page.getByRole("slider").last().fill("4250");
  await expect(jobs).toHaveCount(0);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.getByRole("button", { name: "My portfolio" }).click();
  await expect(page.locator(".signals")).toContainText("PostgreSQL");
  await page.getByLabel("Remote only").check();
  await expect(jobs).toHaveCount(1);
  await page.getByRole("button", { name: "Save vacancy" }).click();
  await expect(page.getByRole("button", { name: "View saved" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".finder")).toBeInViewport();
  await page.getByRole("button", { name: "View saved" }).click();
  await expect(page).toHaveURL(/vacancies/);
});
