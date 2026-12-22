import { icon as I } from "./icons.js";
import { lessons, targets, words } from "./catalog.js";
import { chapters, locate, btn, nav, primary, pic, llama, spark, speaker, close, top, landscape, exampleRow, play } from "./design.js";

const brand = `<button type="button" class="wordmark" data-action="about" aria-label="O grze OrtoLama" aria-haspopup="dialog" title="O grze">
  <span class="tiles" aria-hidden="true"><b>ó</b><b>ś</b><b>ż</b></span>OrtoLama${document.querySelector(".brand small") ? "<small>TEST</small>" : ""}${I("info")}</button>`;

const startLight = `<span aria-hidden="true" class="start-light">
  <i></i>
  <svg viewBox="0 0 64 54" focusable="false">
    <path d="M2 10h18l14-7-3 8 13-2-4 8 16-4-12 14 7-1-6 17"
      stroke="#fffde7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <g>
      <path d="M48 4q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Z" fill="#fffde7"/>
      <path d="m55 8 4-4m-2 17 4 2" stroke="#ffe477" stroke-width="3" stroke-linecap="round"/>
    </g>
  </svg>
</span>`;

const startFace = (label, light = "") =>
  `<span class="key primary">${label}${I("arrow-right")}${light}</span>`;

function createCredits() {
  const footer = document.querySelector(".book-footer");
  const dialog = document.createElement("dialog");
  dialog.id = "about-game";
  dialog.setAttribute("aria-labelledby", "about-title");
  dialog.innerHTML = `<div class="credits">
    <button type="button" aria-label="Zamknij">${I("x")}</button>
    <h2 id="about-title">O grze</h2>
    <div class="dedication">
      <span class="kropka" aria-hidden="true"><span class="kropka-tail"></span><span class="kropka-head"><span class="kropka-ears"></span></span></span>
      <p>Tę grę zrobiłem dla mojego syna <strong>Tymka</strong>.</p>
    </div>
  </div>`;
  footer.querySelector("nav").setAttribute("aria-label", "Informacje o grze");
  dialog.firstElementChild.append(...footer.children);
  footer.replaceWith(dialog);
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  return dialog;
}
const subtitle = l => ({ match: "Łączenie w pary", proof: "Szukanie błędu", reading: "Czytanie z lukami",
  writing: "Wpisywanie słów" })[l.mechanic] ?? ({ rule: "Nowa zasada", remember: "Zapamiętywanie",
  exception: "Wyjątki", mix: "Miks słów", review: "Powtórka" })[l.type] ?? "Uzupełnianie słów";
const positionOf = (c, i) => c.first + i - 1;
const lastResult = (data, id) => data.rounds.findLast(r => !r.extra && r.lessonId === id);
const storyTitle = id => ({ koncert: "Koncert", drzemka: "Drzemka", piknik: "Piknik" })[id];
function mini(chapter, data, current) {
  const count = chapter.labels.length;
  const points = chapter.icons.map((_, i) => [Math.round((i + .5) * 310 / count), i % 2 ? 35 : 48]);
  const path = points.map(([x, y], i) => i ? `C${x-44} ${points[i-1][1]} ${x-32} ${y} ${x} ${y}` : `M${x} ${y}`).join(" ");
  const tokens = chapter.icons.map((ic,i) => {
    const l = lessons[positionOf(chapter,i)];
    const done = lastResult(data,l.id), here = current === l.id;
    return `<span class="token ${here ? "now" : done ? "done" : ""}"${here ? ' aria-current="step"' : ""}>${I(done && !here ? "check" : ic)}</span>`;
  }).join("");
  return btn("chapter:" + chapters.indexOf(chapter), `<svg class="thread" viewBox="0 0 310 83" preserveAspectRatio="none" fill="none" aria-hidden="true">
    <path d="${path}" stroke="#ad95c6" stroke-dasharray="4.3 6" stroke-linecap="round" stroke-width="3"/></svg>` + tokens,
    "mini", "Zobacz rozdział " + chapter.name);
}
function route(chapter, data, now) {
  const { labels, icons, name } = chapter;
  const active = now.chapter === chapter;
  const path = labels.length === 5 ? "M74 62 C32 110 161 105 129 143 S41 185 72 224 S166 261 129 302 S37 338 73 386" :
    labels.length === 4 ? "M74 74C27 122 163 134 125 174 S40 226 71 274 S167 328 127 371" : "M69 120 C10 208 186 230 130 327";
  const nodes = labels.map((text, i) => {
    const n = positionOf(chapter,i);
    const l = lessons[n];
    const done = lastResult(data, l.id);
    const on = active && i === now.position;
    const saved = data.deferred?.some(r => r.lessonId === l.id);
    const flag = on ? "Teraz" : saved ? "Na później" : done ? "Gotowe" : "";
    const token = `<span class="token ${on ? "now" : done ? "done" : ""}">${I(on ? icons[i] : done ? "check" : saved ? "bookmark" : icons[i])}</span>`;
    return btn("node:" + n, `${token}<span>${flag ? `<span class="cap">${flag}</span>` : ""}${text}</span>`,
      "node " + (on ? "current" : ""), `Lekcja ${n+1}. ${text} ${flag}`);
  }).join("");
  const here = lessons[now.n - 1];
  return `<div class="head">${close()}${btn("chapters", `Rozdział ${chapters.indexOf(chapter)+1} z ${chapters.length}` + I("chevron-down"), "subhead", "Wszystkie rozdziały")}
    ${btn("chapters", I("map"), "ic disc", "Cała ścieżka")}</div>
    <div class="chapter-cover">${pic(chapter.picture,38,"chapter-art")}<h2 class="chapter-title">${name}</h2></div>
    <div class="route-sheet"><div class="page rings routepad">
    <svg class="pathline" viewBox="0 0 340 446" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" stroke="#bea3d8" fill="none" stroke-dasharray="5 9" stroke-width="4" stroke-linecap="round"/></svg>
    <div class="trail">${nodes}</div>${active && now.position === 1 && labels.length === 5 ? llama("stand",24) : ""}
    ${spark(75,9,4,"#e6a438") + spark(70,98,3,"#cf9bcb")}</div></div>` +
    primary(active ? data.active ? "Wznów" : here.intro ? "Poznaj zasadę" : "Zaczynajmy" : "Wróć do swojej lekcji", active ? "start" : "home") + nav("home");
}
function chapterList(current) {
  const list = chapters.map((chapter, i) => btn("chapter:" + i, pic(chapter.picture,14) +
    `<span>${chapter.name}<small>Lekcje ${chapter.first}–${chapter.first + chapter.labels.length - 1}${chapter === current ? " · Tu jesteś" : ""}</small></span>` +
    I("chevron-right"), "key item " + (chapter === current ? "" : "cream"))).join("");
  return top("Twoja ścieżka", "map") + `<p class="caption">${chapters.length} rozdziałów · ${lessons.length} lekcji</p><div class="list">${list}</div>` + nav("home");
}

// Po dłuższej grze liczba rzędów na mapie rośnie bez ograniczenia.
// Zachowujemy istniejące elementy i ich obsługę także po obrocie ekranu.
function progressPages(el, summary, records) {
  const screen = el.myProgressScreen;
  const details = el.myProgressResults;
  const path = records.querySelector("#progress-path");
  const controls = document.createElement("div");
  controls.className = "progress-pages";
  controls.hidden = true;
  controls.innerHTML = `<button type="button" aria-label="Poprzednia strona">${I("chevron-left")}</button>
    <select aria-label="Strona postępów"></select>
    <button type="button" aria-label="Następna strona">${I("chevron-right")}</button>`;
  el.myProgressTitle.after(controls);
  const [prev, select, next] = controls.children;
  let pages = [], activeRow, activeDetail;
  const omit = item => item.classList.add("off-page");
  const reset = () => screen.querySelectorAll(".off-page").forEach(item => item.classList.remove("off-page"));
  function show(index) {
    reset();
    if (!pages.length) { controls.hidden = true; return; }
    select.selectedIndex = (index + pages.length) % pages.length;
    pages[select.selectedIndex]();
  }
  prev.onclick = () => show(select.selectedIndex - 1);
  next.onclick = () => show(select.selectedIndex + 1);
  select.onchange = () => show(select.selectedIndex);
  function add(label, paint) {
    select.add(new Option(label));
    pages.push(paint);
  }
  function fit() {
    if (screen.hidden) return;
    reset();
    controls.hidden = true;
    const fits = () => document.documentElement.scrollHeight <= innerHeight;
    if (details.hidden || fits()) return;
    const narrow = matchMedia("(max-width:651px)").matches;
    // Na telefonie karty leżą jedna pod drugą. Jeśli nadmiar wysokości
    // wynika z listy rund, można przejrzeć całą historię bez podziału.
    const excess = document.documentElement.scrollHeight - innerHeight;
    if (details.open && narrow && excess <= el.myProgressRounds.offsetHeight) return;

    controls.hidden = false;
    select.replaceChildren();
    pages = [];
    if (details.open) {
      const cards = [...details.querySelectorAll(".my-progress-results > div:not([hidden])")].reverse();
      let current = 0;
      for (const card of cards) {
        const rows = [...card.querySelectorAll("li")];
        if (!rows.length) continue;
        const title = card.querySelector("h3").textContent;
        const paint = (start, end) => {
          cards.filter(other => other !== card).forEach(omit);
          rows.forEach((row, i) => { if (i < start || i >= end) omit(row); });
        };
        reset();
        paint(0, rows.length);
        const size = card.contains(el.myProgressRounds) || fits() ? rows.length : Math.ceil(rows.length / 2);
        for (let i = 0; i < rows.length; i += size) {
          const end = Math.min(rows.length, i + size);
          if (rows.slice(i, end).includes(activeDetail)) current = pages.length;
          add(size === rows.length ? title : title + " · " + (i+1) + "–" + end, () => {
            paint(i, end);
            activeDetail = rows[i];
          });
        }
      }
      show(current);
    } else {
      const rows = [...path.querySelectorAll(".path-row")];
      if (!rows.length) { controls.hidden = true; return; }
      // Na wąskim ekranie pozwól przejść z mapy gier do osobnej kartki lekcji.
      if (narrow) {
        add("Lekcje", () => { omit(records); activeRow = null; });
        omit(summary);
      }
      const pathExcess = document.documentElement.scrollHeight - innerHeight;
      const size = Math.max(1, rows.length - Math.ceil(pathExcess / rows[0].getBoundingClientRect().height));
      let current = 0;
      for (let i = 0; i < rows.length; i += size) {
        const end = Math.min(rows.length, i + size);
        if (rows.slice(i, end).includes(activeRow ?? rows.at(-1))) current = pages.length;
        add("Rundy " + (5*i+1) + "–" + 5*end, () => {
          if (narrow) omit(summary);
          rows.forEach((row, j) => { if (j < i || j >= end) omit(row); });
          if (!rows.slice(i, end).includes(activeRow)) activeRow = rows[end - 1];
        });
      }
      show(narrow && activeRow === null ? 0 : current);
    }
  }
  path.addEventListener("click", event => {
    const row = event.target.closest(".path-row");
    if (row) { activeRow = row; fit(); }
  });
  details.addEventListener("toggle", () => { activeDetail = undefined; fit(); });
  window.addEventListener("resize", fit);
  document.fonts.ready.then(fit);
  return () => { activeRow = undefined; fit(); };
}

export function createJourney(el, course, begin) {
  const { data } = course;
  const credits = createCredits();
  const root = el.startScreen;
  // Kartkę i przyciski kursu animujemy razem, bez drugiego wejścia z szablonu quizu.
  for (const item of root.querySelectorAll("[data-enter]")) item.removeAttribute("data-enter");
  const summary = document.createElement("section");
  summary.id = "lesson-history";
  el.myProgressTitle.after(summary);
  const records = document.createElement("div");
  records.className = "progress-records";
  summary.after(records);
  while (records.nextElementSibling) records.append(records.nextElementSibling);
  const fitProgress = progressPages(el, summary, records);
  const oldSound = el.soundEffects.parentElement;
  const oldProgress = el.myProgressButton.parentElement;
  const oldButton = el.myProgressButton.innerHTML;
  const choose = document.querySelector("#choose-topic");
  const home = () => el.homeLink.click();
  const wallet = () => btn("progress", `<span class="coin"></span>${el.coinCount.textContent}`, "wallet", "Saldo monet. Moje postępy");
  const header = () => `<div class="head">${brand}${wallet()}${speaker}</div>`;
  let chapter, selected = 0, nickname = "", page = "";
  const now = () => locate(course.current().id);
  function mountSound(parent) {
    (parent?.querySelector(".audio-switch") ?? oldSound).prepend(el.soundEffects);
  }
  function navigation() {
    // Zachowujemy oryginalne przyciski wraz z obsługą historii gry.
    const dest = root.querySelector('.foot [data-action="topics"]');
    if (!dest) return;
    choose.className = "";
    choose.innerHTML = dest.innerHTML;
    dest.replaceWith(choose);
    const stats = root.querySelector('.foot [data-action="progress"]');
    el.myProgressButton.innerHTML = stats.innerHTML;
    el.myProgressButton.className = "";
    el.myProgressButton.hidden = false;
    stats.replaceWith(el.myProgressButton);
  }
  function restoreNav() {
    if (!oldProgress.contains(el.myProgressButton)) {
      el.myProgressButton.innerHTML = oldButton;
      el.myProgressButton.className = "header-icon-button";
      oldProgress.append(el.myProgressButton);
    }
  }
  function paint(id, html, title) {
    page = id;
    root.dataset.page = id;
    const wide = ["name","grade","home"].includes(id);
    restoreNav();
    root.className = "path-screen" + (wide ? " fordesk" : "") + (wide && id !== "home" ? " onboarding" : "");
    root.innerHTML = html;
    el.startTitle.className = "sr-only";
    el.startTitle.textContent = title;
    root.prepend(el.startTitle);
    navigation();
    mountSound(root);
    window.scrollTo({ top: 0 });
    el.startTitle.focus({preventScroll:true});
  }
  const cover = (head, pose, form, menu = "") =>
    `<div class="skybox">${landscape()}</div><div class="deskhead">${head}${menu}</div>
     <div class="deskpane"><div class="hero"><div class="say"></div>${llama(pose,45)}</div></div>
     <div class="deskpane rightpage"><div class="entry">${form}</div></div>`;
  function greeting(message) {
    const bubble = root.querySelector(".hero .say");
    bubble.textContent = message;
    bubble.classList.toggle("is-long", message.length > 23);
  }
  function setup(ask) {
    const intro = `<div class="head onboard-head">${ask ? '<span aria-hidden="true" class="ic"></span>' : close("back")}${brand}${speaker}</div>`;
    const form = ask ? `<div class="page taped namecard">
      <label>Jak masz na imię?<span class="namebox">${I("pencil")}
        <input type="text" name="nickname" autocomplete="off" placeholder="Twoje imię" maxlength="18" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="next" aria-describedby="nickname-info"></span></label>
      <span class="meta" id="nickname-info">Możesz też podać pseudonim.</span></div>
      <div class="seat">${btn("name",startFace("Dalej"),"start-action")}${btn("skip-name","Pomiń","tinybtn")}</div>` :
      `<div class="page taped grade-question"><h3 id="grade-heading">Do której klasy chodzisz?</h3>
       <span class="meta">Dobiorę dla Ciebie pierwsze słowa.</span>
       <div id="school-grade" class="grade" role="group" aria-labelledby="grade-heading">
         ${Array.from({length:8},(_,i) => btn("grade:"+(i+1), i+1, "key lilac", "Klasa "+(i+1))).join("")}
       </div></div><div class="seat">${btn("begin",startFace("Zaczynajmy"),"start-action")}${btn("skip-grade","Pomiń wybór klasy","tinybtn")}</div>`;
    // Po wpisaniu imienia odtwarzamy widok, ale chmury płyną dalej.
    const clouds = () => root.querySelector(".panorama")?.getAnimations?.({subtree:true})
      .filter(a => a.animationName === "breeze") ?? [];
    const elapsed = !ask && clouds()[0]?.currentTime;
    paint(ask ? "name" : "grade", cover(intro,"stand",form), ask ? "Jak masz na imię?" : "Do której klasy chodzisz?");
    if (elapsed) for (const animation of clouds()) animation.currentTime = elapsed;
    greeting(ask ? "Cześć! Jestem Kropka." : nickname ? (nickname.length > 8 ? "Hej, " : "Miło Cię poznać, ") + nickname + "!" : "Miło Cię poznać!");
    if (ask) root.querySelector("input[name=nickname]").value = nickname;
    else pickGrade(selected);
  }
  function pickGrade(value) {
    selected = value;
    for (const b of root.querySelectorAll(".grade button")) {
      const current = b.dataset.action === "grade:" + value;
      b.classList.toggle("lilac", !current);
      b.setAttribute("aria-pressed", String(current));
    }
  }
  function today() {
    const current = course.current();
    const { chapter: c, position: i } = now();
    chapter = c;
    const r = data.active;
    const suggested = Boolean(r?.extra || course.suggestReview());
    const late = !r && data.deferred?.[0];
    const title = suggested ? "Krótka powtórka" : current.tailored ? "Wielka powtórka" : c.labels[i];
    const count = r?.slots.length ?? (suggested ? 5 : current.policy.size);
    const desc = !r && ["reading","writing"].includes(current.mechanic) ? "Historyjka z Kropką" :
      (suggested ? "Do utrwalenia" : subtitle(current)) + " · " + (r?.attempts.length ? `${r.attempts.length} z ${count}` : `${count} zadań`);
    const eyebrow = btn("map", `${c.name} · Lekcja ${i+1} z ${c.labels.length}`+I("chevron-right"), "path-heading eyebrow", "Zobacz mapę rozdziału");
    const resume = late ? btn("later", I("bookmark") + `<span>Dokończ historyjkę<small>${storyTitle(late.storyId)} · ${late.attempts.length} z ${late.slots.length} słów</small></span>` + I("chevron-right"), "savedstory") : "";
    const review = !r && !suggested && course.reviewLesson() ? btn("review", I("repeat-2") + "Krótka powtórka · 5 słów", "tinybtn") : "";
    const entry = `<div class="page taped" id="home-path">${eyebrow}
      <h2 class="${title.length > 14 ? "compact" : ""}">${title}</h2><span class="meta">${desc}</span>
      ${resume || mini(c,data,current.id)}</div><div class="seat"><span class="start-target"></span>${review}
      ${suggested && !r ? btn("start","Przejdź do następnej lekcji","tinybtn") : ""}</div>`;
    paint("home",cover(header(),"run",entry,nav("home")),title);
    greeting(r ? "Dokończmy zadanie!" : late ? "Historyjka poczeka!" : suggested ? "Powtórzymy razem?" :
      ({ "o-swap":"Co łączy stół i stoły?", "o-match":"Poszukamy par?", "o-memory":"Pamiętasz wróbla?" })[current.id] ??
      (current.mechanic === "proof" ? "Złapmy błąd!" : data.rounds.length ? "Gramy dalej?" : "Zagramy razem?"));
    el.homePath = root.querySelector("#home-path");
    el.startAuto.className = "start-action";
    el.startAuto.innerHTML = startFace(r ? "Wznów" : suggested ? "Powtórz 5 słów" : "Zaczynajmy", startLight);
    root.querySelector(".start-target").replaceWith(el.startAuto);
    if (review) root.querySelector('[data-action="review"]').id = "lesson-review";
    if (late) root.querySelector(".savedstory").id = "resume-story";
    el.resume.className = "tinybtn";
    root.querySelector(".seat").append(el.resume);
    if (!course.persisted) notice("Postęp będzie dostępny tylko do zamknięcia strony.");
  }
  function notice(text) {
    const message = document.createElement("p");
    message.className = "lesson-notice";
    message.setAttribute("role","status");
    message.textContent = text;
    root.querySelector(".seat")?.prepend(message);
  }
  function showMap() {
    chapter ??= now().chapter;
    paint("map",route(chapter,data,now()),chapter.name);
  }
  function detail(n) {
    const lesson = lessons[n];
    const result = lastResult(data, lesson.id);
    const { chapter: c, position } = locate(lesson.id);
    const pending = data.deferred?.some(r => r.lessonId === lesson.id);
    const caption = result ? `Poprawne odpowiedzi · ${result.score} z ${result.total}` : pending ? "Odłożona historyjka" : "Przed Tobą";
    const text = lesson.intro ?? subtitle(lesson);
    const action = pending && !data.active ? primary("Dokończ historyjkę","later:"+lesson.id) : primary("Wróć do rozdziału","map");
    paint("detail", top(result ? "Ukończona lekcja" : "Twoja ścieżka","map") +
      `<div class="lesson"><div class="mid"><div class="celebrate">${llama(result ? "prize" : "think",49)}</div>
       <div class="page recap"><span class="eyebrow">${caption}</span><h3>${c.labels[position]}</h3><span>${text}</span></div></div>${action}</div>`,lesson.title);
  }
  function progress() {
    // Po ostatniej lekcji planer proponuje powtórkę z wcześniejszego rozdziału.
    // W postępach nadal pokazujemy faktycznie przerabiany rozdział.
    const current = course.current();
    const last = data.rounds.at(-1);
    const { chapter:c } = locate(data.active?.lessonId ?? last?.lessonId ?? current.id);
    const results = c.labels.map((label,i) => {
      const r = lastResult(data, lessons[positionOf(c,i)].id);
      return r ? `<div class="summaryrow"><span>${label}</span><strong>${r.score} / ${r.total}</strong></div>` : "";
    }).filter(Boolean);
    const missed = last?.attempts.find(a => !a.correct);
    const offer = !data.active && course.reviewLesson();
    const recap = offer ? `<div class="page recap"><h3>Do powtórki</h3>${missed ? exampleRow(targets.get(missed.targetId)) : ""}
        ${btn("review","Powtórz 5 słów"+I("repeat-2"),"key mint short")}</div>` : "";
    summary.classList.toggle("compact", Boolean(offer || !records.querySelector("#progress-path").hidden));
    summary.innerHTML = `<div class="page rings recap"><div class="summaryrow"><h3>${c.name}</h3>
      <span class="meta">${results.length} z ${c.labels.length} lekcji</span></div>
      ${mini(c,data,current.id)}${results.join("")}
      ${btn("chapters",I("map")+"Cała ścieżka"+I("chevron-right"),"tinybtn pathlink","Wszystkie rozdziały")}</div>${recap}`;
  }
  function screen(name, round) {
    const mode = ["start","progress","topics"].includes(name) || (round?.education && ["quiz","result"].includes(name));
    document.body.classList.toggle("on-path", Boolean(mode));
    const host = { start:root, quiz:el.quizScreen, result:el.resultScreen, topics:el.topicsScreen, progress:el.myProgressScreen }[name];
    host?.classList.toggle("path-screen", Boolean(mode));
    if (name !== "start") restoreNav();
    mountSound(mode ? host : null);
    if (name === "progress") fitProgress();
  }
  function showProgress() {
    const area = el.myProgressScreen;
    area.querySelector(".head")?.remove();
    area.insertAdjacentHTML("afterbegin", header());
    if (!area.querySelector(".foot")) area.insertAdjacentHTML("beforeend",nav("progress"));
    progress();
  }
  function topics() {
    const area = el.topicsScreen;
    if (area.querySelector(".foot")) return;
    const groups = [
      ["roza","Ó czy u?","o-czy-u"],["chomik","Ch czy h?","h-czy-ch"],["zaba","Rz czy ż?","z-dot-czy-rz"],
      ["kon","Zmiękczenia","soft"],["beben","Nosówki","nasal"],["miod","Miks","miks"],
    ];
    const html = groups.map(([asset,t,id]) => btn("topic:"+id,pic(asset,21)+t,"key cream")).join("");
    area.insertAdjacentHTML("afterbegin", top("Wybierz temat") + '<p class="caption">Zagraj poza ścieżką</p>');
    el.topicList.insertAdjacentHTML("beforebegin", `<div class="tiles4 topic">${html}</div>`);
    el.topicList.insertAdjacentHTML("afterend",btn("topic:pary",I("headphones")+"Pary słuchowe","tinybtn")+nav("topics"));
  }
  function filterTopics(group = "") {
    topics();
    const area = el.topicsScreen;
    area.querySelector(".tiles4").hidden = !!group;
    area.querySelector('[data-action="topic:pary"]').hidden = !!group;
    el.topicList.hidden = !group;
    area.querySelector(".subhead").textContent = group ? group === "soft" ? "Zmiękczenia" : "Nosówki" : "Wybierz temat";
    area.querySelector(".head button").dataset.action = group ? "groups" : "home";
    for (const b of el.topicList.children) {
      b.hidden = !group || !(group === "soft" ? /-czy-(ni|ci|si|zi|dzi)$/.test(b.dataset.topic) : b.dataset.topic.endsWith("-nosowe"));
    }
  }
  function handle(event) {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    const [a,k] = action.split(":");
    if (a === "about") credits.showModal();
    if (a === "name" || a === "skip-name") {
      const value = root.querySelector('[name="nickname"]').value;
      nickname = a === "name" ? value.trim().replace(/\s+/gu," ").normalize("NFC") : "";
      setup(false);
    }
    if (a === "back") setup(true);
    if (a === "grade") pickGrade(+k);
    if (a === "begin" || a === "skip-grade") {
      course.setGrade(a === "begin" ? selected || null : null);
      nickname = "";
      today();
      begin(false);
    }
    if (a === "home") home();
    if (a === "topics") choose.click();
    if (a === "progress" && el.myProgressScreen.hidden) el.myProgressButton.click();
    if (a === "start") begin(false);
    if (a === "review") begin(true);
    if (a === "later" && course.returnToStory(k)) begin();
    if (a === "map" || a === "chapters") {
      if (root.hidden) home();
      if (a === "map") showMap();
      else paint("chapters",chapterList(now().chapter),"Twoja ścieżka");
    }
    if (a === "chapter") {
      if (root.hidden) home();
      chapter = chapters[+k];
      showMap();
    }
    if (a === "node") {
      if (+k === now().n - 1) begin(false);
      else detail(+k);
    }
    if (a === "word") play(el.wordAudio, words.get(targets.get(action.slice(5)).wordId).audio);
    if (a === "groups") filterTopics();
    if (a === "topic") {
      if (["soft","nasal"].includes(k)) filterTopics(k);
      else el.topicList.querySelector(`[data-topic="${k}"]`).click();
    }
  }
  for (const area of [root,el.topicsScreen,el.myProgressScreen]) area.addEventListener("click",handle);
  root.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing && event.target.name === "nickname") {
      event.preventDefault();
      root.querySelector('[data-action="name"]').click();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || root.hidden || document.querySelector("dialog[open]")) return;
    if (page === "grade") setup(true);
    else if (page === "home" || page === "name") return;
    else if (page === "map") today();
    else showMap();
  });
  return { today, setup, screen, progress:showProgress, filterTopics, notice };
}
