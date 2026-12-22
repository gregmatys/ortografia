import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve, join, sep } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import assert from "node:assert/strict";
import { preview } from "../../scripts/preview.mjs";
import { seedRandom, validateCatalog } from "./plan.mjs";
import { writeReport } from "./report.mjs";
import { scenarios } from "./scenarios.mjs";
import { lessons, targets } from "../../src/public/quiz/education/catalog.js";
import { chapters } from "../../src/public/quiz/education/design.js";

const devices = [
  { id:"phone", label:"Telefon", width:390, height:844, touch:true },
  { id:"tablet", label:"Tablet", width:768, height:1024, touch:true },
  { id:"desktop", label:"Desktop", width:1440, height:900, touch:false },
];

const dist = mkdtempSync(join(tmpdir(), "ortolama-visual-"));
process.on("exit", () => rmSync(dist,{recursive:true,force:true}));
execFileSync(process.execPath, ["build.mjs"], {stdio:"inherit",
  env:{...process.env, OUTPUT:dist, ORTOLAMA_TARGET:"test", ORTOLAMA_EDUCATION:"1"}});

const timestamp = new Date().toISOString();
const out = resolve(process.env.VISUAL_OUT || "visual-report/" + timestamp.replaceAll(":","-"));
const file = name => join(out,name);
const read = name => readFileSync(join(dist,name), "utf8");
const revision = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim();
const release = read("ortolama-sw.js").match(/gameVersion = "(.+?)"/)[1];
const manifest = { revision, release, time:timestamp, devices, chapters:chapters.map(({name,first})=>({name,first})),
  lessons:lessons.map(l=>l.title), targets:targets.size, screens:[], errors:[] };
const errors = manifest.errors;

async function verify() {
  if (process.env.VISUAL_DEPLOYED !== "1") return;
  const site = "https://test.ortolama.pl/";
  for (const [path,expected] of [["deployment.json", JSON.stringify({source:revision})], ["ortolama-sw.js",read("ortolama-sw.js")],
    ["",read("index.html")], ["lekcje",read("lekcje.html")]]) {
    const response = await fetch(site + path + "?visual=" + revision, {signal:AbortSignal.timeout(20000), redirect:"error"});
    assert.equal(response.status, 200);
    assert.ok((await response.text()).trim() === expected.trim(), "Inne wdrożenie lub zasoby na serwerze · " + path);
  }
  manifest.deployed = site;
}

// Ten sam ekran historii ma w galerii dwa zestawy danych.
const scrollableViews = new Set(["welcome-list", "topics-expanded", "topics-history-rounds"]);

async function audit({selector, scrollAllowed}) {
  const anchor = document.querySelector(selector);
  if (!anchor || !anchor.checkVisibility({visibilityProperty:true}) || anchor.closest("[hidden]")) throw Error("Brak widoku " + selector);
  const pictures = [...document.images].filter(el=>el.getClientRects().length);
  await Promise.all(pictures.map(async img => {
    if (!img.complete || !img.naturalWidth) await img.decode();
    if (!img.naturalWidth) throw Error("Brak grafiki " + img.src);
  }));
  await document.fonts.ready;
  if (document.querySelector(".story-scroll")) await new Promise(resolve=>requestAnimationFrame(resolve));
  const root = document.documentElement;
  const notes = [];
  if (root.scrollWidth > root.clientWidth + 2) notes.push("Poziome przewijanie strony o " + (root.scrollWidth-root.clientWidth) + " px");
  if (!scrollAllowed && root.scrollHeight > innerHeight)
    notes.push("Pionowe przewijanie strony o " + (root.scrollHeight-innerHeight) + " px");
  if (anchor.closest(".chapters")) {
    for (const link of document.querySelectorAll(".chapters li a")) {
      if (link.offsetHeight < 44 || link.getBoundingClientRect().bottom + scrollY > root.scrollHeight)
        notes.push("Sprawdź widoczność i wysokość linku · " + link.id);
    }
  }
  if (anchor.id === "lesson-history") {
    const column = anchor.getBoundingClientRect();
    // Na tablecie kartka może zasłonić odznaki bez powiększenia całej strony.
    for (const item of anchor.querySelectorAll(".recap, .summaryrow, .mini, .exrow")) {
      const rect = item.getBoundingClientRect();
      if (rect.left < column.left - 1 || rect.right > column.right + 1 || item.scrollWidth > item.clientWidth + 2)
        notes.push("Treść poza kolumną postępów · " + item.className);
    }
  }
  const modal = document.querySelector("dialog[open]");
  const area = modal || document.querySelector("#app > section:not([hidden])") || document;
  for (const el of area.querySelectorAll("button, .chapters li a, .progress-list li, .word, .tasktitle, .chapter-title, .grade-question, .say, .lesson-examples, .sentence, .subhead")) {
    if (!el.checkVisibility() || el.clientWidth < 12) continue;
    const rect = el.getBoundingClientRect();
    const label = (el.getAttribute("aria-label") || el.innerText || el.id || el.className).trim().slice(0,44);
    if (rect.left < -2 || rect.right > root.clientWidth + 2) notes.push("Poza szerokością ekranu · " + label);
    if (el.scrollWidth > el.clientWidth+3 && ["hidden","clip"].includes(getComputedStyle(el).overflowX))
      notes.push("Możliwe przycięcie · " + label);
  }
  let pinnedBottom = 0;
  if (scrollAllowed) {
    const list = anchor.closest(".chapters");
    const nav = document.querySelector(list ? "body > .foot" : "#my-progress-screen > .foot");
    const last = list ? [...list.querySelectorAll("li a")].at(-1) : anchor.querySelector("li:last-child");
    if (!nav?.checkVisibility() || nav.children.length !== 3) notes.push("Brak dolnej nawigacji");
    else if (!last?.checkVisibility()) notes.push("Brak ostatniej pozycji na liście");
    else {
      const distance = root.scrollHeight - innerHeight;
      // Na końcu pełny zrzut zawiera pasek pod treścią, bez zasłaniania wierszy.
      for (const step of distance > 0 ? [0, .5, 1] : [1]) {
        window.scrollTo({top:distance * step, behavior:"instant"});
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const bar = nav.getBoundingClientRect();
        if (distance > 0 && Math.abs(bar.bottom - innerHeight) > 1)
          notes.push("Dolna nawigacja odrywa się od krawędzi okna");
        for (const button of nav.children) {
          const r = button.getBoundingClientRect();
          if (!button.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)))
            notes.push("Niedostępna nawigacja · " + button.textContent);
        }
        if (step === 1) {
          const rect = last.getBoundingClientRect();
          if (rect.top < -1 || rect.bottom > bar.top + 1) notes.push("Niedostępny koniec listy");
          if (distance > 0) pinnedBottom = Math.round(innerHeight - bar.top);
        }
      }
    }
  }
  return { notes:[...new Set(notes)], height:Math.max(root.scrollHeight,innerHeight), width:root.scrollWidth,
    ...(pinnedBottom ? {pinnedBottom} : {}) };
}

async function runDevice(browser, device, origin) {
  const {id,width,height,touch} = device;
  const rows = [], seen = new Set(), contexts = [];
  const log = line => console.log(id, rows.length, line);
  const issue = message => {
    const text = id + " · " + message;
    if (!errors.includes(text)) { errors.push(text); console.error(text); }
  };
  mkdirSync(file(id), {recursive:true});
  const save = () => writeFileSync(file(id + ".json"),JSON.stringify(rows));
  async function create() {
    const context = await browser.newContext({ viewport:{width,height}, screen:{width,height}, isMobile:touch, hasTouch:touch,
      deviceScaleFactor:1, locale:"pl-PL", timezoneId:"Europe/Warsaw", reducedMotion:"reduce", serviceWorkers:"block" });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", e => issue(e.message));
    page.on("response", res => { if (res.status() >= 400) issue(res.status() + " " + new URL(res.url()).pathname); });
    await page.addInitScript({content:"window.resetVisualSeed = seed => Math.random = (" + seedRandom.toString() + ")(seed); window.resetVisualSeed(21);"});
    await page.clock.setFixedTime(new Date("2026-12-21T12:00:00Z"));
    await page.goto(origin);
    return page;
  }
  let page, branch;
  async function capture(p, meta, selector) {
    assert.ok(!seen.has(meta.id), "Powtórzony widok " + meta.id);
    seen.add(meta.id);
    const scrollAllowed = scrollableViews.has(meta.id);
    const info = await p.evaluate(audit, {selector, scrollAllowed});
    if (scrollAllowed) info.scrollAllowed = true;
    if (info.notes.length && (scrollAllowed || info.height > height || selector === "#lesson-history"))
      issue(meta.id + " · " + info.notes.join(", "));
    const buffer = await p.screenshot({fullPage:true, animations:"disabled", caret:"hide", type:"jpeg", quality:90, timeout:10000});
    if (info.pinnedBottom) await p.evaluate(()=>window.scrollTo({top:0, behavior:"instant"}));
    assert.ok(buffer.length > 5000, "Pusty obraz " + meta.id);
    const path = id + "/" + meta.id + ".jpg";
    writeFileSync(file(path), buffer);
    rows.push({meta, shot:{...info, path, sha:createHash("sha256").update(buffer).digest("hex")}});
    if (rows.length % 50 === 0) save();
  }
  try {
    page = await create();
    branch = await create();
    await scenarios({page,branch,origin,capture,log});
    const covered = new Set(rows.filter(r=>r.meta.kind==="Pytanie" && /^l\d+$/.test(r.meta.group)).map(r=>r.meta.target));
    const missing = [...targets.keys()].filter(k=>!covered.has(k));
    if (missing.length) issue("Brakujące cele · " + missing.join(", "));
    log("Gotowe");
  } catch (e) {
    issue((rows.at(-1)?.meta.id ?? "start") + " · " + e.message);
    console.error(e.stack);
    for (const [key,p] of [["page",page],["branch",branch]]) if (p && !p.isClosed()) {
      await p.screenshot({path:file(id + "-error-" + key + ".jpg"), fullPage:true}).catch(()=>{});
      console.error(key, (await p.locator("body").innerText().catch(()=>"")).slice(0,420));
    }
  } finally {
    save();
    await Promise.all(contexts.map(c=>c.close()));
  }
  return rows;
}

async function assemble(browser) {
  const screens = new Map();
  for (const {id} of devices) {
    if (!existsSync(file(id + ".json"))) { errors.push("Brak urządzenia " + id); continue; }
    for (const {meta,shot} of JSON.parse(readFileSync(file(id + ".json")))) {
      if (!screens.has(meta.id)) screens.set(meta.id, {...meta, images:{}});
      const row = screens.get(meta.id);
      if (row.target !== meta.target || row.word !== meta.word || row.total !== meta.total)
        errors.push("Niezgodne zadanie " + id + " · " + meta.id);
      row.images[id] = shot;
    }
  }
  manifest.screens = [...screens.values()];
  const partial = manifest.screens.filter(r=>Object.keys(r.images).length !== devices.length);
  if (partial.length) errors.push("Niepełne zestawy · " + partial.length);
  for (const [i,lesson] of lessons.entries()) {
    const keys = [...screens.values()].filter(r=>r.group === "l"+(i+1));
    const tasks = keys.filter(r=>r.kind === "Pytanie");
    const review = manifest.screens.filter(r=>r.group==="review-"+lesson.id && r.kind==="Pytanie");
    if (!review.length || review.length !== review[0].total || !screens.has("review-"+lesson.id+"-score"))
      errors.push("Niepełna powtórka " + (i+1));
    if (!tasks.length || tasks.length !== tasks[0].total ||
        tasks.some(r=>!["ok","wrong"].every(s=>screens.has(r.id.replace(/ask$/,s)))) ||
        !keys.some(r=>r.id.endsWith("-score")) || (lesson.intro && !keys.some(r=>r.kind==="Zasada")))
      errors.push("Niepełna lekcja " + (i+1));
  }
  const total = manifest.screens.reduce((n,r)=>n+Object.keys(r.images).length,0);
  const flagged = manifest.screens.filter(r=>Object.values(r.images).some(img=>img.notes.length));
  await writeReport(browser,out,manifest);
  console.log("Galeria · " + file("index.html"));
  const summary = [
    "## OrtoLama · " + manifest.screens.length + " widoków · " + total + " zrzutów",
    "Kurs obejmuje " + lessons.length + " lekcji. Liczba widoków oznaczonych w filtrze „Uwagi” wynosi " + flagged.length + ".",
    ...flagged.slice(0,20).map(r=>"- " + r.name + " · " + r.title + " · " +
      devices.filter(d=>r.images[d.id]?.notes.length).map(d=>d.label).join(", ")),
    ...(process.env.GITHUB_STEP_SUMMARY ? ["Pobierz archiwum **OrtoLama-ekrany**, rozpakuj je i otwórz **index.html**."] : []),
    ...errors.map(e=>"- " + e.slice(0,200)),
  ].join("\n\n");
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY,summary+"\n",{flag:"a"});
  if (errors.length || flagged.some(r=>Object.values(r.images).some(img=>img.notes.some(t=>t.startsWith("Poziome")))))
    process.exitCode = 1;
}

validateCatalog();
mkdirSync(out,{recursive:true});
await verify();
const server = preview(dist + sep);
const csp = read(".htaccess").match(/Content-Security-Policy "([^"]+)"/)[1];
server.prependListener("request", (_,res)=>res.setHeader("Content-Security-Policy",csp));
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  const fallback = process.platform === "darwin" && !existsSync(chromium.executablePath()) &&
    existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined;
  browser = await chromium.launch({channel:process.env.VISUAL_CHANNEL || fallback});
  manifest.browser = "Chromium " + browser.version();
  await Promise.all(devices.map(d=>runDevice(browser,d,origin)));
  await assemble(browser);
} finally {
  await browser?.close();
  server.close();
}
