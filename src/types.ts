export type ColorKey = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'pink' | 'teal' | 'gray';

/** A task you plan. `date` + `time` place it on the calendar; no time = "anytime that day". */
export interface Task {
  id: string;
  title: string;
  notes: string;
  /** Local date, YYYY-MM-DD. null = unscheduled (inbox). */
  date: string | null;
  /** Local time, HH:mm. null = anytime on `date`. */
  time: string | null;
  /** Minutes. */
  duration: number;
  /** Deadline, YYYY-MM-DD. Independent of when it's scheduled. null = no deadline. */
  due: string | null;
  done: boolean;
  color: ColorKey;
  createdAt: number;
  updatedAt: number;
  /** Tombstone, kept so deletes sync to other devices. */
  deleted?: boolean;
}

/** A Google Calendar (or any iCal feed) imported read-only. */
export interface CalendarSource {
  id: string;
  name: string;
  url: string;
  color: string;
  enabled: boolean;
  updatedAt: number;
  deleted?: boolean;
}

export interface CalEvent {
  id: string;
  sourceId: string;
  title: string;
  /** Epoch ms. All-day events start at local midnight; end is exclusive. */
  start: number;
  end: number;
  allDay: boolean;
  location?: string;
  description?: string;
}

export interface EventCacheEntry {
  fetchedAt: number;
  events: CalEvent[];
}

/** The single file stored in Koofr. */
export interface SyncDoc {
  format: 'planner-sync';
  version: 1;
  tasks: Task[];
  calendars: CalendarSource[];
  events: Record<string, EventCacheEntry>;
}

export interface KoofrSettings {
  enabled: boolean;
  email: string;
  password: string;
  folder: string;
  /** Login method that worked last time, so later logins take one request. */
  authMode?: 'basic' | 'token';
  /** These credentials have synced successfully. Automatic sync only runs when true. */
  verified?: boolean;
  /** Koofr asked us to back off (HTTP 429) until this time (epoch ms). */
  cooldownUntil?: number;
}

/** Light or dark look; 'system' follows the device. Saved per device, not synced. */
export type Appearance = 'system' | 'light' | 'dark';

export interface LocalSettings {
  koofr: KoofrSettings;
  appearance: Appearance;
  /** Optional CORS proxy, only needed by the plain browser build to fetch iCal feeds. */
  icsProxy: string;
  weekStartsOn: 0 | 1 | 6;
  dayStartHour: number;
  defaultDuration: number;
}

export interface SyncStatus {
  state: 'off' | 'idle' | 'syncing' | 'ok' | 'error';
  lastSync?: number;
  message?: string;
}
