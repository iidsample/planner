// End-to-end check of the Mac shell with a throwaway profile:
//   npx electron scripts/e2e.cjs <tmpProfileDir> <screenshotDir>
// 1) native HTTP bridge fetches a real public Google Calendar feed
// 2) the app imports it (webcal:// URL) and shows events
// 3) wrong Koofr credentials surface a readable error
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const profile = path.resolve(process.argv[2]);
const shotDir = path.resolve(process.argv[3] || profile);
fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(shotDir, { recursive: true });
app.setPath('userData', profile);
process.env.PLANNER_HIDDEN = '1';
require('../electron/main.cjs');

const FEED = 'calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics';
// Set E2E_KOOFR=1 to also test the wrong-password path (sends one failing login to Koofr; Koofr rate-limits repeats).
const KOOFR = process.env.E2E_KOOFR === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

app.on('browser-window-created', (_e, win) => {
  let step = 0;
  win.webContents.on('did-finish-load', async () => {
    const js = (code) => win.webContents.executeJavaScript(code);
    try {
      if (step++ === 0) {
        const r = await js(`window.plannerNative.http({ url: 'https://${FEED}' }).then(r => ({ status: r.status, ical: r.body.includes('BEGIN:VCALENDAR'), events: (r.body.match(/BEGIN:VEVENT/g) || []).length }))`);
        check('native bridge fetches Google iCal feed', r.status === 200 && r.ical, JSON.stringify(r));
        await js(`
          localStorage.setItem('planner.data.v1', JSON.stringify({ tasks: [], calendars: [{ id: 'hol', name: 'US Holidays', url: 'webcal://${FEED}', color: '#0b8043', enabled: true, updatedAt: 1 }], events: {}, rev: 1 }));
          localStorage.setItem('planner.settings.v1', JSON.stringify({ koofr: { enabled: ${KOOFR}, email: 'nobody@example.com', password: 'wrong-password', folder: 'Planner' } }));
          localStorage.setItem('planner.ui.v1', JSON.stringify({ view: 'settings' }));
          location.reload();`);
        return;
      }
      await sleep(9000);
      const text = await js('document.body.innerText');
      const m = text.match(/(\d+) events · updated/);
      check('app imported the feed and shows events', !!m && Number(m[1]) > 0, m ? m[0].replace(/\s+/g, ' ') : text.slice(0, 300));
      if (KOOFR) check('wrong Koofr password shows a clear error', /Koofr rejected the email or app password|Koofr is limiting requests/.test(text), (text.match(/Koofr (rejected|is limiting)[^\n]*/) || [''])[0]);
      const stored = await js(`JSON.parse(localStorage.getItem('planner.events.v1') || '{}').hol?.events?.length ?? 0`);
      check('events cached locally for offline use', stored > 0, `${stored} events`);
      // Quick add opens the full new-task pane instead of creating the task straight away.
      await js(`(() => {
        [...document.querySelectorAll('.nav-item')].find((b) => b.textContent.includes('Tasks')).click();
      })()`);
      await sleep(300);
      await js(`(() => {
        const input = document.querySelector('.quickadd input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Report due fri');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await sleep(100);
      await js(`document.querySelector('.quickadd input').form.requestSubmit()`);
      await sleep(400);
      const pane = await js(`({ open: !!document.querySelector('.modal'), title: document.querySelector('.editor-title')?.value, dueOn: [...document.querySelectorAll('.chip-btn.is-on')].map((b) => b.textContent), tasks: JSON.parse(localStorage.getItem('planner.data.v1')).tasks.length })`);
      check('Enter in quick add opens the pre-filled task pane', pane.open && pane.title === 'Report' && pane.tasks === 0, JSON.stringify(pane));
      await js(`document.querySelector('.modal-foot .btn-primary').click()`);
      await sleep(500);
      const saved = await js(`({ open: !!document.querySelector('.modal'), tasks: JSON.parse(localStorage.getItem('planner.data.v1')).tasks.map((t) => ({ title: t.title, date: t.date, due: t.due })) })`);
      check('"Add task" in the pane creates the task with its due date', !saved.open && saved.tasks.length === 1 && saved.tasks[0].title === 'Report' && !!saved.tasks[0].due && saved.tasks[0].date === null, JSON.stringify(saved.tasks));
      // Mini day timeline in the task pane, driven with real mouse input.
      const mouse = async (type, x, y, extra = {}) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...extra });
      const drag = async (x, y0, y1) => {
        await mouse('mouseDown', x, y0);
        for (let i = 1; i <= 6; i++) await mouse('mouseMove', x, y0 + ((y1 - y0) * i) / 6, { modifiers: ['leftButtonDown'] });
        await mouse('mouseUp', x, y1);
        await sleep(250);
      };
      await js(`document.querySelector('.btn-new').click()`);
      await sleep(300);
      await js(`(() => {
        const input = document.querySelector('.editor-title');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Timeline test');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        [...document.querySelectorAll('.day-chip')].find((b) => b.textContent.includes('Tmrw')).click();
      })()`);
      await sleep(300);
      // y (in window pixels) of a given minute of the day on the timeline, after scrolling 10:00 into view
      const yAt = (min) => js(`(() => {
        const body = document.querySelector('.mdt-body'), hour = Number(body.dataset.hour);
        document.querySelector('.mdt-scroll').scrollTop = 9 * hour;
        return body.getBoundingClientRect().top + (${min} / 60) * hour;
      })()`);
      const x = await js(`(() => { const r = document.querySelector('.mdt-body').getBoundingClientRect(); return r.left + r.width * 0.6; })()`);
      await mouse('mouseDown', x, (await yAt(600)) + 4);
      await mouse('mouseUp', x, (await yAt(600)) + 4);
      await sleep(250);
      const foot = () => js(`document.querySelector('.mdt-foot').textContent`);
      const placedText = await foot();
      check('timeline: click places the task at 10:00', /10:00\s?AM/.test(placedText), placedText);
      const grab = await js(`(() => { const r = document.querySelector('.mdt-task').getBoundingClientRect(); return r.top + 8; })()`); // the task's top part
      await drag(x, grab, grab + ((await yAt(660)) - (await yAt(600))));
      const movedText = await foot();
      check('timeline: dragging the task moves it an hour later', /11:00\s?AM/.test(movedText), movedText);
      const handleY = await js(`(() => { const r = document.querySelector('.mdt-handle').getBoundingClientRect(); return r.top + r.height / 2; })()`);
      await drag(x, handleY, handleY + ((await yAt(660)) - (await yAt(600))));
      const resizedText = await foot();
      check('timeline: dragging the bottom edge makes it an hour longer', /\(1h 30m\)/.test(resizedText), resizedText);
      await js(`document.querySelector('.modal-foot .btn-primary').click()`);
      await sleep(500);
      const tl = await js(`JSON.parse(localStorage.getItem('planner.data.v1')).tasks.find((t) => t.title === 'Timeline test')`);
      check('timeline: saved with the chosen time and length', !!tl && tl.time === '11:00' && tl.duration === 90, JSON.stringify(tl && { date: tl.date, time: tl.time, duration: tl.duration }));
      await js(`(() => { const s = JSON.parse(localStorage.getItem('planner.ui.v1')); s.view = 'calendar'; s.calMode = 'month'; localStorage.setItem('planner.ui.v1', JSON.stringify(s)); })()`);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(shotDir, 'e2e-settings.png'), img.toPNG());
    } catch (e) {
      check('e2e script', false, e.message);
    }
    console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
    app.exit(failures ? 1 : 0);
  });
});
