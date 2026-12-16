export const titles = {
  first: "Pierwsza runda",
  perfect: "Bez błędu",
  rule: "Pierwsza opanowana zasada",
  fixed: "Pięć poprawionych słów",
  ten: "Dziesięć rund",
};

export function achievements(rounds, history) {
  const earned = new Set();
  const finished = rounds.filter(r => r.finishedAt !== null && !r.review);
  if (finished.length) earned.add("first");
  if (finished.some(r => r.score === r.total)) earned.add("perfect");
  if (Object.values(history.rules).some(r => r.masteredAt != null)) earned.add("rule");
  if (Object.keys(history.fixed).length >= 5) earned.add("fixed");
  if (finished.length >= 10) earned.add("ten");
  // Zachowaj przyznane pieczątki również po późniejszej zmianie banku pytań.
  for (const round of rounds) {
    if (Array.isArray(round.earned)) for (const id of round.earned) {
      if (Object.keys(titles).includes(id)) earned.add(id);
    }
  }
  return [...earned];
}
