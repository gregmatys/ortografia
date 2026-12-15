import { test, expect } from "@playwright/test";
import { preview } from "../../scripts/preview.mjs";
import { nativeHarness } from "./harness.mjs";

const active = "ortolama-active-round-v1";
const prefix = "ortografia-runda-v1:";

async function finish(page, questions, mistakes = []) {
  for (const [i, q] of questions.entries()) {
    const choice = mistakes.includes(i) ? q.options.find(a => a !== q.answer) : q.answer;
    await page.locator(`#answer-grid [data-answer="${choice}"]`).evaluate(button => button.click());
    await page.locator("#feedback-next").evaluate(button => button.click());
  }
  await expect(page.locator("#result-screen")).toBeVisible();
}

test("iOS offline · awanse, wznowienie po odpowiedzi, powtórka i zmiana profilu", async ({ browser }, testInfo) => {
  const preferences = new Map([["ortografia-efekty-dzwiekowe", "off"]]);
  for (let i = 1; i <= 2; i++) preferences.set(prefix + i, JSON.stringify({
    topicId: "miks", finishedAt: Date.now() - 86400000 * i, mode: "game", review: false,
    anonymous: true, playerName: "", level: 1, total: 12, score: 11,
  }));
  const h = await nativeHarness(browser, { preferences, viewport: { width: 320, height: 568 } });
  const { page } = h;
  try {
    await expect(page.locator("#topic-list")).toBeHidden();
    await expect(page.locator("#home-path")).toContainText("Runda 3");
    await expect(page.locator("#coin-count")).toHaveText("22");
    await page.locator("#start-auto").tap();
    await expect(page.locator("#quiz-level")).toHaveText("Poziom 2");
    const checkpoint = () => JSON.parse(preferences.get(active) || "null")?.round;
    await expect.poll(checkpoint).toBeTruthy();
    const round = checkpoint();
    await page.locator("#kropka-tip").tap();
    await expect.poll(() => checkpoint().hintUsed).toBe(true);
    await page.reload();
    await page.locator("#ios-resume-button").tap();
    await page.locator(`#answer-grid [data-answer="${round.questions[0].answer}"]`).tap();
    const saved = () => JSON.parse(preferences.get(prefix + round.id) || "null");
    await expect.poll(() => saved()?.practice[0]?.hint).toBe(true);
    await page.reload();
    await page.locator("#ios-resume-button").tap();
    await expect(page.locator("#quiz-progress")).toHaveAttribute("value", "1");
    await finish(page, round.questions.slice(1), [1]);
    await expect(page.locator("#result-save-status")).toContainText("Wynik zapisany");
    expect(saved().practice).toHaveLength(12);
    expect(saved().score).toBe(11);
    await page.waitForTimeout(1100);
    await page.screenshot({path:testInfo.outputPath("iphone-se-result.png"),fullPage:true});
    await page.locator("#retry-mistakes-button").tap();
    await finish(page, [round.questions[2]]);
    await page.locator("#result-home").tap();
    await expect(page.locator("#home-path")).toContainText("Runda 4");
    await page.locator("#profile-choice").selectOption("moon");
    await expect(page.locator("#home-path")).toContainText("Runda 1");
    await page.locator("#start-auto").tap();
    await expect(page.locator("#quiz-level")).toHaveText("Poziom 1");
    await page.locator("#quiz-back").tap();
    await page.locator("#profile-choice").selectOption("");
    await page.reload();
    await page.locator("#home-path").tap();
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(4);
    await expect(page.locator("#badges li")).toHaveCount(1);
    await expect(page.locator("#coin-count")).toHaveText("34");
    expect(h.errors).toEqual([]);
    expect(h.external).toEqual([]);
    expect(h.missing).toEqual([]);
  } finally { await h.context.close(); }
});

test("WWW · zapis pakietu, ponowne otwarcie offline, Graj dalej i osobne historie", async ({ browser }, testInfo) => {
  const server = preview();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => document.fonts.ready);
    await page.locator("#sound-effects").press("Space");
    await expect(page.locator("#sound-effects")).not.toBeChecked();
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 35000 });
    await page.screenshot({path:testInfo.outputPath("www-start.png"), fullPage:true});
    await context.setOffline(true);
    await page.reload();
    await page.getByRole("button", { name: "Zaczynajmy" }).tap();
    const current = () => page.evaluate(k => JSON.parse(localStorage[k]).round, active);
    const round = await current();
    expect(round.step).toBe("start");
    expect(round.questions).toHaveLength(12);
    await page.locator("#speak-button").tap();
    await expect.poll(() => page.locator("#word-audio").evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    await expect.poll(() => page.locator("#question-illustration img").evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
    await page.locator("#kropka-tip").tap();
    await page.locator("#quiz-back").tap();
    await expect(page.locator("#resume-round")).toBeVisible();
    await page.reload();
    await page.locator("#resume-round").tap();
    expect((await current()).id).toBe(round.id);
    await finish(page, round.questions);
    await expect(page.locator("#earned")).toContainText("Bez błędu");
    await page.waitForTimeout(1050);
    await page.screenshot({path:testInfo.outputPath("www-result.png"),fullPage:true});
    await page.locator("#player-name").fill("Ala");
    await page.locator("#save-player-button").tap();
    await page.getByRole("button", {name: "Graj dalej"}).tap();
    const next = await page.evaluate(k => JSON.parse(localStorage[k]).round, active + ":ala");
    expect(next.id).not.toBe(round.id);
    expect(next.step).toBe("review");
    await finish(page, next.questions);
    await expect(page.locator("#result-level")).toContainText("Awans");
    await page.locator("#result-home").tap();
    for (const name of ["Ola", "ALA"]) {
      await page.locator("#edit-player-button").tap();
      await page.locator("#player-name").fill(name);
      await page.locator("#save-player-button").tap();
      await page.locator("#home-path").tap();
      await expect(page.locator("#my-progress-rounds li")).toHaveCount(name === "Ola" ? 0 : 2);
      await expect(page.locator("#badges li")).toHaveCount(name === "Ola" ? 0 : 2);
      await page.locator("#my-progress-back").tap();
    }
    await page.reload();
    await expect(page.locator("#coin-count")).toHaveText("24");
    await expect(page.locator("#resume-round")).toBeHidden();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    server.close();
  }
});

test("iPad · pięć rund, wyzwanie, odznaki, pełna trasa i ponowne otwarcie", async ({ browser }, testInfo) => {
  const h = await nativeHarness(browser, {
    preferences: new Map([["ortografia-efekty-dzwiekowe", "off"]]),
    viewport: { width: 768, height: 1024 }, context: { reducedMotion:"reduce" },
  });
  const { page, preferences } = h;
  try {
    await page.locator("#choose-topic").tap();
    await page.screenshot({path:testInfo.outputPath("ipad-topics.png"),fullPage:true});
    await page.locator("#topics-back").tap();
    for (let n = 1; n <= 5; n++) {
      if (n === 5) await page.screenshot({path:testInfo.outputPath("ipad-challenge.png"),fullPage:true});
      await page.locator(n === 1 || n === 5 ? "#start-auto" : "#play-again-button").tap();
      await expect.poll(() => preferences.has(active)).toBe(true);
      const round = JSON.parse(preferences.get(active)).round;
      expect(round.level).toBe(Math.ceil(n / 2));
      if (n === 5) {
        expect(round.step).toBe("challenge");
        await expect(page.locator("#quiz-topic")).toContainText("3 z rzędu");
      }
      await finish(page, round.questions, n === 1 ? [1,3] : []);
      await expect(page.locator("#result-save-status")).toContainText("Wynik zapisany");
      if (n === 1) await page.screenshot({path:testInfo.outputPath("ipad-result.png"),fullPage:true});
      if (n === 4) await page.locator("#result-home").tap();
      if (n === 5) {
        await expect(page.locator("#result-path")).toContainText("Trzy z rzędu");
        // Pozostałość po zamknięciu między zapisem wyniku a usunięciem checkpointu.
        preferences.set(active, JSON.stringify({ schemaVersion: 1, topicId: "miks",
          round: { ...round, currentIndex: 11, answered: true } }));
      }
    }
    await page.reload();
    await page.locator("#ios-boot").waitFor({state:"hidden"});
    await expect(page.locator("#ios-resume")).toBeHidden();
    await expect(page.locator("#resume-round")).toBeHidden();
    await expect(page.locator("#coin-count")).toHaveText("58");
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#progress-path .path-row")).toHaveCount(2);
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(5);
    await expect(page.locator("#badges li")).toHaveCount(2);
    await expect(page.locator("#my-progress-level-list")).toContainText("Poziom 3/3");
    await page.locator("#progress-path .done").nth(3).tap();
    await expect(page.locator(".stamp-detail")).toContainText("Poziom 3!");
    await page.screenshot({path:testInfo.outputPath("ipad-progress.png"), fullPage:true});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const learning = JSON.parse(preferences.get("ortolama-learning-v1:"));
    expect(Object.values(learning.items).reduce((n, item) => n + item.attempts, 0)).toBe(60);
    expect(h.errors).toEqual([]);
    expect(h.external).toEqual([]);
  } finally { await h.context.close(); }
});
