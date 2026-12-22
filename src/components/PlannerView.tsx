import { useMemo, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { addDays, format } from 'date-fns';
import { useStore } from '../lib/store';
import { dateKey, fmtDuration, fmtTime, fromKey, fromMinutes, minutesOfDay, addDaysKey, weekDays } from '../lib/date';
import { toggleTask, updateTask } from '../state/data';
import { settings } from '../state/settings';
import { openEditor, openEvent, setDate, ui } from '../state/ui';
import { overlapping, taskItem, useEventItems, useNow, useTasks, type Item } from '../state/hooks';
import type { Task } from '../types';
import { Checkbox } from './Checkbox';
import { QuickAdd } from './QuickAdd';
import { TaskRow } from './TaskRow';
import { CarryOverCard } from './CarryOver';
import { byWhen, carryOver, dueLabel, dueStatus, needsAttention } from '../lib/tasks';
import { clashesInGroup, nextFreeSlot, overlapGroups } from '../lib/overlaps';
import { IconAlert, IconCalendar, IconCheck, IconChevronLeft, IconChevronRight, IconClock, IconFlag, IconPlus } from './Icons';

const EMOJI = /^\p{Extended_Pictographic}/u;

export function PlannerView() {
  const date = useStore(ui, (s) => s.date);
  const weekStartsOn = useStore(settings, (s) => s.weekStartsOn);
  const tasks = useTasks();
  const events = useEventItems();
  const now = useNow();
  const today = dateKey(now);
  const day = fromKey(date);
  const days = useMemo(() => weekDays(fromKey(date), weekStartsOn), [date, weekStartsOn]);

  const { allDay, anytime, timeline, dayTasks, carry, dueHere } = useMemo(() => {
    const d = fromKey(date);
    const dayEvents = overlapping(events, d, addDays(d, 1));
    const dayTasks = tasks.filter((t) => t.date === date);
    const anytime = dayTasks.filter((t) => !t.time).sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt);
    const timeline = [...dayEvents.filter((e) => !e.allDay), ...(dayTasks.map(taskItem).filter(Boolean) as Item[])].sort(
      (a, b) => a.start.getTime() - b.start.getTime() || (a.kind === 'event' ? -1 : 1),
    );
    // Left-behind tasks are shown on today only.
    const carry = date === today ? carryOver(tasks, today) : { overdue: [], unfinished: [] };
    // Deadlines on this day for tasks that aren't scheduled on it (those already show in the timeline/anytime).
    const dueHere = tasks.filter((t) => !t.done && t.due === date && t.date !== date && !(date === today && needsAttention(t, today))).sort(byWhen);
    return { allDay: dayEvents.filter((e) => e.allDay), anytime, timeline, dayTasks, carry, dueHere };
  }, [tasks, events, date, today]);

  const doneCount = dayTasks.filter((t) => t.done).length;

  const empty = !timeline.length && !anytime.length && !allDay.length && !dueHere.length;

  return (
    <div className="view planner">
      <header className="view-header drag-region">
        <div className="planner-title">
          <h1>{format(day, 'EEEE')}</h1>
          <div className="subtitle">
            {format(day, 'MMMM d, yyyy')}
            {date === today && <span className="today-pill">Today</span>}
          </div>
        </div>
        <div className="header-actions">
          {date !== today && (
            <button className="btn btn-ghost" onClick={() => setDate(today)}>
              Today
            </button>
          )}
          <button className="icon-btn" onClick={() => setDate(addDaysKey(date, -1))} aria-label="Previous day">
            <IconChevronLeft />
          </button>
          <button className="icon-btn" onClick={() => setDate(addDaysKey(date, 1))} aria-label="Next day">
            <IconChevronRight />
          </button>
        </div>
      </header>

      <WeekStrip date={date} days={days} tasks={tasks} events={events} today={today} />

      <div className="planner-scroll">
        <div className="planner-inner">
          {dayTasks.length > 0 && (
            <div className="progress">
              <div className="progress-bar">
                <span style={{ width: `${(doneCount / dayTasks.length) * 100}%` }} />
              </div>
              <span className="progress-label">
                {doneCount} of {dayTasks.length} done
              </span>
            </div>
          )}

          {date === today && <CarryOverCard overdue={carry.overdue} unfinished={carry.unfinished} today={today} />}

          {dueHere.length > 0 && (
            <section className="card due-card">
              <div className="section-head">
                <h3>
                  <IconFlag size={14} /> Due {date === today ? 'today' : 'this day'} · {dueHere.length}
                </h3>
                <span className="muted small">Not scheduled {date === today ? 'today' : 'on this day'}</span>
              </div>
              {dueHere.map((t) => (
                <TaskRow key={t.id} task={t} showToday={date === today} />
              ))}
            </section>
          )}

          {allDay.length > 0 && (
            <div className="allday-chips">
              {allDay.map((e) => (
                <button key={e.key} className="allday-chip" style={{ '--c': e.color } as CSSProperties} onClick={() => openEvent(e.calendar!.id, e.event!.id)}>
                  <IconCalendar size={13} /> {e.title}
                </button>
              ))}
            </div>
          )}

          {anytime.length > 0 && (
            <section className="anytime">
              <h3 className="section-title">Anytime</h3>
              {anytime.map((t) => (
                <TaskRow key={t.id} task={t} contextDate={date} />
              ))}
            </section>
          )}

          {timeline.length > 0 && <Timeline items={timeline} now={now} isToday={date === today} date={date} />}

          {empty && (
            <div className="empty">
              <div className="empty-art">
                <IconCalendar size={34} />
              </div>
              <h3>Nothing planned{date === today ? ' today' : ''}</h3>
              <p>Add a task below, or import your Google Calendar in Settings to see your events here.</p>
              <button className="btn btn-primary" onClick={() => openEditor({ draft: { date, time: '09:00' } })}>
                <IconPlus size={16} /> Plan something
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="planner-footer">
        <QuickAdd defaultDate={date} placeholder={`Add to ${date === today ? 'today' : format(day, 'EEE, MMM d')}… try “Gym 7am 1h”`} />
      </div>
    </div>
  );
}

function WeekStrip({ date, days, tasks, events, today }: { date: string; days: Date[]; tasks: Task[]; events: Item[]; today: string }) {
  const counts = useMemo(
    () => days.map((d) => tasks.filter((t) => t.date === dateKey(d)).length + overlapping(events, d, addDays(d, 1)).length),
    [days, tasks, events],
  );
  return (
    <div className="weekstrip">
      <button className="icon-btn small" onClick={() => setDate(addDaysKey(date, -7))} aria-label="Previous week">
        <IconChevronLeft size={16} />
      </button>
      {days.map((d, i) => {
        const k = dateKey(d);
        return (
          <button key={k} className={`ws-day ${k === date ? 'is-selected' : ''} ${k === today ? 'is-today' : ''}`} onClick={() => setDate(k)}>
            <span className="ws-dow">{format(d, 'EEE')}</span>
            <span className="ws-num">{d.getDate()}</span>
            <span className="ws-dot">{counts[i] > 0 && <i />}</span>
          </button>
        );
      })}
      <button className="icon-btn small" onClick={() => setDate(addDaysKey(date, 7))} aria-label="Next week">
        <IconChevronRight size={16} />
      </button>
    </div>
  );
}

function Timeline({ items, now, isToday, date }: { items: Item[]; now: Date; isToday: boolean; date: string }) {
  const rows: ReactNode[] = [];
  let cursor: number | null = null;
  let nowPlaced = !isToday;
  const n = now.getTime();
  const day = fromKey(date).getTime();
  const minutesOf = (d: Date) => (d.getTime() - day) / 60000;
  const isPast = date < dateKey(now);
  // A task whose time has gone by without being ticked off: on an earlier day, or earlier today.
  const missed = (i: Item) => !!i.task && !i.task.done && (isPast || (isToday && i.end.getTime() <= n));

  // Where a clashing task could go instead: the next gap on this day that fits it (from now, if today).
  const moveTarget = (task: Item): number | null => {
    const busy = items
      .filter((i) => i !== task && !i.task?.done)
      .map((i) => ({ start: minutesOf(i.start), end: minutesOf(i.end) }));
    let from = minutesOf(task.start);
    if (isToday) from = Math.max(from, Math.ceil(minutesOf(now) / 15) * 15);
    return nextFreeSlot(busy, from, task.task!.duration);
  };

  for (const group of overlapGroups(items)) {
    const s = group[0].start.getTime();
    const e = Math.max(...group.map((i) => i.end.getTime()));
    if (cursor !== null && s - cursor >= 30 * 60000) {
      if (!nowPlaced && n < s && n >= cursor) {
        rows.push(<NowRow key="now" now={now} />);
        nowPlaced = true;
      }
      rows.push(<FreeRow key={`free-${s}`} from={new Date(cursor)} to={group[0].start} date={date} />);
    }
    if (!nowPlaced && n < s) {
      rows.push(<NowRow key="now" now={now} />);
      nowPlaced = true;
    }
    const active = (i: Item) => isToday && n >= i.start.getTime() && n < i.end.getTime();
    const missedProps = (i: Item) => (missed(i) ? { missed: true, moveTo: isToday ? moveTarget(i) : undefined } : {});
    if (group.length === 1) {
      rows.push(<TimelineRow key={group[0].key} item={group[0]} active={active(group[0])} {...missedProps(group[0])} />);
    } else {
      // Events and open tasks clash with each other; completed and missed tasks never warn (that time has gone).
      const perItem = clashesInGroup(group, (i) => !i.task?.done && !missed(i));
      const warn = perItem.some((c) => c.length > 0);
      rows.push(
        <div key={'clash-' + group[0].key} className={`tl-cluster ${warn ? 'is-warn' : ''}`}>
          {group.map((item, idx) => {
            const clashes = perItem[idx].length ? perItem[idx] : undefined;
            if (missed(item)) return <TimelineRow key={item.key} item={item} active={active(item)} {...missedProps(item)} />;
            return <TimelineRow key={item.key} item={item} active={active(item)} clashes={clashes} moveTo={clashes && item.task ? moveTarget(item) : undefined} />;
          })}
        </div>,
      );
    }
    cursor = Math.max(cursor ?? 0, e);
  }
  if (!nowPlaced) rows.push(<NowRow key="now" now={now} />);
  return <section className="timeline">{rows}</section>;
}

interface RowProps {
  item: Item;
  active: boolean;
  /** What this task overlaps, and by how many minutes. */
  clashes?: { title: string; minutes: number }[];
  /** Next free start (minutes from midnight) for "Move to …"; null if nothing fits today. */
  moveTo?: number | null;
  /** An open task whose time has passed. With moveTo (today) it offers the next free time, otherwise "Today". */
  missed?: boolean;
}

function TimelineRow({ item, active, clashes, moveTo, missed }: RowProps) {
  const t = item.task;
  const mins = Math.max(0, Math.round((item.end.getTime() - item.start.getTime()) / 60000));
  const pillH = Math.max(46, Math.min(150, mins * 1.05));
  const emoji = item.title.match(EMOJI)?.[0];
  const open = () => (t ? openEditor({ taskId: t.id }) : openEvent(item.calendar!.id, item.event!.id));

  return (
    <div className={`tl-row ${t?.done ? 'is-done' : ''} ${missed ? 'is-missed' : ''} ${active ? 'is-active' : ''} ${t ? 'is-task' : 'is-event'}`} onClick={open} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <div className="tl-time">{fmtTime(item.start)}</div>
      <div className="tl-rail">
        <div className="tl-pill" style={{ '--c': item.color, height: pillH } as CSSProperties}>
          {t?.done ? <IconCheck size={18} strokeWidth={3} /> : emoji ? <span className="tl-emoji">{emoji}</span> : t ? <span className="tl-initial">{item.title.trim().charAt(0).toUpperCase()}</span> : <IconCalendar size={17} />}
        </div>
      </div>
      <div className="tl-body">
        <div className="tl-meta">
          {fmtTime(item.start)} – {fmtTime(item.end)} <span>({fmtDuration(mins)})</span>
          {active && <span className="tl-live">Now</span>}
        </div>
        <div className="tl-title">{emoji ? item.title.slice(emoji.length).trim() : item.title}</div>
        {item.calendar && (
          <div className="tl-sub">
            <span className="dot" style={{ background: item.color }} />
            {item.calendar.name}
            {item.event?.location ? ` · ${item.event.location}` : ''}
          </div>
        )}
        {t?.due && (
          <div className={`tl-sub due due-${dueStatus(t, dateKey(new Date()))}`}>
            <IconFlag size={12} /> {dueLabel(t.due, dateKey(new Date()))}
          </div>
        )}
        {t?.notes && <div className="tl-sub tl-notes">{t.notes}</div>}
        {missed && t && <MissedBar task={t} moveTo={moveTo} />}
        {clashes && clashes.length > 0 && (
          <div className="tl-overlap">
            <span>
              <IconAlert size={13} /> Overlaps {clashes.map((c) => `${c.title} (${fmtDuration(c.minutes)})`).join(', ')}
            </span>
            {!t && <span className="tl-overlap-note">change it in Google Calendar</span>}
            {t && (
            <button
              className="btn btn-small btn-ghost tl-move"
              disabled={moveTo == null}
              title={moveTo == null ? 'No free time left on this day that fits this task' : 'Move this task to the next free time that fits'}
              onClick={(e) => {
                e.stopPropagation();
                if (moveTo != null) updateTask(t.id, { time: fromMinutes(moveTo) });
              }}
            >
              {moveTo == null ? 'No free time left today' : `Move to ${fmtTime(new Date(fromKey(t.date!).getTime() + moveTo * 60000))}`}
            </button>
            )}
          </div>
        )}
      </div>
      {t && (
        <div className="tl-check">
          <Checkbox checked={t.done} color={item.color} onChange={() => toggleTask(t.id)} size={26} />
        </div>
      )}
    </div>
  );
}

function MissedBar({ task, moveTo }: { task: Task; moveTo?: number | null }) {
  const today = dateKey(new Date());
  const go = (e: MouseEvent, patch: Partial<Task>) => {
    e.stopPropagation();
    updateTask(task.id, patch);
  };
  return (
    <div className="tl-missed" onKeyDown={(e) => e.stopPropagation()}>
      <span>
        <IconClock size={13} /> Missed
      </span>
      {moveTo !== undefined ? (
        <button
          className="btn btn-small btn-ghost tl-move"
          disabled={moveTo === null}
          title={moveTo === null ? 'No free time left today that fits this task' : 'Move to the next free time today that fits'}
          onClick={(e) => moveTo !== null && go(e, { date: today, time: fromMinutes(moveTo) })}
        >
          {moveTo === null ? 'No free time left today' : `Move to ${fmtTime(new Date(fromKey(today).getTime() + moveTo * 60000))}`}
        </button>
      ) : (
        <button className="btn btn-small btn-ghost tl-move" title="Do it today (goes in the Anytime list)" onClick={(e) => go(e, { date: today, time: null })}>
          Today
        </button>
      )}
      <button className="btn btn-small btn-ghost tl-move" title="Tomorrow, same time" onClick={(e) => go(e, { date: addDaysKey(today, 1) })}>
        Tomorrow
      </button>
    </div>
  );
}

function FreeRow({ from, to, date }: { from: Date; to: Date; date: string }) {
  const gap = Math.round((to.getTime() - from.getTime()) / 60000);
  return (
    <button className="tl-free" onClick={() => openEditor({ draft: { date, time: fromMinutes(minutesOfDay(from)), duration: Math.min(60, gap) } })}>
      <span className="tl-time" />
      <span className="tl-rail">
        <span className="tl-dash" />
      </span>
      <span className="tl-free-label">
        Free · {fmtDuration(gap)}
        <span className="tl-free-add">
          <IconPlus size={13} /> Plan
        </span>
      </span>
    </button>
  );
}

function NowRow({ now }: { now: Date }) {
  return (
    <div className="tl-now">
      <span className="tl-time">{fmtTime(now)}</span>
      <span className="tl-now-line" />
    </div>
  );
}
