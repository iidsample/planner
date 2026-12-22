import { addDays, startOfWeek, isSameDay, format } from 'date-fns';
import type { Task } from '../types';

export const pad = (n: number) => String(n).padStart(2, '0');

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function addDaysKey(key: string, n: number): string {
  return dateKey(addDays(fromKey(key), n));
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function atMinutes(day: Date | string, min: number): Date {
  const d = typeof day === 'string' ? fromKey(day) : new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(min);
  return d;
}

export function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function snap(min: number, step = 15): number {
  return Math.round(min / step) * step;
}

export function taskStart(t: Task): Date | null {
  if (!t.date || !t.time) return null;
  return atMinutes(t.date, toMinutes(t.time));
}

export function taskEnd(t: Task): Date | null {
  const s = taskStart(t);
  return s ? new Date(s.getTime() + t.duration * 60000) : null;
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const hourFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

export function fmtTime(d: Date): string {
  return timeFmt.format(d);
}

export function fmtTimeStr(time: string): string {
  return fmtTime(atMinutes(new Date(), toMinutes(time)));
}

export function fmtHour(h: number): string {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return hourFmt.format(d);
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function relativeDay(key: string, today = todayKey()): string {
  if (key === today) return 'Today';
  if (key === addDaysKey(today, 1)) return 'Tomorrow';
  if (key === addDaysKey(today, -1)) return 'Yesterday';
  const d = fromKey(key);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return format(d, sameYear ? 'EEE, MMM d' : 'EEE, MMM d, yyyy');
}

export function weekDays(anchor: Date, weekStartsOn: 0 | 1 | 6): Date[] {
  const start = startOfWeek(anchor, { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isToday(d: Date): boolean {
  return isSameDay(d, new Date());
}

export function defaultWeekStart(): 0 | 1 | 6 {
  try {
    const loc = new Intl.Locale(navigator.language) as Intl.Locale & {
      weekInfo?: { firstDay: number };
      getWeekInfo?: () => { firstDay: number };
    };
    const first = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
    if (first === 7) return 0;
    if (first === 6) return 6;
    if (first === 1) return 1;
  } catch {
    /* fall through */
  }
  return 1;
}
