import { createStore } from '../lib/store';
import { storage } from '../lib/storage';
import { todayKey } from '../lib/date';
import type { SyncStatus, Task } from '../types';
import { PANEL, SIDEBAR, savedWidth } from '../lib/resize';

export type View = 'planner' | 'calendar' | 'tasks' | 'settings';
export type CalMode = 'day' | '3day' | 'week' | 'month';
export type ListMode = 'all' | 'unscheduled' | 'scheduled' | 'schedule';
export const LIST_MODES: readonly ListMode[] = ['all', 'unscheduled', 'scheduled', 'schedule'];

export interface EditorState {
  taskId?: string;
  draft?: Partial<Task>;
}

export interface UIState {
  view: View;
  date: string;
  calMode: CalMode;
  showTaskPanel: boolean;
  /** Desktop column widths (px) and the slim, icons-only sidebar. Saved per device. */
  sidebarWidth: number;
  panelWidth: number;
  sidebarCollapsed: boolean;
  /** Tasks screen tab. 'all' is grouped by when; 'schedule' is the day-by-day Agenda. */
  listMode: ListMode;
  showCompleted: boolean;
  editor: EditorState | null;
  eventDetail: { sourceId: string; eventId: string } | null;
  sync: SyncStatus;
  calendarErrors: Record<string, string>;
  calendarChecked: Record<string, number>;
  refreshing: boolean;
}

const KEY = 'planner.ui.v1';

export const ui = createStore<UIState>({
  view: 'planner',
  date: todayKey(),
  calMode: 'week',
  showTaskPanel: true,
  sidebarWidth: SIDEBAR.def,
  panelWidth: PANEL.def,
  sidebarCollapsed: false,
  listMode: 'all',
  showCompleted: false,
  editor: null,
  eventDetail: null,
  sync: { state: 'off' },
  calendarErrors: {},
  calendarChecked: {},
  refreshing: false,
});

let persist = true;

export function loadUi(enablePersist = true) {
  persist = enablePersist;
  if (!persist) return;
  try {
    const saved = JSON.parse(storage.get(KEY) ?? '{}');
    ui.set((s) => ({
      ...s,
      view: saved.view ?? s.view,
      calMode: saved.calMode ?? s.calMode,
      showTaskPanel: saved.showTaskPanel ?? s.showTaskPanel,
      sidebarWidth: savedWidth(saved.sidebarWidth, SIDEBAR),
      panelWidth: savedWidth(saved.panelWidth, PANEL),
      sidebarCollapsed: saved.sidebarCollapsed === true,
      // Stored as tasksTab since the All tab arrived (the old listMode value is ignored, so Tasks opens on All once).
      listMode: LIST_MODES.includes(saved.tasksTab) ? saved.tasksTab : 'all',
    }));
  } catch {
    /* ignore */
  }
}

let last = '';
ui.subscribe(() => {
  if (!persist) return;
  const { view, calMode, showTaskPanel, listMode, sidebarWidth, panelWidth, sidebarCollapsed } = ui.get();
  const json = JSON.stringify({ view, calMode, showTaskPanel, tasksTab: listMode, sidebarWidth, panelWidth, sidebarCollapsed });
  if (json !== last) {
    last = json;
    storage.set(KEY, json);
  }
});

export const setUi = (patch: Partial<UIState>) => ui.set((s) => ({ ...s, ...patch }));
export const setView = (view: View) => setUi({ view });
export const setDate = (date: string) => setUi({ date });
export const openEditor = (editor: EditorState) => setUi({ editor, eventDetail: null });
export const closeEditor = () => setUi({ editor: null });
export const openEvent = (sourceId: string, eventId: string) => setUi({ eventDetail: { sourceId, eventId }, editor: null });
export const closeEvent = () => setUi({ eventDetail: null });
