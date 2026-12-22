import { describe, expect, it } from 'vitest';
import { parseIcs } from './ics';

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
X-WR-CALNAME:Work
BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
DTSTART;TZID=America/New_York:20261201T090000
DTEND;TZID=America/New_York:20261201T093000
RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=5
EXDATE;TZID=America/New_York:20261208T090000
UID:standup@google.com
SUMMARY:Standup
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=America/New_York:20261216T110000
DTEND;TZID=America/New_York:20261216T113000
RECURRENCE-ID;TZID=America/New_York:20261215T090000
UID:standup@google.com
SUMMARY:Standup (moved)
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261226
UID:xmas@google.com
SUMMARY:Christmas
END:VEVENT
BEGIN:VEVENT
DTSTART:20261218T150000Z
DTEND:20261218T160000Z
UID:cancelled@google.com
STATUS:CANCELLED
SUMMARY:Cancelled thing
END:VEVENT
BEGIN:VEVENT
DTSTART:20261218T170000Z
DTEND:20261218T180000Z
UID:lunch@google.com
SUMMARY:Lunch <b>with</b> Sam
LOCATION:Cafe
END:VEVENT
BEGIN:VEVENT
DTSTART:20250101T170000Z
DTEND:20250101T180000Z
UID:old@google.com
SUMMARY:Out of range
END:VEVENT
END:VCALENDAR`.replace(/\n/g, '\r\n');

describe('parseIcs', () => {
  const events = parseIcs(ICS, 'src', new Date(Date.UTC(2026, 10, 1)), new Date(Date.UTC(2027, 1, 1)));
  const iso = (ms: number) => new Date(ms).toISOString();

  it('expands recurrences, honours EXDATE and moved exceptions, converts time zones', () => {
    const standups = events.filter((e) => e.title.startsWith('Standup'));
    expect(standups.map((e) => [e.title, iso(e.start)])).toEqual([
      ['Standup', '2026-12-01T14:00:00.000Z'],
      ['Standup (moved)', '2026-12-16T16:00:00.000Z'],
      ['Standup', '2026-12-22T14:00:00.000Z'],
      ['Standup', '2026-12-29T14:00:00.000Z'],
    ]);
    expect(standups[0].end - standups[0].start).toBe(30 * 60000);
    expect(new Set(standups.map((e) => e.id)).size).toBe(4);
  });

  it('handles all-day events at local midnight', () => {
    const x = events.find((e) => e.title === 'Christmas')!;
    expect(x.allDay).toBe(true);
    expect(x.start).toBe(new Date(2026, 11, 25).getTime());
    expect(x.end).toBe(new Date(2026, 11, 26).getTime());
  });

  it('skips cancelled and out-of-range events, strips HTML', () => {
    expect(events.find((e) => e.title.includes('Cancelled'))).toBeUndefined();
    expect(events.find((e) => e.title === 'Out of range')).toBeUndefined();
    expect(events.find((e) => e.id === 'lunch@google.com')).toMatchObject({ title: 'Lunch with Sam', location: 'Cafe' });
  });
});
