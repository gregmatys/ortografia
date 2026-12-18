import { quizModes } from "./quiz-topics.js?v=nowe-slowa";
import { titles } from "./achievements.js";
import { nextStep } from "./adaptive-round.js";
import { animateFrames } from "./platform.js";

const goals = {
  start: "Rozgrzewka",
  new: "Nowe słowa",
  review: "Powrót do słówek",
  challenge: "Wyzwanie Kropki",
  game: "Runda",
  learn: "Nauka",
  timed: "Na czas",
};
const icons = {
  star: "M12 2 15 9 22 9.5 16.5 14.5 18 22 12 18 5 21.5 7 14.5 2 9 9 8.5Z",
  check: "M3 13Q6 16 9 19Q15 10 21 5",
  review: "M5 8A8 8 0 1 1 4 15M4 3 4 9 10 9",
  challenge: "M6 3H18Q18 15 12 15Q6 15 6 3ZM6 5H2Q2 12 8 12M18 5H22Q22 12 16 12M12 15V20M7 21H17",
  level: "M4 12 12 5 20 12M4 20 12 13 20 20",
  new: "M12 2Q12 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2ZM20 2V7M17.5 4.5H22.5",
};

function span(className, text = "") {
  const node = document.createElement("span");
  node.className = className;
  node.textContent = text;
  return node;
}

function drawing(d, viewBox = "0 0 24 24") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

export function pathSteps(rounds) {
  const steps = [];
  for (const r of [...rounds].reverse()) {
    if (r.review) {
      if (steps.length) steps[steps.length - 1].reviewed = true;
    } else {
      const topic = quizModes.find(t => t.id === r.topicId)?.title;
      steps.push({ earned: r.earned, kind: r.step || r.mode || "game", level: r.unlocked,
        perfect: r.score === r.total, topic, score: r.score, total: r.total });
    }
  }
  return steps;
}

function marker(index, current, step, details) {
  const active = index === current;
  const done = index < current;
  const kind = step.kind;
  const label = [`Runda ${index + 1}`, goals[kind], active ? "teraz" : done ? "ukończona" : "",
    ...(Array.isArray(step.earned) ? step.earned.map(id => titles[id]) : []),
    step.perfect ? "bez błędu" : "", step.reviewed ? "powtórka błędów" : "",
    step.level ? `awans na poziom ${step.level}` : ""].filter(Boolean).join(", ");
  const interactive = done && details;
  const point = document.createElement(interactive ? "button" : "span");
  point.className = "path-point " + (active ? "here" : done ? "done" : "ahead");
  if (interactive) {
    point.type = "button";
    point.addEventListener("click", () => {
      const row = point.parentElement;
      const selected = point.getAttribute("aria-expanded") === "true";
      row.parentElement.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
      point.setAttribute("aria-expanded", String(!selected));
      details.hidden = selected;
      details.textContent = [`Runda ${index + 1}`, step.topic, `${step.score}/${step.total}`,
        step.level ? `Poziom ${step.level}!` : goals[kind], step.reviewed ? "Powtórka błędów" : "",
        ...(step.earned ?? []).map(id => titles[id])].filter(Boolean).join(" · ");
      row.after(details);
    });
    point.setAttribute("aria-expanded", "false");
  } else point.setAttribute("role", "img");
  point.setAttribute("aria-label", label);
  point.title = label;
  if (active) point.setAttribute("aria-current", "step");
  const stamp = span("path-stamp");
  const symbol = step.level ? "level" : kind === "challenge" ? "challenge" : step.perfect ? "star" :
    step.reviewed || kind === "review" ? "review" : kind === "new" ? "new" : done ? "check" : null;
  if (symbol) {
    stamp.dataset.symbol = symbol;
    stamp.append(drawing(icons[symbol]));
  } else stamp.textContent = index + 1;
  point.append(stamp);
  if (active) {
    const guide = span("path-guide");
    const face = span("kropka kropka-face");
    face.dataset.face = "wink";
    guide.append(face);
    point.append(guide);
  }
  if (step.earned?.length) point.append(span("path-award", "★"));
  if (symbol || active) point.append(span("path-number", String(index + 1)));
  return point;
}

function strip(first, steps, next, details = null, planned = false) {
  const row = span("path-row");
  const line = drawing("M7 56Q32 73 60 65C101 55 124 19 180 41S245 85 300 65S371 22 420 41S480 88 540 65Q569 54 592 57", "0 0 600 100");
  line.setAttribute("preserveAspectRatio", "none");
  line.classList.add("path-line");
  row.append(line);
  for (let i = 0; i < 5; i++) {
    const index = first + i;
    const future = !planned && (index + 1) % 5 === 0 ? "challenge" : "game";
    const step = steps[index] ?? { kind: index === steps.length ? next : future };
    row.append(marker(index, steps.length, step, details));
  }
  return row;
}

function hopToNextPoint(here) {
  const guide = here.querySelector(".path-guide");
  const prev = here.previousElementSibling;
  if (!guide.animate || !prev?.classList.contains("done")) return;
  const x = prev.offsetLeft - here.offsetLeft;
  const y = prev.offsetTop - here.offsetTop;
  const size = guide.offsetHeight;
  // Na małym ekranie ograniczamy łuk do miejsca pod tytułem rundy.
  const headroom = (here.offsetTop + prev.offsetTop) / 2 + here.offsetHeight - size;
  const lift = Math.min(size * .9, Math.max(14, headroom - 5));
  const timing = { delay: 240, duration: 1220, fill: "backwards" };
  const launch = .18, landing = .65;
  const origin = `translate(${x}px, ${y}px)`;
  const frames = [
    { transform: origin },
    { transform: `${origin} rotate(-8deg) scale(1.16,.76)`, offset: .13, easing: "ease-in" },
    { transform: `${origin} rotate(-12deg) scale(.93,1.08)`, offset: launch },
  ];
  // Stała prędkość w poziomie i paraboliczny tor lotu między środkami pieczątek.
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    const dx = x * (1 - t);
    const dy = y * (1 - t) - 4 * lift * t * (1 - t);
    frames.push({
      offset: launch + (landing - launch) * t,
      transform: `translate(${dx}px, ${dy}px) rotate(${t * 27 - 14}deg) scale(${1 + .21 * Math.sin(t * Math.PI)})`,
    });
  }
  frames.push(
    { transform: "translateY(0) rotate(9deg)", offset: landing },
    { transform: "translateY(3px) scale(1.2,.73)", offset: .7, easing: "ease-out" },
    { transform: `translateY(${-.22 * size}px) rotate(-8deg) scale(.96,1.08)`, offset: .8, easing: "ease-in" },
    { transform: "translateY(1px) scale(1.07,.93)", offset: .91 },
    { transform: "none" },
  );
  const hop = animateFrames(guide, frames, timing);
  hop.id = "kropka-hop";
  const runner = span("kropka path-runner");
  runner.dataset.pose = "run";
  guide.append(runner);
  const swap = [0, .13, .18, landing, .7, 1].map((offset, i) =>
    ({ offset, opacity: Number(i === 2 || i === 3) }));
  animateFrames(runner, swap, timing);
  animateFrames(guide.firstElementChild, swap.map(({ offset, opacity }) => ({ offset, opacity: 1 - opacity })), timing);
  hop.onfinish = hop.oncancel = () => runner.remove();

  const impact = timing.delay + timing.duration * landing;
  animateFrames(here.querySelector(".path-stamp"), [
    { opacity: .46, scale: .8 }, { opacity: 1, scale: 1.24, offset: .34 }, { scale: 1 },
  ], { delay: impact, duration: 380, fill: "backwards" });
  for (const angle of [-155, -112, -58, -16]) {
    const star = drawing(icons.star);
    star.classList.add("path-spark");
    here.append(star);
    const rad = angle * Math.PI / 180;
    const dx = Math.cos(rad) * size * .85;
    const dy = Math.sin(rad) * size * .88;
    const flash = animateFrames(star, [
      { opacity: 0, transform: "scale(.2)" },
      { opacity: 1, transform: `translate(${dx}px, ${dy}px) rotate(35deg)`, offset: .46 },
      { opacity: 0, transform: `translate(${dx * 1.2}px, ${dy + 7}px) rotate(95deg) scale(.4)` },
    ], { delay: impact, duration: 460, fill: "backwards", easing: "ease-out" });
    flash.onfinish = flash.oncancel = () => star.remove();
  }
}

export function renderPath(container, steps, history, { full = false, move = false, goal = "", level = 1, planned = false } = {}) {
  const current = steps.length;
  const next = planned ? "game" : nextStep(current, history, Date.now(), level);
  const title = goal || `Runda ${current + 1} · ${goals[next]}`;
  container.replaceChildren(span("path-heading", title));
  if (full) {
    const details = span("stamp-detail");
    details.setAttribute("role", "status");
    details.hidden = true;
    for (let first = 0; first <= current; first += 5) {
      container.append(strip(first, steps, next, details, planned));
    }
  } else {
    container.append(strip(Math.max(0, current - 2), steps, next, null, planned));
  }
  if (move && current && !full && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    hopToNextPoint(container.querySelector(".here"));
  }
}

export function renderBadges(container, earned) {
  const symbols = { first: "check", perfect: "star", rule: "new", fixed: "review", ten: "challenge" };
  container.replaceChildren(...earned.map(id => {
    const badge = document.createElement("li");
    badge.append(drawing(icons[symbols[id]]), titles[id]);
    return badge;
  }));
  container.hidden = !earned.length;
}
