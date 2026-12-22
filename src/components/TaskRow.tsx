import type { ReactNode } from 'react';
import { taskColor } from '../lib/colors';
import { fmtDuration, fmtTimeStr, relativeDay, todayKey } from '../lib/date';
import { setDragTask } from '../lib/dnd';
import { dueLabel, dueStatus, scheduledAfterDue } from '../lib/tasks';
import { toggleTask, updateTask } from '../state/data';
import { openEditor } from '../state/ui';
import type { Task } from '../types';
import { Checkbox } from './Checkbox';
import { IconArrowRight, IconClock, IconFlag, IconNote } from './Icons';

interface Props {
  task: Task;
  /** false hides the scheduled day entirely. */
  showDate?: boolean;
  /** The list is already about this day: don't repeat it on the row. */
  contextDate?: string;
  showToday?: boolean;
  /** In the Unscheduled tab the "Unscheduled" label is redundant. */
  hideUnscheduled?: boolean;
  /** Buttons at the end of the row (clicks and keys there don't open the editor). */
  actions?: ReactNode;
}

export function TaskRow({ task, showDate = true, contextDate, showToday, hideUnscheduled, actions }: Props) {
  const color = taskColor(task.color);
  const today = todayKey();
  const missedDay = !task.done && !!task.date && task.date < today;
  const status = dueStatus(task, today);
  const afterDue = scheduledAfterDue(task) && !task.done;
  const showDay = showDate && !!task.date && task.date !== contextDate;
  const unscheduled = !task.date && !!task.due && !hideUnscheduled;
  const hasMeta = showDay || unscheduled || task.time || task.due || task.notes;

  return (
    <div
      className={`task-row ${task.done ? 'is-done' : ''} ${actions ? 'has-actions' : ''}`}
      draggable
      onDragStart={(e) => setDragTask(e, task.id)}
      onClick={() => openEditor({ taskId: task.id })}
      onKeyDown={(e) => e.key === 'Enter' && openEditor({ taskId: task.id })}
      role="button"
      tabIndex={0}
    >
      <Checkbox checked={task.done} color={color} onChange={() => toggleTask(task.id)} />
      <div className="task-row-main">
        <div className="task-row-title">{task.title}</div>
        {hasMeta ? (
          <div className="task-row-meta">
            {showDay && <span className={missedDay ? 'is-overdue' : ''}>{relativeDay(task.date!, today)}</span>}
            {unscheduled && <span className="is-unscheduled">Unscheduled</span>}
            {task.time && (
              <span>
                <IconClock size={12} /> {fmtTimeStr(task.time)} · {fmtDuration(task.duration)}
              </span>
            )}
            {task.due && (
              <span className={`due due-${afterDue ? 'overdue' : status}`} title={afterDue ? 'Scheduled after the due date' : undefined}>
                <IconFlag size={12} /> {dueLabel(task.due, today)}
                {afterDue && ' · after due date'}
              </span>
            )}
            {task.notes && (
              <span title={task.notes}>
                <IconNote size={12} />
              </span>
            )}
          </div>
        ) : null}
      </div>
      {actions && (
        <div className="task-row-actions" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {actions}
        </div>
      )}
      {!actions && showToday && task.date !== today && !task.done && (
        <button
          className="btn btn-small btn-ghost task-row-action"
          onClick={(e) => {
            e.stopPropagation();
            updateTask(task.id, { date: today });
          }}
          title="Schedule for today"
        >
          Today <IconArrowRight size={12} />
        </button>
      )}
    </div>
  );
}
