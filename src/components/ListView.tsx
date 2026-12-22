import { useMemo, type CSSProperties, type ComponentType } from 'react';
import { addDays, format } from 'date-fns';
import { useStore } from '../lib/store';
import { taskColor } from '../lib/colors';
import { addDaysKey, dateKey, fmtDuration, fmtTime, relativeDay, todayKey } from '../lib/date';
import { clearCompleted, toggleTask } from '../state/data';
import { openEditor, openEvent, setUi, ui, type ListMode } from '../state/ui';
import { overlapping, taskItem, useEventItems, useTasks, type Item } from '../state/hooks';
import type { Task } from '../types';
import { Checkbox } from './Checkbox';
import { QuickAdd } from './QuickAdd';
import { TaskRow } from './TaskRow';
import { CappedList } from './CappedList';
import { carryKind, tabGroups, whenGroups } from '../lib/tasks';
import { MOD } from '../lib/shortcuts';
import { CarryActions, useFreeSlotToday } from './CarryOver';
import { IconAlert, IconCalendar, IconCheck, IconChevronDown, IconFlag, IconInbox, IconLayers, IconList } from './Icons';


export function ListView() {
  const mode = useStore(ui, (s) => s.listMode);
  const tasks = useTasks();
  const counts = useMemo(
    () => ({ unscheduled: tasks.filter((t) => !t.done && !t.date).length, scheduled: tasks.filter((t) => !t.done && !!t.date).length }),
    [tasks],
  );
  const tabs: { id: ListMode; label: string; Icon: ComponentType<{ size?: number }>; count?: number }[] = [
    { id: 'all', label: 'All', Icon: IconLayers, count: counts.unscheduled + counts.scheduled },
    { id: 'unscheduled', label: 'Unscheduled', Icon: IconInbox, count: counts.unscheduled },
    { id: 'scheduled', label: 'Scheduled', Icon: IconCalendar, count: counts.scheduled },
    { id: 'schedule', label: 'Agenda', Icon: IconList },
  ];
  return (
    <div className="view list">
      <header className="view-header drag-region">
        <h1>Tasks</h1>
      </header>
      <div className="list-tabs">
        <div className="segmented tabs-wide" role="tablist" aria-label="Task lists">
          {tabs.map(({ id, label, Icon, count }, i) => (
            <button
              key={id}
              role="tab"
              aria-selected={mode === id}
              className={`tab-${id} ${mode === id ? 'is-on' : ''}`}
              onClick={() => setUi({ listMode: id })}
              title={`${label} (${MOD}${i + 1}) · ${MOD}← ${MOD}→ to switch tabs`}
            >
              <Icon size={15} />
              {label}
              {count ? <span className="seg-count">{count}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <div className="list-scroll">
        <div className="list-inner">{mode === 'schedule' ? <Schedule /> : mode === 'all' ? <AllTab /> : <TaskTab key={mode} kind={mode} />}</div>
      </div>
    </div>
  );
}

function TaskTab({ kind }: { kind: 'unscheduled' | 'scheduled' }) {
  const tasks = useTasks();
  const today = todayKey();
  const { noDue, withDue, done } = useMemo(() => tabGroups(tasks, kind), [tasks, kind]);
  const scheduled = kind === 'scheduled';
  const row = (t: Task) => <TaskRow key={t.id} task={t} showToday={!scheduled || (!!t.date && t.date < today)} hideUnscheduled={!scheduled} />;

  return (
    <>
      <QuickAdd
        defaultDate={scheduled ? today : null}
        placeholder={scheduled ? 'Add a scheduled task… e.g. “Dentist fri 10am due thu” (no day = today)' : 'Add a task to plan later… e.g. “Book flights due fri”'}
      />
      {!noDue.length && !withDue.length && (
        <div className="empty">
          <div className="empty-art">{scheduled ? <IconCalendar size={34} /> : <IconInbox size={34} />}</div>
          <h3>{scheduled ? 'Nothing scheduled' : 'No unscheduled tasks'}</h3>
          <p>
            {scheduled
              ? 'Give a task a day (and a time if you like) and it shows up here and on your calendar.'
              : 'Tasks you add without a day wait here until you schedule them. Drag them onto the calendar, or open one and pick a day.'}
          </p>
        </div>
      )}
      {noDue.length > 0 && (
        <section className="group">
          <h3 className="group-title">
            No due date <span className="count">{noDue.length}</span>
          </h3>
          <CappedList items={noDue} render={row} />
        </section>
      )}
      {withDue.length > 0 && (
        <section className="group">
          <h3 className="group-title">
            <IconFlag size={14} /> By due date <span className="count">{withDue.length}</span>
          </h3>
          <CappedList items={withDue} render={row} />
        </section>
      )}
      <CompletedGroup done={done} />
    </>
  );
}

/** Completed tasks, folded away at the bottom of a tab. */
function CompletedGroup({ done }: { done: Task[] }) {
  const showCompleted = useStore(ui, (s) => s.showCompleted);
  if (!done.length) return null;
  return (
    <section className="group group-done">
      <button className="group-title group-toggle" onClick={() => setUi({ showCompleted: !showCompleted })}>
        <IconChevronDown size={16} style={{ transform: showCompleted ? 'none' : 'rotate(-90deg)' }} /> Completed <span className="count">{done.length}</span>
      </button>
      {showCompleted && (
        <>
          {done.slice(0, 100).map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
          <button className="btn btn-small btn-ghost" onClick={clearCompleted}>
            Clear completed
          </button>
        </>
      )}
    </section>
  );
}

const WHEN = [
  { id: 'attention', label: 'Needs attention' },
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'week', label: 'Next 7 days' },
  { id: 'later', label: 'Later' },
  { id: 'nodate', label: 'No date' },
] as const;

/** Every open task, grouped by when: the earlier of its scheduled day and its due date. */
function AllTab() {
  const tasks = useTasks();
  const today = todayKey();
  const freeSlot = useFreeSlotToday();
  const groups = useMemo(() => whenGroups(tasks, today), [tasks, today]);
  const open = WHEN.reduce((n, g) => n + groups[g.id].length, 0);

  const row = (group: (typeof WHEN)[number]['id']) => (t: Task) => {
    if (group === 'attention') {
      return <TaskRow key={t.id} task={t} actions={<CarryActions task={t} kind={carryKind(t, today)!} today={today} freeSlot={freeSlot} />} />;
    }
    const context = group === 'today' ? today : group === 'tomorrow' ? addDaysKey(today, 1) : undefined;
    return <TaskRow key={t.id} task={t} contextDate={context} showToday={group === 'nodate'} />;
  };

  return (
    <>
      <QuickAdd defaultDate={null} placeholder="Add a task… e.g. “Call mom tomorrow 6pm” or “Book flights due fri”" />
      {!open && (
        <div className="empty">
          <div className="empty-art">
            <IconCheck size={34} />
          </div>
          <h3>All clear</h3>
          <p>No open tasks. Add one above: give it a day to plan it, or leave the day off to schedule it later.</p>
        </div>
      )}
      {WHEN.map(({ id, label }) =>
        groups[id].length ? (
          <section key={id} className={`group group-${id}`}>
            <h3 className="group-title">
              {id === 'attention' && <IconAlert size={14} />}
              {label} <span className="count">{groups[id].length}</span>
            </h3>
            <CappedList items={groups[id]} render={row(id)} />
          </section>
        ) : null,
      )}
      <CompletedGroup done={groups.done} />
    </>
  );
}

function Schedule() {
  const tasks = useTasks();
  const events = useEventItems();
  const today = todayKey();
  const days = useMemo(() => {
    const out: { key: string; date: Date; items: Item[]; anytime: Task[]; deadlines: Task[] }[] = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    for (let i = 0; i < 45; i++) {
      const d = addDays(start, i);
      const k = dateKey(d);
      const evs = overlapping(events, d, addDays(d, 1));
      const dayTasks = tasks.filter((t) => t.date === k);
      const timed = [...evs, ...(dayTasks.map(taskItem).filter(Boolean) as Item[])].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
      const anytime = dayTasks.filter((t) => !t.time);
      const deadlines = tasks.filter((t) => t.due === k && t.date !== k && !t.done);
      if (timed.length || anytime.length || deadlines.length || k === today) out.push({ key: k, date: d, items: timed, anytime, deadlines });
    }
    return out;
  }, [tasks, events, today]);

  return (
    <div className="schedule">
      {days.map((day) => (
        <section key={day.key} className={`sched-day ${day.key === today ? 'is-today' : ''}`}>
          <div className="sched-date">
            <span className="sched-num">{day.date.getDate()}</span>
            <span className="sched-dow">
              {format(day.date, 'EEE')}
              <br />
              <small>{relativeDay(day.key, today) === 'Today' || relativeDay(day.key, today) === 'Tomorrow' ? relativeDay(day.key, today) : format(day.date, 'MMM')}</small>
            </span>
          </div>
          <div className="sched-items">
            {!day.items.length && !day.anytime.length && !day.deadlines.length && <div className="muted small sched-empty">Nothing scheduled</div>}
            {day.items.map((it) => (
              <div
                key={it.key}
                className={`sched-item ${it.task?.done ? 'is-done' : ''}`}
                style={{ '--c': it.color } as CSSProperties}
                onClick={() => (it.task ? openEditor({ taskId: it.task.id }) : openEvent(it.calendar!.id, it.event!.id))}
              >
                <span className="sched-time">{it.allDay ? 'All day' : fmtTime(it.start)}</span>
                <span className="sched-bar" />
                <span className="sched-title">
                  {it.title}
                  <small>{it.task ? fmtDuration(it.task.duration) : it.calendar?.name}</small>
                </span>
                {it.task && <Checkbox checked={it.task.done} color={it.color} onChange={() => toggleTask(it.task!.id)} />}
              </div>
            ))}
            {day.anytime.map((t) => (
              <div key={t.id} className={`sched-item ${t.done ? 'is-done' : ''}`} style={{ '--c': taskColor(t.color) } as CSSProperties} onClick={() => openEditor({ taskId: t.id })}>
                <span className="sched-time">Anytime</span>
                <span className="sched-bar" />
                <span className="sched-title">{t.title}</span>
                <Checkbox checked={t.done} color={taskColor(t.color)} onChange={() => toggleTask(t.id)} />
              </div>
            ))}
            {day.deadlines.map((t) => (
              <div key={'due-' + t.id} className="sched-item is-due" style={{ '--c': taskColor(t.color) } as CSSProperties} onClick={() => openEditor({ taskId: t.id })}>
                <span className="sched-time due due-today">
                  <IconFlag size={12} /> Due
                </span>
                <span className="sched-bar" />
                <span className="sched-title">
                  {t.title}
                  <small>{t.date ? `Scheduled ${relativeDay(t.date, today)}` : 'Not scheduled yet'}</small>
                </span>
                <Checkbox checked={t.done} color={taskColor(t.color)} onChange={() => toggleTask(t.id)} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
