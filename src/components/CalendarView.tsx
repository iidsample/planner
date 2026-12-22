import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as RPointerEvent } from 'react';
import { addDays, addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { useStore } from '../lib/store';
import { taskColor } from '../lib/colors';
import { dateKey, fmtHour, fmtTime, fromKey, fromMinutes, minutesOfDay, snap, todayKey, weekDays } from '../lib/date';
import { getDragTask, hasDragTask, setDragTask } from '../lib/dnd';
import { layoutColumns } from '../lib/layout';
import { toggleTask, updateTask } from '../state/data';
import { settings } from '../state/settings';
import { openEditor, openEvent, setDate, setUi, ui, type CalMode } from '../state/ui';
import { overlapping, taskItem, useEventItems, useIsMobile, useNow, useTasks, type Item } from '../state/hooks';
import type { Task } from '../types';
import { Checkbox } from './Checkbox';
import { QuickAdd } from './QuickAdd';
import { TaskRow } from './TaskRow';
import { CappedList } from './CappedList';
import { IconChevronLeft, IconChevronRight, IconFlag, IconPanel } from './Icons';
import { byWhen, carryOver, needsAttention } from '../lib/tasks';
import { MOD } from '../lib/shortcuts';
import { MAIN_MIN, PANEL } from '../lib/resize';
import { ResizeHandle } from './ResizeHandle';

const HOUR = 48;
const DAY_MIN = 24 * 60;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const MODES: { mode: CalMode; label: string; short: string; key: string }[] = [
  { mode: 'day', label: 'Day', short: 'D', key: 'D' },
  { mode: '3day', label: '3 days', short: '3D', key: 'X' },
  { mode: 'week', label: 'Week', short: 'W', key: 'W' },
  { mode: 'month', label: 'Month', short: 'M', key: 'M' },
];

export function CalendarView() {
  const date = useStore(ui, (s) => s.date);
  const calMode = useStore(ui, (s) => s.calMode);
  const showTaskPanel = useStore(ui, (s) => s.showTaskPanel);
  const panelWidth = useStore(ui, (s) => s.panelWidth);
  const weekStartsOn = useStore(settings, (s) => s.weekStartsOn);
  const isMobile = useIsMobile();
  const mode: CalMode = isMobile && calMode === 'week' ? '3day' : calMode;
  const anchor = fromKey(date);

  const days = useMemo(() => {
    const a = fromKey(date);
    if (mode === 'day') return [a];
    if (mode === '3day') return [a, addDays(a, 1), addDays(a, 2)];
    return weekDays(a, weekStartsOn);
  }, [date, mode, weekStartsOn]);

  const move = (dir: number) => {
    if (mode === 'month') setDate(dateKey(addMonths(startOfMonth(anchor), dir)));
    else setDate(dateKey(addDays(anchor, dir * (mode === 'day' ? 1 : mode === '3day' ? 3 : 7))));
  };

  let title: string;
  if (mode === 'month') title = format(anchor, 'MMMM yyyy');
  else if (days.length === 1) title = format(anchor, isMobile ? 'EEE, MMM d' : 'EEEE, MMMM d, yyyy');
  else {
    const a = days[0];
    const b = days[days.length - 1];
    title = isSameMonth(a, b) ? `${format(a, 'MMM d')} – ${format(b, 'd, yyyy')}` : `${format(a, 'MMM d')} – ${format(b, 'MMM d, yyyy')}`;
  }

  return (
    <div className="view calendar">
      <header className="view-header cal-toolbar drag-region">
        <div className="cal-nav">
          <button className="btn btn-ghost" onClick={() => setDate(todayKey())}>
            Today
          </button>
          <button className="icon-btn" onClick={() => move(-1)} aria-label="Previous">
            <IconChevronLeft />
          </button>
          <button className="icon-btn" onClick={() => move(1)} aria-label="Next">
            <IconChevronRight />
          </button>
          <h1>{title}</h1>
        </div>
        <div className="cal-tools">
          <div className="segmented" role="tablist">
            {MODES.filter((m) => !(isMobile && m.mode === 'week')).map((m) => (
              <button key={m.mode} role="tab" aria-selected={mode === m.mode} className={mode === m.mode ? 'is-on' : ''} onClick={() => setUi({ calMode: m.mode })} title={`${m.label} (${m.key}) · ${MOD}← ${MOD}→ to switch views`}>
                {isMobile ? m.short : m.label}
              </button>
            ))}
          </div>
          {!isMobile && (
            <button className={`icon-btn ${showTaskPanel ? 'is-on' : ''}`} onClick={() => setUi({ showTaskPanel: !showTaskPanel })} title="Show tasks to schedule" aria-label="Toggle task panel">
              <IconPanel />
            </button>
          )}
        </div>
      </header>
      <div className="cal-body">
        {mode === 'month' ? <MonthGrid anchor={anchor} weekStartsOn={weekStartsOn} compact={isMobile} /> : <TimeGrid days={days} />}
        {showTaskPanel && !isMobile && (
          <>
            <ResizeHandle
              edge="left"
              label="To schedule width"
              width={panelWidth}
              limits={PANEL}
              cssVar="--panel-w"
              room={() => (document.querySelector('.cal-body')?.getBoundingClientRect().width ?? window.innerWidth) - MAIN_MIN}
              onResize={(w) => setUi({ panelWidth: w })}
              onCollapse={() => setUi({ showTaskPanel: false })}
            />
            <TaskPanel />
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- time grid

type Drag =
  | { type: 'create'; col: number; a: number; b: number; x0: number; y0: number; moved: boolean; touch: boolean }
  | { type: 'move'; taskId: string; col: number; start: number; duration: number; offset: number; x0: number; y0: number; moved: boolean; touch: boolean }
  | { type: 'resize'; taskId: string; col: number; start: number; duration: number; x0: number; y0: number; moved: boolean; touch: boolean };

interface Placed {
  item: Item;
  start: number;
  end: number;
}

function TimeGrid({ days }: { days: Date[] }) {
  const tasks = useTasks();
  const events = useEventItems();
  const now = useNow();
  const dayStartHour = useStore(settings, (s) => s.dayStartHour);
  const defaultDuration = useStore(settings, (s) => s.defaultDuration);
  const scrollRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const [hint, setHint] = useState<{ col: number; min: number; allDay?: boolean } | null>(null);
  const keys = days.map(dateKey);
  const today = dateKey(now);

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, (dayStartHour - 0.5) * HOUR);
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns = useMemo(
    () =>
      days.map((d) => {
        const k = dateKey(d);
        const evs = overlapping(events, d, addDays(d, 1));
        const dayTasks = tasks.filter((t) => t.date === k);
        const timed: Placed[] = [...evs.filter((e) => !e.allDay), ...(dayTasks.map(taskItem).filter(Boolean) as Item[])].map((item) => ({
          item,
          start: clamp((item.start.getTime() - d.getTime()) / 60000, 0, DAY_MIN),
          end: clamp((item.end.getTime() - d.getTime()) / 60000, 0, DAY_MIN),
        }));
        return {
          allDayEvents: evs.filter((e) => e.allDay),
          untimed: dayTasks.filter((t) => !t.time),
          // Deadlines for tasks not scheduled this day; drag one onto the grid to schedule it.
          deadlines: tasks.filter((t) => t.due === k && t.date !== k && !t.done),
          placed: layoutColumns(timed, 22),
        };
      }),
    [days, tasks, events],
  );

  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  const pos = (x: number, y: number) => {
    const r = colsRef.current!.getBoundingClientRect();
    return {
      col: clamp(Math.floor((x - r.left) / (r.width / days.length)), 0, days.length - 1),
      min: clamp(((y - r.top) / HOUR) * 60, 0, DAY_MIN),
    };
  };

  const begin = (init: Drag) => {
    setDrag(init);
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.abs(ev.clientX - d.x0) > 4 || Math.abs(ev.clientY - d.y0) > 4;
      if (d.touch) {
        if (moved) cleanup(); // a touch that moves is a scroll, not a drag
        return;
      }
      const p = pos(ev.clientX, ev.clientY);
      if (d.type === 'create') setDrag({ ...d, moved, b: snap(p.min) });
      else if (d.type === 'move') setDrag({ ...d, moved, col: p.col, start: clamp(snap(p.min - d.offset), 0, DAY_MIN - 15) });
      else setDrag({ ...d, moved, duration: clamp(snap(p.min) - d.start, 15, DAY_MIN - d.start) });
    };
    const onUp = () => {
      const d = dragRef.current;
      cleanup();
      if (d) finish(d);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', cleanup);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', cleanup);
  };

  const finish = (d: Drag) => {
    if (d.type === 'create') {
      if (!d.moved) openEditor({ draft: { date: keys[d.col], time: fromMinutes(d.a), duration: defaultDuration } });
      else {
        const s = Math.min(d.a, d.b);
        const e = Math.max(d.a, d.b);
        openEditor({ draft: { date: keys[d.col], time: fromMinutes(s), duration: Math.max(15, e - s) } });
      }
    } else if (d.type === 'move') {
      if (!d.moved) openEditor({ taskId: d.taskId });
      else updateTask(d.taskId, { date: keys[d.col], time: fromMinutes(d.start) });
    } else if (d.moved) {
      updateTask(d.taskId, { duration: d.duration });
    }
  };

  const onColumnDown = (e: RPointerEvent, col: number) => {
    if (e.button !== 0) return;
    const p = pos(e.clientX, e.clientY);
    const a = clamp(Math.floor(p.min / 15) * 15, 0, DAY_MIN - 15);
    begin({ type: 'create', col, a, b: a + 15, x0: e.clientX, y0: e.clientY, moved: false, touch: e.pointerType === 'touch' });
  };

  const onTaskDown = (e: RPointerEvent, t: Task, col: number, resize = false) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = pos(e.clientX, e.clientY);
    const start = minutesOfDay(fromKeyTime(t));
    const base = { taskId: t.id, col, start, duration: t.duration, x0: e.clientX, y0: e.clientY, moved: false, touch: e.pointerType === 'touch' };
    begin(resize ? { type: 'resize', ...base } : { type: 'move', ...base, offset: p.min - start });
  };

  // HTML5 drops from the task panel / lists
  const onDragOver = (e: DragEvent) => {
    if (!hasDragTask(e)) return;
    e.preventDefault();
    const p = pos(e.clientX, e.clientY);
    setHint({ col: p.col, min: clamp(Math.floor(p.min / 15) * 15, 0, DAY_MIN - 15) });
  };
  const onDrop = (e: DragEvent) => {
    const id = getDragTask(e);
    setHint(null);
    if (!id) return;
    e.preventDefault();
    const p = pos(e.clientX, e.clientY);
    updateTask(id, { date: keys[p.col], time: fromMinutes(clamp(Math.floor(p.min / 15) * 15, 0, DAY_MIN - 15)) });
  };

  const draggingTaskId = drag && drag.type !== 'create' && drag.moved ? drag.taskId : null;
  const draggedTask = draggingTaskId ? tasks.find((t) => t.id === draggingTaskId) : undefined;
  const gridTemplate = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div className="tg">
      <div className="tg-head">
        <div className="tg-gutter" />
        <div className="tg-head-days" style={gridTemplate}>
          {days.map((d, i) => (
            <button
              key={keys[i]}
              className={`tg-dayhead ${keys[i] === today ? 'is-today' : ''}`}
              onClick={() => {
                setDate(keys[i]);
                setUi({ view: 'planner' });
              }}
              title="Open in Planner"
            >
              <span className="tg-dow">{format(d, 'EEE')}</span>
              <span className="tg-num">{d.getDate()}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="tg-allday">
        <div className="tg-gutter tg-allday-label">all-day</div>
        <div className="tg-allday-days" style={gridTemplate}>
          {columns.map((c, i) => (
            <div
              key={keys[i]}
              className={`tg-allday-cell ${hint?.allDay && hint.col === i ? 'is-hint' : ''}`}
              onClick={(e) => e.target === e.currentTarget && openEditor({ draft: { date: keys[i], time: null } })}
              onDragOver={(e) => {
                if (!hasDragTask(e)) return;
                e.preventDefault();
                e.stopPropagation();
                setHint({ col: i, min: 0, allDay: true });
              }}
              onDragLeave={() => setHint(null)}
              onDrop={(e) => {
                const id = getDragTask(e);
                setHint(null);
                if (id) {
                  e.preventDefault();
                  updateTask(id, { date: keys[i], time: null });
                }
              }}
            >
              {c.allDayEvents.map((ev) => (
                <button key={ev.key} className="ad-chip ad-event" style={{ '--c': ev.color } as CSSProperties} onClick={() => openEvent(ev.calendar!.id, ev.event!.id)} title={ev.title}>
                  {ev.title}
                </button>
              ))}
              {c.untimed.map((t) => (
                <div
                  key={t.id}
                  className={`ad-chip ad-task ${t.done ? 'is-done' : ''}`}
                  style={{ '--c': taskColor(t.color) } as CSSProperties}
                  draggable
                  onDragStart={(e) => setDragTask(e, t.id)}
                  onClick={() => openEditor({ taskId: t.id })}
                  title={t.title}
                >
                  <Checkbox checked={t.done} color={taskColor(t.color)} onChange={() => toggleTask(t.id)} size={13} />
                  <span>{t.title}</span>
                </div>
              ))}
              {c.deadlines.map((t) => (
                <div
                  key={'due-' + t.id}
                  className="ad-chip ad-due"
                  style={{ '--c': taskColor(t.color) } as CSSProperties}
                  draggable
                  onDragStart={(e) => setDragTask(e, t.id)}
                  onClick={() => openEditor({ taskId: t.id })}
                  title={`Due: ${t.title}${t.date ? '' : ' (not scheduled; drag onto the calendar to schedule)'}`}
                >
                  <IconFlag size={12} />
                  <span>{t.title}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="tg-scroll" ref={scrollRef}>
        <div className="tg-body" style={{ height: 24 * HOUR }}>
          <div className="tg-gutter tg-hours">
            {Array.from({ length: 23 }, (_, i) => (
              <span key={i} style={{ top: (i + 1) * HOUR }}>
                {fmtHour(i + 1)}
              </span>
            ))}
          </div>
          <div
            className="tg-cols"
            ref={colsRef}
            style={gridTemplate}
            onDragOver={onDragOver}
            onDragLeave={(e) => {
              if (!colsRef.current?.contains(e.relatedTarget as Node)) setHint(null);
            }}
            onDrop={onDrop}
          >
            {columns.map((c, i) => (
              <div key={keys[i]} className={`tg-col ${keys[i] === today ? 'is-today' : ''}`} onPointerDown={(e) => onColumnDown(e, i)}>
                {c.placed.map(({ item: p, col, cols }) => {
                  if (p.item.task && p.item.task.id === draggingTaskId) return null;
                  const style = {
                    top: (p.start / 60) * HOUR,
                    height: Math.max(20, ((p.end - p.start) / 60) * HOUR - 2),
                    left: `calc(${(col / cols) * 100}% + 2px)`,
                    width: `calc(${100 / cols}% - 5px)`,
                    '--c': p.item.color,
                  } as CSSProperties;
                  return <GridItem key={p.item.key} item={p.item} style={style} onTaskDown={(e, resize) => onTaskDown(e, p.item.task!, i, resize)} />;
                })}

                {drag && drag.type !== 'create' && drag.moved && drag.col === i && draggedTask && (
                  <div
                    className="gi gi-task is-ghost"
                    style={{ top: (drag.start / 60) * HOUR, height: Math.max(20, (drag.duration / 60) * HOUR - 2), left: 2, right: 3, '--c': taskColor(draggedTask.color) } as CSSProperties}
                  >
                    <div className="gi-title">{draggedTask.title}</div>
                    <div className="gi-time">
                      {fmtTime(at(keys[i], drag.start))} – {fmtTime(at(keys[i], drag.start + drag.duration))}
                    </div>
                  </div>
                )}

                {drag && drag.type === 'create' && drag.moved && drag.col === i && (
                  <div className="tg-selection" style={{ top: (Math.min(drag.a, drag.b) / 60) * HOUR, height: (Math.max(15, Math.abs(drag.b - drag.a)) / 60) * HOUR }}>
                    {fmtTime(at(keys[i], Math.min(drag.a, drag.b)))} – {fmtTime(at(keys[i], Math.max(Math.min(drag.a, drag.b) + 15, Math.max(drag.a, drag.b))))}
                  </div>
                )}

                {hint && !hint.allDay && hint.col === i && (
                  <div className="tg-selection is-drop" style={{ top: (hint.min / 60) * HOUR, height: (defaultDuration / 60) * HOUR }}>
                    {fmtTime(at(keys[i], hint.min))}
                  </div>
                )}

                {keys[i] === today && (
                  <div className="tg-now" style={{ top: (minutesOfDay(now) / 60) * HOUR }}>
                    <i />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function at(key: string, min: number): Date {
  const d = fromKey(key);
  d.setMinutes(min);
  return d;
}

function fromKeyTime(t: Task): Date {
  return at(t.date!, t.time ? Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3, 5)) : 0);
}

function GridItem({ item, style, onTaskDown }: { item: Item; style: CSSProperties; onTaskDown: (e: RPointerEvent, resize: boolean) => void }) {
  const h = Number(style.height);
  const short = h < 34;
  if (item.kind === 'event') {
    return (
      <div className={`gi gi-event ${short ? 'is-short' : ''}`} style={style} onPointerDown={(e) => e.stopPropagation()} onClick={() => openEvent(item.calendar!.id, item.event!.id)} title={item.title}>
        <div className="gi-title">
          {item.title}
          {short && <span className="gi-inline-time">, {fmtTime(item.start)}</span>}
        </div>
        {!short && (
          <div className="gi-time">
            {fmtTime(item.start)} – {fmtTime(item.end)}
          </div>
        )}
        {!short && h > 64 && item.event?.location && <div className="gi-time">{item.event.location}</div>}
      </div>
    );
  }
  const t = item.task!;
  return (
    <div className={`gi gi-task ${t.done ? 'is-done' : ''} ${short ? 'is-short' : ''}`} style={style} onPointerDown={(e) => onTaskDown(e, false)} title={t.title}>
      <div className="gi-row">
        <Checkbox checked={t.done} color={item.color} onChange={() => toggleTask(t.id)} size={14} />
        <div className="gi-title">
          {t.title}
          {short && <span className="gi-inline-time">, {fmtTime(item.start)}</span>}
        </div>
      </div>
      {!short && (
        <div className="gi-time">
          {fmtTime(item.start)} – {fmtTime(item.end)}
        </div>
      )}
      <div className="gi-resize" onPointerDown={(e) => onTaskDown(e, true)} />
    </div>
  );
}

// ---------------------------------------------------------------- month grid

function MonthGrid({ anchor, weekStartsOn, compact }: { anchor: Date; weekStartsOn: 0 | 1 | 6; compact: boolean }) {
  const tasks = useTasks();
  const events = useEventItems();
  const today = todayKey();
  const [hint, setHint] = useState<string | null>(null);
  const month = startOfMonth(anchor);
  const first = weekDays(month, weekStartsOn)[0];
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const maxChips = compact ? 0 : 3;

  return (
    <div className="month">
      <div className="month-dows">
        {cells.slice(0, 7).map((d) => (
          <span key={d.getDay()}>{format(d, compact ? 'EEEEE' : 'EEE')}</span>
        ))}
      </div>
      <div className="month-grid">
        {cells.map((d) => {
          const k = dateKey(d);
          const evs = overlapping(events, d, addDays(d, 1));
          const dayTasks = tasks.filter((t) => t.date === k);
          const items: { key: string; label: string; color: string; time?: string; done?: boolean; task?: Task; item?: Item; due?: boolean }[] = [
            ...evs.filter((e) => e.allDay).map((e) => ({ key: e.key, label: e.title, color: e.color, item: e })),
            ...dayTasks.filter((t) => !t.time).map((t) => ({ key: t.id, label: t.title, color: taskColor(t.color), done: t.done, task: t })),
            ...[...evs.filter((e) => !e.allDay), ...(dayTasks.map(taskItem).filter(Boolean) as Item[])]
              .sort((a, b) => a.start.getTime() - b.start.getTime())
              .map((i) => ({ key: i.key, label: i.title, color: i.color, time: fmtTime(i.start), done: i.task?.done, task: i.task, item: i.kind === 'event' ? i : undefined })),
            ...tasks.filter((t) => t.due === k && t.date !== k && !t.done).map((t) => ({ key: 'due-' + t.id, label: t.title, color: taskColor(t.color), task: t, due: true })),
          ];
          const extra = items.length - maxChips;
          return (
            <div
              key={k}
              className={`month-cell ${isSameMonth(d, month) ? '' : 'is-out'} ${k === today ? 'is-today' : ''} ${hint === k ? 'is-hint' : ''}`}
              onClick={(e) => {
                if (compact) {
                  setDate(k);
                  setUi({ calMode: 'day' });
                } else if (e.target === e.currentTarget) openEditor({ draft: { date: k } });
              }}
              onDragOver={(e) => {
                if (hasDragTask(e)) {
                  e.preventDefault();
                  setHint(k);
                }
              }}
              onDragLeave={() => setHint(null)}
              onDrop={(e) => {
                const id = getDragTask(e);
                setHint(null);
                if (id) {
                  e.preventDefault();
                  updateTask(id, { date: k });
                }
              }}
            >
              <button
                className="month-num"
                onClick={(e) => {
                  e.stopPropagation();
                  setDate(k);
                  setUi({ calMode: 'day' });
                }}
              >
                {d.getDate()}
              </button>
              {compact ? (
                <div className="month-dots">
                  {items.slice(0, 4).map((i) => (
                    <i key={i.key} style={{ background: i.color }} />
                  ))}
                </div>
              ) : (
                <>
                  {items.slice(0, maxChips).map((i) => (
                    <div
                      key={i.key}
                      className={`month-chip ${i.task ? 'is-task' : 'is-event'} ${i.done ? 'is-done' : ''} ${i.time ? '' : 'is-allday'} ${i.due ? 'is-due' : ''}`}
                      style={{ '--c': i.color } as CSSProperties}
                      draggable={!!i.task}
                      onDragStart={(e) => i.task && setDragTask(e, i.task.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (i.task) openEditor({ taskId: i.task.id });
                        else if (i.item) openEvent(i.item.calendar!.id, i.item.event!.id);
                      }}
                      title={i.label}
                    >
                      {i.due && <IconFlag size={11} className="month-chip-flag" />}
                      {i.time && <span className="month-chip-time">{i.time}</span>}
                      <span className="month-chip-label">{i.label}</span>
                    </div>
                  ))}
                  {extra > 0 && (
                    <button
                      className="month-more"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDate(k);
                        setUi({ calMode: 'day' });
                      }}
                    >
                      +{extra} more
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- task panel

function TaskPanel() {
  const tasks = useTasks();
  const date = useStore(ui, (s) => s.date);
  const today = todayKey();
  // Same order as the Planner card and the sidebar: past their due date first, then left from earlier days.
  const carry = carryOver(tasks, today);
  const overdue = [...carry.overdue, ...carry.unfinished];
  // Unscheduled tasks, those with the nearest deadline first.
  const inbox = tasks.filter((t) => !t.date && !t.done && !needsAttention(t, today)).sort(byWhen);
  const anytime = tasks.filter((t) => t.date === date && !t.time && !t.done);

  return (
    <aside className="task-panel">
      <div className="panel-head">
        <h3>To schedule</h3>
        <span className="muted small">Drag a task onto the calendar</span>
      </div>
      <QuickAdd defaultDate={null} compact placeholder="Add to inbox…" />
      <div className="panel-scroll">
        {overdue.length > 0 && (
          <>
            <h4 className="panel-section is-overdue">Needs attention</h4>
            <CappedList items={overdue} limit={30} render={(t) => <TaskRow key={t.id} task={t} />} />
          </>
        )}
        {anytime.length > 0 && (
          <>
            <h4 className="panel-section">Anytime · {date === today ? 'Today' : format(fromKey(date), 'EEE, MMM d')}</h4>
            {anytime.map((t) => (
              <TaskRow key={t.id} task={t} contextDate={date} />
            ))}
          </>
        )}
        <h4 className="panel-section">Unscheduled</h4>
        {inbox.length ? <CappedList items={inbox} limit={100} render={(t) => <TaskRow key={t.id} task={t} />} /> : <p className="muted small panel-empty">No unscheduled tasks. Tasks you add without a day land here, ready to drag onto the calendar.</p>}
      </div>
    </aside>
  );
}
