// One-time move of data from the old Electron build of Planner to the native Mac app.
// Reads a COPY of the old app's storage, writes ~/Library/Application Support/Planner/planner-storage.json.
//   npx electron scripts/migrate-electron-data.cjs [--dry-run] [--force]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = path.join(os.homedir(), 'Library', 'Application Support', 'Planner');
const source = path.join(dir, 'Local Storage');
const target = path.join(dir, 'planner-storage.json');
const dry = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');

function done(msg, code = 0) {
  console.log(msg);
  app.exit(code);
}

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  if (!fs.existsSync(source)) return done('No data from the old app found. Nothing to migrate.');
  if (fs.existsSync(target) && !force && !dry) return done(`Already migrated (${target} exists). Use --force to overwrite.`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-migrate-'));
  fs.cpSync(source, path.join(tmp, 'Local Storage'), { recursive: true });
  for (const f of fs.readdirSync(path.join(tmp, 'Local Storage', 'leveldb'))) {
    if (f === 'LOCK') fs.rmSync(path.join(tmp, 'Local Storage', 'leveldb', f)); // the copy isn't locked by the running app
  }
  app.setPath('userData', tmp);

  // The old app's pages loaded from file://, so any file:// page sees the same localStorage.
  const page = path.join(tmp, 'read.html');
  fs.writeFileSync(page, '<!doctype html><title>read</title>');
  const win = new BrowserWindow({ show: false });
  await win.loadFile(page);
  const values = await win.webContents.executeJavaScript(
    'Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("planner.")).map((k) => [k, localStorage.getItem(k)]))',
  );
  win.destroy();
  fs.rmSync(tmp, { recursive: true, force: true });

  const data = values['planner.data.v1'] ? JSON.parse(values['planner.data.v1']) : { tasks: [], calendars: [] };
  const settings = values['planner.settings.v1'] ? JSON.parse(values['planner.settings.v1']) : {};
  const summary = `${(data.tasks || []).filter((t) => !t.deleted).length} tasks, ${(data.calendars || []).filter((c) => !c.deleted).length} calendars, Koofr ${settings.koofr && settings.koofr.email ? 'set up' : 'not set up'}`;
  if (!Object.keys(values).length) return done('The old app has no saved data. Nothing to migrate.');
  if (dry) return done(`Found: ${summary}. (Dry run, nothing written.)`);

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(target, JSON.stringify(values));
  done(`Migrated ${summary} to ${target}`);
});
