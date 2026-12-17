const linkKey = "ortolama-family-device-v1";
export const syncPrefix = "ortolama-family-sent-v1:";
export const deviceApi = "/api/postepy-urzadzenia.php";

export async function familyRequest(endpoint, action, settings = {}) {
  const { data } = settings;
  const response = await fetch(`${endpoint}?akcja=${action}`, {
    method: data === undefined ? "GET" : "POST",
    credentials: "same-origin",
    mode: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout?.(8000),
    ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  if (!response.ok) throw Object.assign(new Error(), { status: response.status });
  return response.json();
}

export function currentLink() {
  try { return localStorage.getItem(linkKey); }
  catch { return null; }
}

export function forgetLink() {
  try {
    localStorage.removeItem(linkKey);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(syncPrefix)) localStorage.removeItem(key);
    }
  } catch { /* Pamięć lokalna jest niedostępna. */ }
}

export async function linkedDevice() {
  try { return await familyRequest(deviceApi, "stan"); }
  catch (error) {
    if (error.status !== 401) throw error;
    forgetLink();
    return null;
  }
}

export function checkDeviceStorage() {
  try {
    const probe = linkKey + "-probe";
    localStorage.setItem(probe, "");
    localStorage.removeItem(probe);
  } catch { throw Object.assign(new Error(), { status: 507 }); }
}

function rememberDevice(id) {
  const previous = currentLink();
  try { localStorage.setItem(linkKey, id); }
  catch { throw Object.assign(new Error(), { status: 507 }); }
  if (previous && previous !== id) {
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(syncPrefix + previous + ":")) localStorage.removeItem(key);
      }
    } catch { /* Uporządkowanie starych potwierdzeń jest opcjonalne. */ }
  }
}

export async function pairDevice(code) {
  checkDeviceStorage();
  const { id } = await familyRequest(deviceApi, "polacz", { data: { code, timestamp: Date.now() } });
  rememberDevice(id);
}

export async function receivePairing(id) {
  checkDeviceStorage();
  const result = await familyRequest(deviceApi, "odbierz-polaczenie", { data: { id, timestamp: Date.now() } });
  if (result.ok) rememberDevice(result.id);
  return result.ok;
}
