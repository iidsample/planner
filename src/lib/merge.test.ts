import { describe, expect, it } from 'vitest';
import { docsEqual, emptyDoc, mergeDocs, mergeById, parseSyncDoc } from './merge';
import type { SyncDoc, Task } from '../types';

const task = (id: string, updatedAt: number, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: '',
  date: '2026-12-17',
  time: null,
  duration: 30,
  due: null,
  done: false,
  color: 'blue',
  createdAt: 1,
  updatedAt,
  ...extra,
});

describe('mergeById', () => {
  it('keeps the newest version of each item and the union of ids', () => {
    const merged = mergeById([task('a', 5, { title: 'old' }), task('b', 1)], [task('a', 9, { title: 'new' }), task('c', 1)]);
    expect(merged.map((t) => t.id).sort()).toEqual(['a', 'b', 'c']);
    expect(merged.find((t) => t.id === 'a')!.title).toBe('new');
  });

  it('converges on ties regardless of order', () => {
    const x = task('a', 5, { title: 'x' });
    const y = task('a', 5, { title: 'y' });
    expect(mergeById([x], [y])[0].title).toBe(mergeById([y], [x])[0].title);
  });

  it('propagates deletes as tombstones', () => {
    const merged = mergeById([task('a', 5)], [task('a', 6, { deleted: true })]);
    expect(merged[0].deleted).toBe(true);
  });
});

describe('mergeDocs', () => {
  it('keeps the newer event cache and drops caches for removed calendars', () => {
    const cal = { id: 'c1', name: 'Work', url: 'x', color: '#000', enabled: true, updatedAt: 1 };
    const local: SyncDoc = { ...emptyDoc(), calendars: [cal], events: { c1: { fetchedAt: 10, events: [] }, gone: { fetchedAt: 1, events: [] } } };
    const remote: SyncDoc = { ...emptyDoc(), calendars: [cal], events: { c1: { fetchedAt: 20, events: [] } } };
    const merged = mergeDocs(local, remote);
    expect(merged.events.c1.fetchedAt).toBe(20);
    expect(merged.events.gone).toBeUndefined();
  });

  it('prunes tombstones older than 90 days', () => {
    const old = task('a', Date.now() - 100 * 86400000, { deleted: true });
    expect(mergeDocs({ ...emptyDoc(), tasks: [old] }, emptyDoc()).tasks).toHaveLength(0);
  });

  it('detects equal docs independent of order', () => {
    const a = { ...emptyDoc(), tasks: [task('a', 1), task('b', 1)] };
    const b = { ...emptyDoc(), tasks: [task('b', 1), task('a', 1)] };
    expect(docsEqual(a, b)).toBe(true);
    expect(docsEqual(a, { ...b, tasks: [task('a', 2), task('b', 1)] })).toBe(false);
  });
});

describe('parseSyncDoc', () => {
  it('rejects files that are not Planner files', () => {
    expect(() => parseSyncDoc('{"hello":1}')).toThrow(/not a Planner file/);
    expect(() => parseSyncDoc('nope')).toThrow(/not valid JSON/);
  });

  it('normalizes tasks', () => {
    const doc = parseSyncDoc(JSON.stringify({ format: 'planner-sync', tasks: [{ id: 'a', date: 'bad', time: '10:00' }] }));
    expect(doc.tasks[0]).toMatchObject({ id: 'a', date: null, time: null, duration: 30, title: 'Untitled', due: null });
  });

  it('keeps due dates and fields it does not know about', () => {
    const doc = parseSyncDoc(JSON.stringify({ format: 'planner-sync', tasks: [{ id: 'a', due: '2026-12-24', futureField: 7, deleted: false }] }));
    expect(doc.tasks[0]).toMatchObject({ due: '2026-12-24', futureField: 7 });
    expect(doc.tasks[0].deleted).toBeUndefined();
  });
});
