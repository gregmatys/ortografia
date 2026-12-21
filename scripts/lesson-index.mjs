// Granice działów wyznaczają stałe identyfikatory pierwszych lekcji.
const chapters = [
  ["o-start", "Ó i u", "roza"],
  ["h-start", "Ch i h", "chomik"],
  ["rz-start", "Rz i ż", "zaba"],
  ["story", "Historyjki i powtórki", "ksiazka"],
  ["n-czy-ni", "Zmiękczenia", "slimak"],
  ["a-nosowe", "Samogłoski nosowe", "zab"],
];

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function renderLessonIndex(template, lessons) {
  const starts = chapters.map(([first]) => lessons.findIndex(l => l.id === first));
  if (starts[0] !== 0 || starts.some((n, i) => i && n <= starts[i - 1])) {
    throw Error("Sprawdź kolejność działów na liście lekcji.");
  }
  const sections = chapters.map(([id, title, image], i) => {
    const rows = lessons.slice(starts[i], starts[i + 1]).map((lesson, j) => {
      const n = starts[i] + j + 1;
      return `<li><a id="lekcja-${n}" href="/?lekcja=${n}#lista" referrerpolicy="same-origin">
        <span class="number">${n}</span><span>${escapeHtml(lesson.title)}</span>
      </a></li>`;
    });
    return `<section aria-labelledby="${id}">
      <h2 id="${id}"><img width="40" height="40" src="/quiz/illustrations/${image}.webp" alt="">${title}</h2>
      <ol role="list" start="${starts[i] + 1}">${rows.join("\n")}</ol>
    </section>`;
  });
  return template.replace("<!-- count -->", lessons.length).replace("<!-- lessons -->", () => sections.join("\n"));
}
