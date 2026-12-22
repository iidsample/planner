import { createStore } from '../lib/store';
import { storage } from '../lib/storage';
import { uid } from '../lib/id';
import { mergeById, mergeEventCaches, normalizeTask, pruneTombstones } from '../lib/merge';
import type { CalendarSource, EventCacheEntry, SyncDoc, Task } from '../types';
import { settings } from './settings';

export interface DataState {
  tasks: Task[];
  calendars: CalendarSource[];
  events: Record<string, EventCacheEntry>;
  /** Bumped on every local edit; the sync manager uses it to know when to push. */
  rev: number;
}

const KEY = 'planner.data.v1';
/** Calendar events are saved separately so editing a task doesn't re-serialize every event. */
const EVENTS_KEY = 'planner.events.v1';
export const data = createStore<DataState>({ tasks: [], calendars: [], events: {}, rev: 0 });

let persist = true;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let savedMain: unknown[] = [];
let savedEvents: unknown = null;

function save() {
  if (!persist) return;
  const s = data.get();
  try {
    if (savedMain[0] !== s.tasks || savedMain[1] !== s.calendars || savedMain[2] !== s.rev) {
      storage.set(KEY, JSON.stringify({ tasks: s.tasks, calendars: s.calendars, rev: s.rev }));
      savedMain = [s.tasks, s.calendars, s.rev];
    }
    if (savedEvents !== s.events) {
      storage.set(EVENTS_KEY, JSON.stringify(s.events));
      savedEvents = s.events;
    }
  } catch (e) {
    console.error('Could not save planner data', e);
  }
}

export function loadData(enablePersist = true) {
  persist = enablePersist;
  if (!persist) return;
  try {
    const raw = storage.get(KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as Partial<DataState>;
    const rawEvents = storage.get(EVENTS_KEY);
    data.set(() => ({
      tasks: (d.tasks ?? []).filter((t) => t && t.id).map(normalizeTask),
      calendars: d.calendars ?? [],
      events: rawEvents ? JSON.parse(rawEvents) : (d.events ?? {}), // older versions kept events in the main key
      rev: d.rev ?? 0,
    }));
  } catch (e) {
    console.error('Could not load planner data', e);
  }
  window.addEventListener('beforeunload', save);
}

data.subscribe(() => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 150);
});

function edit(fn: (s: DataState) => Partial<DataState>) {
  data.set((s) => ({ ...s, ...fn(s), rev: s.rev + 1 }));
}

const bump = (prev: number) => Math.max(Date.now(), prev + 1);

// ---------- tasks ----------

export function createTask(input: Partial<Task>): Task {
  const now = Date.now();
  const date = input.date ?? null;
  const task: Task = {
    id: uid(),
    title: (input.title ?? '').trim() || 'Untitled',
    notes: input.notes ?? '',
    date,
    time: date ? (input.time ?? null) : null,
    duration: input.duration ?? settings.get().defaultDuration,
    due: input.due ?? null,
    done: false,
    color: input.color ?? 'blue',
    createdAt: now,
    updatedAt: now,
  };
  edit((s) => ({ tasks: [...s.tasks, task] }));
  return task;
}

export function updateTask(id: string, patch: Partial<Task>) {
  if (!data.get().tasks.some((t) => t.id === id)) return;
  edit((s) => ({
    tasks: s.tasks.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, ...patch, updatedAt: bump(t.updatedAt) };
      if (!next.date) next.time = null;
      return next;
    }),
  }));
}

export function toggleTask(id: string) {
  const t = data.get().tasks.find((x) => x.id === id);
  if (t) updateTask(id, { done: !t.done });
}

export function deleteTask(id: string) {
  updateTask(id, { deleted: true });
}

export function clearCompleted() {
  edit((s) => ({ tasks: s.tasks.map((t) => (t.done && !t.deleted ? { ...t, deleted: true, updatedAt: bump(t.updatedAt) } : t)) }));
}

// ---------- calendars ----------

export function addCalendar(input: Pick<CalendarSource, 'name' | 'url' | 'color'>): CalendarSource {
  const cal: CalendarSource = { id: uid(), enabled: true, updatedAt: Date.now(), ...input };
  edit((s) => ({ calendars: [...s.calendars, cal] }));
  return cal;
}

export function updateCalendar(id: string, patch: Partial<CalendarSource>) {
  edit((s) => ({ calendars: s.calendars.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: bump(c.updatedAt) } : c)) }));
}

export function removeCalendar(id: string) {
  edit((s) => {
    const events = { ...s.events };
    delete events[id];
    return { calendars: s.calendars.map((c) => (c.id === id ? { ...c, deleted: true, updatedAt: bump(c.updatedAt) } : c)), events };
  });
}

export function setCalendarEvents(id: string, entry: EventCacheEntry) {
  edit((s) => ({ events: { ...s.events, [id]: entry } }));
}

// ---------- sync ----------

export function exportDoc(): SyncDoc {
  const s = data.get();
  return { format: 'planner-sync', version: 1, tasks: s.tasks, calendars: s.calendars, events: s.events };
}

/** Merge a synced document into current state without bumping rev (edits made during the sync win if newer). */
export function applySynced(doc: SyncDoc) {
  data.set((s) => {
    const calendars = pruneTombstones(mergeById(s.calendars, doc.calendars));
    return {
      ...s,
      tasks: pruneTombstones(mergeById(s.tasks, doc.tasks)),
      calendars,
      events: mergeEventCaches(s.events, doc.events, calendars),
    };
  });
}

export function importDoc(doc: SyncDoc) {
  applySynced(doc);
  edit(() => ({}));
}
