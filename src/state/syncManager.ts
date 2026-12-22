import { syncWithKoofr } from '../lib/koofrSync';
import type { KoofrError } from '../lib/koofr';
import { fmtTime } from '../lib/date';
import { applySynced, data, exportDoc } from './data';
import { settings, updateKoofr } from './settings';
import { setUi, ui } from './ui';
import { refreshCalendars } from './calendarManager';
import type { KoofrSettings, SyncStatus } from '../types';

const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000;

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Set after a login error so a wrong password doesn't keep hitting Koofr. Cleared by Sync now or new credentials. */
let paused = false;

function setStatus(sync: SyncStatus) {
  setUi({ sync });
}

function configured() {
  const k = settings.get().koofr;
  return k.enabled && !!k.email.trim() && !!k.password.trim();
}

export function cooldownActive(k: KoofrSettings = settings.get().koofr): boolean {
  return !!k.cooldownUntil && k.cooldownUntil > Date.now();
}

export function cooldownMessage(until: number): string {
  return `Koofr is limiting sign-in attempts. Sync is available again at ${fmtTime(new Date(until))}. Check the app password in the meantime.`;
}

/** Background syncs only use credentials that have worked before, and never during a Koofr cool-down. */
function canAutoSync() {
  const k = settings.get().koofr;
  return configured() && !!k.verified && !paused && !cooldownActive(k);
}

export function scheduleSync(delay = 2500) {
  clearTimeout(timer);
  if (!canAutoSync()) return;
  timer = setTimeout(() => void syncNow(), delay);
}

/** `manual` = the user pressed Sync now / Connect. Only manual syncs may try unverified credentials. */
export async function syncNow(manual = false): Promise<boolean> {
  clearTimeout(timer);
  if (!configured()) {
    setStatus({ state: 'off' });
    return false;
  }
  const k = settings.get().koofr;
  const prev = ui.get().sync;
  if (cooldownActive(k)) {
    setStatus({ state: 'error', lastSync: prev.lastSync, message: cooldownMessage(k.cooldownUntil!) });
    return false;
  }
  if (!manual && (!k.verified || paused)) return false;
  if (manual) paused = false;
  if (running) {
    again = true;
    return false;
  }
  running = true;
  setStatus({ ...prev, state: 'syncing' });
  const revAtStart = data.get().rev;
  let ok = false;
  try {
    const { doc, authMode } = await syncWithKoofr(k, exportDoc());
    applySynced(doc);
    const now = settings.get().koofr;
    if (!now.verified || now.authMode !== authMode || now.cooldownUntil) updateKoofr({ verified: true, authMode, cooldownUntil: 0 });
    setStatus({ state: 'ok', lastSync: Date.now() });
    void refreshCalendars();
    ok = true;
    if (data.get().rev !== revAtStart) again = true;
  } catch (e) {
    const err = e as KoofrError;
    let message = err.message;
    if (err.status === 429) {
      const until = Date.now() + (err.retryAfterMs || DEFAULT_COOLDOWN_MS);
      updateKoofr({ cooldownUntil: until });
      message = cooldownMessage(until);
    } else if (err.status === 401 || err.status === 403) {
      paused = true;
      updateKoofr({ verified: false });
    }
    setStatus({ state: 'error', lastSync: prev.lastSync, message });
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync(800);
    }
  }
  return ok;
}

const credKey = (k: KoofrSettings) => `${k.email.trim()}\n${k.password.trim()}`;

export function startSyncManager() {
  let lastRev = data.get().rev;
  data.subscribe(() => {
    const rev = data.get().rev;
    if (rev !== lastRev) {
      lastRev = rev;
      scheduleSync();
    }
  });
  let lastCred = credKey(settings.get().koofr);
  settings.subscribe(() => {
    const k = settings.get().koofr;
    const key = credKey(k);
    if (key !== lastCred) {
      // New email/password: forget what worked; they must succeed once via Sync now before background syncs resume.
      lastCred = key;
      paused = false;
      if (k.verified || k.authMode) updateKoofr({ verified: false, authMode: undefined });
    }
    if (!configured() && ui.get().sync.state !== 'off') setStatus({ state: 'off' });
  });
  const k = settings.get().koofr;
  if (!configured()) setStatus({ state: 'off' });
  else if (cooldownActive(k)) setStatus({ state: 'error', message: cooldownMessage(k.cooldownUntil!) });
  else setStatus({ state: 'idle' });
  scheduleSync(500);
  setInterval(() => scheduleSync(0), 3 * 60 * 1000);
  const onWake = () => {
    if (document.visibilityState === 'visible') scheduleSync(300);
  };
  document.addEventListener('visibilitychange', onWake);
  window.addEventListener('focus', onWake);
  window.addEventListener('online', onWake);
}
