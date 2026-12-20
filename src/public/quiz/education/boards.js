import { targets } from "./catalog.js";

// Ręcznie dobrane pary sprawdzone ze słownikiem Hunspell PL (dictionary-pl 2.0.0).
// Bez automatycznej podmiany liter, homofonów i nazw własnych.
export const misspellings = new Map(Object.entries({
  but: "bót", kubek: "kóbek", guzik: "gózik", kura: "kóra", król: "krul",
  góra: "gura", wróbel: "wrubel", królik: "krulik", ogórek: "ogurek",
  wóz: "wuz", kółko: "kułko", miód: "miud", dziób: "dziub",
  hak: "chak", hamak: "chamak", herbata: "cherbata", chleb: "hleb",
  chomik: "homik", chmura: "hmura", mucha: "muha", ucho: "uho", dach: "dah",
}));

// Zapisujemy pozycje, nigdy błędne formy. Po wznowieniu układ jest identyczny.
export function boards(slots, lesson, random) {
  if (lesson.mechanic !== "proof") return;
  for (const [i, slot] of slots.entries()) {
    if (slot.boardTarget === slot.targetId) continue;
    const pool = lesson.pool.filter(id => id !== slot.targetId);
    if (pool.length < 3) throw Error("Za mało przykładów");
    const board = [];
    while (board.length < 3) board.push(...pool.splice(Math.floor(random() * pool.length), 1));
    const previous = slots[i - 1];
    const avoid = previous?.board.indexOf(previous.targetId);
    const positions = [0, 1, 2, 3].filter(n => n !== avoid);
    board.splice(positions[Math.floor(random() * positions.length)], 0, slot.targetId);
    slot.board = board;
    slot.boardTarget = slot.targetId;
  }
}

export function proofWords(slot) {
  return slot.board.map(id => {
    const { word } = targets.get(id).question;
    return id === slot.targetId ? misspellings.get(word) : word;
  });
}
