// Z licznikiem wymieniamy wyłącznie kody zadań i opcji. Żadnego stanu gracza.
export function idZadania(q) {
  return q.topicId + ':' + (q.pair ? q.options.join('/') : q.before + '[' + q.answer + ']' + q.after);
}

// Tylko znane źródła i kampanie. Pozostałe wartości zostają w przeglądarce.
const domains = [
  ['google', 'google.pl', 'google.com'], ['bing', 'bing.com'], ['duckduckgo', 'duckduckgo.com'],
  ['facebook', 'facebook.com', 'fb.com'], ['instagram', 'instagram.com'], ['youtube', 'youtube.com', 'youtu.be'],
  ['tiktok', 'tiktok.com'], ['chatgpt', 'chatgpt.com'], ['librus', 'librus.pl'],
  ['vulcan', 'vulcan.net.pl'], ['teams', 'teams.microsoft.com'], ['messenger', 'messenger.com'],
  ['whatsapp', 'whatsapp.com'], ['alias', 'ortografia.edu.pl'],
];
export const sources = [...domains.map(([name]) => name), 'newsletter', 'szkola', 'rodzice', 'qr', 'inne', 'brak'];
export const campaigns = ['start', 'rodzice', 'nauczyciele', 'szkola', 'lekcja', 'ulotka', 'inne'];
export const media = ['social', 'email', 'referral', 'qr', 'organic', 'cpc', 'print', 'inne'];

export function wejscie(url, referrer) {
  const page = new URL(url);
  const code = (key, values) => {
    const value = page.searchParams.get('utm_' + key)?.trim().toLowerCase();
    return value ? (values.includes(value) ? value : 'inne') : '';
  };
  let source = code('source', sources);
  if (!source && referrer) {
    try {
      const host = new URL(referrer).hostname;
      if (host !== page.hostname) {
        source = domains.find(([, ...sites]) => sites.some(s => host === s || host.endsWith('.' + s)))?.[0] ?? 'inne';
      }
    } catch { /* brak użytecznej informacji */ }
  }
  return { source: source || 'brak', campaign: code('campaign', campaigns), medium: code('medium', media) };
}

async function wyslij(event) {
  try {
    // Kompilacje osadzone w aplikacji mobilnej lub na innych domenach nie wysyłają statystyk.
    if (location.origin !== 'https://ortolama.pl' &&
        !(location.protocol === 'http:' && ['localhost','127.0.0.1'].includes(location.hostname))) return;
    const body = JSON.stringify({ ...event, nonce: crypto.randomUUID() });
    const send = () => fetch('/api/pomiar.php', {
      method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'strict-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body,
    });
    const result = await send().catch(() => null);
    if (!result || result.status >= 500) await send();
  } catch { /* Przerwa w pomiarze nie blokuje quizu. */ }
}

export function licznik(send = wyslij) {
  let round, first = true, started, hint, question, answered = true, source;
  const interrupt = () => { if (document.hidden) started = null; };
  return {
    otwarcie() {
      if (source) return;
      source = wejscie(location.href, document.referrer);
      document.addEventListener('visibilitychange', interrupt);
      send({ type: 'visit', ...source });
    },
    runda(topic, mode, level, review, length, resuming = false) {
      // Powtórka dziedziczy poziom rundy, w której wystąpiła pomyłka.
      const tier = review ? level ?? round?.level : level;
      round = { topic, mode, level: tier ?? 0, review, length };
      if (!resuming) send({ type: 'start', ...round });
    },
    pytanie(q) {
      question = q;
      hint = false;
      answered = false;
      started = document.hidden ? null : performance.now();
    },
    podpowiedz() { hint = true; },
    odpowiedz(choice, index) {
      if (answered) return;
      answered = true;
      const elapsed = started === null ? null : Math.round(performance.now() - started);
      const ms = elapsed !== null && elapsed >= 0 && elapsed <= 120000 ? elapsed : null;
      send({ type: 'answer', ...round, task: idZadania(question), choice, hint, ms, index,
        ...(first ? source : {}) });
      first = false;
    },
  };
}

export const statystyki = licznik();
