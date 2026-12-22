import { describe, expect, it } from 'vitest';
import { byWhen, carryKind, carryOver, dueLabel, dueStatus, effectiveDate, needsAttention, scheduledAfterDue, tabGroups, whenGroup, whenGroups } from './tasks';
import type { Task } from '../types';

const T = '2026-12-16'; // Wednesday
const t = (p: Partial<Task>): Task => ({
  id: 'x', title: 'x', notes: '', date: null, time: null, duration: 30, due: null, done: false, color: 'blue', createdAt: 1, updatedAt: 1, ...p,
});

describe('task dates', () => {
  it('lists a task under the earlier of scheduled day and deadline', () => {
    expect(effectiveDate(t({ date: '2026-12-20', due: '2026-12-18' }))).toBe('2026-12-18');
    expect(effectiveDate(t({ date: '2026-12-17' }))).toBe('2026-12-17');
    expect(effectiveDate(t({ due: '2026-12-19' }))).toBe('2026-12-19');
    expect(effectiveDate(t({}))).toBeNull();
  });

  it('tells overdue (deadline passed) from unfinished (planned earlier)', () => {
    expect(carryKind(t({ date: '2026-12-15' }), T)).toBe('unfinished');
    expect(carryKind(t({ date: '2026-12-15', due: '2026-12-18' }), T)).toBe('unfinished');
    expect(carryKind(t({ date: '2026-12-15', due: '2026-12-15' }), T)).toBe('overdue');
    expect(carryKind(t({ due: '2026-12-14' }), T)).toBe('overdue');
    expect(carryKind(t({ due: T }), T)).toBeNull();
    expect(carryKind(t({}), T)).toBeNull();
    expect(carryKind(t({ date: '2026-12-15', done: true }), T)).toBeNull();
    expect(carryKind(t({ due: '2026-12-14', done: true }), T)).toBeNull();
  });

  it('drops a task from the carry-over once it is planned again for today or later', () => {
    expect(needsAttention(t({ date: T, due: '2026-12-15' }), T)).toBe(false);
    expect(needsAttention(t({ date: '2026-12-20', due: '2026-12-15' }), T)).toBe(false);
    expect(needsAttention(t({ date: T }), T)).toBe(false);
  });

  it('groups carry-over tasks, oldest first', () => {
    const tasks = [
      t({ id: 'u2', date: '2026-12-15' }),
      t({ id: 'o2', due: '2026-12-15' }),
      t({ id: 'u1', date: '2026-12-10', time: '09:00' }),
      t({ id: 'o1', date: '2026-12-14', due: '2026-12-12' }),
      t({ id: 'fine', date: T }),
      t({ id: 'done', date: '2026-12-10', done: true }),
    ];
    const { overdue, unfinished } = carryOver(tasks, T);
    expect(overdue.map((x) => x.id)).toEqual(['o1', 'o2']);
    expect(unfinished.map((x) => x.id)).toEqual(['u1', 'u2']);
  });

  it('flags tasks scheduled after their deadline', () => {
    expect(scheduledAfterDue(t({ date: '2026-12-20', due: '2026-12-18' }))).toBe(true);
    expect(scheduledAfterDue(t({ date: '2026-12-18', due: '2026-12-18' }))).toBe(false);
  });

  it('labels and grades deadlines', () => {
    expect(dueLabel(T, T)).toBe('Due today');
    expect(dueLabel('2026-12-17', T)).toBe('Due tomorrow');
    expect(dueLabel('2026-12-18', T)).toBe('Due Fri');
    expect(dueStatus(t({ due: '2026-12-15' }), T)).toBe('overdue');
    expect(dueStatus(t({ due: '2026-12-18' }), T)).toBe('soon');
    expect(dueStatus(t({ due: '2026-12-30' }), T)).toBe('later');
    expect(dueStatus(t({}), T)).toBeNull();
  });

  it('sorts unscheduled tasks by deadline, undated last', () => {
    const list = [t({ id: 'none' }), t({ id: 'late', due: '2026-12-30' }), t({ id: 'soon', due: '2026-12-18' })];
    expect(list.sort(byWhen).map((x) => x.id)).toEqual(['soon', 'late', 'none']);
  });

  it('splits each Tasks tab into "no due date" first, then by due date', () => {
    const list = [
      t({ id: 'plain', createdAt: 2 }),
      t({ id: 'plain-old', createdAt: 1 }),
      t({ id: 'due-late', due: '2026-12-30' }),
      t({ id: 'due-soon', due: '2026-12-18' }),
      t({ id: 'sched-due', date: '2026-12-20', due: '2026-12-19' }),
      t({ id: 'sched-due-early', date: '2026-12-25', due: '2026-12-17' }),
      t({ id: 'sched-late', date: '2026-12-22', time: '09:00' }),
      t({ id: 'sched-early', date: '2026-12-17' }),
      t({ id: 'done', done: true }),
    ];
    const u = tabGroups(list, 'unscheduled');
    expect(u.noDue.map((x) => x.id)).toEqual(['plain-old', 'plain']);
    expect(u.withDue.map((x) => x.id)).toEqual(['due-soon', 'due-late']);
    expect(u.done.map((x) => x.id)).toEqual(['done']);
    const s = tabGroups(list, 'scheduled');
    expect(s.noDue.map((x) => x.id)).toEqual(['sched-early', 'sched-late']);
    expect(s.withDue.map((x) => x.id)).toEqual(['sched-due-early', 'sched-due']);
    expect(s.done).toEqual([]);
  });

  it('puts each task in its "when" group for the All tab', () => {
    // T is Wed 2026-12-16
    expect(whenGroup(t({ date: '2026-12-15' }), T)).toBe('attention');
    expect(whenGroup(t({ due: '2026-12-15' }), T)).toBe('attention');
    expect(whenGroup(t({ date: T }), T)).toBe('today');
    expect(whenGroup(t({ due: T }), T)).toBe('today');
    expect(whenGroup(t({ date: '2026-12-20', due: T }), T)).toBe('today'); // earlier of day and deadline
    expect(whenGroup(t({ date: '2026-12-17' }), T)).toBe('tomorrow');
    expect(whenGroup(t({ date: '2026-12-23' }), T)).toBe('week');
    expect(whenGroup(t({ due: '2026-12-24' }), T)).toBe('later');
    expect(whenGroup(t({}), T)).toBe('nodate');
    // Deadline passed but planned again for Friday: listed on Friday, not in the past.
    expect(whenGroup(t({ date: '2026-12-18', due: '2026-12-14' }), T)).toBe('week');
  });

  it('builds the All tab groups in order', () => {
    const tasks = [
      t({ id: 'later', due: '2027-01-10' }),
      t({ id: 'today-1030', date: T, time: '10:30' }),
      t({ id: 'today-0900', date: T, time: '09:00' }),
      t({ id: 'nodate-new', createdAt: 5 }),
      t({ id: 'nodate-old', createdAt: 2 }),
      t({ id: 'unfinished', date: '2026-12-14' }),
      t({ id: 'overdue', due: '2026-12-15' }),
      t({ id: 'done', date: T, done: true }),
    ];
    const g = whenGroups(tasks, T);
    expect(g.attention.map((x) => x.id)).toEqual(['overdue', 'unfinished']);
    expect(g.today.map((x) => x.id)).toEqual(['today-0900', 'today-1030']);
    expect(g.tomorrow).toEqual([]);
    expect(g.later.map((x) => x.id)).toEqual(['later']);
    expect(g.nodate.map((x) => x.id)).toEqual(['nodate-old', 'nodate-new']);
    expect(g.done.map((x) => x.id)).toEqual(['done']);
  });
});
