import { useMemo, useState } from 'react';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { useStore } from '../lib/store';
import { dateKey, fromKey, relativeDay, todayKey, weekDays } from '../lib/date';
import { taskColor } from '../lib/colors';
import { setDragTask } from '../lib/dnd';
import { carryOver, dueLabel } from '../lib/tasks';
import { toggleTask } from '../state/data';
import type { Task } from '../types';
import { Checkbox } from './Checkbox';
import { settings } from '../state/settings';
import { MOD, isMac } from '../lib/shortcuts';
import { syncNow } from '../state/syncManager';
import { openEditor, setDate, setUi, setView, ui, type View } from '../state/ui';
import { useNow, useTasks } from '../state/hooks';
import { IconCalendar, IconChevronLeft, IconChevronRight, IconCloud, IconCloudOff, IconList, IconPlus, IconRefresh, IconSettings, IconSidebar, IconSun, IconAlert } from './Icons';

const NAV: { view: View; label: string; Icon: typeof IconSun }[] = [
  { view: 'planner', label: 'Planner', Icon: IconSun },
  { view: 'calendar', label: 'Calendar', Icon: IconCalendar },
  { view: 'tasks', label: 'Tasks', Icon: IconList },
  { view: 'settings', label: 'Settings', Icon: IconSettings },
];

export function fmtAgo(ts?: number): string {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return format(ts, 'MMM d');
}

export function newTaskForView() {
  const { view, date } = ui.get();
  openEditor({ draft: { date: view === 'tasks' ? null : date } });
}

/** Overdue and unfinished tasks, for the sidebar list and the phone tab badge. Re-checked every minute so it rolls over at midnight. */
function useAttention() {
  const tasks = useTasks();
  const today = dateKey(useNow());
  return useMemo(() => {
    const { overdue, unfinished } = carryOver(tasks, today);
    return { today, overdue, unfinished, count: overdue.length + unfinished.length };
  }, [tasks, today]);
}

const openAttention = () => {
  setView('tasks');
  setUi({ listMode: 'all' });
};

export function Sidebar() {
  const view = useStore(ui, (s) => s.view);
  const collapsed = useStore(ui, (s) => s.sidebarCollapsed);
  const attention = useAttention();
  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="sidebar-top drag-region">
        <div className="brand">
          <span className="brand-mark">
            <IconSun size={16} strokeWidth={2.4} />
          </span>
          Planner
        </div>
        <button
          className="icon-btn small sidebar-toggle"
          onClick={() => setUi({ sidebarCollapsed: !collapsed })}
          title={`${collapsed ? 'Show' : 'Hide'} sidebar (${MOD}\\)`}
          aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
        >
          <IconSidebar size={17} />
        </button>
      </div>
      <button className="btn btn-primary btn-new" onClick={newTaskForView} title={collapsed ? `New task (${MOD}N)` : undefined} aria-label="New task">
        <IconPlus size={16} /> <span className="btn-new-label">New task</span> <kbd>{isMac ? '⌘N' : 'Ctrl N'}</kbd>
      </button>
      <nav className="nav">
        {NAV.map(({ view: v, label, Icon }) => (
          <button
            key={v}
            className={`nav-item ${view === v ? 'is-active' : ''}`}
            onClick={() => setView(v)}
            aria-current={view === v ? 'page' : undefined}
            title={collapsed ? label : undefined}
          >
            <span className="nav-icon">
              <Icon size={19} />
              {/* Phones only: the sidebar list isn't there, so the Tasks tab carries the count. */}
              {v === 'tasks' && attention.count > 0 && <span className="nav-badge" aria-label={`${attention.count} need attention`}>{attention.count}</span>}
            </span>
            <span className="nav-label">{label}</span>
          </button>
        ))}
      </nav>
      {/* The slim sidebar has no room for these; the Tasks icon carries the attention count instead. */}
      {!collapsed && <MiniMonth />}
      {!collapsed && <AttentionList {...attention} />}
      <SyncBadge collapsed={collapsed} />
    </aside>
  );
}

const SIDE_LIMIT = 5;

/** Under the month calendar on every screen: tasks past their due date, then ones left from earlier days. */
function AttentionList({ today, overdue, unfinished, count }: ReturnType<typeof useAttention>) {
  if (!count) return null;
  const rows = [...overdue.map((t) => ({ t, overdue: true })), ...unfinished.map((t) => ({ t, overdue: false }))].slice(0, SIDE_LIMIT);
  return (
    <section className="side-attn">
      <button className="side-attn-head" onClick={openAttention} title="Show in Tasks">
        <IconAlert size={14} /> Needs attention <span className="count">{count}</span>
      </button>
      {rows.map(({ t, overdue }) => (
        <SideTask key={t.id} task={t} overdue={overdue} today={today} />
      ))}
      {count > SIDE_LIMIT && (
        <button className="side-attn-more" onClick={openAttention}>
          Show all {count}
        </button>
      )}
    </section>
  );
}

function SideTask({ task, overdue, today }: { task: Task; overdue: boolean; today: string }) {
  const when = overdue ? dueLabel(task.due!, today) : `Planned ${relativeDay(task.date!, today).replace(/^Yesterday$/, 'yesterday')}`;
  const open = () => openEditor({ taskId: task.id });
  return (
    <div
      className="side-task"
      draggable
      onDragStart={(e) => setDragTask(e, task.id)}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open()}
      role="button"
      tabIndex={0}
      title={`${task.title}\n${when}. Drag onto the calendar to schedule it.`}
    >
      <Checkbox checked={false} color={taskColor(task.color)} size={16} onChange={() => toggleTask(task.id)} />
      <span className="side-task-text">
        <span className="side-task-title">{task.title}</span>
        <span className={`side-task-meta ${overdue ? 'is-overdue-meta' : 'is-unfinished-meta'}`}>{when}</span>
      </span>
    </div>
  );
}

function MiniMonth() {
  const date = useStore(ui, (s) => s.date);
  const weekStartsOn = useStore(settings, (s) => s.weekStartsOn);
  const [month, setMonth] = useState(() => startOfMonth(fromKey(date)));
  const [lastDate, setLastDate] = useState(date);
  if (date !== lastDate) {
    setLastDate(date);
    const d = fromKey(date);
    if (!isSameMonth(d, month)) setMonth(startOfMonth(d));
  }
  const tasks = useTasks();
  const busy = useMemo(() => new Set(tasks.filter((t) => !t.done && t.date).map((t) => t.date!)), [tasks]);
  const today = todayKey();
  const weeks = useMemo(() => {
    const first = weekDays(month, weekStartsOn)[0];
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7 + d)));
  }, [month, weekStartsOn]);

  return (
    <div className="minimonth">
      <div className="mm-head">
        <span>{format(month, 'MMMM yyyy')}</span>
        <div>
          <button className="icon-btn small" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
            <IconChevronLeft size={15} />
          </button>
          <button className="icon-btn small" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
            <IconChevronRight size={15} />
          </button>
        </div>
      </div>
      <div className="mm-grid">
        {weeks[0].map((d) => (
          <span key={'h' + d.getDay()} className="mm-dow">
            {format(d, 'EEEEE')}
          </span>
        ))}
        {weeks.flat().map((d) => {
          const k = dateKey(d);
          return (
            <button
              key={k}
              className={`mm-day ${isSameMonth(d, month) ? '' : 'is-out'} ${k === today ? 'is-today' : ''} ${k === date ? 'is-selected' : ''}`}
              onClick={() => {
                setDate(k);
                const v = ui.get().view;
                if (v === 'tasks' || v === 'settings') setView('planner');
              }}
            >
              {d.getDate()}
              {busy.has(k) && <i />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SyncBadge({ collapsed }: { collapsed: boolean }) {
  const sync = useStore(ui, (s) => s.sync);
  const refreshing = useStore(ui, (s) => s.refreshing);
  useNow(30000);
  let icon = <IconCloud size={16} />;
  let text = 'Synced';
  let cls = '';
  if (sync.state === 'off') {
    icon = <IconCloudOff size={16} />;
    text = 'Koofr sync off';
    cls = 'is-off';
  } else if (sync.state === 'syncing' || refreshing) {
    icon = <IconRefresh size={16} className="spin" />;
    text = sync.state === 'syncing' ? 'Syncing…' : 'Updating calendars…';
  } else if (sync.state === 'error') {
    icon = <IconAlert size={16} />;
    text = 'Sync problem';
    cls = 'is-error';
  } else if (sync.state === 'ok') {
    text = `Synced ${fmtAgo(sync.lastSync)}`;
  } else {
    text = settings.get().koofr.verified ? 'Waiting to sync' : 'Koofr not connected yet';
  }
  return (
    <button
      className={`sync-badge ${cls}`}
      title={collapsed ? [text, sync.message].filter(Boolean).join(' · ') : (sync.message ?? 'Sync with Koofr now')}
      onClick={() => {
        if (sync.state === 'off' || sync.state === 'error' || !settings.get().koofr.verified) setUi({ view: 'settings' });
        else void syncNow(true);
      }}
    >
      {icon}
      <span>{text}</span>
    </button>
  );
}
