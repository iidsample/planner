import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from './quickparse';

// Wednesday, 16 Dec 2026, 10:00 local
const NOW = new Date(2026, 11, 16, 10, 0);
const p = (s: string) => parseQuickAdd(s, NOW);

describe('parseQuickAdd', () => {
  it.each([
    ['Gym tomorrow 7am 1h', { title: 'Gym', date: '2026-12-17', time: '07:00', duration: 60 }],
    ['Call mom fri at 5:30pm for 20m', { title: 'Call mom', date: '2026-12-18', time: '17:30', duration: 20 }],
    ['Report dec 24 14:00', { title: 'Report', date: '2026-12-24', time: '14:00' }],
    ['Meeting at 3', { title: 'Meeting', time: '15:00' }],
    ['Plan trip next mon', { title: 'Plan trip', date: '2026-12-21' }],
    ['Party next fri', { title: 'Party', date: '2026-12-25' }],
    ['Dentist 3 jan', { title: 'Dentist', date: '2027-01-03' }],
    ['Standup 9:15', { title: 'Standup', time: '09:15' }],
    ['Read for 1.5h', { title: 'Read', duration: 90 }],
    ['Review wed', { title: 'Review', date: '2026-12-16' }],
    ['Taxes in 2 weeks', { title: 'Taxes', date: '2026-12-30' }],
    ['Dinner tonight', { title: 'Dinner', date: '2026-12-16', time: '20:00' }],
    ['Lunch noon today 45 mins', { title: 'Lunch', date: '2026-12-16', time: '12:00', duration: 45 }],
    ['Ship 2027-02-01 9.30am', { title: 'Ship', date: '2027-02-01', time: '09:30' }],
    ['Report due fri', { title: 'Report', due: '2026-12-18' }],
    ['Taxes by apr 15', { title: 'Taxes', due: '2027-04-15' }],
    ['Call bank tomorrow 3pm due fri', { title: 'Call bank', date: '2026-12-17', time: '15:00', due: '2026-12-18' }],
    ['Essay due next week', { title: 'Essay', due: '2026-12-21' }],
    ['Draft slides mon due on dec 24', { title: 'Draft slides', date: '2026-12-21', due: '2026-12-24' }],
  ])('%s', (input, expected) => {
    expect(p(input)).toEqual(expected);
  });

  it('leaves plain numbers alone', () => {
    expect(p('Buy 3 apples')).toEqual({ title: 'Buy 3 apples' });
    expect(p('Pay 10.50 bill')).toEqual({ title: 'Pay 10.50 bill' });
    expect(p('I may call')).toEqual({ title: 'I may call' });
    expect(p('Read book by Murakami')).toEqual({ title: 'Read book by Murakami' });
  });
});
