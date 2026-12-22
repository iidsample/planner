import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { COLOR_KEYS, TASK_COLORS } from '../lib/colors';
import { format } from 'date-fns';
import { addDaysKey, fmtDuration, fromKey, fromMinutes, todayKey, toMinutes } from '../lib/date';
import { createTask, data, deleteTask, updateTask } from '../state/data';
import { settings } from '../state/settings';
import { closeEditor, ui, type EditorState } from '../state/ui';
import type { ColorKey, Task } from '../types';
import { Modal } from './Modal';
import { IconAlert, IconCalendar, IconTrash, IconX } from './Icons';
import { DayStrip, DayTimeline, MonthPicker } from './SchedulePicker';

const DURATIONS = [15, 30, 45, 60, 90, 120];

export function TaskEditor() {
  const editor = useStore(ui, (s) => s.editor);
  if (!editor) return null;
  return <Editor key={editor.taskId ?? JSON.stringify(editor.draft ?? {})} editor={editor} />;
}

function Editor({ editor }: { editor: EditorState }) {
  const existing: Task | undefined = editor.taskId ? data.get().tasks.find((t) => t.id === editor.taskId) : undefined;
  const draft = editor.draft ?? {};
  const src: Partial<Task> = existing ?? draft;
  const defaultDuration = settings.get().defaultDuration;

  const [title, setTitle] = useState(src.title ?? '');
  const [date, setDate] = useState<string | null>(src.date ?? null);
  const [due, setDue] = useState<string | null>(src.due ?? null);
  const [time, setTime] = useState<string | null>(src.time ?? null);
  const [duration, setDuration] = useState<number>(src.duration ?? defaultDuration);
  const [color, setColor] = useState<ColorKey>(src.color ?? 'blue');
  const [notes, setNotes] = useState(src.notes ?? '');
  const [done, setDone] = useState(!!existing?.done);
  const [pickingDue, setPickingDue] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (existing || !titleRef.current) return;
    const el = titleRef.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [existing]);

  const save = useCallback(() => {
    if (!title.trim()) {
      titleRef.current?.focus();
      return;
    }
    const patch: Partial<Task> = { title: title.trim(), date, time: date ? time : null, duration, color, notes, done, due };
    if (existing) updateTask(existing.id, patch);
    else createTask(patch);
    closeEditor();
  }, [title, date, time, duration, color, notes, done, due, existing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const today = todayKey();
  const quickDue: [string, string][] = [
    ['Today', today],
    ['Tomorrow', addDaysKey(today, 1)],
  ];
  const custom = !DURATIONS.includes(duration);
  const dueIsCustom = due !== null && !quickDue.some(([, v]) => v === due);

  return (
    <Modal
      title={existing ? 'Edit task' : 'New task'}
      onClose={closeEditor}
      accent={TASK_COLORS[color]}
      footer={
        <>
          {existing && (
            <button
              className="btn btn-danger-ghost"
              onClick={() => {
                deleteTask(existing.id);
                closeEditor();
              }}
            >
              <IconTrash size={16} /> Delete
            </button>
          )}
          <span className="spacer" />
          <button className="btn btn-ghost" onClick={closeEditor}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            {existing ? 'Save' : 'Add task'}
          </button>
        </>
      }
    >
      <input
        ref={titleRef}
        className="editor-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()}
        placeholder="What do you want to do?"
        aria-label="Title"
      />

      <div className="field">
        <label>Duration</label>
        <div className="chip-row">
          {DURATIONS.map((d) => (
            <button key={d} type="button" className={`chip-btn ${duration === d ? 'is-on' : ''}`} onClick={() => setDuration(d)}>
              {fmtDuration(d)}
            </button>
          ))}
          <span className={`duration-custom ${custom ? 'is-on' : ''}`}>
            <input
              type="number"
              min={5}
              max={720}
              step={5}
              className="input input-num"
              value={duration}
              onChange={(e) => setDuration(Math.max(5, Math.min(720, parseInt(e.target.value, 10) || 5)))}
              aria-label="Duration in minutes"
            />
            min
          </span>
        </div>
      </div>

      <div className="field">
        <label>Due date · deadline</label>
        <div className="chip-row">
          {quickDue.map(([label, value]) => (
            <button key={label} type="button" className={`chip-btn ${due === value ? 'is-on' : ''}`} onClick={() => setDue(due === value ? null : value)}>
              {label}
            </button>
          ))}
          <button type="button" className={`chip-btn ${dueIsCustom || pickingDue ? 'is-on' : ''}`} onClick={() => setPickingDue(!pickingDue)}>
            <IconCalendar size={13} /> {dueIsCustom ? format(fromKey(due!), 'EEE, MMM d') : 'Pick a date'}
          </button>
          {due && (
            <button
              type="button"
              className="chip-btn chip-clear"
              onClick={() => {
                setDue(null);
                setPickingDue(false);
              }}
              title="Remove the due date"
            >
              <IconX size={12} /> Clear
            </button>
          )}
        </div>
        {pickingDue && (
          <MonthPicker
            value={due}
            onPick={(k) => {
              setDue(k);
              setPickingDue(false);
            }}
          />
        )}
        {date && due && date > due && (
          <div className="field-warn">
            <IconAlert size={14} /> Scheduled after the due date.
          </div>
        )}
        {!date && due && <div className="field-hint">Not scheduled yet. It waits in "To schedule" until you give it a day.</div>}
      </div>

      <div className="field">
        <label>Schedule · when you'll do it</label>
        <DayStrip
          value={date}
          onChange={(v) => {
            setDate(v);
            if (!v) setTime(null);
          }}
          noneLabel="Unscheduled"
        />
        {date && (
          <>
            <div className="chip-row sched-time-row">
              <button type="button" className={`chip-btn ${!time ? 'is-on' : ''}`} onClick={() => setTime(null)}>
                Anytime
              </button>
              {time && (
                <label className="exact-time">
                  <span className="muted small">Starts</span>
                  <input type="time" step={300} className="input input-time" value={time} onChange={(e) => setTime(e.target.value || null)} aria-label="Start time" />
                </label>
              )}
            </div>
            <DayTimeline
              date={date}
              start={time ? toMinutes(time) : null}
              duration={duration}
              color={TASK_COLORS[color]}
              title={title}
              taskId={existing?.id}
              onChange={(start, length) => {
                setTime(fromMinutes(start));
                setDuration(length);
              }}
            />
          </>
        )}
      </div>

      <div className="field">
        <label>Color</label>
        <div className="swatches">
          {COLOR_KEYS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch ${color === c ? 'is-on' : ''}`}
              style={{ background: TASK_COLORS[c] }}
              onClick={() => setColor(c)}
              aria-label={c}
            />
          ))}
        </div>
      </div>

      <div className="field">
        <label>Notes</label>
        <textarea className="input textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Details, links, checklist…" />
      </div>

      {existing && (
        <label className="toggle-line">
          <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Completed
        </label>
      )}
    </Modal>
  );
}
