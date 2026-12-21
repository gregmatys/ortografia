import { test, expect } from "@playwright/test";
import { preview } from "../../scripts/preview.mjs";
import { nativeHarness, namePlayer, activeRoundKey } from "./harness.mjs";

const active = "ortolama-active-round-v1";
const prefix = "ortografia-runda-v1:";

async function selectProfile(page, name) {
  await page.locator("#local-profile").tap();
  await page.locator("#profile-list").getByRole("button", { name, exact: true }).tap();
  await expect(page.locator("#local-profile-name")).toHaveText(name);
}

test("iOS offline · tworzenie gracza, zapamiętanie wyboru i osobne przerwane rundy", async ({ browser }) => {
  const h = await nativeHarness(browser, { viewport: { width: 393, height: 852 } });
  const { page, preferences } = h;
  const trigger = page.locator("#local-profile");
  const input = page.locator("#new-profile-name");
  try {
    await expect(page.locator("#start-screen select")).toHaveCount(0);
    await expect(page.locator("#profile-intro")).toContainText("Jak masz na imię?");
    await expect(page.locator("#my-progress-button")).toBeHidden();
    await expect(page.locator("#cancel-profile")).toBeHidden();
    await expect(page.locator("#profile-list button")).toHaveCount(0);
    await expect(input).toBeVisible();
    await expect(page.locator("#new-profile .typing-trigger")).toHaveCount(0);
    await input.press("Escape");
    await expect(page.locator("#start-screen")).toBeHidden();
    await input.fill("   ");
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await namePlayer(page, "Olek");
    await expect(trigger).toHaveAccessibleName("Olek Zmień gracza");
    await page.reload();
    await expect(page.locator("#profile-intro")).toBeHidden();
    await trigger.tap();
    await expect(page.locator("#profile-list [aria-current]")).toHaveText("Olek");
    await expect(page.locator("#previous-games")).toBeHidden();
    await page.locator("#add-profile").tap();
    await expect(input).toBeFocused();
    await input.fill("Pola");
    await page.locator("#cancel-profile").tap();
    await expect(page.locator("#profile-list button")).toHaveCount(1);
    await page.locator("#add-profile").tap();
    await expect(input).toHaveValue("");
    for (const invalid of ["   ", "  oLeK ", "Ala<"]) {
      await input.fill(invalid);
      await page.locator("#new-profile button[type=submit]").tap();
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("#new-profile-error")).toBeVisible();
    }
    await input.fill("  Pola  ");
    await input.press("Enter");
    await expect(trigger).toHaveAccessibleName("Pola Zmień gracza");
    const id = preferences.get("ortolama-profile-v1");
    expect(id).toBeTruthy();
    await page.reload();
    await expect(page.locator("#local-profile-name")).toHaveText("Pola");
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#my-progress-name")).toHaveText("Pola");
    await page.locator("#my-progress-back").tap();
    await page.locator("#start-auto").tap();
    await page.locator("#kropka-tip").tap();
    await page.locator("#quiz-back").tap();
    await expect(page.locator("#resume-round")).toBeVisible();
    const checkpoint = JSON.parse(preferences.get(active + ":" + id));
    expect(checkpoint.round.profile).toBe(id);
    expect(checkpoint.round.name).toBe("");
    await selectProfile(page, "Olek");
    await expect(page.locator("#resume-round")).toBeHidden();
    await selectProfile(page, "Pola");
    await page.locator("#resume-round").tap();
    await expect(page.locator("#quiz-screen")).toBeVisible();
    expect(h.errors).toEqual([]);
    expect(h.external).toEqual([]);
    expect(h.missing).toEqual([]);
  } finally { await h.context.close(); }
});

test("iOS offline · dawne wyniki można nazwać osobno bez przywracania pustych profili", async ({ browser }) => {
  const preferences = new Map([["ortolama-profile-v1", "moon"]]);
  for (const [profile, score] of [["moon", 10], ["frog", 7]]) {
    preferences.set(prefix + profile, JSON.stringify({
      topicId: "miks", profile, score, total: 12, level: 1, mode: "game", review: false,
      anonymous: true, playerName: "", finishedAt: Date.now(),
    }));
  }
  const h = await nativeHarness(browser, { preferences });
  const { page } = h;
  try {
    await expect(page.locator("#previous-game")).toContainText("Księżyc");
    await namePlayer(page, "Olek");
    await expect(page.locator("#home-path")).toContainText("Runda 2");
    await page.locator("#local-profile").tap();
    await expect(page.locator("#profile-list button")).toHaveText(["Olek"]);
    await page.locator("#previous-games summary").tap();
    await expect(page.locator("#previous-games button")).toHaveText(["Żabka"]);
    await page.locator("#previous-games button").tap();
    await namePlayer(page, "Pola");
    await page.reload();
    await expect(page.locator("#local-profile-name")).toHaveText("Pola");
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(1);
    await expect(page.locator("#my-progress-rounds li")).toContainText("7/12");
    await page.locator("#my-progress-back").tap();
    await page.locator("#local-profile").tap();
    await expect(page.locator("#previous-games")).toBeHidden();
    await expect(page.locator("#profile-list button")).toHaveCount(2);
  } finally { await h.context.close(); }
});

async function finish(page, questions, mistakes = []) {
  for (const [i, q] of questions.entries()) {
    const choice = mistakes.includes(i) ? q.options.find(a => a !== q.answer) : q.answer;
    await page.locator(`#answer-grid [data-answer="${choice}"]`).evaluate(button => button.click());
    await page.locator("#feedback-next").evaluate(button => button.click());
  }
  await expect(page.locator("#result-screen")).toBeVisible();
  const next = page.locator("#result-home");
  await expect(next).toBeEnabled();
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    await expect(next).toHaveCSS("animation-name", "none", { pseudo: "after" });
    return;
  }
  await expect(next).toHaveCSS("animation-name", "ol-guide", { pseudo: "after" });
  await expect(next).toHaveCSS("animation-iteration-count", "infinite", { pseudo: "after" });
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
    await expect(page.locator("#previous-game")).toContainText("Słońce");
    await namePlayer(page, "Zosia");
    await expect(page.locator("#topic-list")).toBeHidden();
    await expect(page.locator("#home-path")).toContainText("Runda 3");
    await expect(page.locator("#start-screen")).not.toContainText("Moje postępy");
    await page.locator("#home-path").tap();
    await expect(page.locator("#my-progress-screen")).toBeHidden();
    await expect(page.locator("#local-profile")).toHaveCSS("background-image", /player\.svg/, { pseudo: "before" });
    await expect(page.locator("#coin-count")).toHaveText("22");
    await page.locator("#start-auto").tap();
    await expect(page.locator("#quiz-level")).toHaveCount(0);
    await expect(page.locator("#quiz-topic")).toBeHidden();
    await expect(page.locator("#quiz-back")).toHaveAccessibleName("Zamknij rundę i wróć do ekranu głównego");
    const checkpoint = () => JSON.parse(preferences.get(active) || "null")?.round;
    await expect.poll(checkpoint).toBeTruthy();
    const round = checkpoint();
    expect(round.level).toBe(2);
    await page.locator("#kropka-tip").tap();
    await expect.poll(() => checkpoint().hintUsed).toBe(true);
    await page.reload();
    await expect(page.locator("#quiz-screen")).toBeVisible();
    await expect(page.locator("#ios-resume")).toHaveCount(0);
    await page.locator(`#answer-grid [data-answer="${round.questions[0].answer}"]`).tap();
    const saved = () => JSON.parse(preferences.get(prefix + round.id) || "null");
    await expect.poll(() => saved()?.practice[0]?.hint).toBe(true);
    await page.reload();
    await expect(page.locator("#quiz-screen")).toBeVisible();
    await expect(page.locator("#quiz-progress")).toHaveAttribute("value", "1");
    await finish(page, round.questions.slice(1), [1]);
    await expect(page.locator("#result-save-status")).toContainText("Wynik zapisany");
    await expect(page.locator("#result-save-status")).toHaveClass(/sr-only/);
    await expect(page.locator("#final-score")).toHaveText("90%");
    await expect(page.locator("#result-label")).toContainText("9 z 10");
    await expect(page.locator("#result-hint")).toBeVisible();
    await expect(page.locator("#result-hint")).not.toBeEmpty();
    await expect(page.locator("#result-words")).toHaveText(round.questions[2].word);
    await expect(page.locator("#result-streak")).toHaveText("7");
    expect(saved().practice).toHaveLength(10);
    expect(saved().score).toBe(9);
    await page.waitForTimeout(1100);
    await page.screenshot({path:testInfo.outputPath("iphone-se-result.png"),fullPage:true});
    await expect(page.locator("#result-screen .result-actions > *")).toHaveText(["Dalej"]);
    await expect(page.locator("#result-title")).toHaveText("Runda 3");
    await page.locator("#result-home").tap();
    await expect(page.locator("#home-path [aria-current=step] .path-number")).toHaveText("4");
    await expect(page.locator("#home-path .path-runner")).toHaveCount(1);
    await expect(page.locator("#home-path .path-spark")).toHaveCount(0);
    await page.locator("#choose-topic").tap();
    await page.locator("#retry-mistakes-button").tap();
    await finish(page, [round.questions[2]]);
    await expect(page.locator("#final-score")).toHaveText("100%");
    await expect(page.locator("#result-hint")).toBeHidden();
    await expect(page.locator("#result-corrections")).toBeHidden();
    await expect(page.locator("#round-coin-count")).toHaveText("+1");
    await page.locator("#result-home").tap();
    await expect(page.locator("#home-path")).toContainText("Runda 4");
    await expect(page.locator("#home-path [aria-current=step] .path-number")).toHaveText("4");
    await expect(page.locator("#home-path .path-runner")).toHaveCount(0);
    await page.locator("#local-profile").tap();
    await page.locator("#add-profile").tap();
    await namePlayer(page, "Janek");
    await expect(page.locator("#home-path")).toContainText("Runda 1");
    await page.locator("#start-auto").tap();
    await expect(page.locator("#quiz-screen")).not.toContainText(/Poziom|Gra z Kropką/);
    await expect.poll(() => JSON.parse(preferences.get(activeRoundKey(preferences)) || "null")?.round.level).toBe(1);
    await page.locator("#quiz-back").tap();
    await selectProfile(page, "Zosia");
    await page.reload();
    await page.getByRole("button", { name: "Moje postępy", exact: true }).tap();
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(4);
    await expect(page.locator("#my-progress-rounds")).toBeHidden();
    await page.getByText("Zobacz szczegóły").tap();
    await expect(page.locator("#my-progress-rounds")).toBeVisible();
    await page.getByText("Ukryj szczegóły").tap();
    await expect(page.locator("#my-progress-rounds")).toBeHidden();
    await expect(page.locator("#badges li")).toHaveCount(1);
    await expect(page.locator("#coin-count")).toHaveText("32");
    expect(h.errors).toEqual([]);
    expect(h.external).toEqual([]);
    expect(h.missing).toEqual([]);
  } finally { await h.context.close(); }
});

test("WWW · zapis pakietu, ponowne otwarcie offline, Graj dalej i edycja pseudonimu", async ({ browser }, testInfo) => {
  const server = preview();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("#player-form")).toBeHidden();
    await expect(page.locator("#start-screen")).not.toContainText("Moje postępy");
    await expect(page.locator("#home-path")).not.toHaveRole("button");
    await page.locator("#sound-effects").press("Space");
    await expect(page.locator("#sound-effects")).not.toBeChecked();
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 35000 });
    await page.screenshot({path:testInfo.outputPath("www-start.png"), fullPage:true});
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#start-auto")).toHaveCSS("animation-name", "ol-guide", { pseudo: "after" });
    await page.getByRole("button", { name: "Zaczynajmy" }).tap();
    await expect(page.locator("#answer-grid button").first()).toHaveCSS("animation-name", "none", { pseudo: "after" });
    const current = () => page.evaluate(k => JSON.parse(localStorage[k]).round, active);
    const round = await current();
    expect(round.step).toBe("start");
    expect(round.questions).toHaveLength(10);
    await page.locator("#speak-button").tap();
    await expect.poll(() => page.locator("#word-audio").evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    await expect.poll(() => page.locator("#question-illustration img").evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
    await page.locator("#kropka-tip").tap();
    await page.locator("#quiz-back").tap();
    await expect(page.locator("#resume-round")).toBeVisible();
    await expect(page.locator("#resume-round")).toHaveCSS("animation-name", "ol-guide", { pseudo: "after" });
    await expect(page.locator("#start-auto")).toHaveCSS("animation-name", "none", { pseudo: "after" });
    await page.reload();
    await page.locator("#resume-round").tap();
    expect((await current()).id).toBe(round.id);
    await finish(page, round.questions);
    await expect(page.locator("#final-score")).toHaveText("100%");
    await expect(page.locator("#result-screen .path-paper")).toHaveCount(0);
    await page.waitForTimeout(1050);
    await page.screenshot({path:testInfo.outputPath("www-result.png"),fullPage:true});
    await expect(page.locator("#result-screen .result-actions > *")).toHaveText(["Dalej"]);
    await page.locator("#result-home").tap();
    await expect(page.locator("#home-path [aria-current=step] .path-number")).toHaveText("2");
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#progress-device-status")).toBeHidden();
    const pairButton = page.getByRole("button", { name: "Mam kod od rodzica" });
    await pairButton.tap();
    const pairDialog = page.getByRole("dialog", { name: "Połącz urządzenie dziecka" });
    await expect(pairDialog.locator("#device-status")).toHaveText("Połącz się z internetem i spróbuj ponownie.");
    await pairDialog.getByRole("button", { name: "Zamknij" }).tap();
    await page.locator("#edit-player-button").tap();
    await page.locator("#player-name").fill("Ala");
    await expect(page.locator("#player-form .typing-trigger")).toHaveCount(0);
    await page.locator("#save-player-button").tap();
    await page.locator("#my-progress-back").tap();
    await page.getByRole("button", {name: "Graj dalej"}).tap();
    const next = await page.evaluate(k => JSON.parse(localStorage[k]).round, active + ":ala");
    expect(next.id).not.toBe(round.id);
    expect(next.step).toBe("review");
    await finish(page, next.questions);
    await expect(page.locator("#result-title")).toHaveText("Runda 2");
    await page.locator("#result-home").tap();
    await expect(page.locator("#home-path .done").last()).toHaveAttribute("aria-label", /awans na poziom 2/);
    await page.getByRole("button", { name: "Moje postępy", exact: true }).tap();
    await expect(page.locator("#my-progress-name")).toHaveText("Ala");
    await page.locator("#edit-player-button").tap();
    await page.locator("#player-name").fill("Ola");
    await page.locator("#save-player-button").tap();
    await expect(page.locator("#my-progress-name")).toHaveText("Ola");
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(2);
    await expect(page.locator("#badges li")).toHaveCount(2);
    await page.locator("#my-progress-results summary").press("Enter");
    await expect(page.locator("#my-progress-topics")).toBeVisible();
    await page.locator("#my-progress-back").tap();
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#my-progress-topics")).toBeHidden();
    await page.locator("#my-progress-back").tap();
    await page.reload();
    await expect(page.locator("#coin-count")).toHaveText("20");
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
    await namePlayer(page);
    const active = activeRoundKey(preferences);
    await page.locator("#choose-topic").tap();
    await page.screenshot({path:testInfo.outputPath("ipad-topics.png"),fullPage:true});
    await page.locator("#topics-back").tap();
    for (let n = 1; n <= 5; n++) {
      if (n === 5) await page.screenshot({path:testInfo.outputPath("ipad-challenge.png"),fullPage:true});
      await page.locator("#start-auto").tap();
      await expect.poll(() => preferences.has(active)).toBe(true);
      const round = JSON.parse(preferences.get(active)).round;
      expect(round.level).toBe(Math.ceil(n / 2));
      if (n === 5) {
        expect(round.step).toBe("challenge");
        await expect(page.locator("#quiz-topic")).toContainText("3 z rzędu");
      }
      await finish(page, round.questions, n === 1 ? [1,3] : []);
      await expect(page.locator("#result-save-status")).toContainText("Wynik zapisany");
      if (n === 1) {
        await expect(page.locator("#final-score")).toHaveText("80%");
        await expect(page.locator("#result-streak")).toHaveText("6");
        await expect(page.locator("#result-words")).toContainText(round.questions[1].word);
        await expect(page.locator("#result-words")).toContainText(round.questions[3].word);
        await expect(page.locator(".reward-coin")).toHaveCount(0);
        await page.screenshot({path:testInfo.outputPath("ipad-result.png"),fullPage:true});
      }
      await expect(page.locator("#result-screen .result-actions > *")).toHaveText(["Dalej"]);
      await expect(page.locator("#result-title")).toHaveText(n === 5 ? "Runda 5 · Trzy z rzędu!" : "Runda " + n);
      if (n === 5) await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.locator("#result-home").tap();
      await expect(page.locator("#home-path [aria-current=step] .path-number")).toHaveText(String(n+1));
      await expect(page.locator("#home-path .path-runner")).toHaveCount(n === 5 ? 1 : 0);
      if (n === 5) {
        // Pozostałość po zamknięciu między zapisem wyniku a usunięciem checkpointu.
        preferences.set(active, JSON.stringify({ schemaVersion: 1, topicId: "miks",
          round: { ...round, currentIndex: 9, answered: true } }));
      }
    }
    await page.reload();
    await page.locator("#ios-boot").waitFor({state:"hidden"});
    await expect(page.locator("#ios-resume")).toBeHidden();
    await expect(page.locator("#resume-round")).toBeHidden();
    await expect(page.locator("#coin-count")).toHaveText("48");
    await page.locator("#my-progress-button").tap();
    await expect(page.locator("#progress-path .path-row")).toHaveCount(2);
    await expect(page.locator("#my-progress-rounds li")).toHaveCount(5);
    await expect(page.locator("#badges li")).toHaveCount(2);
    await expect(page.locator("#badges")).toBeVisible();
    await expect(page.locator(".my-progress-results")).toBeHidden();
    await expect(page.locator("#my-progress-level-list")).toContainText("Poziom 3/3");
    await page.locator("#progress-path .done").nth(3).tap();
    await expect(page.locator(".stamp-detail")).toContainText("Poziom 3!");
    for (const colorScheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme });
      const ink = await page.locator("#progress-path").evaluate(el => getComputedStyle(el).color);
      const colors = await page.locator("#progress-path .done .path-number")
        .evaluateAll(numbers => numbers.map(el => getComputedStyle(el).color));
      expect(colors).toEqual(Array(5).fill(ink));
    }
    await page.screenshot({path:testInfo.outputPath("ipad-progress.png"), fullPage:true});
    await page.getByText("Zobacz szczegóły").tap();
    for (const id of ["my-progress-level-list", "my-progress-topics", "my-progress-rounds"]) {
      await expect(page.locator("#" + id)).toBeVisible();
    }
    await expect(page.locator(".stamp-detail")).toContainText("Poziom 3!");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const learning = JSON.parse(preferences.get("ortolama-learning-v1:" + preferences.get("ortolama-profile-v1")));
    expect(Object.values(learning.items).reduce((n, item) => n + item.attempts, 0)).toBe(50);
    expect(h.errors).toEqual([]);
    expect(h.external).toEqual([]);
  } finally { await h.context.close(); }
});
