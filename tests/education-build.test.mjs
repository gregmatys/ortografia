import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lessons } from "../src/public/quiz/education/catalog.js";
import { stories } from "../src/public/quiz/education/stories.js";

test("Program jest dostępny wyłącznie w wariancie testowym", t => {
  const root = mkdtempSync(join(tmpdir(), "ortolama-flags-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const target of ["test", "www", "ios"]) {
    const dir = join(root, target);
    execFileSync(process.execPath, ["build.mjs"], { env: {
      ...process.env, OUTPUT: dir, ORTOLAMA_TARGET: target, ORTOLAMA_EDUCATION: "1",
    } });
    const read = name => readFileSync(join(dir, name), "utf8");
    assert.equal(existsSync(join(dir, "lekcje.html")), target === "test");
    assert.equal(existsSync(join(dir, "quiz/education")), target === "test");
    assert.equal(read("quiz/app.js").includes("createEducation"), target === "test");
    assert.equal(existsSync(join(dir, "quiz/education/lesson-preview.js")), target === "test");
    assert.equal(read("quiz/app.js").includes("statystyki.runda"), target === "www");
    if (target !== "ios") assert.equal(read("ortolama-sw.js").includes("self.testSite = true"), target === "test");
    if (target === "test") {
      assert.match(read("index.html"), /education\/view\.css\?v=[0-9a-f]{12}/);
      const offline = JSON.parse(read("ortolama-sw.js").match(/self\.gameFiles = (\[.*\]);/)[1]);
      assert.ok(offline.includes("/lekcje.html"));
      assert.match(read("index.html"), /education\/tablet\.css\?v=[0-9a-f]{12}/);
      assert.ok(offline.includes("/quiz/education/tablet.css"));
      for (const f of ["design.js", "icons.js", "journey.js", "lesson-index.css", "view.js", "view.css", "lesson-preview.js", "catalog.js", "planner.js", "progress.js", "skills.js", "boards.js", "stories.js", "story-view.js", "dictation.js"]) {
        assert.ok(offline.includes("/quiz/education/" + f));
      }
      for (const lesson of lessons.filter(l => l.intro)) {
        assert.ok(offline.includes(`/quiz/education/intro-audio/${lesson.id}.mp3`));
      }
      for (const story of stories) {
        assert.ok(offline.includes(`/quiz/education/story-audio/${story.id}/full.mp3`));
        for (const [index] of story.sentences.entries()) {
          assert.ok(offline.includes(`/quiz/education/story-audio/${story.id}/sentence-${index + 1}.mp3`));
        }
      }
      assert.doesNotMatch(offline.join(" "), /pomiar|\/family\/|\/api\/|\/admin\//);
    }
  }
});
