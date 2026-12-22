import { useCallback, useEffect, useRef, useState } from 'react';
import { addDays } from 'date-fns';
import { addDaysKey, dateKey, fmtTime, fromKey, fromMinutes, minutesOfDay } from '../lib/date';
import { nextFreeSlot } from '../lib/overlaps';
import type { CarryKind } from '../lib/tasks';
import { updateTask } from '../state/data';
import { overlapping, taskItem, useEventItems, useTasks, type Item } from '../state/hooks';
import type { Task } from '../types';
import { CappedList } from './CappedList';
import { IconAlert, IconClock, IconFlag, IconMore } from './Icons';
import { MonthPicker } from './SchedulePicker';
import { TaskRow } from './TaskRow';

/** Next free start today (minutes from midnight) for a task this long, or null if nothing fits. */
export type FreeSlot = (duration: number) => number | null;

/** Looks for the next gap from now (rounded up to 15 min) between today's events and open timed tasks. */
export function useFreeSlotToday(): FreeSlot {
  const tasks = useTasks();
  const events = useEventItems();
  return useCallback(
    (duration: number) => {
      const now = new Date();
      const key = dateKey(now);
      const day = fromKey(key);
      const items = [
        ...overlapping(events, day, addDays(day, 1)).filter((e) => !e.allDay),
        ...(tasks.filter((t) => t.date === key && !t.done).map(taskItem).filter(Boolean) as Item[]),
      ];
      const busy = items.map((i) => ({ start: (i.start.getTime() - day.getTime()) / 60000, end: (i.end.getTime() - day.getTime()) / 60000 }));
      return nextFreeSlot(busy, Math.ceil(minutesOfDay(now) / 15) * 15, duration);
    },
    [tasks, events],
  );
}

interface Props {
  overdue: Task[];
  unfinished: Task[];
  today: string;
}

/** Today's "Needs attention" card: tasks past their due date, and tasks planned for an earlier day that weren't done. */
export function CarryOverCard({ overdue, unfinished, today }: Props) {
  const freeSlot = useFreeSlotToday();
  const total = overdue.length + unfinished.length;
  if (!total) return null;
  const row = (kind: CarryKind) => (t: Task) => <TaskRow key={t.id} task={t} actions={<CarryActions task={t} kind={kind} today={today} freeSlot={freeSlot} />} />;
  return (
    <section className="card carry">
      <div className="section-head">
        <h3>
          <IconAlert size={14} /> Needs attention · {total}
        </h3>
        <button
          className="btn btn-small btn-ghost"
          title="Put them all in today's Anytime list"
          onClick={() => [...overdue, ...unfinished].forEach((t) => updateTask(t.id, { date: today, time: null }))}
        >
          Move all to today
        </button>
      </div>
      {overdue.length > 0 && (
        <>
          <h4 className="carry-group is-overdue">
            <IconFlag size={12} /> Overdue · past due date
          </h4>
          <CappedList items={overdue} limit={8} render={row('overdue')} />
        </>
      )}
      {unfinished.length > 0 && (
        <>
          <h4 className="carry-group is-unfinished">
            <IconClock size={12} /> Unfinished · planned earlier
          </h4>
          <CappedList items={unfinished} limit={8} render={row('unfinished')} />
        </>
      )}
    </section>
  );
}

/** Today / Tomorrow / ⋯ buttons for a left-behind task. */
export function CarryActions({ task, kind, today, freeSlot }: { task: Task; kind: CarryKind; today: string; freeSlot: FreeSlot }) {
  const [open, setOpen] = useState<null | 'menu' | 'pick'>(null);
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (anchor.current && !anchor.current.contains(e.target as Node)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);

  const move = (patch: Partial<Task>) => {
    setOpen(null);
    updateTask(task.id, patch);
  };
  const slot = open === 'menu' ? freeSlot(task.duration) : null;
  const at = (min: number) => fmtTime(new Date(fromKey(today).getTime() + min * 60000));

  return (
    <>
      <button className="btn btn-small btn-ghost" title="Do it today (goes in the Anytime list)" onClick={() => move({ date: today, time: null })}>
        Today
      </button>
      <button
        className="btn btn-small btn-ghost"
        title={task.time ? 'Tomorrow, same time' : 'Tomorrow'}
        onClick={() => move({ date: addDaysKey(today, 1) })}
      >
        Tomorrow
      </button>
      <span className="menu-anchor" ref={anchor}>
        <button
          className="icon-btn small"
          aria-label="More ways to reschedule"
          aria-haspopup="menu"
          aria-expanded={open !== null}
          onClick={() => setOpen(open ? null : 'menu')}
        >
          <IconMore size={16} />
        </button>
        {open && (
          <div
            className={`popover ${open === 'pick' ? 'is-picker' : ''}`}
            onDragStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {open === 'menu' ? (
              <div className="menu" role="menu">
                <button role="menuitem" className="menu-item" disabled={slot == null} onClick={() => slot != null && move({ date: today, time: fromMinutes(slot) })}>
                  {slot == null ? 'No free time left today' : `Next free time today · ${at(slot)}`}
                </button>
                <button role="menuitem" className="menu-item" onClick={() => setOpen('pick')}>
                  Pick a date…
                </button>
                {kind === 'unfinished' && (
                  <button role="menuitem" className="menu-item" onClick={() => move({ date: null, time: null })}>
                    Unschedule
                  </button>
                )}
                {task.due && (
                  <button role="menuitem" className="menu-item" onClick={() => move({ due: null })}>
                    Remove due date
                  </button>
                )}
              </div>
            ) : (
              <MonthPicker value={null} onPick={(k) => move({ date: k, time: k === today ? null : task.time })} />
            )}
          </div>
        )}
      </span>
    </>
  );
}
