import { readFileSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { audioResponse } from '../../scripts/preview.mjs';

export async function namePlayer(page, name = 'Pola') {
  await page.locator('#new-profile-name').fill(name);
  await page.locator('#new-profile button[type=submit]').tap();
  await page.locator('#start-screen').waitFor({ state: 'visible' });
}

export function activeRoundKey(preferences) {
  const id = preferences.get('ortolama-profile-v1');
  return 'ortolama-active-round-v1' + (id ? ':' + id : '');
}

const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.mp3':'audio/mpeg', '.webp':'image/webp', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.ttf':'font/ttf', '.webmanifest':'application/manifest+json' };
export async function nativeHarness(browser, options = {}) {
  const preferences = options.preferences ?? new Map();
  const calls = [];
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 390, height: 844 }, isMobile: true, hasTouch: true, offline: true, ...options.context });
  const errors = [], external = [], missing = [];
  await context.exposeFunction('__nativeCall', async (plugin, method, args = {}) => {
    calls.push({ plugin, method, args });
    if (plugin === 'Preferences') {
      if (method === 'keys') return { keys: [...preferences.keys()] };
      if (method === 'get') return { value: preferences.get(args.key) ?? null };
      if (method === 'set') preferences.set(args.key, args.value);
      if (method === 'remove') preferences.delete(args.key);
    }
    return {};
  });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { bridge: {} } }, configurable: true });
    window.Capacitor = {
      PluginHeaders: [
        { name: 'Preferences', methods: ['configure','keys','get','set','remove'].map(name=>({name,rtype:'promise'})) },
        { name: 'Haptics', methods: [{name:'impact',rtype:'promise'}] },
        { name: 'OrtoLamaNative', methods: ['finishLaunch','speak','stopSpeech','openExternal'].map(name=>({name,rtype:'promise'})) },
        { name: 'App', methods: [{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'}] },
      ],
      nativePromise: (plugin, method, args) => window.__nativeCall(plugin, method, args),
      nativeCallback: (plugin, method, args, callback) => { window.__appState = callback; return 'listener'; },
    };
  });
  await localRoutes(context, 'dist-ios', external, missing);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://ortolama.test/');
  await page.locator('#ios-boot').waitFor({ state: 'hidden' });
  return { context, page, preferences, calls, errors, external, missing };
}
export async function localRoutes(context, folder, external, missing) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'ortolama.test') { external.push(url.href); return route.abort(); }
    const path = resolve(folder, '.'+(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!path.startsWith(resolve(folder)+'/') || !existsSync(path)) { missing.push(url.pathname); return route.fulfill({ status:404, body:'Brak zasobu' }); }
    const body = readFileSync(path);
    if (path.endsWith('.mp3')) return route.fulfill(audioResponse(body, route.request().headers().range));
    return route.fulfill({ body, contentType: types[extname(path)] ?? 'application/octet-stream' });
  });
}
