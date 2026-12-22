import type { CalendarSource, EventCacheEntry, SyncDoc, Task } from '../types';

const TOMBSTONE_TTL = 90 * 24 * 3600 * 1000;

export function emptyDoc(): SyncDoc {
  return { format: 'planner-sync', version: 1, tasks: [], calendars: [], events: {} };
}

interface Versioned {
  id: string;
  updatedAt: number;
}

/**
 * Last-writer-wins per item. Ties are broken by comparing content so that
 * every device converges on the same result.
 */
export function mergeById<T extends Versioned>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>();
  for (const x of a) map.set(x.id, x);
  for (const y of b) {
    const x = map.get(y.id);
    if (!x || y.updatedAt > x.updatedAt || (y.updatedAt === x.updatedAt && JSON.stringify(y) > JSON.stringify(x))) {
      map.set(y.id, y);
    }
  }
  return [...map.values()];
}

/** Keeps the most recently fetched copy of each calendar; drops caches of removed calendars. */
export function mergeEventCaches(
  a: Record<string, EventCacheEntry>,
  b: Record<string, EventCacheEntry>,
  calendars: CalendarSource[],
): Record<string, EventCacheEntry> {
  const live = new Set(calendars.filter((c) => !c.deleted).map((c) => c.id));
  const out: Record<string, EventCacheEntry> = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!live.has(id)) continue;
    const x = a[id];
    const y = b[id];
    out[id] = !x ? y : !y ? x : y.fetchedAt > x.fetchedAt ? y : x;
  }
  return out;
}

export function pruneTombstones<T extends Versioned & { deleted?: boolean }>(items: T[], now = Date.now()): T[] {
  return items.filter((i) => !i.deleted || now - i.updatedAt < TOMBSTONE_TTL);
}

export function mergeDocs(local: SyncDoc, remote: SyncDoc): SyncDoc {
  const calendars = pruneTombstones(mergeById(local.calendars, remote.calendars));
  return {
    format: 'planner-sync',
    version: 1,
    tasks: pruneTombstones(mergeById(local.tasks, remote.tasks)),
    calendars,
    events: mergeEventCaches(local.events, remote.events, calendars),
  };
}

function canonical(doc: SyncDoc): string {
  const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  const events = Object.keys(doc.events)
    .sort()
    .map((k) => [k, doc.events[k].fetchedAt, doc.events[k].events.length]);
  return JSON.stringify([byId(doc.tasks), byId(doc.calendars), events]);
}

export function docsEqual(a: SyncDoc, b: SyncDoc): boolean {
  return canonical(a) === canonical(b);
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export function normalizeTask(raw: Partial<Task> & { id: string }): Task {
  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : null;
  const time = date && typeof raw.time === 'string' && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : null;
  const due = typeof raw.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.due) ? raw.due : null;
  const { deleted: _deleted, ...rest } = raw;
  void _deleted;
  return {
    ...rest,
    id: raw.id,
    title: str(raw.title, 'Untitled'),
    notes: str(raw.notes),
    date,
    time,
    duration: typeof raw.duration === 'number' && raw.duration > 0 ? Math.round(raw.duration) : 30,
    due,
    done: !!raw.done,
    color: (raw.color as Task['color']) ?? 'blue',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
    ...(raw.deleted ? { deleted: true } : {}),
  };
}

/** Parses the Koofr file. Throws on anything unexpected so we never overwrite a file we don't understand. */
export function parseSyncDoc(text: string): SyncDoc {
  let obj: Partial<SyncDoc>;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('The sync file on Koofr is not valid JSON. Rename or remove it, then sync again.');
  }
  if (!obj || obj.format !== 'planner-sync' || !Array.isArray(obj.tasks)) {
    throw new Error('The sync file on Koofr is not a Planner file. Choose another folder in Settings.');
  }
  return {
    format: 'planner-sync',
    version: 1,
    tasks: obj.tasks.filter((t) => t && typeof t.id === 'string').map(normalizeTask),
    calendars: Array.isArray(obj.calendars) ? obj.calendars.filter((c) => c && typeof c.id === 'string') : [],
    events: obj.events && typeof obj.events === 'object' ? obj.events : {},
  };
}
