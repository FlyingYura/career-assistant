import { test, expect } from "@playwright/test";
import { fixtureAuth, login } from "./signed-in";
test("linked GitHub ID loads public projects and keeps manual lookup separate", async ({
  page,
}) => {
  await fixtureAuth(page, [
    { providerId: "github.com", rawId: "12345", displayName: "Different Name" },
  ]);
  await login(page);
  await page.getByRole("button", { name: "Choose GitHub projects" }).click();
  const username = page.getByRole("textbox", { name: "GitHub username" });
  await expect(username).toHaveValue("example-dev");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  const repo = page.getByLabel("search-tool");
  await repo.check();
  await expect(
    page.getByRole("button", { name: "Sync selected" }),
  ).toBeEnabled();
  await username.fill("other-dev");
  await page.getByRole("button", { name: "Find repos" }).click();
  await expect(page.getByLabel("other-project")).toBeVisible();
  await page.getByRole("button", { name: "Use linked GitHub" }).click();
  await expect(repo).not.toBeChecked();
  await page.reload();
  await expect(username).toHaveValue("example-dev");
  await repo.check();
  await page.route("**/api/workspace", (route) =>
    route.fulfill({ status: 400, json: { detail: "Test only" } }),
  );
  const sync = page.waitForRequest("**/api/workspace");
  await page.getByRole("button", { name: "Sync selected" }).click();
  expect((await sync).postDataJSON()).toMatchObject({
    action: "sync",
    text: "example-dev",
    selected: ["search-tool"],
  });
});
test("public sign-in, reset, registration, reload and sign-out", async ({
  page,
}) => {
  await fixtureAuth(page);
  await expect(page.getByText("Continue with GitHub")).toBeVisible();
  await page.screenshot({ path: "test-results/login.png" });
  await page.getByText("Forgot password?").click();
  await page.getByLabel("Email").fill("fixture@example.com");
  await page.getByText("Send reset link").click();
  await expect(page.getByRole("status")).toContainText("inbox");
  await page.getByText("Create account").click();
  await login(page);
  await page.reload();
  await page.getByLabel("Account menu").click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("button", { name: "Link GitHub" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Account menu").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Add vacancy")).toHaveCount(0);
});

test("API rejection is visible after Firebase sign-in", async ({ page }) => {
  await fixtureAuth(page);
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 401, json: { detail: "Invalid session" } }),
  );
  await page.getByLabel("Email").fill("fixture@example.com");
  await page.getByLabel("Password", { exact: true }).fill("fixture-pass");
  await page.locator("form button").click();
  await expect(page.getByRole("status")).toContainText("server rejected");
});

test("repository evidence links calls and routes to the selected source files", async ({
  page,
}) => {
  await fixtureAuth(page, [{ providerId: "github.com", rawId: "12345" }]);
  await login(page);
  await page.getByRole("button", { name: "Choose GitHub projects" }).click();
  await page.getByLabel("search-tool").check();
  await page.getByRole("button", { name: "Sync selected" }).click();
  await page.locator("summary").filter({ hasText: "search-tool" }).click();
  const section = page.locator(".repo-analysis");
  await section.getByText("FastAPI", { exact: true }).click();
  await expect(
    section.getByRole("link", { name: /call site/ }),
  ).toHaveAttribute("href", /api.py#L2$/);
  await section.getByText("Architecture").click();
  await expect(section.locator(".repo-edge")).toContainText("GET /search");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
