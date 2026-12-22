// Development shell (Chromium, close to Android's WebView): used by the screenshot, e2e and memory scripts.
// The shipped Mac app is the native Swift/WebKit app in macos/.
const { app, BrowserWindow, ipcMain, net, shell, nativeTheme, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const DEV_URL = process.env.PLANNER_DEV_URL;
const stateFile = () => path.join(app.getPath('userData'), 'window.json');

function loadBounds() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return { width: 1320, height: 860 };
  }
}

function createWindow() {
  const bounds = loadBounds();
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 820,
    minHeight: 560,
    title: 'Planner',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#17181b' : '#ffffff',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (!process.env.PLANNER_HIDDEN) win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    try {
      fs.writeFileSync(stateFile(), JSON.stringify(win.getBounds()));
    } catch {
      /* ignore */
    }
  });

  // External links open in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const internal = url.startsWith('file:') || (DEV_URL && url.startsWith(DEV_URL));
    if (!internal) {
      e.preventDefault();
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    }
  });

  if (DEV_URL) void win.loadURL(DEV_URL);
  else void win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.handle('planner:http', async (_event, req) => {
  const url = new URL(String(req && req.url));
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Only http(s) URLs are allowed');
  const res = await net.fetch(url.toString(), {
    method: req.method || 'GET',
    headers: req.headers || {},
    body: req.body == null ? undefined : String(req.body),
    redirect: 'follow',
    credentials: 'omit',
    cache: 'no-store',
  });
  const headers = {};
  res.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  return { status: res.status, headers, body: await res.text() };
});

app.setName('Planner');
app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
        { role: 'windowMenu' },
      ]),
    );
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
