import { test, expect } from "./signed-in";
test("conversation memory survives switching, reload and management", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open assistant" }).click();
  const room = page.locator(".copilot-room");
  const input = room.locator("textarea");
  await expect(room).toBeVisible();
  const shot = async (name) => {
    if (process.env.CHAT_SHOTS)
      await page.screenshot({
        path: "../outputs/copilot/" + name + ".png",
        animations: "disabled",
      });
  };
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector("h1[data-decode]"));
  await shot("empty");
  async function say(message, previous) {
    await input.fill(message);
    await input.press("Enter");
    await expect(room.locator(".msg.bot").last()).toContainText(
      "Previous: " + previous,
    );
  }
  await say("Review my portfolio", "none");
  await room.getByRole("button", { name: "New chat" }).click();
  await expect(room.locator(".msg")).toHaveCount(0);
  await say("Practice SQL", "none");
  await room.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(
    room.getByRole("button", { name: "Pin", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await room.getByRole("button", { name: "Rename" }).click();
  await room.getByRole("textbox", { name: "Rename" }).fill("SQL session");
  await room.getByText("Save", { exact: true }).click();
  await expect(room.locator(".thread-title")).toContainText("SQL session");
  await page.reload();
  await room
    .locator(".thread-list button")
    .filter({ hasText: "Review my portfolio" })
    .click();
  await expect(room.locator(".thread-title")).toContainText(
    "Review my portfolio",
  );
  await say("Next step?", "Review my portfolio");
  await shot("active");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("phone");
  await room.getByRole("button", { name: "Conversations" }).click();
  // The original message is neither the renamed title nor the reply preview.
  await room.getByPlaceholder("Search chats").fill("Practice SQL");
  await expect(room.locator(".thread-list button")).toHaveCount(1);
  await room.locator(".thread-list button").click();
  await expect(room.locator(".thread-title")).toContainText("SQL session");
  await room.getByRole("button", { name: "Delete" }).click();
  await room.locator(".chat-edit").getByText("Delete", { exact: true }).click();
  await expect(room.locator(".msg")).toHaveCount(0);
  await page.reload();
  await expect(room.locator(".thread-list button")).toHaveCount(1);
});
test("palette routes typed commands and guided mode choices", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Command palette" }),
  ).toBeVisible();
  const input = page.getByRole("combobox", {
    name: "Search commands or roles",
  });
  async function cmd(text) {
    await page.keyboard.press("Control+k");
    await input.fill(text);
    await input.press("Enter");
  }
  await cmd("?Review my projects");
  await expect(page.locator(".chat-write textarea")).toHaveValue(
    "Review my projects",
  );
  await cmd("/interview");
  await page
    .getByRole("option", { name: /Coding/ })
    .first()
    .click();
  await input.pressSequentially("sql");
  await input.press("Enter");
  await expect(page.locator(".iv-question")).toContainText("SQL");
  await cmd("/learn Docker");
  await expect(page.getByPlaceholder("Optional topic")).toHaveValue("Docker");
  await cmd("/discover ML remote");
  await expect(page).toHaveURL(/discover\?q=ML&remote=1/);
  await expect(page.locator(".filter-category select")).toHaveValue("AI/ML");
  await cmd("/discover Python remote");
  await expect(page.locator(".filter-category select")).toHaveValue("Python");
  await cmd("/theme light");
  await expect(page.locator(".workspace")).toHaveClass(/light/);
  await page.keyboard.press("Control+k");
  await input.fill("/overview");
  await page.getByRole("button", { name: "Favorite" }).click();
  await page.getByLabel("Shortcut", { exact: true }).selectOption("2");
  await input.press("Escape");
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("listbox").getByRole("option").first(),
  ).toContainText("/overview");
  await input.press("Alt+2");
  await expect(page).toHaveURL(/#\/$/);
});
