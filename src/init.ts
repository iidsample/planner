import { App as CapApp } from '@capacitor/app';
import { isNativeMobile, platformName } from './lib/platform';
import { loadData } from './state/data';
import { loadSettings, settings } from './state/settings';
import { applyAppearance } from './lib/appearance';
import { LIST_MODES, loadUi, setUi, ui, type CalMode, type View } from './state/ui';
import { startSyncManager } from './state/syncManager';
import { startCalendarManager } from './state/calendarManager';
import { loadDemo } from './demo';

export function initApp() {
  const root = document.documentElement;
  root.classList.add(`platform-${platformName}`);
  const shell = window.plannerNative;
  if (shell?.os === 'darwin') root.classList.add('mac-titlebar');
  if (shell?.startWindowDrag) {
    // The native Mac window has no title bar: drag it by the headers, double-click to zoom.
    document.addEventListener('mousedown', (e) => {
      const el = e.target as HTMLElement;
      if (e.button !== 0 || !el.closest('.drag-region')) return;
      if (el.closest('button, input, select, textarea, a, label, [role="button"], [role="tab"], .segmented')) return;
      if (e.detail === 2) shell.zoomWindow?.();
      else shell.startWindowDrag?.();
    });
  }

  const params = new URLSearchParams(location.search);
  const theme = params.get('theme');
  if (theme === 'dark' || theme === 'light') root.dataset.theme = theme;
  else if (params.get('demo') === '1') delete root.dataset.theme; // screenshots: follow the shell, not a saved choice

  if (params.get('demo') === '1') {
    // Screenshot / preview mode: sample data, nothing saved, no sync.
    loadSettings(false);
    loadData(false);
    loadUi(false);
    loadDemo(params.get('stress') === '1');
    setUi({
      view: (params.get('view') as View) ?? 'planner',
      calMode: (params.get('mode') as CalMode) ?? 'week',
      showTaskPanel: params.get('panel') !== '0',
      listMode: LIST_MODES.find((m) => m === params.get('list')) ?? 'all',
    });
    if (params.get('editor') === '1') setUi({ editor: { draft: { title: 'Write project update', date: ui.get().date, time: '15:00', duration: 45, color: 'purple', due: null } } });
    if (params.get('editor') === 'edit') setUi({ editor: { taskId: 'demo-2' } });
    return;
  }

  loadSettings();
  followAppearance();
  loadData();
  loadUi();
  startSyncManager();
  startCalendarManager();

  if (isNativeMobile) {
    void CapApp.addListener('backButton', () => {
      const s = ui.get();
      if (s.editor) setUi({ editor: null });
      else if (s.eventDetail) setUi({ eventDetail: null });
      else if (s.view !== 'planner') setUi({ view: 'planner' });
      else void CapApp.minimizeApp();
    });
  }
}

/** Applies the Appearance setting now and whenever it changes. */
function followAppearance() {
  let current = settings.get().appearance;
  applyAppearance(current);
  settings.subscribe(() => {
    const next = settings.get().appearance;
    if (next !== current) applyAppearance((current = next));
  });
}

