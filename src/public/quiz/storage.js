// Wspólny kontrakt zapisu. iOS ustawia adapter przed załadowaniem gry.
// Identyfikatory rund i wersja schematu pozwolą dodać synchronizację później.
let adapter = null;
export const appStorage = {
  getItem(key) { return adapter ? adapter.getItem(key) : localStorage.getItem(key); },
  setItem(key, value) { return adapter ? adapter.setItem(key, String(value)) : localStorage.setItem(key, String(value)); },
  removeItem(key) { return adapter ? adapter.removeItem(key) : localStorage.removeItem(key); },
  keys() { return adapter ? adapter.keys() : Object.keys(localStorage); },
  flush() { return adapter ? adapter.flush() : Promise.resolve(); },
};
export function useStorageAdapter(value) { adapter = value; }

export function createPreferencesStorage(preferences, report = () => {}) {
  const cache = new Map();
  const pending = new Map();
  let writing = Promise.resolve();
  let failed = false;
  const enqueue = () => {
    writing = writing.catch(() => {}).then(async () => {
      for (const [key, value] of [...pending]) {
        try {
          if (value === null) await preferences.remove({ key });
          else await preferences.set({ key, value });
          if (pending.get(key) === value) pending.delete(key);
        } catch (error) {
          failed = true;
          report(error);
          throw error;
        }
      }
      if (failed) { failed = false; report(null); }
    });
    // UI może działać synchronicznie, ale błąd nigdy nie pozostaje ukryty.
    void writing.catch(() => {});
    return writing;
  };
  return {
    async initialize() {
      const { keys } = await preferences.keys();
      for (const key of keys) {
        const { value } = await preferences.get({ key });
        if (value !== null) cache.set(key, value);
      }
    },
    keys: () => [...cache.keys()],
    getItem: key => cache.get(key) ?? null,
    setItem(key, value) { cache.set(key, value); pending.set(key, value); enqueue(); },
    removeItem(key) { cache.delete(key); pending.set(key, null); enqueue(); },
    flush: enqueue,
  };
}
