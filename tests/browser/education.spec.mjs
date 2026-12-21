import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { preview } from "../../scripts/preview.mjs";
import { lessons, targets } from "../../src/public/quiz/education/catalog.js";
import { storageKey } from "../../src/public/quiz/education/progress.js";

let server, dir, url;
test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "ortolama-education-"));
  execFileSync(process.execPath, ["build.mjs"], { env: {
    ...process.env, OUTPUT: dir, ORTOLAMA_TARGET: "test", ORTOLAMA_EDUCATION: "1",
  } });
  const csp = readFileSync(join(dir, ".htaccess"), "utf8").match(/Content-Security-Policy "([^"]+)"/)[1];
  server = preview(dir + sep);
  server.prependListener("request", (_, res) => res.setHeader("Content-Security-Policy", csp));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  url = "http://127.0.0.1:" + server.address().port;
});
test.afterAll(() => {
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const click = (p, selector) => p.locator(selector).evaluate(el => el.click());
const next = p => click(p, "#feedback-next");
const answer = async (p, wrong = false) => {
  const { active: r } = await read(p);
  const slot = r.slots[r.attempts.length];
  if (slot.board) {

    const index = slot.board.findIndex(id => (id === slot.targetId) !== wrong);
    await p.locator(".word-tiles .answer").nth(index).evaluate(b => { b.click(); b.click(); });
    if (r.mechanic === "proof") {
      const q = targets.get(slot.targetId).question;
      await p.locator('#lesson-task .choices [data-answer="' + q.answer + '"]').evaluate(b => b.click());
    }
    return;
  }
  const target = targets.get(slot.targetId);
  const q = target.question;
  if (r.mechanic === "writing") {
    const field = p.locator(".write-word input");
    await field.fill(wrong ? "próba" : q.word);
    await field.press("Enter");
    return;
  }
  const choice = wrong ? q.options.find(v => v !== q.answer) : q.answer;
  const root = r.storyId ? "#lesson-task" : "#answer-grid";
  await p.locator(root + ' [data-answer="' + choice + '"]').evaluate(b => { b.click(); b.click(); });
};

test("Od pierwszej lekcji po wyjątki i miks, bez wycieku odpowiedzi i pomiarów", async ({ page }) => {
  test.setTimeout(150000);
  const problems = [];
  page.on("pageerror", e => problems.push(e.message));
  page.on("request", r => {
    if (r.method() !== "GET" || (/^https?:/.test(r.url()) && new URL(r.url()).origin !== url) ||
        /pomiar|\/family\/|\/api\/|\/admin\//.test(r.url())) problems.push(r.url());
  });
  await page.goto(url);
  await expect(page.locator("#lesson-picker")).toHaveCount(0);
  await page.locator("[name=nickname]").fill("Róża");
  await page.locator("[name=nickname]").press("Enter");
  await expect(page.locator(".hero .say")).toHaveText("Miło Cię poznać, Róża!");
  await page.locator('[data-action="grade:2"]').click();
  await page.locator('[data-action="begin"]').click();
  expect(await page.evaluate(() => JSON.stringify(localStorage).includes("Róża"))).toBe(false);
  await expect(page.locator(".grade-question")).toBeHidden();
  expect((await read(page)).grade).toBe(2);
  await page.locator("#sound-effects").press("Space");
  for (const [i, l] of lessons.entries()) {
    if (i) await click(page, "#start-auto");
    if (l.intro) {
      await expect(page.locator("#lesson-intro")).toBeVisible();
      await expect(page.locator("#quiz-screen")).toBeHidden();
      await expect(page.locator("#lesson-intro mark").first()).toBeVisible();
      if (i === 1) {
        const letters = page.locator("#lesson-title .gold");
        await expect(letters).toHaveText(["ó", "o"]);
        const sizes = await letters.evaluateAll(nodes => nodes.map(n => getComputedStyle(n).fontSize));
        expect(sizes[0]).toBe(sizes[1]);
        await expect(page.locator("#lesson-intro .talker .lama")).toBeVisible();
        const media = page.locator("#lesson-intro .lesson-examples button");
        await expect(media).toHaveCount(2);
        await media.first().press("Enter");
        await expect(page.locator("#word-audio")).toHaveAttribute("src", /audio/);
        const original = (await read(page)).active;
        await page.reload();
        expect((await read(page)).active).toEqual(original);
      }
      await page.locator("#lesson-intro .key").press("Enter");
    }
    const size = (await read(page)).active.slots.length;
    await expect(page.locator("#quiz-progress")).toHaveAttribute("max", String(size));
    for (let j = 0; j < size; j++) {
      const r = (await read(page)).active;
      const s = r.slots[j], q = targets.get(s.targetId).question;
      expect(r.lessonId).toBe(l.id);
      expect(r.attempts.length).toBe(j);
      if (r.storyId && j === 1) {
        await page.locator("#defer-story").press("Enter");
        await expect(page.locator("#resume-story")).toBeVisible();
        await page.reload();
        await click(page, "#resume-story");
        expect((await read(page)).active).toEqual(r);
      }
      const visible = await page.locator("#quiz-screen").innerText();
      if (l.mechanic === "gap") expect(visible.toLowerCase().split(/[^\p{L}]/u)).not.toContain(q.word);
      if (l.mechanic === "gap" && q.textOnly) {
        await expect(page.locator("#question-context")).toBeVisible();
        await expect(page.locator("#speak-button")).toBeHidden();
        expect(await page.locator("#question-illustration img").count()).toBe(0);
      }
      if (s.role === "guided") await expect(page.locator("#question-context")).toBeVisible();
      if (s.role === "transfer") expect((await read(page)).items[s.targetId]).toBeUndefined();
      if (l.mechanic === "match" && !j) {
        await expect(page.locator(".partners button").first()).toBeEnabled();
        await page.locator("#match-source").press("Space");
        await page.reload();
        await expect(page.locator(".partners button").first()).toBeEnabled();
        expect((await read(page)).active.attempts).toEqual([]);
      }
      await answer(page, !i && j === 0);
      if (l.mechanic === "proof") {
        await expect(page.locator("#lesson-task .label")).toHaveText(q.word);
        await expect(page.locator("#lesson-task .word-tiles")).toHaveCount(0);
        await expect(page.locator("#feedback-text")).toBeVisible();
      }
      if (!i && j === 0) {
        await expect(page.locator("#feedback-text")).toContainText("zapamiętać");
        const saved = (await read(page)).active;
        await page.reload();
        expect((await read(page)).active).toEqual(saved);
      } else await next(page);
    }
    await expect(page.locator("#result-screen")).toBeVisible();
    expect((await read(page)).rounds[i].score).toBe(i ? size : size - 1);
    await click(page, "#result-home");
    if (!i) await expect(page.locator("#lesson-review")).toBeVisible();
  }
  await click(page, "#my-progress-button");
  await expect(page.locator("#badges")).toContainText("Dziesięć rund");
  await expect(page.locator("#lesson-history")).toContainText("Nosówki");
  await expect(page.locator("#lesson-history")).toContainText("2 z 2 lekcji");
  expect(new Set((await read(page)).rounds.map(r => r.lessonId)).size).toBe(lessons.length);
  await expect(page.locator("#edit-player-button")).toBeHidden();
  await page.locator("#lesson-history .mini").click();
  await expect(page.locator(".chapter-title")).toHaveText("Nosówki");
  await expect(page.locator(".trail .token.done")).toHaveCount(2);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("ortografia-runda-v1:")))).toEqual([]);
  expect(problems).toEqual([]);
});

test("Lista lekcji na telefonie · powrót z wprowadzenia, rundy i wyniku", async ({ page }) => {
  const list = url + "/lekcje";
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(list);
  const links = page.locator("li a");
  await expect(links).toHaveCount(lessons.length);
  expect(await links.evaluateAll(rows => rows.every(a => a.offsetHeight >= 44))).toBe(true);
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  await page.locator("#lekcja-25").click();
  await expect(page.locator("#quiz-screen")).toBeVisible();
  await page.locator("#quiz-back").click();
  await expect(page).toHaveURL(list);
  await expect(page.locator("#lekcja-25")).toBeInViewport();

  await page.locator("#lekcja-16").click();
  await expect(page.locator("#lesson-title")).toHaveText(lessons[15].title);
  await page.locator("#lesson-intro .soft-button").click();
  await expect(page).toHaveURL(list);
  await page.locator("#lekcja-17").click();
  for (let n = 0; n < 10; n++) {
    await page.locator("#answer-grid button").first().evaluate(b => b.click());
    await next(page);
  }
  await expect(page.locator("#result-home")).toHaveText("Do listy lekcji");
  await page.locator("#result-home").click();
  await expect(page).toHaveURL(list);
  await expect(page.locator("#lekcja-17")).toBeInViewport();
  expect(await read(page)).toBeNull();
  await page.locator(".game").click();
  await expect(page.locator("[name=nickname]")).toBeVisible();
});

test("Linki wersji testowej działają bez widoku wyboru lekcji i zachowują postępy", async ({ page }) => {
  const root = url + "/";
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(root + "?lekcja=16");
  await expect(page.locator("#lesson-title")).toHaveText(lessons[15].title);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(root);
  await expect(page.locator("#lesson-picker, #lesson-list")).toHaveCount(0);
  await expect(page.locator("#start-auto")).toBeVisible();
  expect(await read(page)).toBeNull();
  await page.locator("#sound-effects").press("Space");
  await click(page, "#start-auto");
  await answer(page);
  await next(page);
  const original = await read(page);
  for (const [i, lesson] of lessons.entries()) {
    await page.goto(root + "?lekcja=" + (i + 1));
    await expect(page.locator("#lesson-picker, #lesson-list")).toHaveCount(0);
    if (lesson.intro) {
      await expect(page.locator("#lesson-title")).toHaveText(lesson.id === "o-swap" ? "ó wymienia się na o" : lesson.title);
      await page.locator("#lesson-intro .key").press("Enter");
    }
    await expect(page.locator("#quiz-progress")).toHaveAttribute("max", ["reading", "writing"].includes(lesson.mechanic) ? /^[4-8]$/ : "10");
    await expect(page.locator("#quiz-progress")).toHaveJSProperty("value", 0);
    if (lesson.mechanic !== "gap") {
      await expect(page.locator("#lesson-task")).toBeVisible();
      continue;
    }
    const before = await page.locator("#word-before").textContent();
    const after = await page.locator("#word-after").textContent();
    expect(lesson.pool.some(id => {
      const q = targets.get(id).question;
      return q.before === before && q.after === after;
    })).toBe(true);
  }
  await page.goto(root + "?lekcja=17");
  for (let n = 0; n < 10; n++) {
    await page.locator("#answer-grid button").first().evaluate(b => b.click());
    await next(page);
  }
  await expect(page.locator("#result-title")).toContainText("17");
  await expect(page.locator("#result-save-status")).toContainText("bez zapisu");
  await click(page, "#result-home");
  await expect(page).toHaveURL(root);
  await expect(page.locator("#start-auto")).toHaveText("Wznów");
  await expect(page.locator("#coin-count")).toHaveText("1");
  await click(page, "#start-auto");
  expect(await read(page)).toEqual(original);
});

test("Zapis zwykłego miksu i lekcji na tym samym urządzeniu, powrót po odświeżeniu", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  await page.locator("#sound-effects").press("Space");
  await click(page, '[data-action="skip-name"]');
  await click(page, '[data-action="skip-grade"]');
  await click(page, "#quiz-back");
  await click(page, "#choose-topic");
  await click(page, '[data-topic="miks"]');
  await expect(page.locator("#quiz-progress")).toHaveAttribute("max", "10");
  await page.locator("#answer-grid button").first().evaluate(b => b.click());
  await next(page);
  await click(page, "#quiz-back");
  await click(page, "#topics-back");
  const legacy = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
    .filter(([k]) => /ortografia-runda-v1:|ortolama-active-round-v1/.test(k))));
  const before = await legacy();
  expect(Object.keys(before)).toHaveLength(2);
  await click(page, "#start-auto");
  await click(page, "#kropka-tip");
  await page.reload();
  await answer(page, true);
  await next(page);
  const active = (await read(page)).active;
  expect(active.attempts[0].hintUsed).toBe(true);
  await click(page, "#quiz-back");
  await page.reload();
  await expect(page.locator("#start-auto")).toHaveText("Wznów");
  await click(page, "#start-auto");
  expect((await read(page)).active.slots).toEqual(active.slots);
  for (let i = 1; i < 10; i++) { await answer(page); await next(page); }
  await click(page, "#result-home");
  await click(page, "#lesson-review");
  await expect(page.locator("#quiz-progress")).toHaveAttribute("max", "5");
  for (let i = 0; i < 5; i++) { await answer(page); await next(page); }
  await click(page, "#result-home");
  await expect(page.locator("#home-path .path-heading")).toContainText("2");
  expect(await legacy()).toEqual(before);
  await click(page, "#resume-round");
  await expect(page.locator("#quiz-progress")).toHaveAttribute("max", "10");
  for (let i = 1; i < 10; i++) {
    await page.locator("#answer-grid button").first().evaluate(b => b.click());
    await next(page);
  }
  await expect(page.locator("#result-screen")).toBeVisible();
  const values = Object.values(await legacy());
  expect(values).toHaveLength(1);
  expect(JSON.parse(values[0]).total).toBe(10);
  expect((await read(page)).rounds).toHaveLength(2);
});

test("WebKit · nagrania, wyciszenie i wolne pobieranie", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true,
    isMobile: true, serviceWorkers: "block", reducedMotion: "reduce" });
  try {
    await page.route("**/quiz/audio/**", async route => {
      await new Promise(resolve => setTimeout(resolve, 400));
      await route.continue().catch(() => {});
    });
    await page.goto(url);
    await page.locator('[data-action="skip-name"]').tap();
    await page.locator('[data-action="skip-grade"]').tap();
    await expect(page.locator("#answer-grid button").first()).toBeEnabled();
    const time = selector => page.locator(selector).evaluate(el => el.currentTime);
    await expect.poll(() => time("#word-audio")).toBeGreaterThan(0);
    await page.locator("#sound-effects").press("Space");
    const src = await page.locator("#word-audio").getAttribute("src");
    await answer(page); await next(page);
    await expect(page.locator("#word-audio")).toHaveAttribute("src", src);
    await expect.poll(() => page.locator("#word-audio").evaluate(el => el.paused)).toBe(true);
    await page.locator("#sound-effects").press("Space");
    for (let i = 1; i < 10; i++) { await answer(page); await next(page); }
    await expect.poll(() => time("#summary-audio")).toBeGreaterThan(0);
    await page.locator("#result-home").tap();
    expect(await page.locator("#summary-audio").evaluate(el => el.paused)).toBe(true);
  } finally { await page.close(); }
});

test.describe("Telefon", () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  test("Historia offline na telefonie, nagrania i wznowienie wpisywania", async ({ page, context }) => {
    test.setTimeout(90000);
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 35000 });
    await context.setOffline(true);
    await page.evaluate(async () => {
      const { createCourse } = await import("/quiz/education/progress.js");
      const { targets } = await import("/quiz/education/catalog.js");
      const c = createCourse(localStorage, () => crypto.randomUUID());
      while (c.current().id !== "story") {
        const r = c.begin();
        c.resume();
        for (const s of r.slots) {
          if (r.mechanic === "match") c.selectSource(s.id);
          c.answer(s.id, s.board ? s.targetId : targets.get(s.targetId).question.answer);
        }
        c.finish(r.id);
      }
      c.begin();
    });
    await page.reload();
    await expect(page.locator(".story-text mark")).toBeVisible();
    const player = page.locator("#word-audio");
    const storyId = (await read(page)).active.storyId;
    await page.getByRole("button", { name: "Posłuchaj całości" }).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${storyId}/full\\.mp3$`));
    await expect.poll(() => player.evaluate(audio => audio.readyState)).toBeGreaterThanOrEqual(2);
    const sentenceNumber = await page.locator(".story-text > span").evaluateAll(lines => lines.findIndex(line => line.querySelector("mark")) + 1);
    await page.getByRole("button", { name: "Powtórz zdanie" }).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${storyId}/sentence-${sentenceNumber}\\.mp3$`));
    await page.locator(".story-text span").nth(1).press("Space");
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${storyId}/sentence-2\\.mp3$`));
    await expect.poll(() => player.evaluate(audio => audio.readyState)).toBeGreaterThanOrEqual(2);
    await answer(page, true);
    await next(page);
    await page.reload();
    expect((await read(page)).active.attempts.length).toBe(1);
    await page.evaluate(async () => {
      const { createCourse } = await import("/quiz/education/progress.js");
      const { targets } = await import("/quiz/education/catalog.js");
      const c = createCourse(localStorage, () => crypto.randomUUID());
      c.defer();
      while (c.current().id !== "write") {
        const r = c.begin();
        c.resume();
        for (const s of r.slots) c.answer(s.id, targets.get(s.targetId).question.answer);
        c.finish(r.id);
      }
      c.begin();
    });
    await page.reload();
    await page.locator(".word-cue").tap();
    await expect.poll(() => page.locator("#word-audio").evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    await page.locator(".write-word input").fill("Pró");
    await page.reload();
    await expect(page.locator(".write-word input")).toHaveValue("Pró");
    await answer(page);
    expect((await read(page)).active.attempts[0].correct).toBe(true);
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  });
});

test("Powitanie, mapa i poprawka błędu na małym i dużym ekranie", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  const input = page.locator("[name=nickname]");
  await input.fill("Róża");
  await input.press("Enter");
  await page.locator('[data-action="back"]').click();
  await expect(input).toHaveValue("Róża");
  await input.fill("Łucja");
  await page.locator('[data-action="name"]').click();
  await expect(page.locator(".hero .say")).toHaveText("Miło Cię poznać, Łucja!");
  await page.locator('[data-action="grade:2"]').click();
  await page.locator('[data-action="skip-grade"]').click();
  expect((await read(page)).grade).toBeNull();
  await page.locator("#quiz-back").click();
  await page.locator("#home-path .mini").click();
  await expect(page.locator(".node")).toHaveCount(5);
  await page.locator('[data-action="chapters"]').first().click();
  await expect(page.locator(".item")).toHaveCount(6);
  await page.locator('[data-action="chapter:5"]').click();
  await expect(page.locator(".node")).toHaveCount(2);
  await page.locator(".head [data-action=home]").click();
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.locator(".fordesk")).toHaveCSS("display","grid");
  await expect(page.locator("#start-auto")).toBeInViewport();
  await page.screenshot({path:testInfo.outputPath("map-home.png")});
  await page.goto(url + "?lekcja=5");
  await expect(page.locator(".word-tiles .answer")).toHaveCount(4);
  await page.setViewportSize({width:320,height:568});
  await page.locator(".word-tiles .answer").first().click();
  await expect(page.locator("#quiz-progress")).toHaveJSProperty("value",0);
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});
