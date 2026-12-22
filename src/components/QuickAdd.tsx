import { useMemo, useState } from 'react';
import { parseQuickAdd } from '../lib/quickparse';
import { dueLabel } from '../lib/tasks';
import { fmtDuration, fmtTimeStr, relativeDay, todayKey } from '../lib/date';
import { createTask } from '../state/data';
import { openEditor } from '../state/ui';
import { IconCalendar, IconClock, IconFlag, IconPlus } from './Icons';

interface Props {
  defaultDate: string | null;
  placeholder?: string;
  compact?: boolean;
  autoFocus?: boolean;
}

export function QuickAdd({ defaultDate, placeholder, compact, autoFocus }: Props) {
  const [text, setText] = useState('');
  const parsed = useMemo(() => (text.trim() ? parseQuickAdd(text) : null), [text]);
  const date = parsed?.date ?? defaultDate ?? (parsed?.time ? todayKey() : null);

  /** Enter / Add: open the full new-task pane, pre-filled with what was typed. The task is created there. */
  const openPane = () => {
    openEditor({ draft: { title: parsed?.title ?? '', date, time: parsed?.time ?? null, duration: parsed?.duration, due: parsed?.due ?? null } });
    setText('');
  };
  /** ⌘/Ctrl+Enter: add straight away without the pane. */
  const addNow = () => {
    if (!parsed) return;
    createTask({ title: parsed.title, date, time: parsed.time ?? null, duration: parsed.duration, due: parsed.due ?? null });
    setText('');
  };

  return (
    <form
      className={`quickadd ${compact ? 'is-compact' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        openPane();
      }}
    >
      <IconPlus className="quickadd-icon" size={18} />
      <div className="quickadd-field">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              addNow();
            }
          }}
          placeholder={placeholder ?? 'Add a task… try “Gym tomorrow 7am 1h” or “Report due fri”'}
          autoFocus={autoFocus}
          enterKeyHint="done"
          aria-label="New task"
        />
        {parsed && (parsed.date || parsed.time || parsed.duration || parsed.due) && (
          <div className="quickadd-chips">
            {parsed.date && (
              <span className="chip">
                <IconCalendar size={12} /> {relativeDay(parsed.date)}
              </span>
            )}
            {parsed.time && (
              <span className="chip">
                <IconClock size={12} /> {fmtTimeStr(parsed.time)}
              </span>
            )}
            {parsed.duration && <span className="chip">{fmtDuration(parsed.duration)}</span>}
            {parsed.due && (
              <span className="chip chip-due">
                <IconFlag size={12} /> {dueLabel(parsed.due, todayKey())}
              </span>
            )}
          </div>
        )}
      </div>
      <button type="submit" className="btn btn-primary" title="Opens the new task pane (⌘+Enter adds right away)">
        Add
      </button>
    </form>
  );
}
