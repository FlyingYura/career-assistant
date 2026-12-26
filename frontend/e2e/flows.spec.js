import { test, expect } from "./signed-in";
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
