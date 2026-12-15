import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreferencesStorage } from '../../src/public/quiz/storage.js';
function preferences() {
  const values = new Map();
  let reject = false;
  return { values, fail: value => reject = value,
    async keys() { return { keys: [...values.keys()] }; },
    async get({ key }) { return { value: values.get(key) ?? null }; },
    async set({ key, value }) { await new Promise(resolve => setImmediate(resolve)); if (reject) throw Error('disk'); values.set(key, value); },
    async remove({ key }) { if (reject) throw Error('disk'); values.delete(key); },
  };
}
test('zapis rund i ustawień przeżywa nową instancję adaptera oraz aktualizację kodu', async () => {
  const native = preferences();
  native.values.set('ortografia-runda-v1:old', '{"score":4}');
  const first = createPreferencesStorage(native); await first.initialize();
  assert.equal(first.getItem('ortografia-runda-v1:old'), '{"score":4}');
  first.setItem('round', '1'); first.setItem('round', '2'); first.setItem('ortolama-haptics', 'off');
  await first.flush();
  const updated = createPreferencesStorage(native); await updated.initialize();
  assert.equal(updated.getItem('round'), '2');
  assert.equal(updated.getItem('ortolama-haptics'), 'off');
  assert.equal(updated.getItem('ortografia-runda-v1:old'), '{"score":4}');
});
test('awaria magazynu jest widoczna, a ponowienie zachowuje najnowszy stan', async () => {
  const native = preferences(); const alerts = [];
  const store = createPreferencesStorage(native, error => alerts.push(Boolean(error)));
  await store.initialize(); native.fail(true);
  store.setItem('round', '1'); await assert.rejects(store.flush());
  assert.ok(alerts.includes(true)); assert.equal(store.getItem('round'), '1');
  store.setItem('round', '2'); native.fail(false); await store.flush();
  assert.equal(native.values.get('round'), '2'); assert.equal(alerts.at(-1), false);
  store.removeItem('round'); await store.flush(); assert.ok(!native.values.has('round'));
});

test('starszy WebKit: identyfikatory rund i animacje bez nowych API', async () => {
  const { roundId, isFocusVisible, animateFrames, configurePlatform } = await import('../../src/public/quiz/platform.js');
  const oldCrypto = globalThis.crypto;
  Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:array=>oldCrypto.getRandomValues(array)}});
  try {
    const ids = new Set(Array.from({length:100},()=>roundId()));
    assert.equal(ids.size,100); assert.match([...ids][0],/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    const element = {matches(){throw Error('selector')}, animate(frames){return frames}};
    globalThis.document = {activeElement:element}; globalThis.CSS = {supports:()=>false};
    assert.equal(isFocusVisible(element),true);
    configurePlatform({native:true});
    assert.equal(animateFrames(element,[{translate:'0 9px',rotate:'3deg',scale:.9}],{} )[0].transform,'translate(0, 9px) rotate(3deg) scale(0.9)');
    configurePlatform({native:false});
  } finally { Object.defineProperty(globalThis,'crypto',{value:oldCrypto}); delete globalThis.document; delete globalThis.CSS; }
});
