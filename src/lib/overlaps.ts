/** Clash detection for the Planner timeline. Back-to-back items (one ends as the next starts) don't overlap. */

export interface TimeSpan {
  start: Date;
  end: Date;
}

export function overlapMinutes(a: TimeSpan, b: TimeSpan): number {
  const ms = Math.min(a.end.getTime(), b.end.getTime()) - Math.max(a.start.getTime(), b.start.getTime());
  return ms > 0 ? Math.round(ms / 60000) : 0;
}

/** Groups items (sorted by start) into runs that overlap each other, directly or through a chain. */
export function overlapGroups<T extends TimeSpan>(sorted: T[]): T[][] {
  const groups: T[][] = [];
  let current: T[] = [];
  let end = -Infinity;
  for (const item of sorted) {
    if (current.length && item.start.getTime() < end) {
      current.push(item);
    } else {
      if (current.length) groups.push(current);
      current = [item];
      end = -Infinity;
    }
    end = Math.max(end, item.end.getTime());
  }
  if (current.length) groups.push(current);
  return groups;
}

/**
 * Earliest start (minutes from midnight, at or after `from`) where `duration` minutes fit without touching
 * any busy span. Candidates are `from` and the end of each busy span. null if nothing fits before midnight.
 */
export function nextFreeSlot(busy: { start: number; end: number }[], from: number, duration: number, dayEnd = 24 * 60): number | null {
  const candidates = [from, ...busy.map((b) => b.end).filter((e) => e > from)].sort((a, b) => a - b);
  for (const c of candidates) {
    const start = Math.ceil(c / 5) * 5;
    if (start + duration > dayEnd) return null;
    if (!busy.some((b) => b.start < start + duration && b.end > start)) return start;
  }
  return null;
}

/** For each item in a group: what it overlaps and by how much. Items for which `counts` is false neither warn nor cause warnings. */
export function clashesInGroup<T extends TimeSpan & { title: string }>(group: T[], counts: (item: T) => boolean): { title: string; minutes: number }[][] {
  return group.map((item) =>
    counts(item)
      ? group.filter((o) => o !== item && counts(o) && overlapMinutes(item, o) > 0).map((o) => ({ title: o.title, minutes: overlapMinutes(item, o) }))
      : [],
  );
}
