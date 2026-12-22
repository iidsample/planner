import { addDays } from 'date-fns';
import { dateKey, pad } from './date';

/**
 * Light natural-language parsing for quick add:
 *   "Gym tomorrow 7am 1h", "Call mom fri at 5:30pm for 20m", "Report dec 24 14:00"
 */
export interface QuickParse {
  title: string;
  date?: string;
  time?: string;
  /** Deadline, from "due fri" / "by dec 24". */
  due?: string;
  duration?: number;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
};
const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const WD = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join('|');
const MO = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const END = '(?=\\s|$|[,.!?])';

function hm(h: number, m: number): string | undefined {
  if (h > 23 || m > 59) return undefined;
  return `${pad(h)}:${pad(m)}`;
}

function to24(h: number, ampm: string | undefined): number {
  if (!ampm) return h;
  const pm = ampm.toLowerCase().startsWith('p');
  if (h === 12) return pm ? 12 : 0;
  return pm ? h + 12 : h;
}

export function parseQuickAdd(input: string, now = new Date()): QuickParse {
  let text = ` ${input} `;
  const result: QuickParse = { title: '' };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = text.match(re);
    if (!m || fn(m) === false) return false;
    text = text.slice(0, m.index!) + ' ' + text.slice(m.index! + m[0].length);
    return true;
  };

  // Duration: "for 1h 30m", "1.5h", "90m", "2 hours", "45 mins"
  take(new RegExp(`\\s(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:h|hr|hrs|hour|hours)(?:\\s*(\\d+)\\s*(?:m|min|mins|minutes?))?${END}`, 'i'), (m) => {
    result.duration = Math.round(parseFloat(m[1]) * 60 + (m[2] ? parseInt(m[2], 10) : 0));
    return result.duration > 0;
  }) ||
    take(new RegExp(`\\s(?:for\\s+)?(\\d+)\\s*(?:m|min|mins|minutes?)${END}`, 'i'), (m) => {
      result.duration = parseInt(m[1], 10);
      return result.duration > 0;
    });

  // Time: "5:30pm", "17:30", "at 5:30", "7am", "7.30pm", "at 3", "noon"
  take(new RegExp(`\\s(?:at\\s+|@)?(\\d{1,2}):(\\d{2})\\s*(am|pm|a|p)?${END}`, 'i'), (m) => {
    const t = hm(to24(parseInt(m[1], 10), m[3]), parseInt(m[2], 10));
    if (!t) return false;
    result.time = t;
  }) ||
    take(new RegExp(`\\s(?:at\\s+|@)?(\\d{1,2})(?:\\.(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)${END}`, 'i'), (m) => {
      const t = hm(to24(parseInt(m[1], 10), m[3]), m[2] ? parseInt(m[2], 10) : 0);
      if (!t || parseInt(m[1], 10) > 12) return false;
      result.time = t;
    }) ||
    take(new RegExp(`\\s(?:at|@)\\s*(\\d{1,2})${END}`, 'i'), (m) => {
      let h = parseInt(m[1], 10);
      if (h >= 1 && h <= 7) h += 12; // "at 3" almost always means 3 pm
      const t = hm(h, 0);
      if (!t) return false;
      result.time = t;
    }) ||
    take(new RegExp(`\\s(?:at\\s+)?noon${END}`, 'i'), () => {
      result.time = '12:00';
    });

  // Dates. Same phrases for both; "due …" / "by …" sets the deadline, anything else the scheduled day.
  const monthDay = (month: number, day: number): Date | null => {
    if (day < 1 || day > 31) return null;
    let d = new Date(today.getFullYear(), month, day);
    if (d.getMonth() !== month) return null;
    if (d < today) d = new Date(today.getFullYear() + 1, month, day);
    return d;
  };
  let tonight = false;
  const rules: { re: string; fn: (m: RegExpMatchArray) => Date | null; scheduleOnly?: boolean }[] = [
    {
      re: '(\\d{4})-(\\d{2})-(\\d{2})',
      fn: (m) => {
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        return isNaN(d.getTime()) ? null : d;
      },
    },
    { re: '(?:today|tod)', fn: () => today },
    {
      re: 'tonight',
      scheduleOnly: true,
      fn: () => {
        tonight = true;
        return today;
      },
    },
    { re: '(?:tomorrow|tmrw|tmr)', fn: () => addDays(today, 1) },
    { re: 'next\\s+week', fn: () => addDays(today, 7 - ((today.getDay() + 6) % 7)) }, // next Monday
    { re: 'in\\s+(\\d+)\\s*(days?|d|weeks?|w)', fn: (m) => addDays(today, parseInt(m[1], 10) * (m[2].toLowerCase().startsWith('w') ? 7 : 1)) },
    {
      re: `(next\\s+)?(${WD})`,
      fn: (m) => {
        const target = WEEKDAYS[m[2].toLowerCase()];
        return addDays(today, m[1] ? daysToNextWeeks(today, target) : (target - today.getDay() + 7) % 7);
      },
    },
    { re: `(${MO})\\s+(\\d{1,2})(?:st|nd|rd|th)?`, fn: (m) => monthDay(MONTHS[m[1].toLowerCase()], parseInt(m[2], 10)) },
    { re: `(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MO})`, fn: (m) => monthDay(MONTHS[m[2].toLowerCase()], parseInt(m[1], 10)) },
  ];
  const takeDate = (prefix: string, schedule: boolean): Date | null => {
    for (const rule of rules) {
      if (rule.scheduleOnly && !schedule) continue;
      const hit: { d: Date | null } = { d: null };
      if (take(new RegExp(`\\s${prefix}${rule.re}${END}`, 'i'), (m) => (hit.d = rule.fn(m)) !== null)) return hit.d;
    }
    return null;
  };

  const due = takeDate('(?:due|by)\\s+(?:on\\s+)?', false);
  if (due) result.due = dateKey(due);
  const day = takeDate('(?:on\\s+)?', true);
  if (day) result.date = dateKey(day);
  if (tonight && !result.time) result.time = '20:00';

  result.title = text.replace(/\s+/g, ' ').trim().replace(/^[,\-–]\s*|\s*[,\-–]$/g, '');
  if (!result.title) result.title = input.trim();
  return result;
}

/** "next fri" = that weekday in the following (Monday-based) week. */
function daysToNextWeeks(today: Date, target: number): number {
  const mondayIndex = (today.getDay() + 6) % 7; // Mon=0 … Sun=6
  const toNextMonday = 7 - mondayIndex;
  return toNextMonday + ((target + 6) % 7);
}
