import { test as base, expect } from "@playwright/test";
export { expect };
export async function fixtureAuth(page, providerUserInfo = []) {
  const user = {
    localId: "browser-fixture",
    email: "fixture@example.com",
    emailVerified: true,
    providerUserInfo,
  };
  await page.route("https://identitytoolkit.googleapis.com/**", (route) => {
    const url = route.request().url();
    const body = url.includes("accounts:lookup")
      ? { users: [user] }
      : url.includes("accounts:sendOobCode")
        ? { email: user.email }
        : {
            ...user,
            idToken: "fixture-token",
            refreshToken: "test-refresh",
            expiresIn: "3600",
          };
    return route.fulfill({ json: body });
  });
  await page.route(
    "https://career-assistant-601b3.firebaseapp.com/**",
    (route) => route.abort(),
  );
  await page.goto("/");
}
export async function login(page) {
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.com");
  await page.getByLabel("Password", { exact: true }).fill("fixture-pass");
  await page.locator("form button").click();
  await expect(page.getByLabel("Account menu", { exact: true })).toBeVisible();
}
export const test = base.extend({
  page: async ({ page }, use) => {
    await fixtureAuth(page);
    await login(page);
    await page.goto("about:blank");
    await use(page);
  },
});
