import { test, expect } from "./signed-in";

test("setup, personalized matches and saved search survive reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Continue/ }).click();
  await expect(page.locator(".setup-step")).toContainText("PDF");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".setup-step")).toContainText("GitHub projects");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Target role").fill("Python Engineer");
  await page.getByLabel("Years of experience").fill("2");
  await page.getByLabel("Skills (comma separated)").fill("Python, Redis");
  await page.getByLabel("English level").selectOption("B2");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator(".pick").first()).toContainText("Python Engineer");
  await page.locator(".suggestions a").first().click();
  await page.locator(".fit summary").first().click();
  await expect(page.locator(".fit").first()).toContainText("Experience");
  await page.getByRole("combobox", { name: "Category" }).selectOption("DevOps");
  await page.getByRole("button", { name: "Save filters" }).click();
  await expect(
    page.getByRole("button", { name: "Filters saved" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue(
    "DevOps",
  );
  await page.goto("/#/profile");
  await expect(page.getByLabel("Target role")).toHaveValue("Python Engineer");
  await expect(page.locator("aside")).toContainText("Redis");
  await page.screenshot({
    path: "test-results/profile.png",
    animations: "disabled",
  });
  await page.getByLabel("Preferred city").fill("Lviv");
  const remote = page.getByLabel("Include remote jobs outside my city");
  await expect(remote).not.toBeChecked();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/Profile saved/)).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".suggestions")).toContainText("No new matches");
  await page.goto("/#/profile");
  await remote.check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/Profile saved/)).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".pick")).toHaveCount(1);
  await expect(page.locator(".pick")).toContainText("Example");
  await page.locator(".suggestions a").first().click();
  await expect(page.locator("article.listing")).toHaveCount(1);
  await page.goto("/#/profile");
  await expect(remote).toBeChecked();
  await page.getByLabel("Years of experience").fill("0");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/Profile saved/)).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".suggestions")).toContainText("No new matches");
  await expect(page.locator(".pick")).toHaveCount(0);
  await page.locator(".suggestions a").first().click();
  await expect(page.getByText(/Entry-level roles only/)).toBeVisible();
  await expect(page.locator("article.listing")).toHaveCount(0);
  await page.goto("/#/profile");
  await expect(page.getByLabel("Years of experience")).toHaveValue("0");
  await page.setViewportSize({ width: 375, height: 740 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
