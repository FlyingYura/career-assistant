import { test, expect } from "./signed-in";
test("tailored résumé edits, formatting, version history and exports", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Add vacancy").first().click();
  await page
    .getByLabel("Vacancy source")
    .fill(
      "Junior Python Engineer\nBuild reliable Python services with Docker and PostgreSQL. Kubernetes experience preferred.",
    );
  await button("Load vacancy").click();
  await page.getByRole("link", { name: "Documents" }).click();
  await button("Tailor résumé").click();
  const editor = page.getByRole("textbox", { name: "Edit résumé" });
  await expect(editor).toContainText("BookIndex");
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Ada Lee");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Built tools");
  await expect(editor).not.toContainText("BookIndex");
  await button("Save version").click();
  await expect(button("Saved")).toBeVisible();
  await editor.click();
  await page.keyboard.press("Control+End");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  expect(await page.evaluate(() => getSelection().toString())).toBe("tools");
  await page.getByLabel("Font family").selectOption("Georgia");
  expect(
    await editor.locator('span[style*="Georgia"]').allTextContents(),
  ).toEqual(["tools"]);
  await page.getByLabel("Font size").selectOption("18");
  await page.getByLabel("Text color").fill("#9333aa");
  await button("Italic").click();
  await button("Center").click();
  await button("Undo").click();
  await button("Redo").click();
  expect(
    await editor.locator('span[style*="Georgia"]').allTextContents(),
  ).toEqual(["tools"]);
  const word = editor.getByText("tools", { exact: true });
  await expect(word).toHaveCSS("color", "rgb(147, 51, 170)");
  await expect(word).toHaveCSS("font-size", "24px");
  await expect(word).toHaveCSS("font-family", "Georgia");
  await expect(word).toHaveCSS("font-style", "italic");
  await expect(editor.locator(".body").last()).toHaveCSS(
    "text-align",
    "center",
  );
  await button("Save version").click();
  await expect(button("Saved")).toBeVisible();
  await page.reload();
  await expect(word).toHaveCSS("color", "rgb(147, 51, 170)");
  await page.evaluate(
    () =>
      (window.print = () =>
        (window.printed = document.querySelector("#print").innerHTML)),
  );
  await button("Print / PDF").click();
  expect(await page.evaluate(() => window.printed)).toContain("18pt");
  const file = page.waitForEvent("download");
  await button("DOCX").click();
  await (await file).saveAs("test-results/styled.docx");
  await page.getByText(/Version history/).click();
  await button("Load into editor").last().click();
  await expect(editor).toContainText("Built tools");
  await expect(editor.locator('[style*="18pt"]')).toHaveCount(0);
  page.once("dialog", (dialog) => dialog.accept());
  await button("Load into editor").first().click();
  await expect(word).toHaveCSS("font-size", "24px");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator(".format-bar").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/rich-mobile.png" });
  expect(
    await page
      .locator(".format-bar")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
