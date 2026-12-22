import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { preview } from "../../scripts/preview.mjs";
import { lessons, targets } from "../../src/public/quiz/education/catalog.js";
import { createCourse, storageKey } from "../../src/public/quiz/education/progress.js";
import { stories } from "../../src/public/quiz/education/stories.js";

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
const resultCues = page => page.locator(".result-actions button").evaluateAll(buttons =>
  buttons.map(button => getComputedStyle(button, "::after").animationName));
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
    await field.fill(wrong ? q.before + q.options.find(v => v !== q.answer) + q.after : q.word);
    await field.press("Enter");
    return;
  }
  const choice = wrong ? q.options.find(v => v !== q.answer) : q.answer;
  const root = r.storyId ? "#lesson-task" : "#answer-grid";
  await p.locator(root + ' [data-answer="' + choice + '"]').evaluate(b => { b.click(); b.click(); });
};

test("Tablet · plansza zachowuje szerokość po zmianie ekranu i obrocie", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const horizontal = {width:1024,height:768};
  const vertical = {width:768,height:1024};
  await page.setViewportSize(horizontal);
  await page.goto(url);

  async function board(target) {
    const node = page.locator(target);
    await expect(node).toBeVisible();
    const box = await node.boundingBox();
    expect(box.width, target).toBeCloseTo(page.viewportSize().width - 32, 0);
    expect(await node.evaluate(el => el.scrollWidth - el.clientWidth), target).toBeLessThanOrEqual(1);
  }
  async function ground() {
    await board("#start-screen");
    await expect(page.locator(".panorama .petal")).toHaveCount(0);
    expect(await page.locator(".hero").evaluate(el => getComputedStyle(el, "::after").filter)).toBe("none");
    const onGrass = await page.locator(".hero").evaluate(el => {
      const field = document.querySelector(".skybox .grass").getBoundingClientRect();
      const shadow = getComputedStyle(el, "::after");
      const top = el.getBoundingClientRect().bottom - parseFloat(shadow.bottom) - parseFloat(shadow.height);
      return top > field.top && top < field.bottom;
    });
    expect(onGrass).toBe(true);
  }
  async function checkMenu(id) {
    for (const size of [horizontal, vertical]) {
      await page.setViewportSize(size);
      await board(id);
      await expect(page.locator(id + " > .foot")).toBeInViewport({ratio:1});
    }
  }
  async function checkTape(sheet) {
    const ratio = await sheet.evaluate(el => parseFloat(getComputedStyle(el, "::before").width) / el.offsetWidth);
    expect(ratio).toBeGreaterThan(.16);
    expect(ratio).toBeLessThan(.23);
  }
  await ground();
  await page.locator('[data-action="skip-name"]').click();
  await ground();
  await page.locator('[data-action="skip-grade"]').click();
  await board("#quiz-screen");
  await page.locator("#quiz-back").click();
  await ground();
  await page.setViewportSize(vertical);
  await ground();
  await page.locator("#home-path .mini").click();
  await checkMenu("#start-screen");
  await expect(page.locator(".routepad")).toBeInViewport();
  await page.locator('[data-action="chapters"]').first().click();
  await checkMenu("#start-screen");
  await page.locator('[data-action="chapter:3"]').click();
  await page.locator('[data-action="node:17"]').click();
  const backToChapter = page.locator('[data-action="map"].primary');
  for (const size of [vertical, horizontal]) {
    await page.setViewportSize(size);
    await board("#start-screen");
    await expect(backToChapter).toBeInViewport({ratio:1});
    expect(await backToChapter.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await backToChapter.click();
  await page.locator("#choose-topic").click();
  await checkMenu("#topics-screen");
  for (const group of ["nasal","soft"]) {
    await page.locator('#topics-screen [data-action="topic:' + group + '"]').click();
    for (const size of [horizontal, vertical, {width:375,height:812}]) {
      await page.setViewportSize(size);
      if (size.width > 620) await board("#topics-screen");
      const tiles = page.locator("#topics-screen .topic-choice:visible");
      await expect(tiles).toHaveCount(group === "nasal" ? 2 : 5);
      const layout = await tiles.evaluateAll(nodes => nodes.map(tile => {
        const box = tile.getBoundingClientRect();
        const art = tile.querySelector(".topic-art").getBoundingClientRect();
        const options = tile.querySelector(".topic-options").getBoundingClientRect();
        return { width:art.width, inside:art.top >= box.top - 1 && art.bottom <= options.top + 1 && options.bottom <= box.bottom };
      }));
      for (const tile of layout) {
        expect(tile.width).toBeGreaterThanOrEqual(size.width === 1024 && group === "nasal" ? 100 : 55);
        expect(tile.inside).toBe(true);
      }
    }
    await page.setViewportSize(horizontal);
    if (group === "nasal") await page.locator('#topics-screen [data-action="groups"]').click();
  }
  await page.locator('#topics-screen [data-action="progress"]').click();
  await checkMenu("#my-progress-screen");
  await page.setViewportSize(horizontal);
  await board("#my-progress-screen");

  for (const [lesson,left,right] of [
    [1,".leaf","#answer-grid"],[2,".rulebox",".lesson-examples"],[3,"#match-source",".partners"],
    [5,".word-tiles",".lead"],[14,".booklet",".choices"],[18,".story-cover",".write-word"],
  ]) {
    await page.goto(url + "/?lekcja=" + lesson);
    await board(lesson === 2 ? "#lesson-intro" : "#quiz-screen");
    const a = page.locator(left), b = page.locator(right);
    await expect(a).toBeInViewport();
    await expect(b).toBeInViewport();
    const rect = await a.boundingBox();
    expect(rect.x + rect.width, left).toBeLessThanOrEqual((await b.boundingBox()).x + 1);
    if (lesson === 1) await checkTape(a);
    await page.setViewportSize(vertical);
    await board(lesson === 2 ? "#lesson-intro" : "#quiz-screen");
    await expect(a).toBeInViewport({ratio:1});
    await expect(b).toBeInViewport({ratio:1});
    if (lesson === 1) await checkTape(a);
    await page.setViewportSize(horizontal);
  }
  const field = page.locator(".write-word input");
  await field.fill("pró");
  await page.setViewportSize(vertical);
  await board("#quiz-screen");
  await expect(field).toHaveValue("pró");
  await expect(field).toBeInViewport({ratio:1});
  await expect(page.locator("#lesson-task .primary")).toBeInViewport({ratio:1});
  await page.setViewportSize({width:390,height:844});
  await expect(field).toHaveValue("pró");
  await expect(page.locator(".story-front")).toHaveCSS("display","contents");
});

async function checkRisingStars(stars) {
  const { delays, frames } = await stars.evaluateAll(nodes => {
    const star = nodes[0];
    const rise = star.getAnimations().find(a => a.animationName === "ol-star-rise");
    const { delay, duration } = rise.effect.getTiming();
    rise.pause();
    const frames = [.09, .21, .34, .47, .5, .58, .84, .97].map(phase => {
      rise.currentTime = delay + duration * (1 + phase);
      const box = star.getBoundingClientRect();
      return { y: box.top + box.height / 2, opacity: Number(getComputedStyle(star).opacity) };
    });
    return { delays: nodes.map(n => getComputedStyle(n).animationDelay), frames };
  });
  expect(new Set(delays).size).toBe(delays.length);
  const [start, dim, bright, gone, reset, next, high, end] = frames;
  expect(start.y).toBeGreaterThan(dim.y);
  expect(dim.y).toBeGreaterThan(bright.y);
  expect(dim.opacity).toBeLessThan(start.opacity);
  expect(bright.opacity).toBeGreaterThan(dim.opacity);
  for (const frame of [gone, reset, end]) expect(frame.opacity).toBeCloseTo(0);
  expect(next.opacity).toBeGreaterThan(.8);
  expect(next.y).toBeGreaterThan(high.y);
}

test("Chmury płyną po niebie i zachowują położenie po wpisaniu imienia", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:"no-preference"});
  const drift = clouds => clouds.evaluateAll(nodes => nodes.map(node => {
    const animations = node.getAnimations();
    animations.find(a => a.animationName === "ol-cloud")?.finish();
    const motion = animations.find(a => a.animationName === "breeze");
    motion.pause();
    const x = time => {
      motion.currentTime = time;
      return node.getBoundingClientRect().x;
    };
    const start = x(2000), end = x(12000);
    return { end, distance: end - start };
  }));
  await page.goto(url);
  const clouds = page.locator(".panorama .cloud");
  await expect(clouds).toHaveCount(2);
  const [big, small] = await drift(clouds);
  expect(big.distance).toBeGreaterThan(small.distance);
  expect(small.distance).toBeGreaterThan(0);
  await page.locator('[name="nickname"]').fill("Maja");
  await click(page, '[data-action="name"]');
  for (const [i, cloud] of [big, small].entries()) {
    const box = await clouds.nth(i).boundingBox();
    expect(Math.abs(box.x - cloud.end)).toBeLessThan(3);
  }
  await page.goto(url + "/?lekcja=18");
  const story = page.locator(".story-sky .cloud");
  await expect(story).toBeVisible();
  const [cover] = await drift(story);
  expect(cover.distance).toBeGreaterThan(0);
  expect(cover.distance).toBeLessThan(small.distance);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(story).toHaveCSS("animation-name", "none");
});

test("Gwiazdki w tle wznoszą się, mrugają i znikają przed kolejnym przelotem", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url);
  const stars = page.locator(".panorama .spark");
  await expect(stars).toHaveCount(6);
  for (const size of [{width:320,height:568}, {width:768,height:1024}, {width:1024,height:768}]) {
    await page.setViewportSize(size);
    await checkRisingStars(stars);
    await expect(stars.first()).toBeInViewport({ ratio: 1 });
  }
});

test("Koniec lekcji · kafelki wchodzą kolejno, a gwiazdki i liczniki respektują ograniczenie ruchu", async ({ page }) => {
  await page.setViewportSize({width:1024,height:768});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto(url);
  await click(page, '[data-action="skip-name"]');
  await click(page, '[data-action="skip-grade"]');
  for (let i = 0; i < 10; i++) { await answer(page); await next(page); }
  const cards = page.locator(".round-stat:not([hidden])");
  await expect(cards).toHaveCount(3);
  const delays = await cards.evaluateAll(list => list.map(card => {
    const style = getComputedStyle(card);
    return [style.animationName, Math.round(1000 * parseFloat(style.animationDelay))];
  }));
  expect(delays).toEqual([["ol-stat",320],["ol-stat",460],["ol-stat",600]]);
  await expect(page.locator("#result-home")).toBeEnabled();
  const cue = () => page.locator("#result-home").evaluate(el => {
    const style = getComputedStyle(el,"::after");
    return [style.animationName,style.animationIterationCount,parseFloat(style.animationDelay)];
  });
  expect(await cue()).toEqual(["ol-guide","infinite",1.1]);
  await expect(page.locator("#result-label")).toContainText("Poprawne odpowiedzi 10 z 10");
  await expect(page.locator("#kropka-result")).toHaveCSS("animation-name", "kropka-breathe", { pseudo: "after" });
  await expect(page.locator("#kropka-result")).toHaveCSS("animation-name", "none", { pseudo: "before" });
  await expect(page.locator("#kropka-result .kropka-tail")).toBeHidden();
  await expect(cards.locator("strong")).toHaveText(["10 / 10","10","+10"]);
  const stars = page.locator(".result-stars path");
  await expect(page.locator(".result-stars")).toBeVisible();
  await expect(stars).toHaveCount(4);
  for (const star of await stars.all()) await expect(star).toHaveCSS("animation-iteration-count", "infinite");
  await checkRisingStars(stars);
  await page.setViewportSize({width:768,height:1024});
  await expect(page.locator("#result-home")).toBeInViewport({ratio:1});
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const card of await cards.all()) await expect(card).toHaveCSS("animation-name", "none");
  await expect(page.locator("#result-title")).toHaveCSS("animation-name", "none");
  await expect(page.locator("#kropka-result .kropka-motion")).toBeHidden();
  await expect(page.locator("#kropka-result .kropka-ears")).toBeHidden();
  await expect(page.locator("#kropka-result .kropka-head")).toHaveCSS("animation-name", "none");
  await expect(page.locator("#kropka-result")).toHaveCSS("content", "none", { pseudo: "after" });
  expect((await cue())[0]).toBe("none");
  await expect(page.locator("#round-coins .coin-icon")).toHaveCSS("animation-name", "none");
  await expect(stars.first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".result-stars")).toHaveCSS("animation-name", "none");
  await click(page, "#result-home");
  const hero = page.locator(".hero .run");
  const spark = page.locator(".panorama .spark").first();
  await expect(hero).toHaveCSS("animation-name","none");
  await expect(spark).toHaveCSS("animation-name","none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect(spark).toHaveCSS("animation-iteration-count","infinite");
  await expect(hero).toHaveCSS("animation-name",/ol-hop/);
  const timing = await hero.evaluate(el => {
    const pair = style => [style.animationDuration, style.animationDelay];
    return [pair(getComputedStyle(el)), pair(getComputedStyle(el.parentElement, "::after"))];
  });
  expect(timing[1]).toEqual(timing[0]);
});

test("Koniec lekcji · na krótkim ekranie widać poprawkę i obie akcje", async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(url);
  await click(page, '[data-action="skip-name"]');
  await click(page, '[data-action="skip-grade"]');
  for (let i = 0; i < 10; i++) { await answer(page, i === 0); await next(page); }
  await expect(page.locator("#final-score")).toHaveText("9 / 10");
  await expect(page.locator("#result-screen .recap")).toBeInViewport({ratio:1});
  await expect(page.locator("#result-home")).toBeInViewport({ratio:1});
  await expect(page.locator(".result-actions .tinybtn")).toBeInViewport({ratio:1});
  await page.emulateMedia({reducedMotion:"no-preference"});
  expect(await resultCues(page)).toEqual(["ol-guide","none"]);
});

test("Koniec lekcji · gdy Kropka zaleca powtórkę, błyska wyłącznie powtórka", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto(url);
  await click(page, '[data-action="skip-name"]');
  await click(page, '[data-action="skip-grade"]');
  for (let i = 0; i < 10; i++) { await answer(page, i < 6); await next(page); }
  await expect(page.locator("#final-score")).toHaveText("4 / 10");
  await expect(page.locator(".result-actions .tinybtn")).toBeVisible();
  expect(await resultCues(page)).toEqual(["none","ol-guide"]);
});

test("Kropka macha ogonkiem z przerwami i respektuje ograniczenie ruchu", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url + "/?lekcja=2");
  const tail = page.locator("#lesson-intro .lama.think .kropka-tail");
  await expect(tail).toBeVisible();
  await expect(tail).toHaveCSS("background-image", /kropka-ogonek\.svg/, { pseudo: "before" });
  await expect(tail).toHaveCSS("animation-iteration-count", "infinite", { pseudo: "before" });
  const angles = await tail.evaluate(el => {
    const wag = el.getAnimations({ subtree: true }).find(a => a.animationName === "kropka-wag");
    wag.pause();
    return [0, .248, .27, .5, .64, .68, 1].map(time => {
      wag.currentTime = time * wag.effect.getTiming().duration;
      const m = new DOMMatrix(getComputedStyle(el, "::before").transform);
      return Math.atan2(m.b, m.a) * 180 / Math.PI;
    });
  });
  for (const i of [0, 3, 6]) expect(angles[i]).toBeCloseTo(0);
  expect(angles[1]).toBeGreaterThan(angles[4]);
  expect(angles[2]).toBeLessThan(0);
  expect(angles[4]).toBeGreaterThan(angles[5]);
  expect(angles[5]).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(tail).toBeVisible();
  await expect(tail).toHaveCSS("animation-name", "none");
  await expect(tail).toHaveCSS("animation-name", "none", { pseudo: "before" });
});

test("Kropka na zmianę obciąża przednie i tylne łapki", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url + "/?lekcja=2");
  const lama = page.locator("#lesson-intro .lama.think");
  const [rest, front, pause, back, end] = await lama.evaluate(body => {
    const motions = body.getAnimations({ subtree: true });
    for (const a of motions) a.pause();
    const matrix = style => new DOMMatrix(style.transform === "none" ? undefined : style.transform);
    return [0, .31, .5, .755, 1].map(time => {
      for (const a of motions) a.currentTime = time * a.effect.getTiming().duration;
      const legs = getComputedStyle(body, "::before");
      const [x, y] = legs.transformOrigin.split(" ").map(parseFloat);
      const size = parseFloat(legs.height);
      // Przesunięcie spodu kopytka jako część wysokości ilustracji.
      const lift = (u, v) => {
        const point = new DOMPoint(u * size - x, v * size - y);
        return (point.y - point.matrixTransform(matrix(legs)).y) / size;
      };
      return {
        front: lift(.555, .947), back: lift(.355, .932),
        chest: matrix(getComputedStyle(body, "::after")).e,
        head: matrix(getComputedStyle(body.querySelector(".kropka-head"))).e,
      };
    });
  });
  expect(front.chest).toBeGreaterThan(0);
  expect(front.head).toBeGreaterThan(0);
  expect(Math.abs(front.front)).toBeLessThan(.001);
  expect(front.back).toBeGreaterThan(.005);
  expect(back.chest).toBeLessThan(0);
  expect(back.head).toBeLessThan(0);
  expect(Math.abs(back.back)).toBeLessThan(.001);
  expect(back.front).toBeGreaterThan(.005);
  expect(pause).toEqual(rest);
  expect(end).toEqual(rest);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(lama).toHaveCSS("animation-name", "none", { pseudo: "before" });
  await expect(lama).toHaveCSS("transform", "none", { pseudo: "before" });
});

test("Kropka oddycha bez przesuwania łapek", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url + "/?lekcja=2");
  const lama = page.locator("#lesson-intro .lama.think");
  await expect(lama).toHaveCSS("animation-iteration-count", "infinite, infinite", { pseudo: "after" });
  await expect(lama).toHaveCSS("mask-image", /gradient/, { pseudo: "before" });
  await expect(lama).toHaveCSS("mask-image", /gradient/, { pseudo: "after" });
  const [rest, inhale, exhale] = await lama.evaluate(body => {
    const breath = body.getAnimations({ subtree: true }).find(a =>
      a.animationName === "kropka-breathe" && a.effect.target === body);
    breath.pause();
    return [0, .4, .95].map(time => {
      breath.currentTime = time * breath.effect.getTiming().duration;
      const feet = getComputedStyle(body, "::before");
      return {
        chest: parseFloat(getComputedStyle(body, "::after").scale),
        feet: [feet.scale, feet.translate, feet.transform, feet.maskImage],
      };
    });
  });
  expect(rest.chest).toBe(1);
  expect(inhale.chest).toBeGreaterThan(1);
  expect(inhale.chest).toBeLessThan(1.03);
  expect(inhale.feet).toEqual(rest.feet);
  expect(exhale).toEqual(rest);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(lama).toHaveCSS("content", "none", { pseudo: "after" });
  await expect(lama).toHaveCSS("mask-image", "none", { pseudo: "before" });
});

test("Kropka przechyla głowę niezależnie od oddechu", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url + "/?lekcja=2");
  const lama = page.locator("#lesson-intro .lama.think");
  const angles = await lama.evaluate(body => {
    const head = body.querySelector(".kropka-head");
    const tilt = head.getAnimations().find(a => a.animationName === "kropka-tilt");
    tilt.pause();
    const before = getComputedStyle(body, "::before").transform;
    return [0, .2, .4, .65, .95].map(time => {
      tilt.currentTime = time * tilt.effect.getTiming().duration;
      if (getComputedStyle(body, "::before").transform !== before) throw Error("Przesunął się tułów");
      return new DOMMatrix(getComputedStyle(head).transform).b;
    });
  });
  expect(angles[1]).toBeGreaterThan(0);
  expect(angles[3]).toBeLessThan(0);
  for (const i of [0, 2, 4]) expect(angles[i]).toBeCloseTo(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(lama.locator(".kropka-head")).toHaveCSS("transform", "none");
});

test("Start · animacja nie przesuwa przycisku Wznów i respektuje ograniczenie ruchu", async ({ page }) => {
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto(url);
  await expect(page.locator(".hero .stand")).toHaveCSS("animation-name","ol-hello");
  await expect(page.locator(".hero .stand")).toHaveCSS("background-image",/kropka-stand\.webp/, {pseudo: "before"});
  await expect(page.locator(".hero .stand .kropka-tail")).toHaveCSS("animation-name", "kropka-wag", { pseudo: "before" });
  const head = page.locator(".hero .stand .kropka-head");
  await expect(head).toHaveCSS("animation-name", "kropka-tilt, kropka-rise, kropka-shift");
  await expect(head).toHaveCSS("animation-iteration-count", "infinite, infinite, infinite");
  const ears = head.locator(".kropka-ears");
  await expect(ears).toHaveCSS("animation-name", "ear-flick", {pseudo: "before"});
  await expect(ears).toHaveCSS("animation-name", "ear-answer", {pseudo: "after"});
  await expect(ears).toHaveCSS("animation-iteration-count", "infinite", {pseudo: "after"});
  const face = head.locator(".kropka-motion");
  await expect(face).toHaveCSS("animation-name", "kropka-blink", { pseudo: "before" });
  await expect(face).toHaveCSS("animation-name", "kropka-smile", { pseudo: "after" });
  await expect(face).toHaveCSS("background-image", /kropka-mimika\.svg/, { pseudo: "before" });
  const shimmer = locator => locator.evaluate(el => getComputedStyle(el, "::after").animationName);
  expect(await shimmer(page.locator('[data-action="name"] .primary'))).toBe("ol-guide");
  await click(page, '[data-action="skip-name"]');
  expect(await shimmer(page.locator('[data-action="begin"] .primary'))).toBe("ol-guide");
  await click(page, '[data-action="skip-grade"]');
  expect(await shimmer(page.locator("#answer-grid button").first())).toBe("none");
  await click(page, "#quiz-back");
  const start = page.getByRole("button", {name:"Wznów", exact:true});
  const light = start.locator(".start-light");
  await expect(start).toBeInViewport({ratio:1});
  await expect(page.locator("#start-screen [data-enter]")).toHaveCount(0);
  await expect(page.locator(".hero .run")).toHaveCSS("animation-name",/ol-leap/);
  await expect(page.locator(".hero .run")).toHaveCSS("animation-name", "none", { pseudo: "before" });
  await expect(page.locator(".hero .run .kropka-tail")).toBeHidden();
  await expect(page.locator(".hero .say")).toHaveCSS("animation-name","ol-greeting");
  await expect(start.locator(".primary")).toHaveCSS("animation-name","ol-cta");
  await expect(page.locator(".panorama .cloud").first()).toHaveCSS("animation-name",/ol-cloud/);
  const mountains = page.locator(".panorama :is(.peak,.mount)");
  expect(await mountains.count()).toBeGreaterThan(0);
  expect(await mountains.evaluateAll(nodes => nodes.every(el => getComputedStyle(el).animationName === "none"))).toBe(true);
  await expect(light).toHaveCSS("pointer-events","none");
  await expect(light.locator("svg > path")).toHaveCSS("animation-iteration-count","infinite");
  expect(await light.locator("i").evaluate(el => getComputedStyle(el, "::before").animationName)).toBe("ol-glint");
  for (const size of [{width:320,height:640},{width:1024,height:768},{width:768,height:1024}]) {
    await page.setViewportSize(size);
    const rect = await light.locator("svg").boundingBox();
    const board = await page.locator("#start-screen").boundingBox();
    expect(rect.x + rect.width).toBeLessThanOrEqual(board.x + board.width);
  }
  const position = await start.boundingBox();
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(light).toBeHidden();
  await expect(page.locator(".hero .run .kropka-ears")).toBeHidden();
  await expect(start.locator(".primary")).toHaveCSS("animation-name","none");
  await expect(page.locator(".panorama .cloud").first()).toHaveCSS("animation-name","none");
  await expect(start.locator(".icon")).toHaveCSS("animation-name","none");
  await expect(page.locator("#home-path")).toHaveCSS("animation-name","none");
  expect(await start.boundingBox()).toEqual(position);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await start.click();
  await expect(page.locator("#quiz-screen")).toBeVisible();
});

test("Pomyłka · kamień pęka w miejscu wyboru, kartka zostaje na miejscu", async ({ page }) => {
  await page.setViewportSize({width:1018,height:707});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto(url);
  await click(page, '[data-action="skip-name"]');
  await click(page, '[data-action="skip-grade"]');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished));
  });
  const card = page.locator("#spelling-question");
  const pieces = page.locator("#answer-effects .stone-shard, #answer-effects .dust-puff");
  const { active } = await read(page);
  const q = targets.get(active.slots[0].targetId).question;
  const wrong = page.locator('#answer-grid [data-answer="' + q.options.find(v => v !== q.answer) + '"]');
  const before = await card.boundingBox();
  const impact = await wrong.evaluate(button => {
    const rect = button.getBoundingClientRect();
    button.click();
    const stone = document.querySelector(".stone-shard");
    const css = getComputedStyle(stone);
    return {
      error:Math.max(Math.abs(rect.x - parseFloat(css.left)), Math.abs(rect.y - parseFloat(css.top)),
        Math.abs(rect.width - parseFloat(css.width))),
      dust:document.querySelectorAll(".dust-puff").length,
      animation:css.animationName,
    };
  });
  expect(impact.error).toBeLessThan(1);
  expect(impact.dust).toBeGreaterThan(0);
  expect(impact.animation).toBe("ol-crumble");
  await expect(card.locator("mark")).toHaveText(q.answer);
  expect(await page.locator("#feedback-next").evaluate(el => getComputedStyle(el,"::after").animationName)).toBe("ol-guide");
  await expect(pieces).toHaveCount(0);
  expect((await card.boundingBox()).y).toBeCloseTo(before.y,0);
  await next(page);
  await answer(page,true);
  await next(page);
  await expect(pieces).toHaveCount(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const size of [{width:768,height:1024},{width:375,height:812}]) {
    await page.setViewportSize(size);
    const first = await card.boundingBox();
    await answer(page,true);
    await expect(pieces).toHaveCount(0);
    await expect(page.locator("#feedback-next")).toBeInViewport();
    expect((await card.boundingBox()).y).toBeCloseTo(first.y,0);
    await next(page);
  }
});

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
        if (r.mechanic === "writing") await page.getByRole("button", { name: "Opcje dyktanda" }).press("Enter");
        await page.locator("#defer-story").press("Enter");
        await expect(page.locator(".story-dialog")).toBeHidden();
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
  await links.last().scrollIntoViewIfNeeded();
  await expect(links.last()).toBeInViewport({ ratio: 1 });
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

test("Dolna nawigacja spisu lekcji pozostaje dostępna przy przewijaniu", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  const bar = page.locator("nav.foot");
  for (const [label, target, part] of [
    ["Tematy", "#topics-screen", .5],
    ["Postępy", "#my-progress-screen", 1],
    ["Nauka", "#start-screen", 0],
  ]) {
    await page.goto(url + "/lekcje");
    await page.evaluate(fraction => {
      window.scrollTo(0, fraction * (document.documentElement.scrollHeight - innerHeight));
    }, part);
    await expect(bar).toBeInViewport({ratio:1});
    expect(await bar.evaluate(el => Math.abs(el.getBoundingClientRect().bottom - innerHeight))).toBeLessThan(1);
    if (part === 1) {
      const row = await page.locator("#lekcja-25").boundingBox();
      expect(row.y + row.height).toBeLessThanOrEqual((await bar.boundingBox()).y);
    }
    await bar.getByRole("link", {name:label}).click();
    await expect(page.locator(target)).toBeVisible();
  }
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
    await expect(page.locator("#replay-summary")).toBeHidden();
    await expect(page.locator("#result-screen .audio-switch")).toBeVisible();
    await page.locator("#result-home").tap();
    expect(await page.locator("#summary-audio").evaluate(el => el.paused)).toBe(true);
  } finally { await page.close(); }
});

test.describe("Telefon", () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  test("Plansza wypełnia szerokość telefonu także z widoczną belką Safari", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 695 });
    await page.goto(url);
    await expect(page.locator("[name=nickname]")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    async function fullWidth(selector) {
      const board = page.locator(selector);
      await expect(board).toBeVisible();
      const bounds = await board.boundingBox();
      expect(bounds.x, selector).toBeCloseTo(0, 0);
      expect(bounds.width, selector).toBeCloseTo(page.viewportSize().width, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
    }

    for (const height of [695, 793, 659]) {
      await page.setViewportSize({ width: 393, height });
      await fullWidth("#start-screen");
      await expect(page.locator("[data-action=skip-name]")).toBeInViewport({ ratio: 1 });
    }
    await page.locator("[data-action=skip-name]").tap();
    await fullWidth("#start-screen");
    await expect(page.locator("[data-action=skip-grade]")).toBeInViewport({ ratio: 1 });
    await page.locator("[data-action=skip-grade]").tap();
    await fullWidth("#quiz-screen");
    await expect(page.locator("#quiz-screen")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#answer-grid")).toBeInViewport({ ratio: 1 });
    await page.locator("#quiz-back").tap();
    for (const height of [659, 793]) {
      await page.setViewportSize({ width: 393, height });
      await fullWidth("#start-screen");
      await expect(page.locator("#start-auto")).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#start-screen .foot:visible")).toBeInViewport({ ratio: 1 });
    }
    await page.locator("#choose-topic").tap();
    await fullWidth("#topics-screen");
  });

  test("Propozycja powtórki mieści się razem z dolnym menu", async ({ page }) => {
    await page.goto(url);
    await page.locator("[data-action=skip-name]").tap();
    await page.locator("[data-action=skip-grade]").tap();
    for (let i = 0; i < 10; i++) { await answer(page, i < 6); await next(page); }
    await page.locator("#result-home").tap();
    await expect(page.locator("#start-auto")).toHaveText("Powtórz 5 słów");
    for (const [width, height] of [[393, 659], [393, 695], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator("#start-screen .seat .tinybtn:visible")).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#start-screen .foot:visible")).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
    }
  });

  test("Pomoc mieści się nad klawiaturą i reaguje na jej schowanie", async ({ page }) => {
    await page.goto(url + "/?lekcja=18");
    const field = page.locator(".write-word input");
    await field.fill("Łą");
    // WebKit w automatycznych testach nie wyświetla klawiatury systemowej.
    await page.evaluate(() => {
      Object.defineProperties(visualViewport, {
        height: { value: 318, configurable: true },
        offsetTop: { value: 105, configurable: true },
      });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    const action = await page.locator("#lesson-task .primary").boundingBox();
    expect(action.y + action.height).toBeLessThanOrEqual(423);
    await expect(field).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Opcje dyktanda" }).tap();
    await page.locator(".typing-trigger:visible").tap();
    const card = page.locator(".typing-card");
    await expect(card).toBeVisible();
    const bounds = await card.boundingBox();
    expect(bounds.y).toBeGreaterThanOrEqual(105);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(423);
    await page.evaluate(() => {
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator(".typing-done")).toBeInViewport({ ratio: 1 });
    await page.locator("[data-platform=windows]").tap();
    await expect(page.locator("#typing-help .typing-speech")).toContainText("prawy Alt");
    await page.locator(".typing-done").tap();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Łą");
    await expect(page.locator(".typing-speech")).toBeHidden();
  });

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
    const sentenceNumber = await page.locator(".story-text .fragment").evaluateAll(lines => lines.findIndex(line => line.querySelector("mark")) + 1);
    await page.getByRole("button", { name: "Powtórz zdanie" }).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${storyId}/sentence-${sentenceNumber}\\.mp3$`));
    await page.locator(".story-text .fragment").nth(1).press("Space");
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
    const round = (await read(page)).active;
    const story = stories.find(s => s.id === round.storyId);
    const index = story.sentences.findIndex(s => s.targetId === round.slots[0].targetId);
    const sentence = story.sentences[index];
    await expect(page.locator(".story-text")).toBeHidden();
    await expect(page.locator("#sentence-start")).toHaveText(sentence.before.trim());
    await expect(page.locator(".story-line")).toHaveCount(index);
    await expect(page.locator(".story-scroll")).not.toContainText(sentence.text);
    await page.getByRole("button", { name: "Posłuchaj zdania", exact: true }).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${story.id}/sentence-${index + 1}\\.mp3$`));
    await expect.poll(() => player.evaluate(audio => audio.readyState)).toBeGreaterThanOrEqual(2);
    await page.locator(".word-cue").tap();
    await expect.poll(() => page.locator("#word-audio").evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    const field = page.locator(".write-word input");
    await expect(page.locator(".typing-speech")).toBeHidden();
    await field.fill("Pró");
    await page.getByRole("button", { name: "Opcje dyktanda" }).tap();
    await expect(page.locator(".story-dialog")).toBeVisible();
    await expect(page.locator(".story-dialog")).not.toContainText(sentence.text);
    await page.getByRole("button", { name: "Posłuchaj całości" }).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${story.id}/full\\.mp3$`));
    await page.keyboard.press("1");
    await page.getByRole("button", { name: "Wróć do zdania" }).tap();
    await expect(page.locator(".story-dialog")).toBeHidden();
    await expect.poll(() => player.evaluate(audio => audio.paused)).toBe(true);
    await expect(field).toHaveValue("Pró");
    expect((await read(page)).active.attempts).toEqual([]);
    await field.evaluate(input => input.setSelectionRange(1, 2));
    const previous = await read(page);
    await page.getByRole("button", { name: "Opcje dyktanda" }).tap();
    await page.locator(".typing-trigger:visible").tap();
    await expect(page.locator("#typing-help")).toBeVisible();
    await expect(field).not.toBeFocused();
    await page.keyboard.press("1");
    await page.locator(".typing-done").tap();
    await expect(field).toBeFocused();
    expect(await field.evaluate(e => [e.value, e.selectionStart, e.selectionEnd])).toEqual(["Pró", 1, 2]);
    expect(await read(page)).toEqual(previous);
    await page.reload();
    await expect(page.locator(".typing-speech")).toBeHidden();
    await expect(page.locator(".write-word input")).toHaveValue("Pró");
    await field.fill("samochód");
    const draft = await read(page);
    await field.press("Enter");
    await expect(page.locator(".write-word h3")).toHaveText("To chyba inne słowo");
    await expect(field).toBeFocused();
    expect(await field.evaluate(e => [e.value, e.selectionStart, e.selectionEnd])).toEqual(["samochód", 0, 8]);
    await expect(page.locator("#feedback")).toBeHidden();
    await expect(page.locator("#quiz-progress")).toHaveJSProperty("value", 0);
    await expect(page.locator(".story-line")).toHaveCount(index);
    await expect(page.locator(".story-scroll")).not.toContainText(sentence.text);
    await expect.poll(() => player.evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    expect(await player.getAttribute("src")).not.toContain("/story-audio/");
    const check = page.locator("#lesson-task .primary");
    await expect(check).toBeDisabled();
    await field.press("Enter");
    const retry = await read(page);
    expect(retry.active.attempts).toEqual(draft.active.attempts);
    expect(retry.items).toEqual(draft.items);
    await answer(page);
    await expect(page.locator(".story-line").last()).toHaveText(sentence.text);
    await expect(page.locator(".writefield")).toBeHidden();
    await expect(page.locator(".story-scroll + .primary")).toBeHidden();
    const scored = await read(page);
    const attempt = scored.active.attempts[0];
    expect(attempt).toMatchObject({ correct: true, hintUsed: false });
    // Wylosowane słowo mogło już być poprawką po błędzie w czytaniu.
    // Porównujemy z odpowiedzią bez dodatkowej próby przy tej samej historii nauki.
    const control = createCourse({ getItem: () => JSON.stringify(draft), setItem() {} }, () => "control", () => attempt.at);
    const first = draft.active.slots[0];
    expect(attempt).toEqual(control.answer(first.id, targets.get(first.targetId).question.word));
    expect(scored.items).toEqual(control.data.items);
    await page.locator("#feedback-next").tap();
    await page.reload();
    await expect(page.locator(".story-line").nth(index)).toHaveText(sentence.text);
    await page.locator(".story-line").nth(index).tap();
    await expect(player).toHaveAttribute("src", new RegExp(`/story-audio/${story.id}/sentence-${index + 1}\\.mp3$`));
    await expect(field).toHaveValue("");
    await field.fill("rower");
    await check.evaluate(button => { button.click(); button.click(); });
    await expect(check).toBeDisabled();
    await expect(page.locator("#feedback")).toBeHidden();
    await page.reload();
    await expect(field).toHaveValue("rower");
    await expect(page.locator(".write-word h3")).toHaveText("To chyba inne słowo");
    await expect(check).toBeDisabled();
    await field.fill("balon");
    await expect(check).toBeEnabled();
    await check.tap();
    await expect(page.locator("#feedback.is-wrong")).toBeVisible();
    const attempts = (await read(page)).active.attempts;
    expect(attempts.map(a => a.correct)).toEqual([true, false]);
    expect(attempts[1].choice).toBeNull();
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

test("Polskie litery tylko w dyktandzie · wybór systemu i zamykanie bez utraty kursora", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto(url);
  await page.locator("[name=nickname]").fill("Róża");
  const button = page.locator(".typing-trigger");
  await expect(button).toHaveCount(0);
  await page.goto(url + "/?lekcja=18");
  const field = page.locator(".write-word input");
  await field.fill("róża");
  await field.evaluate(el => el.setSelectionRange(2, 2));
  const help = page.locator("#typing-help");
  for (const mode of ["touch", "windows", "mac"]) {
    await page.getByRole("button", { name: "Opcje dyktanda" }).click();
    await button.click();
    await help.locator('[data-platform="' + mode + '"]').click();
    const pairs = await help.locator("li").allTextContents();
    if (mode === "touch") {
      expect(pairs).toEqual(["a → ą", "c → ć", "e → ę", "l → ł", "n → ń", "o → ó", "s → ś", "z → ź, ż"]);
      await page.keyboard.press("Escape");
    } else {
      const key = mode === "windows" ? "AltGr" : "Option";
      expect(pairs).toEqual(["A → ą","C → ć","E → ę","L → ł","N → ń","O → ó","S → ś","X → ź","Z → ż"]
        .map(row => key + " + " + row));
      if (mode === "mac") await help.locator(".typing-close").click();
      else await page.mouse.click(10, 10);
    }
    await expect(help).toBeHidden();
    await expect(field).toBeFocused();
    expect(await field.evaluate(el => [el.value,el.selectionStart,el.selectionEnd])).toEqual(["róża",2,2]);
  }
  expect(await read(page)).toBeNull();
  for (const n of [1, 3, 5, 14]) {
    await page.goto(url + "/?lekcja=" + n);
    await expect(page.locator("#quiz-screen")).toBeVisible();
    await expect(button).toHaveCount(0);
  }
});

test("Dyktando mieści się na małym ekranie, pomoc Kropki otwiera się na życzenie", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(() => localStorage.setItem("ortografia-efekty-dzwiekowe", "off"));
  await page.goto(url + "/?lekcja=18");
  await expect(page.locator(".write-word input")).toBeInViewport({ratio:1});
  await expect(page.locator("#lesson-task .primary")).toBeInViewport({ratio:1});
  await expect(page.locator(".typing-speech")).toBeHidden();
  await expect(page.locator(".story-text")).toBeHidden();
  await expect(page.locator("#defer-story")).toHaveCount(0);
  await expect(page.locator(".book-footer")).toHaveCount(0);
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator(".typing-trigger")).toBeHidden();
  await page.getByRole("button", { name: "Opcje dyktanda" }).click();
  await page.locator(".typing-trigger").click();
  await expect(page.locator("#typing-help .typing-speech")).toBeVisible();
  await page.locator('[data-platform=touch]').click();
  expect(await page.locator(".typing-example").evaluate(el => el.getAnimations({subtree:true}).length)).toBe(0);
  await expect(page.locator(".typing-output")).toHaveText("ó");
  await expect(page.locator(".typing-output b")).toBeVisible();
  await page.locator(".typing-done").click();
  const field = page.locator(".write-word input");
  const player = page.locator("#word-audio");
  const source = await player.getAttribute("src");
  await field.fill("próba");
  await page.locator("#lesson-task .primary").click();
  await expect(page.locator(".write-word h3")).toHaveText("To chyba inne słowo");
  await expect(field).toHaveValue("próba");
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport({ ratio: 1 });
  expect(await player.getAttribute("src")).toBe(source);
  await expect(player).toHaveJSProperty("paused", true);
  await expect(page.locator("#feedback")).toBeHidden();
  const storyName = await page.locator(".story-name").textContent();
  const first = stories.find(s => storyName.toLowerCase().endsWith(s.id)).sentences[0];
  const q = targets.get(first.targetId).question;
  await field.fill(q.before + q.options.find(option => option !== q.answer) + q.after);
  await expect(page.locator(".write-word h3")).toHaveText("Wpisz brakujące słowo");
  await page.locator("#lesson-task .primary").click();
  await expect(page.locator("#feedback-title")).toHaveText(/W.słowie „.*” piszemy „.*”\./);
  await expect(page.locator(".story-line mark.fresh")).toBeVisible();
  await expect(page.locator(".story-scroll + .primary")).toBeHidden();
});

test("Dyktando dopisuje zdania do jednej przewijanej historii, bez zdradzania zakończenia", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(url + "/?lekcja=18");
  const field = page.locator(".write-word input");
  const nextButton = page.locator("#feedback-next");
  const check = page.locator("#lesson-task .primary");
  const lines = page.locator(".story-line");
  const scroll = page.locator(".story-scroll");
  await expect(field).toBeVisible();
  const name = await page.locator(".story-name").textContent();
  const story = stories.find(s => name.toLowerCase().endsWith(s.id));
  const top = (await check.boundingBox()).y;
  const slots = story.sentences.filter(s => s.targetId);
  for (const [j,line] of slots.entries()) {
    const i = story.sentences.indexOf(line);
    await expect(lines).toHaveText(story.sentences.slice(0,i).map(s => s.text));
    await expect(page.locator("#sentence-start")).toHaveText(line.before.trim());
    await expect(field).toHaveValue("");
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(check).toBeDisabled();
    expect((await check.boundingBox()).y).toBeCloseTo(top, 0);
    if (j === slots.length - 1) {
      await expect.poll(() => scroll.evaluate(s => s.scrollTop)).toBeGreaterThan(0);
      await page.setViewportSize({ width: 320, height: 480 });
      await expect(page.locator(".sentence-bubble")).toBeInViewport({ ratio: 1 });
      await scroll.evaluate(s => { s.scrollTop = 0; });
      await page.setViewportSize({ width: 320, height: 568 });
      await expect(lines.first()).toBeInViewport();
      await expect(check).toBeInViewport({ ratio: 1 });
    }
    await field.fill(targets.get(line.targetId).question.word);
    await field.press("Enter");
    await expect(lines.nth(i)).toHaveText(line.text);
    await expect(nextButton).toBeInViewport({ ratio:1 });
    await expect(nextButton).toBeFocused();
    if (j === slots.length - 1) await expect(lines).toHaveText(story.sentences.map(s => s.text));
    await nextButton.click();
  }
  await expect(page.locator("#result-screen")).toBeVisible();
  const score = page.locator(".round-stat").first();
  await expect(score).toHaveText("Poprawne 5 / 5");
  expect(await score.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator("#replay-summary")).toBeHidden();
  await expect(page.locator("html")).not.toHaveClass(/writing-story/);
  expect(await read(page)).toBeNull();
});

test("O grze zawiera dedykację i linki ze stopki, nie zmienia wpisanego imienia ani postępów", async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto(url);
  const field = page.locator("[name=nickname]");
  await field.fill("Ola");
  const about = page.getByRole("button", { name: "O grze OrtoLama" });
  const dialog = page.getByRole("dialog", { name: "O grze" });
  await expect(page.locator(".book-footer")).toHaveCount(0);
  await about.click();
  await expect(dialog.locator(".dedication")).toHaveText("Tę grę zrobiłem dla mojego syna Tymka.");
  await expect(dialog).toContainText("Grzegorz Matyszewski");
  await expect(dialog.getByRole("link", { name: "Prywatność" })).toHaveAttribute("href", "/prywatnosc.html");
  await expect(dialog.getByRole("link", { name: /ElevenLabs/ })).toHaveAttribute("href", "https://elevenlabs.io/");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(field).toHaveValue("Ola");
  await field.press("Enter");
  await page.locator('[data-action="skip-grade"]').click();
  await page.locator("#quiz-back").click();
  const original = await read(page);
  const bar = page.locator("#start-screen .head");
  await bar.locator(".wallet").evaluate(button => { button.lastChild.textContent = "1234"; });
  const header = await bar.boundingBox();
  const sound = await bar.locator(".audio-switch").boundingBox();
  expect(sound.x + sound.width).toBeLessThanOrEqual(header.x + header.width);
  await page.setViewportSize({width:1366,height:900});
  await about.locator(".icon").click();
  await dialog.getByRole("button", { name: "Zamknij" }).click();
  await expect(dialog).toBeHidden();
  expect(await read(page)).toEqual(original);
});
