import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { taskColor } from '../lib/colors';
import { taskEnd, taskStart } from '../lib/date';
import type { CalEvent, CalendarSource, Task } from '../types';
import { data } from './data';

export interface Item {
  key: string;
  kind: 'task' | 'event';
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  color: string;
  task?: Task;
  event?: CalEvent;
  calendar?: CalendarSource;
}

export function taskItem(t: Task): Item | null {
  const start = taskStart(t);
  const end = taskEnd(t);
  if (!start || !end) return null;
  return { key: 't:' + t.id, kind: 'task', title: t.title, start, end, allDay: false, color: taskColor(t.color), task: t };
}

/** Live (non-deleted) tasks. */
export function useTasks(): Task[] {
  const tasks = useStore(data, (s) => s.tasks);
  return useMemo(() => tasks.filter((t) => !t.deleted), [tasks]);
}

export function useCalendars(): CalendarSource[] {
  const calendars = useStore(data, (s) => s.calendars);
  return useMemo(() => calendars.filter((c) => !c.deleted), [calendars]);
}

/** All events from enabled calendars, as display items. */
export function useEventItems(): Item[] {
  const events = useStore(data, (s) => s.events);
  const calendars = useCalendars();
  return useMemo(() => {
    const out: Item[] = [];
    for (const cal of calendars) {
      if (!cal.enabled) continue;
      for (const e of events[cal.id]?.events ?? []) {
        out.push({
          key: `e:${cal.id}:${e.id}`,
          kind: 'event',
          title: e.title,
          start: new Date(e.start),
          end: new Date(e.end),
          allDay: e.allDay,
          color: cal.color,
          event: e,
          calendar: cal,
        });
      }
    }
    return out.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [events, calendars]);
}

export function overlapping(items: Item[], from: Date, to: Date): Item[] {
  const f = from.getTime();
  const t = to.getTime();
  return items.filter((i) => i.start.getTime() < t && (i.end.getTime() > f || (i.end.getTime() === i.start.getTime() && i.start.getTime() >= f)));
}

export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export const useIsMobile = () => useMediaQuery('(max-width: 760px)');

/** Re-renders every minute so "now" markers stay current. */
export function useNow(intervalMs = 60000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
