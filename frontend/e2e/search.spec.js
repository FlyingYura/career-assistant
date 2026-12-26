import { test, expect } from "./signed-in";

test("Universal search opens an older message, a project, a lesson and a document", async ({
  page,
}) => {
  await page.goto("/#/assistant");
  const composer = page.locator(".chat-write textarea");
  await expect(page.locator(".chat-write")).not.toContainText("Commands");
  for (const [i, msg] of [
    "Interview prep",
    "Docker image caching",
    "Tell me more",
    "Continue",
  ].entries()) {
    await composer.fill(msg);
    await composer.press("Enter");
    await expect(page.locator(".msg.bot").last()).toContainText("Previous:");
    await expect(page.locator(".msg.bot")).toHaveCount(i + 1);
  }
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.locator(".msg")).toHaveCount(0);
  const input = page.getByRole("combobox", { name: /Universal search/ });
  const options = page.locator("#command-list [role=option]");
  async function search(q) {
    await page.keyboard.press("Control+k");
    await input.fill(q);
  }
  await search("containerization");
  await page
    .getByRole("dialog")
    .getByText("Conversations", { exact: true })
    .click();
  await expect(options.first()).toContainText("Interview prep");
  await expect(options.first()).toContainText("Related");
  await input.press("Enter");
  await expect(page.locator(".search-target")).toContainText(
    "Docker image caching",
  );
  await page.route("**/api/state?*", async (route) => {
    const response = await route.fetch();
    const s = await response.json();
    await route.fulfill({
      response,
      json: {
        ...s,
        active: "",
        jobs: [],
        base_resume: { resume: "Implemented Docker image caching" },
        projects: [
          {
            url: "https://github.com/example/cache",
            name: "Cache service",
            signals: [],
            summary: "Docker layer reuse",
          },
        ],
        learning_plan: [
          { topic: "React", resources: [], reasons: [] },
          {
            topic: "Docker",
            resources: [],
            reasons: [],
            assignment: "Containerize the cache",
          },
        ],
      },
    });
  });
  await page.reload();
  await expect(composer).toBeVisible();
  await search("Docker");
  await expect(options.filter({ hasText: "Cache service" })).toBeVisible();
  await expect(page.locator(".commands [role=status]")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/search-desktop.png",
    animations: "disabled",
  });
  await options.filter({ hasText: "Cache service" }).click();
  await expect(page.locator("details[open]")).toContainText(
    "Docker layer reuse",
  );
  await search("Docker");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Learning", exact: true })
    .click();
  await options.first().click();
  await expect(page.locator("#study-topic")).toHaveText("Docker");
  await page.setViewportSize({ width: 390, height: 844 });
  await search("caching");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Documents", exact: true })
    .click();
  await expect(options.first()).toContainText("General résumé");
  await page.screenshot({
    path: "test-results/search-mobile.png",
    animations: "disabled",
  });
  await expect(page.locator(".command-preview")).toContainText(
    "Implemented Docker",
  );
  await options.first().click();
  await expect(page).toHaveURL(/documents\?view=general/);
  await search("");
  await expect(options.first()).toContainText("General résumé");
});
