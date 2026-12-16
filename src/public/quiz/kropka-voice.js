import { platform } from "./platform.js";
// Jedna kolejka dla reakcji w trakcie gry i komentarza po rundzie.
// Przerwanie usuwa także nasłuch końca poprzedniego nagrania.
export function createKropkaVoice(player) {
  let current = null;

  function stop() {
    current?.abort();
    current = null;
  }

  async function play(lines) {
    stop();
    const request = new AbortController();
    current = request;
    for (const [index, line] of lines.entries()) {
      // Po komentarzu daj odtwarzaczowi zakończyć poprzedni plik przed wskazówką.
      if (index && !request.signal.aborted) await new Promise(resolve => window.setTimeout(resolve, 300));
      if (request.signal.aborted) break;
      await playLine(player, line, request.signal);
    }
    if (current === request) current = null;
  }

  return { play, stop };
}

// Syntezator przeczytałby np. „rz” tak samo jak „ż”.
function pronounceSpelling(text) {
  return text
    .replace(/„ó”(?:\s+z\s+kreską)?/gu, "o z kreską")
    .replace(/„u”(?:\s+otwarte)?/gu, "u otwarte")
    .replace(/„ż”(?:\s+z\s+kropką)?/gu, "zet z kropką")
    .replaceAll("„rz”", "er zet")
    .replaceAll("„ch”", "ce ha")
    .replaceAll("„h”", "ha");
}

function playLine(player, { url, text }, signal) {
  return new Promise(resolve => {
    let finished = false;
    let speech;
    // Nawet zawieszone odtwarzanie nie powinno zatrzymać rundy.
    const timeout = window.setTimeout(finish, 16000);
    signal.addEventListener("abort", finish, { once: true });

    function detachAudio() {
      player.removeEventListener("ended", finish);
      player.removeEventListener("error", readText);
      if (!player.paused) player.pause();
    }

    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", finish);
      detachAudio();
      if (platform.native) platform.stopSpeech();
      if (speech) {
        speech.onend = speech.onerror = null;
        window.speechSynthesis.cancel();
      }
      resolve();
    }

    function readText() {
      if (finished || speech) return;
      detachAudio();
      if (platform.speak) {
        void platform.speak(pronounceSpelling(text)).then(finish, finish);
        return;
      }
      const synth = window.speechSynthesis;
      if (!text || !synth || !window.SpeechSynthesisUtterance) return finish();
      try {
        const voices = synth.getVoices();
        const polish = voices.find(voice => /^pl(-|$)/i.test(voice.lang));
        if (voices.length && !polish) return finish();
        speech = new window.SpeechSynthesisUtterance(pronounceSpelling(text));
        speech.lang = "pl-PL";
        if (polish) speech.voice = polish;
        speech.rate = .92;
        speech.onend = speech.onerror = finish;
        synth.speak(speech);
      } catch {
        finish();
      }
    }

    if (!url) return readText();
    player.addEventListener("ended", finish, { once: true });
    player.addEventListener("error", readText, { once: true });
    player.src = url;
    player.play().catch(error => {
      if (finished || speech) return;
      if (error.name === "NotAllowedError" || error.name === "AbortError") finish();
      else readText();
    });
  });
}
