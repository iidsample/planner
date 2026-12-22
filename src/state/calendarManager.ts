import { fetchCalendar } from '../lib/ics';
import { canFetchFeeds } from '../lib/platform';
import { data, setCalendarEvents } from './data';
import { settings } from './settings';
import { setUi, ui } from './ui';
import type { CalendarSource } from '../types';

const STALE_MS = 15 * 60 * 1000;

export function feedsAvailable(): boolean {
  return canFetchFeeds(settings.get().icsProxy);
}

async function refreshOne(cal: CalendarSource) {
  try {
    const events = await fetchCalendar(cal, settings.get().icsProxy);
    const prev = data.get().events[cal.id];
    if (!prev || JSON.stringify(prev.events) !== JSON.stringify(events)) {
      setCalendarEvents(cal.id, { fetchedAt: Date.now(), events });
    }
    const s = ui.get();
    setUi({ calendarErrors: { ...s.calendarErrors, [cal.id]: '' }, calendarChecked: { ...s.calendarChecked, [cal.id]: Date.now() } });
  } catch (e) {
    setUi({ calendarErrors: { ...ui.get().calendarErrors, [cal.id]: (e as Error).message } });
  }
}

let inFlight: Promise<void> | null = null;

/** Re-downloads Google/iCal feeds. Without `force`, only feeds older than 15 minutes. */
export function refreshCalendars(force = false, onlyId?: string): Promise<void> {
  if (!feedsAvailable()) return Promise.resolve();
  if (inFlight) return inFlight;
  const { calendars, events } = data.get();
  const checked = ui.get().calendarChecked;
  const lastCheck = (id: string) => Math.max(events[id]?.fetchedAt ?? 0, checked[id] ?? 0);
  const due = calendars.filter((c) => !c.deleted && c.enabled && (!onlyId || c.id === onlyId) && (force || Date.now() - lastCheck(c.id) > STALE_MS));
  if (!due.length) return Promise.resolve();
  setUi({ refreshing: true });
  inFlight = Promise.all(due.map(refreshOne))
    .then(() => undefined)
    .finally(() => {
      inFlight = null;
      setUi({ refreshing: false });
    });
  return inFlight;
}

export function startCalendarManager() {
  setTimeout(() => void refreshCalendars(), 1500);
  setInterval(() => void refreshCalendars(), 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshCalendars();
  });
}
