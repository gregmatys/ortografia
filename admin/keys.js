const $ = selector => document.querySelector(selector);
const dialog = $('#keys');
const csrf = $('input[name="csrf"]');
const status = $('#key-status');
const supported = window.isSecureContext && window.PublicKeyCredential && navigator.credentials;
const keyButton = $('#use-key');
const next = $('main')?.dataset.next === '/admin/?raport=tydzien' ? '/admin/?raport=tydzien' : '/admin/';
const mac = /Mac/.test(navigator.platform) && (navigator.maxTouchPoints || 0) < 2;
const decode = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
const encode = value => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');

async function request(action, fields = {}) {
  const response = await fetch('/admin/?passkey='+action, {
    method:'POST', credentials:'same-origin', mode:'same-origin', cache:'no-store',
    body:new URLSearchParams({csrf:csrf.value, ...fields}),
  });
  if (!response.ok) throw Object.assign(new Error(), {status:response.status});
  return response.json();
}

let busy = false;
async function perform(action) {
  if (busy) return;
  busy = true;
  status.textContent = '';
  const buttons = dialog ? dialog.querySelectorAll('button:not(.close)') : [$('#use-key')];
  for (const button of buttons) button.disabled = true;
  try {
    await action();
  } catch (error) {
    if (error.status === 401) return location.replace(next);
    if (dialog && error.status === 428) setFresh(false);
    const messages = {
      NotAllowedError:'Nie potwierdzono operacji. Spróbuj ponownie lub użyj hasła.',
      InvalidStateError:'Ten klucz jest już dodany.',
      AbortError:'Anulowano operację.',
      SecurityError:'Sprawdź, czy korzystasz z właściwego adresu panelu i HTTPS.',
      NotSupportedError:'To urządzenie nie obsługuje wymaganego klucza dostępu.',
      403:'Nie udało się potwierdzić klucza. Odśwież stronę i spróbuj ponownie.',
      409:'Odśwież stronę, aby sprawdzić aktualny stan kluczy.',
      422:'Nieprawidłowe hasło do panelu.',
      428:dialog ? 'Potwierdź ponownie hasło do panelu.' : 'Upłynął czas na zapis klucza. Otwórz panel i wybierz „Klucze dostępu”.',
      429:'Za dużo prób. Spróbuj ponownie za 10 minut.',
    };
    status.textContent = messages[error.status ?? error.name] ?? 'Operacja nie powiodła się. Sprawdź połączenie i spróbuj ponownie.';
  } finally {
    busy = false;
    for (const button of buttons) button.disabled = false;
  }
}

async function authenticate(create) {
  const action = create ? 'register' : 'login';
  const publicKey = await request(action+'-options');
  publicKey.challenge = decode(publicKey.challenge);
  if (create) {
    publicKey.user.id = decode(publicKey.user.id);
    for (const key of publicKey.excludeCredentials) key.id = decode(key.id);
    if (dialog && !dialog.open) return;
  }
  const credential = create ? await navigator.credentials.create({publicKey})
                            : await navigator.credentials.get({publicKey});
  if (!credential || credential.type !== 'public-key') throw new Error();
  const response = credential.response;
  const fields = {rawId:encode(credential.rawId), clientDataJSON:encode(response.clientDataJSON)};
  if (create) {
    const data = await request(action, {...fields, attestationObject:encode(response.attestationObject)});
    if (!dialog) return location.replace(next);
    render(data);
    status.textContent = 'Klucz dodany. Możesz go użyć przy kolejnym logowaniu.';
  } else {
    await request(action, {...fields, authenticatorData:encode(response.authenticatorData),
      signature:encode(response.signature), userHandle:encode(response.userHandle)});
    location.replace(next);
  }
}

function setFresh(fresh) {
  $('#key-confirm').hidden = fresh;
  $('#add-key').hidden = !fresh || !supported;
  for (const button of dialog.querySelectorAll('#key-list button')) button.hidden = !fresh;
}

function render(data) {
  csrf.value = data.csrf;
  $('#key-list').replaceChildren();
  $('#key-empty').hidden = data.keys.length > 0;
  for (const key of data.keys) {
    const item = document.createElement('li');
    const info = document.createElement('div');
    const label = 'Klucz ' + key.id.slice(0,6).toUpperCase();
    info.textContent = label;
    const dates = document.createElement('small');
    dates.textContent = 'Dodano ' + key.created + (key.used ? ' · Ostatnie logowanie ' + key.used : '');
    info.append(dates);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Usuń';
    remove.setAttribute('aria-label','Usuń '+label.toLowerCase());
    remove.onclick = () => {
      if (!confirm('Usunąć '+label.toLowerCase()+'? Ten klucz straci dostęp do panelu na wszystkich urządzeniach.')) return;
      perform(async () => {
        render(await request('remove',{id:key.id}));
        status.textContent = 'Usunięto dostęp tego klucza do panelu.';
      });
    };
    item.append(info,remove);
    $('#key-list').append(item);
  }
  setFresh(data.fresh);
}

if (dialog) {
  $('#manage-keys').hidden = false;
  $('#key-unsupported').hidden = Boolean(supported);
  $('#manage-keys').onclick = () => {
    dialog.showModal();
    perform(async () => render(await request('list')));
  };
  dialog.onclose = () => { $('#key-password').value = ''; };
  $('#add-key').onclick = () => perform(() => authenticate(true));
  $('#key-confirm').onsubmit = event => {
    event.preventDefault();
    perform(async () => {
      const field = $('#key-password');
      const confirmation = request('confirm',{password:field.value});
      field.value = '';
      render(await confirmation);
      status.textContent = 'Hasło potwierdzone. Możesz teraz zmienić klucze.';
    });
  };
} else if (keyButton && supported) {
  const enroll = keyButton.dataset.action === 'register';
  const label = $('#key-label');
  if (mac) label.textContent = enroll ? 'Włącz Touch ID' : 'Zaloguj się przez Touch ID';
  keyButton.onclick = () => perform(() => authenticate(enroll));
  const keyLogin = $('#key-login');
  keyLogin.hidden = false;
  const toggle = $('#switch-login');
  const form = $('#password-login');
  if (toggle && form) {
    // Bez JS i na urządzeniach bez WebAuthn formularz hasła pozostaje dostępny.
    const switchMode = (usePassword, focus) => {
      form.hidden = !usePassword;
      keyLogin.hidden = usePassword;
      toggle.textContent = usePassword ? (mac ? 'Użyj Touch ID' : 'Użyj klucza dostępu') : 'Użyj hasła';
      toggle.setAttribute('aria-expanded', String(usePassword));
      status.textContent = '';
      if (focus) (usePassword ? $('#password') : keyButton).focus();
    };
    toggle.hidden = false;
    switchMode(Boolean(form.querySelector('[role=alert]')), false);
    toggle.onclick = () => { if (!busy) switchMode(form.hidden, true); };
  }
} else if ($('#method-name')) {
  if (!supported) $('.welcome').hidden = true;
  else if (mac) $('#method-name').textContent = 'Touch ID';
} else if (keyButton && keyButton.dataset.action === 'register') {
  location.replace(next);
}
