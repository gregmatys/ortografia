import { fps, tracks } from "./kropka-speech.js";

// Zegar odtwarzacza uwzględnia pauzy i powtórzenia. Nie zmieniamy toru dźwięku.
export function followSpeech(audio, getFace, reducedMotion) {
  let face, timer;
  function stop() {
    clearTimeout(timer);
    if (!face) return;
    delete face.dataset.mouth;
    face.style.removeProperty("--mouth-frame");
    face = null;
  }

  function play() {
    stop();
    if (reducedMotion.matches || audio.paused || audio.ended || audio.muted || !audio.currentSrc) return;
    const path = decodeURIComponent(new URL(audio.currentSrc).pathname).normalize("NFC");
    const frames = tracks[path.split("/quiz/").pop()];
    if (!frames) return;
    face = getFace()?.querySelector(".kropka-motion");
    if (!face) return;
    function draw() {
      if (audio.paused || audio.ended || !face?.isConnected) return stop();
      const position = audio.currentTime * fps;
      const frame = frames[Math.floor(position)] ?? "1";
      if (face.dataset.mouth !== frame) {
        face.dataset.mouth = frame;
        face.style.setProperty("--mouth-frame", Number(frame) * 25 + "%");
      }
      timer = setTimeout(draw, Math.max(16, (Math.floor(position) + 1 - position) * 1000 / fps));
    }
    draw();
  }

  for (const event of ["playing", "volumechange"]) audio.addEventListener(event, play);
  for (const event of ["pause", "ended", "emptied", "error", "waiting", "seeking"]) audio.addEventListener(event, stop);
  reducedMotion.addEventListener?.("change", play);
}
