import { test as guest } from "@playwright/test";
import { test, expect, fixtureAuth } from "./signed-in";

guest(
  "registration starts optional setup, resumes and records the user's priority",
  async ({ page }) => {
    await fixtureAuth(page);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Create account").click();
    await page.getByLabel("Email", { exact: true }).fill("fixture@example.com");
    await page.getByLabel("Password", { exact: true }).fill("fixture-pass");
    await page.locator("form button").click();
    await expect(button("Get started")).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: "test-results/starter.png" });
    await button("Get started").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Prepare for interviews").click();
    await page.screenshot({ path: "test-results/goals.png" });
    await button("Continue").click();
    await page.getByLabel("Target role").fill("Python Engineer");
    await page.getByLabel("Years of experience").fill("0");
    await button("Continue").click();
    await expect(page.locator(".start-upload")).toBeVisible();
    await page.reload();
    await expect(page.locator(".start-upload")).toBeVisible();
    await button("Skip step").click();
    await expect(page.getByLabel("GitHub username")).toBeVisible();
    await button("Finish setup").click();
    const tour = page.locator(".tour-card");
    await expect(tour).toContainText("Career dashboard");
    await tour.getByText("Next").click();
    await expect(tour).toContainText("Profile");
    await tour.getByText("Back").click();
    for (const title of [
      "Career dashboard",
      "Profile",
      "Library",
      "Discover",
      "Vacancies",
      "Applications",
      "Documents",
      "Mock interview",
      "Learning roadmap",
      "Assistant",
      "Universal search",
    ]) {
      await expect(tour.locator("small")).toContainText(title);
      await expect(tour.locator(".tour-ring")).toBeVisible();
      if (title === "Vacancies") {
        await expect(page.locator(".empty button")).toHaveCount(0);
        await expect(page.locator(".empty a")).toBeVisible();
      }
      await tour.locator(".primary").click();
    }
    await expect(tour).toHaveCount(0);
    await expect(page.locator(".tour-offer")).toHaveCount(0);
    await expect(page.locator(".first-steps")).toContainText("Start interview");
    await page.reload();
    await expect(page.locator(".first-steps")).toBeVisible();
    await page.locator(".step-toggle").click();
    await expect(page.locator(".first-steps")).toContainText(
      "Complete a topic",
    );
    await page
      .locator(".first-steps")
      .getByRole("button", { name: "Dismiss" })
      .click();
    await expect(page.locator(".first-steps")).toHaveCount(0);
    await page.getByLabel("Account menu").click();
    await button("Help").click();
    await button("Restore checklist").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".first-steps")).toBeVisible();
    await page.goto("/#/profile");
    await expect(page.getByLabel("Years of experience")).toHaveValue("0");
  },
);

test("skipping setup starts the tour once and Escape returns to the dashboard", async ({
  page,
}) => {
  await page.goto("/#/start");
  const hero = page.locator(".start-intro");
  await hero.hover({ position: { x: 450, y: 6 } });
  expect(
    await hero.evaluate(
      (el) => getComputedStyle(el, "::before").backgroundImage,
    ),
  ).toBe("none");
  await page.getByRole("button", { name: "Skip setup" }).click();
  await expect(page.locator(".tour-card")).toContainText("Career dashboard");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".tour-card")).toContainText("Profile");
  await page.keyboard.press("Escape");
  await expect(page.locator(".hero")).toBeVisible();
  await page.reload();
  await expect(page.locator(".hero")).toBeVisible();
  await expect(page.locator(".tour-card")).toHaveCount(0);
});

test("offline feature guidance launches keyboard accessible tours", async ({
  page,
}) => {
  await page.goto("/#/assistant");
  const input = page.locator(".chat-write textarea");
  await input.fill("How do I upload my resume?");
  await input.press("Enter");
  await page.getByText("Show me how").click();
  const tour = page.locator(".tour-card");
  await expect(tour).toContainText("Add file");
  await expect(tour.locator(".tour-ring")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(tour).toContainText("GitHub projects");
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: /Universal search/ })
    .fill("help filters");
  await page
    .locator("#command-list [role=option]")
    .filter({ hasText: "Help · Filters" })
    .first()
    .click();
  await expect(tour.locator(".tour-ring")).toBeVisible();
  await page.screenshot({ path: "test-results/tour.png" });
});

test("help replays tours on mobile including universal search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const title of [
    "Career dashboard",
    "Profile",
    "Library",
    "Discover",
    "Vacancies",
    "Applications",
    "Documents",
    "Mock interview",
    "Learning roadmap",
    "Assistant",
    "Universal search",
  ]) {
    await page.getByLabel("Account menu", { exact: true }).click();
    await page
      .getByRole("button", { name: "Help", exact: true })
      .first()
      .click();
    const guide = page
      .locator(".help-index details")
      .filter({ has: page.locator("summary").filter({ hasText: title }) });
    await guide.locator("summary").click();
    await guide.getByText("Show me how").click();
    const tour = page.locator(".tour-card");
    for (let i = 0; i < (title === "Discover" ? 3 : 2); i++) {
      await expect(tour.locator(".tour-ring"), title + " " + i).toBeVisible();
      const rect = await tour.boundingBox();
      expect(rect.x + rect.width).toBeLessThanOrEqual(390);
      await tour.locator(".primary").click();
    }
    await expect(tour).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
