import { format } from 'date-fns';
import { addDaysKey, fromKey, relativeDay } from './date';
import type { Task } from '../types';

/** The date a task belongs to in lists: the earlier of its scheduled day and its deadline. */
export function effectiveDate(t: Task): string | null {
  if (t.date && t.due) return t.date < t.due ? t.date : t.due;
  return t.date ?? t.due;
}

/**
 * Open tasks that were left behind and need a decision:
 * - 'overdue': the due date has passed;
 * - 'unfinished': planned for an earlier day and not done (the deadline, if any, is still ahead).
 * Once a task is planned again for today or later it no longer counts: it shows on that day
 * (with its red "Due …" badge if the deadline has passed).
 */
export type CarryKind = 'overdue' | 'unfinished';

export function carryKind(t: Task, today: string): CarryKind | null {
  if (t.done || (t.date && t.date >= today)) return null;
  if (t.due && t.due < today) return 'overdue';
  if (t.date && t.date < today) return 'unfinished';
  return null;
}

export function needsAttention(t: Task, today: string): boolean {
  return carryKind(t, today) !== null;
}

/** The carry-over card's two groups, oldest first. */
export function carryOver(tasks: Task[], today: string): { overdue: Task[]; unfinished: Task[] } {
  const overdue: Task[] = [];
  const unfinished: Task[] = [];
  for (const t of tasks) {
    const k = carryKind(t, today);
    if (k === 'overdue') overdue.push(t);
    else if (k === 'unfinished') unfinished.push(t);
  }
  overdue.sort((a, b) => a.due!.localeCompare(b.due!) || byWhen(a, b));
  unfinished.sort(byWhen);
  return { overdue, unfinished };
}

export function scheduledAfterDue(t: Task): boolean {
  return !!t.date && !!t.due && t.date > t.due;
}

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

export function dueStatus(t: Task, today: string): DueStatus | null {
  if (!t.due) return null;
  if (t.done) return 'later';
  if (t.due < today) return 'overdue';
  if (t.due === today) return 'today';
  if (t.due <= addDaysKey(today, 2)) return 'soon';
  return 'later';
}

export function dueLabel(due: string, today: string): string {
  const r = relativeDay(due, today);
  if (r === 'Today' || r === 'Tomorrow' || r === 'Yesterday') return `Due ${r.toLowerCase()}`;
  if (due > today && due <= addDaysKey(today, 6)) return `Due ${format(fromKey(due), 'EEE')}`;
  return `Due ${r}`;
}

/** Sort by list date, then time, then deadline, then creation. */
export function byWhen(a: Task, b: Task): number {
  return (
    (effectiveDate(a) ?? '9999').localeCompare(effectiveDate(b) ?? '9999') ||
    (a.time ?? '').localeCompare(b.time ?? '') ||
    (a.due ?? '9999').localeCompare(b.due ?? '9999') ||
    a.createdAt - b.createdAt
  );
}

const cmp = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '');

/** Earliest deadline first, then scheduled day and time. */
export function byDue(a: Task, b: Task): number {
  return cmp(a.due, b.due) || cmp(a.date, b.date) || cmp(a.time, b.time) || a.createdAt - b.createdAt;
}

/** Scheduled day and time order. */
export function bySchedule(a: Task, b: Task): number {
  return cmp(a.date, b.date) || cmp(a.time, b.time) || a.createdAt - b.createdAt;
}

/** Tasks screen tabs: open tasks without a due date first (as their own group), then by due date. */
export function tabGroups(tasks: Task[], kind: 'unscheduled' | 'scheduled') {
  const inTab = (t: Task) => (kind === 'scheduled' ? !!t.date : !t.date);
  const open = tasks.filter((t) => !t.done && inTab(t));
  return {
    noDue: open.filter((t) => !t.due).sort(kind === 'scheduled' ? bySchedule : (a, b) => a.createdAt - b.createdAt),
    withDue: open.filter((t) => !!t.due).sort(byDue),
    done: tasks.filter((t) => t.done && inTab(t)).sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

/** All tab: the "when" group an open task is listed under. */
export type WhenGroup = 'attention' | 'today' | 'tomorrow' | 'week' | 'later' | 'nodate';

/**
 * Listed under the earlier of its scheduled day and its due date. Left-behind tasks go to
 * "Needs attention"; a task planned again after its deadline passed goes under its new day.
 */
export function whenGroup(t: Task, today: string): WhenGroup {
  if (needsAttention(t, today)) return 'attention';
  let d = effectiveDate(t);
  if (d && d < today) d = t.date; // deadline passed, but planned again for today or later
  if (!d) return 'nodate';
  if (d === today) return 'today';
  if (d === addDaysKey(today, 1)) return 'tomorrow';
  if (d <= addDaysKey(today, 7)) return 'week';
  return 'later';
}

export function whenGroups(tasks: Task[], today: string) {
  const open = tasks.filter((t) => !t.done);
  const { overdue, unfinished } = carryOver(open, today);
  const g: Record<Exclude<WhenGroup, 'attention'>, Task[]> = { today: [], tomorrow: [], week: [], later: [], nodate: [] };
  for (const t of open) {
    const k = whenGroup(t, today);
    if (k !== 'attention') g[k].push(t);
  }
  for (const k of ['today', 'tomorrow', 'week', 'later'] as const) g[k].sort(byWhen);
  g.nodate.sort((a, b) => a.createdAt - b.createdAt);
  return {
    attention: [...overdue, ...unfinished],
    ...g,
    done: tasks.filter((t) => t.done).sort((a, b) => b.updatedAt - a.updatedAt),
  };
}
