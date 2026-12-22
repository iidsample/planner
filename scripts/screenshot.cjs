// Renders the built app with demo data and saves PNGs. Usage:
//   npx electron scripts/screenshot.cjs <outDir>
const { app, BrowserWindow, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');

const outDir = path.resolve(process.argv[2] || 'screenshots');
const SHOTS = [
  { name: 'planner', w: 1360, h: 860, q: { view: 'planner' } },
  { name: 'calendar-week', w: 1360, h: 860, q: { view: 'calendar', mode: 'week' } },
  { name: 'calendar-month', w: 1360, h: 860, q: { view: 'calendar', mode: 'month', panel: '0' } },
  { name: 'tasks', w: 1360, h: 860, q: { view: 'tasks' } },
  { name: 'tasks-scheduled', w: 1360, h: 860, q: { view: 'tasks', list: 'scheduled' } },
  { name: 'tasks-unscheduled', w: 1360, h: 860, q: { view: 'tasks', list: 'unscheduled' } },
  { name: 'tasks-dark', w: 1360, h: 1000, q: { view: 'tasks', theme: 'dark' } },
  { name: 'schedule', w: 1360, h: 860, q: { view: 'tasks', list: 'schedule' } },
  { name: 'settings', w: 1360, h: 860, q: { view: 'settings' } },
  { name: 'editor', w: 1360, h: 860, q: { view: 'calendar', mode: 'week', editor: '1' } },
  { name: 'editor-edit', w: 1360, h: 1000, q: { view: 'planner', editor: 'edit' } },
  { name: 'editor-dark', w: 1360, h: 1000, q: { view: 'planner', editor: 'edit', theme: 'dark' } },
  { name: 'planner-dark', w: 1360, h: 860, q: { view: 'planner', theme: 'dark' } },
  { name: 'calendar-dark', w: 1360, h: 860, q: { view: 'calendar', mode: 'week', theme: 'dark' } },
  { name: 'phone-planner', w: 400, h: 860, q: { view: 'planner' } },
  { name: 'phone-calendar', w: 400, h: 860, q: { view: 'calendar', mode: '3day' } },
  { name: 'phone-tasks', w: 400, h: 860, q: { view: 'tasks' } },
  { name: 'phone-editor', w: 400, h: 860, q: { view: 'planner', editor: '1' } },
];

app.on('window-all-closed', () => {}); // keep running between shots

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const only = process.env.SHOT ? process.env.SHOT.split(',') : null;
  for (const s of SHOTS) {
    if (only && !only.includes(s.name)) continue;
    nativeTheme.themeSource = s.q.theme === 'dark' ? 'dark' : 'light';
    const win = new BrowserWindow({ width: s.w, height: s.h, show: false, webPreferences: { offscreen: true, preload: undefined } });
    const errors = [];
    win.webContents.on('console-message', (e) => {
      if (e.level === 'error' || e.level === 3) errors.push(e.message);
    });
    let loaded = false;
    for (let attempt = 0; attempt < 3 && !loaded; attempt++) {
      try {
        await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query: { demo: '1', ...s.q } });
        loaded = true;
      } catch (e) {
        console.log(`  retry ${s.name}: ${e.message}`);
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    await new Promise((r) => setTimeout(r, 900));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, `${s.name}.png`), img.toPNG());
    console.log(`${s.name}.png`, errors.length ? `ERRORS: ${errors.join(' | ')}` : 'ok');
    win.destroy();
    await new Promise((r) => setTimeout(r, 150));
  }
  app.quit();
});
