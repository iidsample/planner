import { format } from 'date-fns';
import { useStore } from '../lib/store';
import { fmtTime } from '../lib/date';
import { data } from '../state/data';
import { closeEvent, openEditor, ui } from '../state/ui';
import { Modal } from './Modal';
import { IconClock, IconGoogle, IconPin } from './Icons';

export function EventDetails() {
  const detail = useStore(ui, (s) => s.eventDetail);
  const events = useStore(data, (s) => s.events);
  const calendars = useStore(data, (s) => s.calendars);
  if (!detail) return null;
  const event = events[detail.sourceId]?.events.find((e) => e.id === detail.eventId);
  const cal = calendars.find((c) => c.id === detail.sourceId);
  if (!event) return null;

  const start = new Date(event.start);
  const end = new Date(event.end);
  let when: string;
  if (event.allDay) {
    const last = new Date(event.end - 1);
    when = start.toDateString() === last.toDateString() ? `${format(start, 'EEEE, MMMM d')} · All day` : `${format(start, 'MMM d')} – ${format(last, 'MMM d')} · All day`;
  } else {
    const sameDay = start.toDateString() === end.toDateString();
    when = sameDay ? `${format(start, 'EEEE, MMMM d')} · ${fmtTime(start)} – ${fmtTime(end)}` : `${format(start, 'MMM d')} ${fmtTime(start)} – ${format(end, 'MMM d')} ${fmtTime(end)}`;
  }

  const prepTask = () => {
    closeEvent();
    openEditor({
      draft: {
        title: `Prep: ${event.title}`,
        date: format(start, 'yyyy-MM-dd'),
        time: null,
        duration: 30,
      },
    });
  };

  return (
    <Modal
      title={event.title}
      onClose={closeEvent}
      accent={cal?.color}
      footer={
        <>
          <span className="muted small">Read-only. Edit it in Google Calendar.</span>
          <span className="spacer" />
          <button className="btn btn-ghost" onClick={prepTask}>
            Add a prep task
          </button>
        </>
      }
    >
      <div className="event-lines">
        <div className="event-line">
          <IconClock size={16} /> {when}
        </div>
        {cal && (
          <div className="event-line">
            <IconGoogle size={16} />
            <span className="dot" style={{ background: cal.color }} /> {cal.name}
          </div>
        )}
        {event.location && (
          <div className="event-line">
            <IconPin size={16} /> {event.location}
          </div>
        )}
        {event.description && <div className="event-desc">{event.description}</div>}
      </div>
    </Modal>
  );
}
