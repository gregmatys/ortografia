// Po zmianie nagrań Kropki uruchom: node scripts/kropka-speech.mjs (wymaga ffmpeg).
// Liczymy otwarcie ust w odstępach 1/12 s. Gra nie dekoduje nagrań drugi raz.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../src/public/quiz/", import.meta.url));
const fps = 12;
const samples = 1000;
const tracks = {};
for (const dir of ["kropka-magdalena", "education/intro-audio"]) {
  const folder = join(root, dir);
  if (!existsSync(folder)) continue;
  const files = readdirSync(folder, { recursive:true }).filter(name => name.endsWith(".mp3")).sort();
  for (const name of files) {
    const pcm = execFileSync("ffmpeg", ["-loglevel","error","-i",join(folder,name),
      "-ac","1","-ar",String(fps * samples),"-f","s16le","-"]);
    const levels = [];
    for (let i = 0; i < pcm.length; i += samples * 2) {
      let power = 0;
      for (let j=i; j<Math.min(pcm.length, i+samples*2); j+=2) power += pcm.readInt16LE(j) ** 2;
      levels.push(Math.sqrt(power / samples));
    }
    const peak = Math.max(1, ...levels);
    // Cztery stopnie od domknięcia do szerokiego uśmiechu. Cisza też ma swoją klatkę.
    const frames = levels.map(level => level < peak*.08 ? 1 : level < peak*.28 ? 2 : level < peak*.61 ? 3 : 4);
    tracks[(dir + "/" + name).normalize("NFC")] = frames.join("");
  }
}
writeFileSync(join(root, "kropka-speech.js"), "// Wygenerowano przez scripts/kropka-speech.mjs\n" +
  "export const fps = " + fps + ";\nexport const tracks = " + JSON.stringify(tracks, null, 2) + ";\n");
console.log(Object.keys(tracks).length + " nagrań Kropki");
