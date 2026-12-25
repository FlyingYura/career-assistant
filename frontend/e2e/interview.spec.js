import { test, expect } from "./signed-in";
test("Interview scope filters history and metrics together, with a typing fallback", async ({
  page,
}) => {
  const shot = async (name) => {
    if (!process.env.INTERVIEW_SHOTS) return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "../outputs/interview/" + name + ".png",
      animations: "disabled",
      fullPage: true,
    });
  };
  let filled = false;
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        if (localStorage.blocked) this.onerror({ error: "not-allowed" });
      }
      abort() {}
      stop() {
        this.onend();
      }
    };
    window.webkitSpeechRecognition = undefined;
    if (localStorage.unsupported) window.SpeechRecognition = undefined;
  });
  await page.route("**/api/state?*", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (!filled) return route.fulfill({ response });
    const history = [5, 5, 9, 7].map((score, i) => ({
      score,
      job: i === 2 ? "other" : "demo",
      topic: "Machine Learning",
      question: [
        "How does attention work?",
        "How do you evaluate a model?",
        "What is recall?",
        "When is feature scaling necessary?",
      ][i],
      answer:
        "Feature scaling matters when a model compares distances between points.",
      feedback:
        "**Score: " +
        score +
        "/10**\nCovered: Distance-based models\nMissing: A concrete example\nTip: Show how to fit the scaler on training data.",
    }));
    await route.fulfill({
      response,
      json: {
        ...body,
        active: "demo",
        jobs: [
          {
            id: "demo",
            vacancy: { title: "AI Developer", company: "Webxloo, LLC" },
          },
        ],
        history,
        interview: {
          topic: "Machine Learning",
          mode: "Review",
          current_question:
            "Explain attention and the Transformer at a high level. Where does LLM fit in?",
        },
      },
    });
  });
  await page.goto("/#/interview");
  for (const theme of process.env.INTERVIEW_SHOTS
    ? ["dark", "light"]
    : ["dark"]) {
    await page.evaluate(
      (theme) =>
        localStorage.setItem(
          "cc.appearance",
          JSON.stringify({ theme, accent: "Amber" }),
        ),
      theme,
    );
    for (const width of [1440, 390]) {
      const prefix = theme + "-" + width + "-";
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      filled = false;
      await page.reload();
      await expect(page.getByText("Start interview")).toBeVisible();
      await shot(prefix + "empty");
      filled = true;
      await page.reload();
      await expect(page.locator(".iv-stats details")).toHaveCount(3);
      await expect(page.locator(".metrics")).toContainText("5.7/10");
      if (width === 1440)
        expect(
          (await page.locator(".iv textarea").boundingBox()).y,
        ).toBeLessThan(650);
      await page
        .locator(".iv-stats details")
        .first()
        .evaluate((el) => (el.open = true));
      await page.getByText("Dictate", { exact: true }).click();
      await expect(page.getByText("Stop dictation")).toBeVisible();
      await shot(prefix + "active");
      expect(
        await page
          .locator(".iv")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByText("Stop dictation").click();
      await page.getByText("All roles", { exact: true }).click();
      await expect(page.locator(".iv-stats details")).toHaveCount(4);
      await expect(page.locator(".metrics")).toContainText("6.5/10");
    }
  }
  await page.setViewportSize({ width: 1440, height: 768 });
  await page.route(
    "**/api/state?*",
    async (route) => {
      const response = await route.fetch();
      const state = await response.json();
      const current_question =
        "Explain your implementation, what you tested and the tradeoffs you considered. ".repeat(
          9,
        );
      await route.fulfill({
        response,
        json: { ...state, interview: { current_question } },
      });
    },
    { times: 1 },
  );
  await page.reload();
  await expect(page.locator(".iv-question[data-long=true]")).toBeVisible();
  await expect(page.locator(".iv-question")).toHaveCSS("overflow-y", "visible");
  expect((await page.locator(".iv textarea").boundingBox()).y).toBeLessThan(
    650,
  );
  await page.evaluate(() => (localStorage.blocked = 1));
  await page.reload();
  await page.getByText("Dictate", { exact: true }).click();
  await expect(page.getByText(/Microphone blocked/)).toBeVisible();
  await expect(page.locator(".iv textarea")).toBeEditable();
  await page.evaluate(() => (localStorage.unsupported = 1));
  await page.reload();
  await expect(page.getByText(/Dictation is unavailable/)).toBeVisible();
  await expect(page.locator(".iv textarea")).toBeEditable();
});
test("Change topic submits by button and Enter while Skip uses the applied topic", async ({
  page,
}) => {
  let state;
  await page.route("**/api/state?*", async (route) => {
    const response = await route.fetch();
    state = await response.json();
    await route.fulfill({
      response,
      json: {
        ...state,
        interview: { topic: "SQL", current_question: "What is a join?" },
      },
    });
  });
  let requests = [];
  await page.route("**/api/workspace", (route) => {
    const { topic, action } = route.request().postDataJSON();
    requests.push([action, topic]);
    return route.fulfill({
      json: {
        ...state,
        interview: {
          topic,
          current_question: topic + " question " + requests.length,
        },
      },
    });
  });
  await page.goto("/#/interview");
  const input = page.getByPlaceholder("Topic or automatic");
  await input.fill("Python");
  await page.getByRole("button", { name: "Change topic" }).click();
  await expect(page.locator(".iv-question")).toHaveText("Python question 1");
  await page.setViewportSize({ width: 390, height: 844 });
  await input.fill("Docker");
  await input.press("Enter");
  await expect(page.locator(".iv-question")).toHaveText("Docker question 2");
  await input.fill("React");
  await page.getByText("Skip question").click();
  await expect(page.locator(".iv-question")).toHaveText("Docker question 3");
  await input.clear();
  await page.getByRole("button", { name: "Change topic" }).click();
  await expect(page.locator(".iv-question")).toHaveText("question 4");
  expect(requests).toEqual([
    ["question", "Python"],
    ["question", "Docker"],
    ["question", "Docker"],
    ["question", ""],
  ]);
});
test("Scoring shows feedback and keeps the submitted answer in history", async ({
  page,
}) => {
  await page.goto("/#/interview");
  await page.getByText("Start interview").click();
  await page.getByPlaceholder("Your answer").fill("I would check an example");
  await page.route(
    "**/api/workspace",
    (route) =>
      route.fulfill({ status: 400, json: { detail: "Scoring unavailable" } }),
    { times: 1 },
  );
  await page.getByText("Score answer").click();
  await expect(page.getByRole("alert")).toContainText("Scoring unavailable");
  await expect(page.getByPlaceholder("Your answer")).toHaveValue(
    "I would check an example",
  );
  await page.getByText("Score answer").click();
  await expect(
    page
      .locator(".iv-result .rubric>div>h3")
      .filter({ hasText: /^(Covered|Missing|Tip)$/ }),
  ).toHaveText(["Covered", "Missing", "Tip"]);
  await expect(page.locator(".iv-stats details")).toHaveCount(1);
});
