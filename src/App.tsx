import { useEffect } from 'react';
import { useStore } from './lib/store';
import { addDaysKey, todayKey } from './lib/date';
import { LIST_MODES, ui, setDate, setView, setUi } from './state/ui';
import { Sidebar, newTaskForView } from './components/Sidebar';
import { PlannerView } from './components/PlannerView';
import { CalendarView } from './components/CalendarView';
import { ListView } from './components/ListView';
import { SettingsView } from './components/SettingsView';
import { TaskEditor } from './components/TaskEditor';
import { EventDetails } from './components/EventDetails';
import { IconPlus } from './components/Icons';
import { commandFor, cycle, viewCommandFor } from './lib/shortcuts';
import { applyScroll, scrollKeyFor, scrollTarget, trackPointer } from './lib/keyscroll';
import { MAIN_MIN, SIDEBAR } from './lib/resize';
import { ResizeHandle } from './components/ResizeHandle';
import type { CalMode } from './state/ui';

const CAL_KEYS: Record<string, CalMode> = { d: 'day', x: '3day', w: 'week', m: 'month' };
/** Calendar views in button order. Phones have no Week view (it shows 3 days). */
const CAL_ORDER: CalMode[] = ['day', '3day', 'week', 'month'];
const isPhone = () => window.matchMedia('(max-width: 760px)').matches;

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = !!el.closest?.('input, textarea, select, [contenteditable]');
      const s = ui.get();
      const command = commandFor(e, { paneOpen: !!(s.editor || s.eventDetail) });
      if (command) {
        e.preventDefault();
        if (command === 'new-task') newTaskForView();
        else if (command === 'toggle-sidebar') setUi({ sidebarCollapsed: !s.sidebarCollapsed });
        else setView(command); // planner / calendar (reopens in its last-used view) / tasks / settings
        return;
      }
      // ⌘← / ⌘→ cycle the Tasks tabs or the Calendar views; ⌘1–⌘4 jump to a Tasks tab.
      const vc = viewCommandFor(e, { paneOpen: !!(s.editor || s.eventDetail), typing });
      if (vc && s.view === 'tasks') {
        e.preventDefault();
        setUi({ listMode: 'step' in vc ? cycle(LIST_MODES, s.listMode, vc.step) : LIST_MODES[vc.jump] });
        return;
      }
      if (vc && 'step' in vc && s.view === 'calendar') {
        e.preventDefault();
        const phone = isPhone();
        const order = phone ? CAL_ORDER.filter((m) => m !== 'week') : CAL_ORDER;
        const current = phone && s.calMode === 'week' ? '3day' : s.calMode;
        setUi({ calMode: cycle(order, current, vc.step) });
        return;
      }
      // ↑ ↓ / Page Up / Page Down / Home / End scroll the panel under the pointer (or the screen's or pane's main one).
      if (!typing && !e.defaultPrevented && scrollKeyFor(e, 0)) {
        const target = scrollTarget();
        const cmd = target && scrollKeyFor(e, target.clientHeight);
        if (target && cmd) {
          e.preventDefault();
          applyScroll(target, cmd, !e.repeat);
          return;
        }
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing) return;
      if (s.editor || s.eventDetail) return;
      const step = s.view === 'calendar' ? (s.calMode === 'week' ? 7 : s.calMode === '3day' ? 3 : s.calMode === 'month' ? 30 : 1) : 1;
      switch (e.key) {
        case 'n':
        case 'N':
          e.preventDefault();
          newTaskForView();
          break;
        case 't':
        case 'T':
          setDate(todayKey());
          break;
        case 'ArrowLeft':
          if (s.view === 'planner' || s.view === 'calendar') setDate(addDaysKey(s.date, -step));
          break;
        case 'ArrowRight':
          if (s.view === 'planner' || s.view === 'calendar') setDate(addDaysKey(s.date, step));
          break;
        case '1':
          setView('planner');
          break;
        case '2':
          setView('calendar');
          break;
        case '3':
          setView('tasks');
          break;
        // Calendar views: D day, X 3 days, W week, M month
        case 'd':
        case 'D':
        case 'x':
        case 'X':
        case 'w':
        case 'W':
        case 'm':
        case 'M':
          if (s.view === 'calendar') setUi({ calMode: CAL_KEYS[e.key.toLowerCase()] });
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    const untrack = trackPointer();
    return () => {
      window.removeEventListener('keydown', onKey);
      untrack();
    };
  }, []);
}

/** Column widths live in CSS variables (the resize handles also set them directly while dragging). */
function useColumnWidths() {
  const sidebarWidth = useStore(ui, (s) => s.sidebarWidth);
  const panelWidth = useStore(ui, (s) => s.panelWidth);
  useEffect(() => document.documentElement.style.setProperty('--sidebar-w', `${sidebarWidth}px`), [sidebarWidth]);
  useEffect(() => document.documentElement.style.setProperty('--panel-w', `${panelWidth}px`), [panelWidth]);
  return sidebarWidth;
}

const widthOf = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().width ?? 0;

export default function App() {
  const view = useStore(ui, (s) => s.view);
  const collapsed = useStore(ui, (s) => s.sidebarCollapsed);
  const sidebarWidth = useColumnWidths();
  useShortcuts();
  return (
    <div className="app">
      <Sidebar />
      <ResizeHandle
        edge="right"
        label="Sidebar width"
        className="resize-sidebar"
        width={sidebarWidth}
        limits={SIDEBAR}
        cssVar="--sidebar-w"
        room={() => window.innerWidth - MAIN_MIN - widthOf('.task-panel')}
        onResize={(w) => setUi({ sidebarWidth: w })}
        onCollapse={() => setUi({ sidebarCollapsed: true })}
        collapsed={collapsed}
        onExpand={() => setUi({ sidebarCollapsed: false })}
      />
      <main className="main">
        {view === 'planner' && <PlannerView />}
        {view === 'calendar' && <CalendarView />}
        {view === 'tasks' && <ListView />}
        {view === 'settings' && <SettingsView />}
      </main>
      {view !== 'settings' && (
        <button className="fab" onClick={newTaskForView} aria-label="New task">
          <IconPlus size={26} strokeWidth={2.4} />
        </button>
      )}
      <TaskEditor />
      <EventDetails />
    </div>
  );
}
