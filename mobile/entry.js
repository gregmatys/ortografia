import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { appStorage, createPreferencesStorage, useStorageAdapter } from '../src/public/quiz/storage.js';
import { configurePlatform } from '../src/public/quiz/platform.js';

const Native = registerPlugin('OrtoLamaNative');
const status = document.querySelector('#ios-storage-error');
const boot = document.querySelector('#ios-boot');
function reportStorage(error) {
  status.hidden = !error;
}
async function start() {
  if (!Capacitor.isNativePlatform()) throw new Error('Ten pakiet wymaga aplikacji iOS.');
  await Preferences.configure({ group: 'OrtoLama' });
  const storage = createPreferencesStorage(Preferences, reportStorage);
  await storage.initialize();
  useStorageAdapter(storage);
  configurePlatform({
    native: true,
    feedback(correct) {
      if (appStorage.getItem('ortolama-haptics') === 'off') return;
      // Delikatny impuls; brak silnika haptycznego na iPadzie jest normalny.
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    },
    speak: text => Native.speak({ text }),
    stopSpeech() { void Native.stopSpeech().catch(() => {}); },
  });
  const haptics = document.querySelector('#ios-haptics');
  haptics.checked = appStorage.getItem('ortolama-haptics') !== 'off';
  haptics.addEventListener('change', () => appStorage.setItem('ortolama-haptics', haptics.checked ? 'on' : 'off'));
  document.querySelector('#ios-storage-retry').addEventListener('click', () => {
    void appStorage.flush().catch(() => {});
  });
  document.querySelector('#ios-privacy-open').addEventListener('click', () => {
    window.dispatchEvent(new Event('ortolama:suspend'));
    document.querySelector('#ios-privacy').hidden = false;
    document.querySelector('#ios-privacy-close').focus();
  });
  document.querySelector('#ios-privacy-close').addEventListener('click', () => {
    document.querySelector('#ios-privacy').hidden = true;
    document.querySelector('#ios-privacy-open').focus();
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin && (url.protocol === 'https:' || url.protocol === 'http:')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.dispatchEvent(new Event('ortolama:suspend'));
      void Native.openExternal({ url: url.href }).catch(() => {});
    }
  }, true);
  await App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) window.dispatchEvent(new Event('ortolama:suspend'));
  });
  // import() gwarantuje odczyt Preferences przed inicjalizacją historii i ustawień.
  await import('../dist-ios/quiz/app.js');
  boot.hidden = true;
}
start().catch(error => {
  console.error('Nie można uruchomić OrtoLamy:', error.message);
  document.querySelector('#ios-boot-message').textContent = 'Nie udało się odczytać zapisu gry. Spróbuj ponownie.';
  const retry = document.querySelector('#ios-boot-retry');
  retry.hidden = false;
  retry.addEventListener('click', () => location.reload());
});
