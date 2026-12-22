import { describe, expect, it } from 'vitest';
import { clashesInGroup, nextFreeSlot, overlapGroups, overlapMinutes } from './overlaps';

const at = (h: number, m = 0) => new Date(2026, 11, 18, h, m);
const span = (id: string, a: [number, number], b: [number, number]) => ({ id, start: at(...a), end: at(...b) });

describe('overlapGroups', () => {
  it('groups clashing items, including chains, and keeps back-to-back items apart', () => {
    const items = [
      span('write', [11, 0], [12, 0]),
      span('call', [11, 30], [12, 15]),
      span('chain', [12, 10], [12, 40]), // overlaps only "call"
      span('lunch', [13, 0], [13, 45]),
      span('after', [13, 45], [14, 0]), // starts exactly when lunch ends
    ];
    expect(overlapGroups(items).map((g) => g.map((i) => i.id))).toEqual([['write', 'call', 'chain'], ['lunch'], ['after']]);
  });

  it('measures the overlap', () => {
    expect(overlapMinutes(span('a', [11, 0], [12, 0]), span('b', [11, 30], [12, 15]))).toBe(30);
    expect(overlapMinutes(span('a', [11, 0], [12, 0]), span('b', [12, 0], [13, 0]))).toBe(0);
  });
});

describe('nextFreeSlot', () => {
  const m = (h: number, min = 0) => h * 60 + min;
  const busy = [
    { start: m(11, 30), end: m(12, 15) },
    { start: m(12, 30), end: m(13, 0) },
    { start: m(13, 0), end: m(13, 45) },
  ];

  it('finds the first gap that fits the whole task', () => {
    expect(nextFreeSlot(busy, m(11), 60)).toBe(m(13, 45)); // 12:15–12:30 is too short for an hour
    expect(nextFreeSlot(busy, m(11, 40), 15)).toBe(m(12, 15)); // starts inside a clash → first gap after it
    expect(nextFreeSlot(busy, m(9), 30)).toBe(m(9));
  });

  it('returns null when nothing fits before midnight', () => {
    expect(nextFreeSlot([{ start: m(22), end: m(23, 30) }], m(22), 60)).toBeNull();
  });
});

describe('clashesInGroup', () => {
  const item = (title: string, a: [number, number], b: [number, number], counts = true) => ({ title, start: at(...a), end: at(...b), counts });

  it('flags clashes between events too, and ignores items that do not count (done tasks)', () => {
    const group = [item('Busy A', [10, 0], [10, 30]), item('Busy B', [10, 0], [11, 0]), item('Done task', [10, 15], [10, 45], false)];
    expect(clashesInGroup(group, (i) => i.counts)).toEqual([
      [{ title: 'Busy B', minutes: 30 }],
      [{ title: 'Busy A', minutes: 30 }],
      [],
    ]);
  });
});
