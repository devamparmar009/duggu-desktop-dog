const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const isDesktopAt = require('./win-desktop');

const SIZES = { small: 0.09, medium: 0.13, large: 0.18 };
const args = process.argv.slice(2);
const selftest = args.includes('--selftest');
const outDir = (args.find((a) => a.startsWith('--out=')) || '').slice(6);

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, tray = null, hook = null;
let interactive = false;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { size: 'medium', sound: false, autostart: false };

function loadSettings() {
  try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch (e) {}
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings)); } catch (e) {}
}
const publicSettings = () => ({ ...settings, sizeValue: SIZES[settings.size] || SIZES.medium });

function stripBounds() {
  const wa = screen.getPrimaryDisplay().workArea;      // the screen minus the taskbar
  const h = Math.ceil(1080 * (SIZES[settings.size] || SIZES.medium)) + 28;
  return { x: wa.x, y: wa.y + wa.height - h, width: wa.width, height: h };
}

function place() {
  if (!win) return;
  win.setBounds(stripBounds());
  win.setAlwaysOnTop(true, 'floating');
}

function createWindow() {
  win = new BrowserWindow({
    ...stripBounds(),
    transparent: true, frame: false, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, show: false, thickFrame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
}

ipcMain.on('interactive', (_e, v) => {
  interactive = v;
  if (win) win.setIgnoreMouseEvents(!v, { forward: true });
});
ipcMain.handle('settings', () => publicSettings());

function broadcast() {
  if (win) { place(); win.webContents.send('settings', publicSettings()); }
}

function command(name) { if (win) win.webContents.send('command', name); }

function buildTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  tray = new Tray(icon);
  tray.setToolTip('Duggu');
  const menu = () => Menu.buildFromTemplate([
    { label: 'Duggu', enabled: false },
    { type: 'separator' },
    { label: 'Say hi', click: () => command('hi') },
    { label: 'Make him bark', click: () => command('bark') },
    { label: 'Nap time', click: () => command('nap') },
    { type: 'separator' },
    {
      label: 'Size', submenu: ['small', 'medium', 'large'].map((s) => ({
        label: s[0].toUpperCase() + s.slice(1), type: 'radio', checked: settings.size === s,
        click: () => { settings.size = s; saveSettings(); broadcast(); },
      })),
    },
    { label: 'Bark sound', type: 'checkbox', checked: settings.sound, click: (i) => { settings.sound = i.checked; saveSettings(); broadcast(); } },
    { label: 'Start with Windows', type: 'checkbox', checked: settings.autostart, click: (i) => { settings.autostart = i.checked; saveSettings(); app.setLoginItemSettings({ openAtLogin: i.checked }); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.on('click', () => tray.popUpContextMenu(menu()));
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
}

function startClickHook() {
  try {
    const { uIOhook } = require('uiohook-napi');
    uIOhook.on('mousedown', (e) => {
      if (e.button !== 1 || !win) return;               // left button only
      let pt = { x: e.x, y: e.y };
      if (process.platform === 'win32') pt = screen.screenToDipPoint(pt);
      if (interactive) return;                           // the click is on Duggu; the page handles it
      if (!isDesktopAt(e.x, e.y)) return;                // working in an app: stay out of the way
      const b = win.getBounds();
      win.webContents.send('call', { x: pt.x - b.x, y: pt.y - b.y });
    });
    uIOhook.start();
    hook = uIOhook;
  } catch (e) {
    console.error('global mouse hook unavailable', e);
  }
}

async function runSelftest() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => {
    const img = await win.webContents.capturePage();
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, name), img.toPNG());
  };
  await wait(3500);
  await shot('1-idle.png');
  const w = win.getBounds().width;
  win.webContents.send('call', { x: w * 0.8, y: 5 });
  await wait(900); await shot('2-running.png');
  await wait(5000); await shot('3-arrived.png');
  console.log('SELFTEST-OK bounds=' + JSON.stringify(win.getBounds()));
  app.quit();
}

app.whenReady().then(() => {
  app.setAppUserModelId('Duggu');
  loadSettings();
  createWindow();
  buildTray();
  if (!selftest) startClickHook();
  screen.on('display-metrics-changed', place);
  screen.on('display-added', place);
  screen.on('display-removed', place);
  if (selftest) runSelftest();
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { try { hook && hook.stop(); } catch (e) {} });
