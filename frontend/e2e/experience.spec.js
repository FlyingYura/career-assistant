import { test, expect } from "./signed-in";
test("keyboard commands and appearance persist across reloads", async ({
  page,
}) => {
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Command palette" });
  await launcher.click();
  const input = page.getByRole("combobox", {
    name: "Search commands or roles",
  });
  await expect(input).toBeFocused();
  await page.screenshot({
    path: "test-results/commands.png",
    animations: "disabled",
  });
  await input.press("ArrowDown");
  await expect(input).toHaveAttribute("aria-activedescendant", "command-1");
  await input.press("Escape");
  await expect(launcher).toBeFocused();
  await page.keyboard.press("Control+k");
  await input.fill("/appearance");
  await input.press("Enter");
  await page.getByRole("button", { name: "Iris" }).click();
  await page.getByLabel("Reduce motion").check();
  await page.getByLabel("ASCII particles").uncheck();
  await page.screenshot({ path: "test-results/appearance.png" });
  expect(
    await page
      .locator(".workspace *")
      .evaluateAll((els) =>
        els.every((el) => getComputedStyle(el).animationName === "none"),
      ),
  ).toBe(true);
  await page.reload();
  await expect(page.locator(".workspace")).toHaveAttribute(
    "data-motion",
    "off",
  );
  await expect(page.locator(".ascii-field")).toHaveCount(0);
  await launcher.click();
  await input.fill("/discover");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/discover$/);
});
test("mobile skill shortcut and system reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".workspace")).toHaveAttribute(
    "data-motion",
    "off",
  );
  await page.getByRole("button", { name: "Command palette" }).click();
  await page.getByRole("option", { name: /\/overview/ }).click();
  const skill = page.locator(".skill-links a").first();
  const name = await skill.innerText();
  await skill.click();
  await expect(page.getByPlaceholder("Optional topic")).toHaveValue(
    name.trim(),
  );
});
