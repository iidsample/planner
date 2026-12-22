import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { addDays, addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { useStore } from '../lib/store';
import { addDaysKey, dateKey, fmtDuration, fmtHour, fmtTime, fromKey, minutesOfDay, snap, todayKey, weekDays } from '../lib/date';
import { layoutColumns } from '../lib/layout';
import { settings } from '../state/settings';
import { overlapping, taskItem, useEventItems, useNow, useTasks, type Item } from '../state/hooks';
import { IconCalendar, IconChevronLeft, IconChevronRight } from './Icons';

const DAY_MIN = 24 * 60;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- day strip

/** The next 14 days as chips, plus a month picker for any other date. */
export function DayStrip({ value, onChange, noneLabel }: { value: string | null; onChange: (v: string | null) => void; noneLabel?: string }) {
  const today = todayKey();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDaysKey(today, i)), [today]);
  const [picking, setPicking] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  const outside = value !== null && !days.includes(value);

  useEffect(() => {
    stripRef.current?.querySelector<HTMLElement>('.day-chip.is-on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [value]);

  return (
    <div>
      <div className="daystrip" ref={stripRef}>
        {outside && (
          <button type="button" className="day-chip is-on" onClick={() => setPicking(true)}>
            <span>{format(fromKey(value!), 'EEE')}</span>
            <b>{format(fromKey(value!), 'MMM d')}</b>
          </button>
        )}
        {days.map((k, i) => {
          const d = fromKey(k);
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          return (
            <button key={k} type="button" className={`day-chip ${value === k ? 'is-on' : ''} ${weekend ? 'is-weekend' : ''}`} onClick={() => onChange(k)}>
              <span>{i === 0 ? 'Today' : i === 1 ? 'Tmrw' : format(d, 'EEE')}</span>
              <b>{d.getDate()}</b>
            </button>
          );
        })}
      </div>
      <div className="chip-row sched-actions">
        <button type="button" className={`chip-btn ${picking ? 'is-on' : ''}`} onClick={() => setPicking(!picking)}>
          <IconCalendar size={13} /> Pick a date
        </button>
        {noneLabel && (
          <button type="button" className={`chip-btn ${value === null ? 'is-on' : ''}`} onClick={() => onChange(null)}>
            {noneLabel}
          </button>
        )}
      </div>
      {picking && (
        <MonthPicker
          value={value}
          onPick={(k) => {
            onChange(k);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- month picker

export function MonthPicker({ value, onPick }: { value: string | null; onPick: (k: string) => void }) {
  const weekStartsOn = useStore(settings, (s) => s.weekStartsOn);
  const [month, setMonth] = useState(() => startOfMonth(value ? fromKey(value) : new Date()));
  const today = todayKey();
  const first = weekDays(month, weekStartsOn)[0];
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  return (
    <div className="month-pick">
      <div className="mm-head">
        <span>{format(month, 'MMMM yyyy')}</span>
        <div>
          <button type="button" className="icon-btn small" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
            <IconChevronLeft size={15} />
          </button>
          <button type="button" className="icon-btn small" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
            <IconChevronRight size={15} />
          </button>
        </div>
      </div>
      <div className="mm-grid">
        {cells.slice(0, 7).map((d) => (
          <span key={'h' + d.getDay()} className="mm-dow">
            {format(d, 'EEEEE')}
          </span>
        ))}
        {cells.map((d) => {
          const k = dateKey(d);
          return (
            <button
              type="button"
              key={k}
              className={`mm-day ${isSameMonth(d, month) ? '' : 'is-out'} ${k === today ? 'is-today' : ''} ${k === value ? 'is-selected' : ''}`}
              onClick={() => onPick(k)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- mini day timeline

type Drag =
  | { type: 'create'; a: number; b: number; y0: number; moved: boolean; touch: boolean }
  | { type: 'move'; offset: number; start: number; y0: number; moved: boolean }
  | { type: 'resize'; start: number; duration: number; y0: number; moved: boolean };

interface TimelineProps {
  date: string;
  /** Minutes from midnight, or null for "anytime". */
  start: number | null;
  duration: number;
  color: string;
  title: string;
  /** The task being edited, so it isn't drawn twice. */
  taskId?: string;
  onChange: (start: number, duration: number) => void;
}

/** A compact view of one day: your events and tasks in grey, the task being edited in color. Click to place, drag to move or resize. */
export function DayTimeline({ date, start, duration, color, title, taskId, onChange }: TimelineProps) {
  const HOUR = 40;
  const MIN_BLOCK = 26; // short tasks stay easy to grab
  const tasks = useTasks();
  const events = useEventItems();
  const now = useNow();
  const dayStartHour = useStore(settings, (s) => s.dayStartHour);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const isToday = date === dateKey(now);

  const { busy, allDay } = useMemo(() => {
    const day = fromKey(date);
    const evs = overlapping(events, day, addDays(day, 1));
    const items: Item[] = [...evs.filter((e) => !e.allDay), ...(tasks.filter((t) => t.date === date && t.time && t.id !== taskId).map(taskItem).filter(Boolean) as Item[])];
    const spans = items.map((item) => ({
      item,
      start: clamp((item.start.getTime() - day.getTime()) / 60000, 0, DAY_MIN),
      end: clamp((item.end.getTime() - day.getTime()) / 60000, 0, DAY_MIN),
    }));
    return { busy: spans, allDay: evs.filter((e) => e.allDay) };
  }, [date, events, tasks, taskId]);

  // While dragging, show the live position.
  let s = start;
  let dur = duration;
  if (drag?.type === 'move' && drag.moved) s = drag.start;
  if (drag?.type === 'resize') {
    s = drag.start;
    dur = drag.duration;
  }
  const end = s === null ? null : s + dur;
  const conflicts = s === null ? [] : busy.filter((b) => b.start < end! && b.end > s!);
  const placed = useMemo(() => layoutColumns(busy, 20), [busy]);

  // Scroll to the task, or to the start of the day, when the day changes.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const focus = start ?? (isToday ? minutesOfDay(new Date()) - 60 : dayStartHour * 60);
    el.scrollTop = Math.max(0, (focus / 60) * HOUR - 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const minAt = (clientY: number) => {
    const r = bodyRef.current!.getBoundingClientRect();
    return clamp(((clientY - r.top) / HOUR) * 60, 0, DAY_MIN);
  };
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  const begin = (init: Drag, onEnd: (d: Drag) => void) => {
    setDrag(init);
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.abs(ev.clientY - d.y0) > 4;
      const m = minAt(ev.clientY);
      if (d.type === 'create') {
        if (d.touch && moved) return cleanup(); // a moving touch is a scroll
        setDrag({ ...d, moved, b: snap(m) });
      } else if (d.type === 'move') setDrag({ ...d, moved, start: clamp(snap(m - d.offset), 0, DAY_MIN - dur) });
      else setDrag({ ...d, moved, duration: clamp(snap(m) - d.start, 15, DAY_MIN - d.start) });
    };
    const up = () => {
      const d = dragRef.current;
      cleanup();
      if (d) onEnd(d);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cleanup);
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cleanup);
  };

  const onBodyDown = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    const a = clamp(Math.floor(minAt(e.clientY) / 15) * 15, 0, DAY_MIN - 15);
    begin({ type: 'create', a, b: a + 15, y0: e.clientY, moved: false, touch: e.pointerType === 'touch' }, (d) => {
      if (d.type !== 'create') return;
      if (!d.moved) onChange(clamp(d.a, 0, DAY_MIN - duration), duration);
      else {
        const lo = Math.min(d.a, d.b);
        onChange(lo, Math.max(15, Math.abs(d.b - d.a)));
      }
    });
  };

  const onTaskDown = (e: RPointerEvent) => {
    if (e.button !== 0 || start === null) return;
    e.stopPropagation();
    begin({ type: 'move', offset: minAt(e.clientY) - start, start, y0: e.clientY, moved: false }, (d) => {
      if (d.type === 'move' && d.moved) onChange(d.start, duration);
    });
  };

  const onHandleDown = (e: RPointerEvent) => {
    if (e.button !== 0 || start === null) return;
    e.stopPropagation();
    begin({ type: 'resize', start, duration, y0: e.clientY, moved: false }, (d) => {
      if (d.type === 'resize' && d.moved) onChange(d.start, d.duration);
    });
  };

  const at = (min: number) => {
    const d = fromKey(date);
    d.setMinutes(min);
    return d;
  };
  const split = conflicts.length > 0; // share the width with what it overlaps

  return (
    <div className="mdt">
      {allDay.length > 0 && <div className="mdt-allday">All day: {allDay.map((e) => e.title).join(' · ')}</div>}
      <div className="mdt-scroll" ref={scrollRef}>
        <div className="mdt-body" ref={bodyRef} data-hour={HOUR} style={{ height: 24 * HOUR, backgroundSize: `100% ${HOUR}px` }} onPointerDown={onBodyDown}>
          {Array.from({ length: 23 }, (_, i) => (
            <span key={i} className="mdt-hour" style={{ top: (i + 1) * HOUR }}>
              {fmtHour(i + 1)}
            </span>
          ))}
          {placed.map(({ item: b, col, cols }) => {
            const w = conflicts.includes(b) ? 0.5 : 1; // only what overlaps the task makes room for it
            return (
              <div
                key={b.item.key}
                className={`mdt-busy ${b.item.kind === 'event' ? 'is-event' : ''}`}
                style={
                  {
                    top: (b.start / 60) * HOUR,
                    height: Math.max(16, ((b.end - b.start) / 60) * HOUR - 2),
                    left: `calc(48px + (100% - 56px) * ${(col / cols) * w})`,
                    width: `calc((100% - 56px) * ${w / cols} - 2px)`,
                    '--c': b.item.color,
                  } as CSSProperties
                }
              >
                {b.item.title}
              </div>
            );
          })}
          {isToday && <div className="mdt-now" style={{ top: (minutesOfDay(now) / 60) * HOUR }} />}
          {drag?.type === 'create' && drag.moved && (
            <div className="mdt-select" style={{ top: (Math.min(drag.a, drag.b) / 60) * HOUR, height: (Math.max(15, Math.abs(drag.b - drag.a)) / 60) * HOUR }} />
          )}
          {s !== null && (
            <div
              className={`mdt-task ${drag && drag.type !== 'create' ? 'is-dragging' : ''}`}
              style={
                {
                  top: (s / 60) * HOUR,
                  height: Math.max(MIN_BLOCK, (dur / 60) * HOUR - 2),
                  left: split ? 'calc(48px + (100% - 56px) * 0.5 + 2px)' : '48px',
                  '--c': color,
                } as CSSProperties
              }
              onPointerDown={onTaskDown}
            >
              <span className="mdt-task-title">{title.trim() || 'New task'}</span>
              {dur >= 45 && (
                <small>
                  {fmtTime(at(s))} – {fmtTime(at(s + dur))}
                </small>
              )}
              <div className="mdt-handle" onPointerDown={onHandleDown} title="Drag to change the length" />
            </div>
          )}
        </div>
      </div>
      <div className="mdt-foot">
        {s === null ? (
          <span className="muted">Anytime · click the timeline to pick a time</span>
        ) : (
          <span>
            {format(fromKey(date), 'EEE, MMM d')} · {fmtTime(at(s))} – {fmtTime(at(end!))} <span className="muted">({fmtDuration(dur)})</span>
          </span>
        )}
        {conflicts.length > 0 && <span className="mdt-conflict">Overlaps: {conflicts.map((c) => c.item.title).join(', ')}</span>}
      </div>
    </div>
  );
}
