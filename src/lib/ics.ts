import ICAL from 'ical.js';
import type { CalEvent, CalendarSource } from '../types';
import { feedGet } from './platform';

const DAY = 24 * 3600 * 1000;
const MAX_ITERATIONS = 40000;

export function feedWindow(now = new Date()): { start: Date; end: Date } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return { start: new Date(start.getTime() - 31 * DAY), end: new Date(start.getTime() + 245 * DAY) };
}

function clean(s: unknown, max: number): string | undefined {
  if (typeof s !== 'string') return undefined;
  const t = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
  return t ? t.slice(0, max) : undefined;
}

/** Expands an iCal feed (including recurring events and their exceptions) into events inside [rangeStart, rangeEnd). */
export function parseIcs(text: string, sourceId: string, rangeStart: Date, rangeEnd: Date): CalEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  const vevents = root.getAllSubcomponents('vevent');
  const masters = new Map<string, ICAL.Component>();
  const exceptions = new Map<string, ICAL.Component[]>();
  const orphans: ICAL.Component[] = [];

  for (const ve of vevents) {
    const id = String(ve.getFirstPropertyValue('uid') ?? '');
    if (ve.hasProperty('recurrence-id')) {
      const list = exceptions.get(id) ?? [];
      list.push(ve);
      exceptions.set(id, list);
    } else {
      masters.set(id, ve);
    }
  }
  for (const [id, list] of exceptions) if (!masters.has(id)) orphans.push(...list);

  const out: CalEvent[] = [];
  const rs = rangeStart.getTime();
  const re = rangeEnd.getTime();

  const push = (comp: ICAL.Component, start: ICAL.Time, end: ICAL.Time, idSuffix: string) => {
    if (String(comp.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return;
    const allDay = start.isDate;
    const s = start.toJSDate().getTime();
    let e = end.toJSDate().getTime();
    if (e <= s) e = allDay ? s + DAY : s;
    if (s >= re || e <= rs) return;
    out.push({
      id: idSuffix,
      sourceId,
      title: clean(comp.getFirstPropertyValue('summary'), 300) ?? '(No title)',
      start: s,
      end: e,
      allDay,
      location: clean(comp.getFirstPropertyValue('location'), 300),
      description: clean(comp.getFirstPropertyValue('description'), 500),
    });
  };

  for (const [id, master] of masters) {
    let event: ICAL.Event;
    try {
      event = new ICAL.Event(master, { strictExceptions: false });
      for (const ex of exceptions.get(id) ?? []) event.relateException(ex);
    } catch {
      continue;
    }
    if (!event.startDate) continue;
    try {
      if (!event.isRecurring()) {
        push(master, event.startDate, event.endDate, id || `${sourceId}-${out.length}`);
        continue;
      }
      const it = event.iterator();
      let next: ICAL.Time | null;
      let n = 0;
      while ((next = it.next()) && n++ < MAX_ITERATIONS) {
        if (next.toJSDate().getTime() >= re) break;
        const occ = event.getOccurrenceDetails(next);
        push(occ.item.component, occ.startDate, occ.endDate, `${id}::${occ.recurrenceId.toJSDate().getTime()}`);
      }
    } catch {
      /* skip events ical.js can't expand */
    }
  }

  for (const ex of orphans) {
    try {
      const e = new ICAL.Event(ex);
      if (e.startDate) push(ex, e.startDate, e.endDate, `${e.uid}::${e.startDate.toJSDate().getTime()}`);
    } catch {
      /* ignore */
    }
  }

  out.sort((a, b) => a.start - b.start);
  return out;
}

export function normalizeFeedUrl(url: string): string {
  return url.trim().replace(/^webcals?:\/\//i, 'https://');
}

export async function fetchCalendar(source: CalendarSource, proxy: string): Promise<CalEvent[]> {
  const url = normalizeFeedUrl(source.url);
  const res = await feedGet(url, proxy);
  if (res.status === 404) {
    if (/calendar\.google\.com/.test(url) && /\/public\//.test(url))
      throw new Error("Google says this calendar isn't public (404). Turn on “Make available to public” for it in Google Calendar settings, then press Refresh. If that option is greyed out, your admin blocks it.");
    if (/calendar\.google\.com/.test(url) && /\/private-/.test(url))
      throw new Error('Google no longer accepts this secret address (404). It may have been reset. Copy the secret address again.');
    throw new Error('Feed not found (404). Check the address.');
  }
  if (res.status === 401 || res.status === 403) throw new Error(`Access denied (HTTP ${res.status}). Is this the secret address?`);
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
  if (!res.body.includes('BEGIN:VCALENDAR')) throw new Error("That URL didn't return an iCal feed.");
  const { start, end } = feedWindow();
  return parseIcs(res.body, source.id, start, end);
}
