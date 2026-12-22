import { createStore } from '../lib/store';
import { storage } from '../lib/storage';
import { defaultWeekStart } from '../lib/date';
import type { KoofrSettings, LocalSettings } from '../types';
import { asAppearance } from '../lib/appearance';

const KEY = 'planner.settings.v1';

export const DEFAULT_SETTINGS: LocalSettings = {
  koofr: { enabled: false, email: '', password: '', folder: 'Planner' },
  appearance: 'system',
  icsProxy: '',
  weekStartsOn: 1,
  dayStartHour: 7,
  defaultDuration: 30,
};

export const settings = createStore<LocalSettings>({ ...DEFAULT_SETTINGS, weekStartsOn: defaultWeekStart() });

let persist = true;

export function loadSettings(enablePersist = true) {
  persist = enablePersist;
  if (!persist) return;
  try {
    const raw = storage.get(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<LocalSettings>;
    settings.set((s) => ({ ...s, ...saved, appearance: asAppearance(saved.appearance), koofr: { ...s.koofr, ...(saved.koofr ?? {}) } }));
  } catch {
    /* ignore corrupt settings */
  }
}

settings.subscribe(() => {
  if (persist) storage.set(KEY, JSON.stringify(settings.get()));
});

export function updateSettings(patch: Partial<LocalSettings>) {
  settings.set((s) => ({ ...s, ...patch }));
}

export function updateKoofr(patch: Partial<KoofrSettings>) {
  settings.set((s) => ({ ...s, koofr: { ...s.koofr, ...patch } }));
}
