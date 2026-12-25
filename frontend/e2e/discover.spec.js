import { test, expect } from "./signed-in";
test("discover, filter, match portfolio and save a vacancy", async ({
  page,
}) => {
  await page.goto("/#/discover");
  const jobs = page.locator("article.listing");
  await expect(jobs).toHaveCount(2);
  await page.screenshot({
    path: "test-results/discover.png",
    animations: "disabled",
  });
  await page.getByRole("combobox", { name: "Category" }).selectOption("Python");
  await expect(jobs.first()).toContainText("Python Engineer");
  await page.getByRole("button", { name: /Salary & experience/ }).click();
  await page.getByRole("slider").first().fill("3");
  await expect(jobs).toHaveCount(1);
  await page.getByRole("slider").last().fill("4250");
  await expect(jobs).toHaveCount(0);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.getByRole("button", { name: "My portfolio" }).click();
  await expect(page.locator(".signals")).toContainText("PostgreSQL");
  const category = page.getByRole("combobox", { name: "Category" });
  await expect(category).toHaveValue("");
  await category.selectOption("DevOps");
  await expect(jobs.first()).toContainText("DevOps Engineer");
  await expect(page.locator(".signals")).toContainText("PostgreSQL");
  await page.getByRole("button", { name: "By category" }).click();
  await expect(category).toHaveValue("Python");
  await page.getByRole("button", { name: "My portfolio" }).click();
  await expect(category).toHaveValue("DevOps");
  await category.selectOption("");
  await expect(jobs).toHaveCount(2);
  await page.getByRole("button", { name: /City & work format/ }).click();
  await page.getByRole("button", { name: "Remote", exact: true }).click();
  await expect(jobs).toHaveCount(1);
  await page.getByRole("button", { name: "Save vacancy" }).click();
  await expect(page.getByRole("button", { name: "View saved" })).toBeVisible();
  await page.getByRole("button", { name: /Source & date/ }).click();
  await page.getByLabel("Hide saved vacancies").check();
  await expect(jobs).toHaveCount(0);
  await page.getByLabel("Hide saved vacancies").uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".finder")).toBeInViewport();
  await page.getByRole("button", { name: "View saved" }).click();
  await expect(page).toHaveURL(/vacancies/);
});

test("city, text and job details filter independently on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/discover");
  const jobs = page.locator("article.listing");
  await expect(jobs).toHaveCount(2);
  const group = (name) =>
    page.getByRole("button", { name: new RegExp("^" + name) });
  await group("Search").click();
  await page.getByLabel("Position", { exact: true }).fill("Engineer");
  await page.getByLabel("Keywords", { exact: true }).fill("Redis");
  await expect(jobs).toHaveCount(1);
  await expect(jobs.first()).toContainText("Studio");
  await page.getByLabel("Keywords", { exact: true }).clear();
  await page.getByLabel("Company", { exact: true }).fill("Example");
  await expect(jobs).toHaveCount(1);
  await page.getByLabel("Company", { exact: true }).clear();
  await group("City & work format").click();
  await expect(group("Search")).toHaveAttribute("aria-expanded", "true");
  await page.getByLabel("City", { exact: true }).fill("Kyiv");
  await expect(jobs).toHaveCount(1);
  await expect(jobs.first()).toContainText("Example");
  await page.getByRole("button", { name: "Hybrid" }).click();
  await expect(jobs).toHaveCount(0);
  await page.getByRole("button", { name: "Remote", exact: true }).click();
  await expect(jobs).toHaveCount(1);
  await group("Job details").click();
  await expect(page.getByLabel("Position", { exact: true })).toHaveValue(
    "Engineer",
  );
  await expect(group("Search")).toHaveAttribute("aria-expanded", "true");
  await expect(group("City & work format")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await group("Search").click();
  await expect(group("Search")).toHaveAttribute("aria-expanded", "false");
  await expect(group("Job details")).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "B2" }).click();
  await page.getByLabel("Industry").selectOption("Fintech");
  await page.getByRole("button", { name: "Part-time" }).click();
  await expect(jobs).toHaveCount(0);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(jobs).toHaveCount(2);
  await expect(group("Job details")).toHaveAttribute("aria-expanded", "true");
  await page.screenshot({ path: "test-results/discover-mobile.png" });
  await group("Show results").click();
  await expect(jobs.first()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
