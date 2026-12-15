import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

// Sam pasek stanu oraz Dynamic Island potrafią być widoczne na pustym ekranie.
// Pomijamy marginesy i szukamy kontrastu między tłem a treścią gry.
const { width, height, data } = PNG.sync.read(readFileSync(process.argv[2]));
const samples = [];
for (let y = Math.floor(height * 0.15); y < height * 0.85; y += 8) {
  for (let x = Math.floor(width * 0.1); x < width * 0.9; x += 8) {
    const i = 4 * (y * width + x);
    samples.push((data[i] + data[i + 1] + data[i + 2]) / 3);
  }
}
samples.sort((a, b) => a - b);
const contrast = samples[Math.floor(samples.length * 0.98)] - samples[Math.floor(samples.length * 0.02)];
if (!(contrast > 30)) process.exitCode = 2;
