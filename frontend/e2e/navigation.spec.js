import { test, expect } from "./signed-in";
test("brand, account disclosure and keyboard navigation", async ({ page }) => {
  await page.goto("/");
  const account = page.getByRole("button", { name: "Account menu" });
  await expect(page.locator("nav a")).toHaveCount(7);
  await expect(page.locator(".hero h1")).toBeVisible();
  await expect(page.locator(".hero h1")).not.toHaveAttribute(
    "data-decode",
    /.+/,
  );
  await expect(page.locator("nav")).not.toContainText(/Overview|Profile/);
  await account.click();
  await page.screenshot({
    path: "test-results/account.png",
    animations: "disabled",
  });
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "Personalization" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.click();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  await page.getByRole("link", { name: "Career Copilot" }).click();
  await expect(page.getByText("Career dashboard")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 690 });
  await account.click();
  await page.screenshot({
    path: "test-results/account-mobile.png",
    animations: "disabled",
  });
  const rect = await page.locator(".account-list").boundingBox();
  expect(rect.x).toBeGreaterThanOrEqual(0);
  expect(rect.x + rect.width).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Help" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.click();
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await expect(account).toHaveAttribute("aria-expanded", "false");
});
