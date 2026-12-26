import { test, expect } from "./signed-in";

test("advice on this job uses the selected vacancy without loading a new one", async ({
  page,
}) => {
  const question = "what can i improve at for this job";
  const input = page.locator(".chat-write textarea");
  await page.goto("/#/assistant");
  await input.fill(question);
  await input.press("Enter");
  await expect(page.locator(".chat-guide")).toContainText(
    "Select a vacancy first",
  );
  await page.goto("/");
  await page.getByText("Add vacancy", { exact: true }).first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "Localization and Perception Engineer\nRequired skills: Python, Docker and Kubernetes. Build and deploy vision services and maintain production infrastructure.",
    );
  await page.getByText("Load vacancy").click();
  await expect(page.getByText("Check match")).toBeVisible();
  await page.goto("/#/assistant");
  const chatRequests = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/chat")) chatRequests.push(r.url());
  });
  await input.fill(question);
  await input.press("Enter");
  const card = page.locator(".work-card").last();
  await expect(card).toContainText("2 / 2");
  await expect(card).toContainText("Localization and Perception Engineer");
  await expect(card).toContainText("Python");
  expect(chatRequests).toEqual([]);
  await page.reload();
  await expect(card).toContainText("Python");
});

test("singular job searches run Job hunt without a model-generated vacancy", async ({
  page,
}) => {
  await page.goto("/#/assistant");
  const input = page.locator(".chat-write textarea");
  for (const query of [
    "find a senior ml/ai job in lviv",
    "help me find a senior ML vacancy in Lviv",
  ]) {
    await input.fill(query);
    await input.press("Enter");
    const card = page.locator(".work-card").last();
    await expect(card).toContainText("2 / 2");
    await expect(card).toContainText("Location · Lviv");
    await expect(card).toContainText("AI/ML · Senior");
  }
  await expect(page.locator(".work-card")).toHaveCount(2);
});
test("memory, workflow drafts, quick capture and keyboard previews", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Add vacancy", { exact: true }).first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "Junior Python Engineer\nBuild reliable Python services with Docker and PostgreSQL. Kubernetes experience preferred.",
    );
  await page.getByText("Load vacancy").click();
  await expect(page.getByText("Check match")).toBeVisible();
  const field = page.getByRole("combobox", {
    name: "Search commands or roles",
  });
  async function prompt(q) {
    await page.keyboard.press("Control+k");
    await field.fill(q);
  }
  await prompt("/note Ask about onboarding");
  await field.press("Enter");
  await expect(field).toBeHidden();
  await prompt("@Python");
  await expect(page.locator(".command-preview")).toContainText(
    "Ask about onboarding",
  );
  await field.press("Tab");
  await page.keyboard.press("Enter");
  const card = page.locator(".work-card").last();
  await expect(card).toContainText("4 / 4", { timeout: 25000 });
  await page.reload();
  await card.getByText("Review résumé edits").click();
  await expect(card.getByText("Use in editor")).toBeVisible();
  await page.getByRole("button", { name: "Memory", exact: true }).click();
  await page.getByLabel("Memory note").fill("Prefer technical examples");
  await page.getByText("Remember", { exact: true }).click();
  await expect(page.locator(".memory-box")).toContainText(
    "Prefer technical examples",
  );
  await page
    .getByRole("button", { name: "New chat", exact: true })
    .first()
    .click();
  await page.reload();
  await page.getByRole("button", { name: "Memory", exact: true }).click();
  await expect(page.locator(".memory-box")).toContainText(
    "Prefer technical examples",
  );
  await page.locator(".memory-box").getByText("Close").click();
  const input = page.locator(".chat-write textarea");
  await input.fill("Prepare me for my next interview");
  await input.press("Enter");
  await expect(card).toContainText("3 / 3");
  await card.getByText("Interview questions").click();
  await card.getByText("Start interview").click();
  await expect(page).toHaveURL(/interview$/);
  await prompt("applied today");
  await field.press("Enter");
  await expect(page.getByText("Applied today")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("search refinements survive reload and stay in one conversation", async ({
  page,
}) => {
  await page.goto("/#/assistant");
  const input = page.getByLabel("Ask Copilot", { exact: true }).last();
  const cards = page.locator(".work-card");
  for (const [n, request, expected] of [
    [1, "Any senior .NET jobs in Kyiv?", ".NET · Senior"],
    [2, "Only remote", ".NET · Senior · Remote"],
    [3, "What about Lviv?", "Location · Lviv"],
    [4, "Junior instead", ".NET · Junior · Remote"],
  ]) {
    await input.fill(request);
    await input.press("Enter");
    await expect(cards).toHaveCount(n);
    await expect(cards.last()).toContainText("2 / 2");
    await expect(cards.last()).toContainText(expected);
    if (n === 2) await page.reload();
  }
  await input.fill("review this");
  await input.press("Enter");
  await expect(page.locator(".chat-guide")).toContainText(
    "What would you like to review?",
  );
  await page.locator(".chat-guide").getByText("Weekly review").click();
  await expect(cards).toHaveCount(5);
  await expect(cards.last()).toContainText("Weekly review");
});
test("find and prepare compares full postings and waits for approval", async ({
  page,
}) => {
  await page.goto("/#/assistant");
  await expect(
    page.getByRole("button", { name: "Find & prepare" }),
  ).toBeVisible();
  const input = page.locator(".chat-write textarea");
  await input.fill(
    "Find Python jobs, compare them, tailor my resume and prepare interview questions",
  );
  await input.press("Enter");
  const card = page.locator(".work-card").last();
  await expect(card).toContainText("6 / 6", { timeout: 25000 });
  await expect(card.locator(".compared-role")).toHaveCount(2);
  await expect(card.locator(".listing-actions")).toHaveCount(0);
  await expect(card).toContainText("Review résumé edits");
  await expect(card).toContainText("Interview questions");
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await card.getByText("Review résumé edits").click();
  await expect(card.getByText("Use in editor")).toHaveCount(0);
  await card.getByRole("button", { name: "Save top match" }).click();
  await expect(card.getByText("Use in editor")).toBeVisible();
  await card.getByText("Interview questions", { exact: true }).last().click();
  await card.getByText("Start interview").click();
  await expect(page).toHaveURL(/interview/);
});
