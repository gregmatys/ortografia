export function suma(rows, key) {
  return rows.reduce((v,r) => v + (r[key] || 0), 0);
}

// Histogram czasu ma rozdzielczość 100 ms. Łączymy rozkłady, a nie mediany dzienne.
export function mediana(times) {
  const ticks = Object.keys(times).map(Number).sort((a,b) => a-b);
  const n = ticks.reduce((v,i)=>v+times[i],0);
  if (!n) return null;
  let left = null, position = 0;
  for (const tick of ticks) {
    position += times[tick];
    if (left === null && position >= n/2) left = tick;
    if (position > n/2) return (left + tick) / 20;
  }
  return null;
}

export function zadania(data, filter) {
  const groups = new Map();
  for (const t of data.tasks) {
    const q = data.bank[t.id];
    if (!q || (filter.mode && t.mode !== filter.mode) ||
        (filter.level && String(t.level) !== filter.level) ||
        (filter.topic && filter.topic !== q.topic)) continue;
    if (!groups.has(t.id)) {
      groups.set(t.id, {id:t.id, ...q, n:0, errors:0, reviews:0, fixed:0, hints:0,
        hintErrors:0, sumMs:0, timed:0, wrong:{}, times:{}});
    }
    const row = groups.get(t.id);
    for (const key of ['n','errors','reviews','fixed','hints','hintErrors','sumMs','timed']) row[key] += t[key] || 0;
    for (const key of ['times','wrong']) {
      for (const [k,v] of Object.entries(t[key] || {})) row[key][k] = (row[key][k] || 0)+v;
    }
  }
  return Array.from(groups.values(), row => ({
    ...row, rate: row.n ? row.errors/row.n : null, help: row.n ? row.hints/row.n : null,
    median:mediana(row.times), mean:row.timed ? row.sumMs/row.timed/1000 : null,
    repeat:row.reviews ? row.fixed/row.reviews : null,
    mistake:Object.entries(row.wrong).sort((a,b)=>b[1]-a[1])[0]?.[0] || '',
  }));
}

export function szukaj(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ł','l').trim();
}

export function tabela(rows, filter) {
  const {sort,dir,small,query} = filter;
  const term = szukaj(query);
  return rows.filter(r => (small || r.n >= 100) && szukaj(r.word).includes(term)).sort((a,b) => {
    const x = a[sort], y = b[sort];
    if ((x === null) !== (y === null)) return x === null ? 1 : -1;
    const cmp = typeof x === 'string' ? x.localeCompare(y,'pl') : x-y;
    return cmp*dir || b.n-a.n || a.word.localeCompare(b.word,'pl');
  });
}
