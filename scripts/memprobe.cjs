// Memory probe for the Chromium dev shell (≈ Android WebView): one window, prints process ids + JS heap.
//   PROBE=blank|demo|stress npx electron scripts/memprobe.cjs <profileDir>
// The caller measures each pid with /usr/bin/footprint (what Activity Monitor shows as "Memory").
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const profile = path.resolve(process.argv[2]);
fs.rmSync(profile, { recursive: true, force: true });
app.setPath('userData', profile);
app.commandLine.appendSwitch('enable-precise-memory-info');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1300, height: 820, show: true, opacity: 0, focusable: false, skipTaskbar: true,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  if (process.env.PROBE === 'blank') await win.loadURL('data:text/html,<html><body>blank</body></html>');
  else await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query: { demo: '1', view: process.env.VIEW || 'calendar', mode: 'week', ...(process.env.PROBE === 'stress' ? { stress: '1' } : {}) } });
  await new Promise((r) => setTimeout(r, 2500));
  if (process.env.PROBE !== 'blank') {
    // Visit every screen once, like real use, then come back.
    for (const v of ['planner', 'tasks', 'calendar']) {
      await win.webContents.executeJavaScript(`[...document.querySelectorAll('.nav-item')].find(b => b.textContent.toLowerCase().includes('${v}'))?.click()`);
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  await new Promise((r) => setTimeout(r, 1500));
  const heap = await win.webContents.executeJavaScript('performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1');
  const pids = app.getAppMetrics().map((m) => `${m.pid}:${m.type}`).join(' ');
  console.log(`PIDS ${pids}`);
  console.log(`HEAP ${heap}`);
  setTimeout(() => app.exit(0), 6000); // time for the caller to measure
});
