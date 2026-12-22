import { addDays } from 'date-fns';
import { dateKey } from './lib/date';
import { data } from './state/data';
import { setUi } from './state/ui';
import type { CalEvent, CalendarSource, Task } from './types';

/** Sample data used only with ?demo=1 (screenshots and previews). */
export function loadDemo(stress = false) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const k = (n: number) => dateKey(addDays(today, n));
  const at = (n: number, h: number, m = 0) => {
    const d = addDays(today, n);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  let i = 0;
  const t = (p: Partial<Task>): Task => ({
    id: `demo-${i++}`,
    title: '',
    notes: '',
    date: null,
    time: null,
    duration: 30,
    due: null,
    done: false,
    color: 'blue',
    createdAt: i,
    updatedAt: i,
    ...p,
  });

  const tasks: Task[] = [
    t({ title: '☀️ Morning run', date: k(0), time: '07:00', duration: 45, color: 'orange', done: true }),
    t({ title: 'Inbox zero', date: k(0), time: '08:30', duration: 30, color: 'gray', done: true }),
    t({ title: 'Write project update', date: k(0), time: '11:00', duration: 60, color: 'purple', notes: 'Wins, risks, next steps', due: k(0) }),
    t({ title: '🥗 Lunch', date: k(0), time: '13:00', duration: 45, color: 'green' }),
    t({ title: 'Review pull requests', date: k(0), time: '15:30', duration: 60, color: 'blue' }),
    t({ title: '📚 Read 20 pages', date: k(0), time: '21:00', duration: 30, color: 'teal' }),
    t({ title: 'Call the bank', date: k(0), color: 'red' }),
    t({ title: 'Buy groceries', date: k(0), color: 'green' }),
    t({ title: 'Pay electricity bill', date: k(-2), color: 'red' }),
    t({ title: 'Send invoice to Acme', color: 'orange', due: k(-1) }),
    t({ title: 'Return library books', date: k(-1), time: '16:00', duration: 30, color: 'teal', due: k(2) }),
    t({ title: 'Dentist appointment', date: k(1), time: '10:00', duration: 60, color: 'pink' }),
    t({ title: 'Gym', date: k(1), time: '18:30', duration: 60, color: 'orange' }),
    t({ title: 'Plan weekend trip', date: k(2), color: 'teal' }),
    t({ title: 'Deep work: roadmap draft', date: k(2), time: '09:00', duration: 120, color: 'purple', due: k(1) }),
    t({ title: '1:1 notes prep', date: k(3), time: '14:00', duration: 30, color: 'blue' }),
    t({ title: 'Renew passport', color: 'gray', due: k(12) }),
    t({ title: 'Submit expense report', color: 'orange', due: k(0) }),
    t({ title: 'Quarterly tax payment', color: 'red', due: k(3) }),
    t({ title: 'Research standing desks', color: 'gray' }),
    t({ title: 'Book flights for March', color: 'teal', due: k(6) }),
    t({ title: 'Clean up photo library', color: 'pink' }),
  ];

  const work: CalendarSource = { id: 'cal-work', name: 'Work', url: '', color: '#039be5', enabled: true, updatedAt: 1 };
  const family: CalendarSource = { id: 'cal-family', name: 'Family', url: '', color: '#0b8043', enabled: true, updatedAt: 1 };
  const ev = (cal: string, id: string, title: string, start: number, end: number, extra: Partial<CalEvent> = {}): CalEvent => ({
    id,
    sourceId: cal,
    title,
    start,
    end,
    allDay: false,
    ...extra,
  });

  const workEvents: CalEvent[] = [];
  for (let d = -7; d < 21; d++) {
    const day = addDays(today, d).getDay();
    if (day === 0 || day === 6) continue;
    workEvents.push(ev('cal-work', `standup-${d}`, 'Team standup', at(d, 9, 30), at(d, 9, 45), { location: 'Google Meet' }));
  }
  workEvents.push(
    ev('cal-work', 'design', 'Design review', at(0, 14, 0), at(0, 15, 0), { location: 'Room 4B', description: 'Walk through the new onboarding flow.' }),
    ev('cal-work', 'client', 'Client call', at(0, 11, 30), at(0, 12, 15), { location: 'Zoom' }),
    ev('cal-family', 'pickup', 'School pickup', at(0, 14, 30), at(0, 15, 15)),
    ev('cal-work', 'planning', 'Sprint planning', at(1, 11, 0), at(1, 12, 30)),
    ev('cal-work', 'sync', 'Product sync', at(2, 15, 0), at(2, 16, 0)),
    ev('cal-work', '1on1', '1:1 with manager', at(3, 14, 30), at(3, 15, 0)),
    ev('cal-work', 'allhands', 'All hands', at(4, 16, 0), at(4, 17, 0)),
  );
  const familyEvents: CalEvent[] = [
    ev('cal-family', 'dinner', 'Dinner with Priya & Sam', at(0, 19, 0), at(0, 20, 30), { location: 'Olive Garden' }),
    ev('cal-family', 'bday', "Mom's birthday", at(3, 0), at(4, 0), { allDay: true }),
    ev('cal-family', 'swim', 'Kids swimming', at(5, 10, 0), at(5, 11, 0)),
    ev('cal-family', 'holiday', 'Public holiday', at(8, 0), at(9, 0), { allDay: true }),
  ];

  if (stress) {
    // Heavy dataset for memory testing: ~1,500 tasks and ~4,000 events.
    const colors = ['blue', 'green', 'orange', 'red', 'purple', 'pink', 'teal', 'gray'] as const;
    for (let n = 0; n < 1500; n++) {
      const d = (n % 200) - 60;
      tasks.push(t({ title: `Stress task ${n} with a reasonably long title`, date: n % 5 ? k(d) : null, time: n % 3 ? `${String(8 + (n % 10)).padStart(2, '0')}:00` : null, due: n % 4 ? null : k(d + 3), color: colors[n % 8], done: n % 7 === 0, notes: n % 6 ? '' : 'Some notes about this task' }));
    }
    for (let n = 0; n < 4000; n++) {
      const d = (n % 230) - 30;
      workEvents.push(ev('cal-work', `s-${n}`, `Stress meeting ${n}`, at(d, 8 + (n % 9), 0), at(d, 9 + (n % 9), 0), { location: 'Room 1', description: 'Agenda: '.padEnd(200, 'x') }));
    }
  }

  data.set(() => ({
    tasks,
    calendars: [work, family],
    events: { 'cal-work': { fetchedAt: Date.now(), events: workEvents }, 'cal-family': { fetchedAt: Date.now(), events: familyEvents } },
    rev: 0,
  }));
  setUi({ sync: { state: 'ok', lastSync: Date.now() - 60000 } });
}
