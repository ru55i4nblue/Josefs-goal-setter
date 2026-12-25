const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const isMac = process.platform === 'darwin';

let mainWindow;

// The app is called JAID. This is its old name, and it stays: Electron keeps the
// owner's saved data in %APPDATA%\<this name>, so changing it opens an empty app.
// The Documents folder, the exe and the startup entry keep the old name as well.
app.setName('Goal Setter');
if (process.platform === 'win32') app.setAppUserModelId('com.goalsetter.app');

// Chromium guesses whether other windows cover this one, and stops drawing when it
// thinks so. On Windows it guesses wrong for a window over the whole screen: after
// Alt+Tab the page stayed "hidden" with the window in front, so there was nothing
// on it but plain colour, for seconds. It keeps its picture instead.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// One copy at a time. A widget keeps the app running after its window is closed,
// and a second copy cannot read the saved data while the first one holds it: it
// waited six seconds on a white screen and then opened empty. So opening JAID
// again brings back the copy that is already there.
const onlyCopy = app.requestSingleInstanceLock();
if (!onlyCopy) app.exit(0);
app.on('second-instance', () => app.whenReady().then(showMain));

// On macOS a proper application menu is required for standard editing shortcuts
// (Cmd+C/V/X/A/Z) to work in text fields; Windows keeps its clean menuless look.
function buildAppMenu() {
  if (!isMac) { Menu.setApplicationMenu(null); return; }
  const template = [
    { label: 'JAID', submenu: [
      { role: 'about', label: 'About JAID' }, { type: 'separator' },
      { role: 'hide', label: 'Hide JAID' }, { role: 'hideOthers' }, { role: 'unhide' },
      { type: 'separator' }, { role: 'quit', label: 'Quit JAID' }
    ] },
    { label: 'Edit', submenu: [
      { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }
    ] },
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      { type: 'separator' }, { role: 'togglefullscreen' }
    ] },
    { label: 'Window', submenu: [
      { role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// The main window keeps the shape of the screen it is on, so the dashboard's
// rows and columns hold their proportions at any size. Maximise and fullscreen
// already have that shape, or are meant to fill the screen regardless.
const MIN_WIDTH = 820;
function lockAspectRatio(win) {
  let displayId = null;
  const apply = () => {
    const display = screen.getDisplayMatching(win.getBounds());
    if (display.id === displayId) return;
    displayId = display.id;
    const area = display.workArea;
    const ratio = area.width / area.height;
    // resized before the lock goes on, so the height is what gives, not the width
    win.setMinimumSize(MIN_WIDTH, Math.round(MIN_WIDTH / ratio));
    if (!win.isMaximized() && !win.isFullScreen()) {
      const b = win.getBounds();
      let width = b.width, height = Math.round(width / ratio);
      if (height > area.height) { height = area.height; width = Math.round(height * ratio); }
      if (width !== b.width || height !== b.height) win.setBounds({ x: b.x, y: b.y, width, height });
    }
    win.setAspectRatio(ratio);
  };
  apply();
  win.on('moved', apply);
}

function tellFullscreen(win, on) {
  if (!win.isDestroyed()) win.webContents.send('window:fullscreen-changed', on);
}

// The colour the page had last time, so what shows before the first frame matches
// the theme instead of flashing white.
const groundFile = () => path.join(app.getPath('userData'), 'ground.json');
function lastGround() {
  try {
    const { color } = JSON.parse(fs.readFileSync(groundFile(), 'utf8'));
    return /^#[0-9a-f]{6}$/.test(color) ? color : '#ffffff';
  } catch (e) { return '#ffffff'; }
}
ipcMain.on('window:ground', (_e, color) => {
  if (!/^#[0-9a-f]{6}$/.test(color) || color === lastGround()) return;
  try { fs.writeFileSync(groundFile(), JSON.stringify({ color }), 'utf8'); } catch (e) { /* white next time */ }
  if (liveMain()) liveMain().setBackgroundColor(color);
});

// An outline of the dashboard as it was last time, up while the real page is
// being drawn. It is a page of plain boxes in a window of its own, so it is there
// long before the app is.
const skeletonFile = () => path.join(app.getPath('userData'), 'skeleton.json');
ipcMain.on('window:skeleton', (_e, json) => {
  if (typeof json !== 'string' || json.length > 300000) return;
  try { fs.writeFileSync(skeletonFile(), json, 'utf8'); } catch (e) { /* the older one will do */ }
});

function showSkeleton(bounds) {
  let kept;
  try { kept = JSON.stringify(JSON.parse(fs.readFileSync(skeletonFile(), 'utf8'))); } catch (e) { return null; }
  const win = new BrowserWindow({
    ...bounds, show: false, frame: false, skipTaskbar: true,
    backgroundColor: lastGround(), title: 'JAID',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.setFullScreen(true);
    revealWhenDrawn(win);
  });
  win.loadFile('skeleton.html', { hash: encodeURIComponent(kept) });
  return win;
}

// Windows shows a new window's empty white surface before its first picture, so
// it stays see-through until the page has drawn on it.
function revealWhenDrawn(win, then, atMost = 8000) {
  let seen = false;
  const reveal = () => {
    if (seen || win.isDestroyed()) return;
    seen = true;
    if (!win.isMinimized()) win.setOpacity(1);   // minimised again: it waits for the next time
    if (then) then();
  };
  win.setOpacity(0);
  if (!win.isVisible()) win.show();
  win.focus();
  win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))')
    .then(reveal, reveal);
  setTimeout(reveal, atMost);
}

function createWindow() {
  // Hidden, but already as large as the screen: the page is drawn once at the size
  // it is shown at. Drawn small and then enlarged, it left white for a second.
  const { bounds } = screen.getPrimaryDisplay();
  const skeleton = showSkeleton(bounds);
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: MIN_WIDTH,
    show: false,
    backgroundColor: lastGround(),
    title: 'JAID',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false          // keep the picture while minimised
    }
  });

  mainWindow.setMenuBarVisibility(false);
  const win = mainWindow;
  win.on('enter-full-screen', () => tellFullscreen(win, true));
  win.on('leave-full-screen', () => tellFullscreen(win, false));
  // It shows over the whole screen once the page is drawn. Leaving fullscreen the
  // first time gives it an ordinary size to go back to, and still fills the screen.
  win.once('leave-full-screen', () => setTimeout(() => {   // Windows is still putting the old size back
    if (win.isDestroyed() || win.isFullScreen()) return;
    win.setBounds({ width: 1200, height: 800 });
    lockAspectRatio(win);
    win.center();
    win.maximize();
  }, 100));
  // Brought back from the taskbar, Windows shows that empty surface again for a
  // moment. "restore" does not come for a full screen window, so this looks itself.
  win.on('minimize', () => {
    win.setOpacity(0);
    const back = setInterval(() => {
      if (win.isDestroyed()) { clearInterval(back); return; }
      if (win.isMinimized()) return;
      clearInterval(back);
      revealWhenDrawn(win, null, 600);
    }, 30);
  });
  let opened = false;
  const open = () => {
    if (opened || win.isDestroyed()) return;
    opened = true;
    win.setFullScreen(true);
    // the outline goes once the real page is over it
    revealWhenDrawn(win, () => setTimeout(() => { if (skeleton && !skeleton.isDestroyed()) skeleton.destroy(); }, 150));
  };
  win.once('ready-to-show', open);
  setTimeout(open, 10000);                   // a page that never finishes must not stay invisible
  mainWindow.loadFile('index.html');
  // Closing the main window doesn't quit while a widget is still open, and the
  // variable would otherwise keep pointing at a destroyed window — every later
  // .webContents on it throws "Object has been destroyed" out of an IPC handler,
  // which Electron reports as an uncaught main-process exception.
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (skeleton && !skeleton.isDestroyed()) skeleton.destroy();
  });
}

// The main window may be gone while the widgets live on, so nothing may touch
// mainWindow without going through this.
function liveMain() {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
}

// back to the main window, made anew if it was closed while a widget stayed up
function showMain() {
  const win = liveMain();
  if (!win) { createWindow(); return; }
  if (!win.isVisible() && !win.isMinimized()) return;   // still being drawn: it shows by itself
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

app.whenReady().then(() => {
  if (!onlyCopy) return;
  buildAppMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('window:is-fullscreen', () => !!(liveMain() && liveMain().isFullScreen()));
ipcMain.handle('window:toggle-fullscreen', () => {
  const win = liveMain();
  if (win) win.setFullScreen(!win.isFullScreen());
});

/* ---------- metric inbox ----------
   A drop folder so another tool -- in practice Claude, running on this machine
   -- can hand readings to the app without any credential: it writes a small
   JSON file here and the app ingests it on next focus. Deliberately a folder
   and not a network endpoint, so nothing has to hold a key, and the readings
   reach the phone through the sync that already exists.
   Lives beside the app rather than in userData so it is easy to find and to
   point a tool at. Applied files are moved aside, never deleted, so a bad
   parse can be inspected afterwards. */
// Two locations are watched. The first is the real one: a plain folder in
// Documents that exists whether the app was installed or run from source, and
// that a person (or a tool acting for them) can actually open. __dirname is no
// good for the installed build -- there it points inside the packaged bundle,
// which nothing outside the app can reach, so the feature would quietly only
// work for a dev running from source. The project-local .inbox stays as a
// convenience for exactly that case.
const inboxHome = () => path.join(app.getPath('documents'), 'Goal Setter', 'inbox');
const inboxDirs = () => [inboxHome(), path.join(__dirname, '.inbox')];
const inboxDone = (dir) => path.join(dir, 'applied');

ipcMain.handle('inbox:read', () => {
  const out = [];
  for (const dir of inboxDirs()) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.toLowerCase().endsWith('.json')).sort()) {
      if (out.length >= 50) break;   // a runaway writer must not stall the renderer
      const full = path.join(dir, f);
      // The file is identified by its folder too, so two inboxes holding the
      // same name cannot archive each other's file.
      const id = dir + '|' + f;
      try {
        const stat = fs.statSync(full);
        if (!stat.isFile() || stat.size > 512 * 1024) { out.push({ file: id, error: 'too large' }); continue; }
        out.push({ file: id, json: fs.readFileSync(full, 'utf8') });
      } catch (e) { out.push({ file: id, error: String(e.message || e) }); }
    }
  }
  return out;
});

// Move a handled file into applied/, stamped so repeated names cannot collide.
// What the app tells an outside tool about the projects. One fixed path, written
// aside and renamed so a reader never sees half a file.
ipcMain.handle('projects:write', (_e, json) => {
  try {
    const dir = path.dirname(inboxHome());
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, 'projects.json');
    fs.writeFileSync(dest + '.tmp', String(json), 'utf8');
    fs.renameSync(dest + '.tmp', dest);
    return true;
  } catch (e) { return false; }
});

ipcMain.handle('inbox:archive', (_e, { file, ok, result } = {}) => {
  const [dir, name] = String(file || '').split('|');
  // Only ever touch a folder we watch, and only a plain name inside it.
  if (!dir || !name || !inboxDirs().includes(dir)) return false;
  if (name !== path.basename(name) || /[\\/]/.test(name) || name.includes('..')) return false;
  // look the file up by its real name; only the archived copy's name is tidied
  const src = path.join(dir, name);
  const safe = name.replace(/[^a-z0-9._-]/gi, '_');
  if (!fs.existsSync(src)) return false;
  try {
    fs.mkdirSync(inboxDone(dir), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archived = `${ok ? 'ok' : 'failed'}-${stamp}-${safe}`;
    fs.renameSync(src, path.join(inboxDone(dir), archived));
    if (result) fs.writeFileSync(path.join(inboxDone(dir), archived + '.result.json'), JSON.stringify(result, null, 2), 'utf8');
    return true;
  } catch (e) { return false; }
});

// Launch-at-login (Windows/macOS). Reflects/sets the OS startup item for this app.
// Read package.json directly rather than app.getVersion(): that only reports the
// app's version when Electron is launched with the app directory, and falls back
// to Electron's own version otherwise — which is how this first shipped 31.7.7.
const APP_VERSION = require('./package.json').version;
ipcMain.handle('app-version', () => APP_VERSION);

ipcMain.handle('get-autostart', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('set-autostart', (_e, enabled) => {
  app.setLoginItemSettings({ openAtLogin: !!enabled, openAsHidden: false });
  return app.getLoginItemSettings().openAtLogin;
});

/* ---------- floating always-on-top sticky widgets ----------
   Two of them: 'all' is the full goal list, 'objective' is the current project.
   They share one set of IPC channels keyed by id rather than duplicating the
   plumbing, so a third would only need another entry here. */
const WIDGETS = {
  all:       { file: 'widget.html',    width: 260, offsetX: 278, offsetY: 18 },
  objective: { file: 'objective.html', width: 280, offsetX: 278, offsetY: 292 }
};
const widgetWins = {};        // id -> BrowserWindow
const lastPayloads = {};      // id -> last data sent, replayed on load

function createWidgetWindow(id) {
  const spec = WIDGETS[id];
  if (!spec) return null;
  const { workArea } = screen.getPrimaryDisplay();
  const win = new BrowserWindow({
    width: spec.width, height: 246,
    // stacked down the right edge so the two never open on top of each other
    x: workArea.x + workArea.width - spec.offsetX,
    y: workArea.y + spec.offsetY,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    fullscreenable: false,
    minimizable: false,
    maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'widget-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [`--widget-id=${id}`]
    }
  });
  // 'screen-saver' level floats above macOS fullscreen apps ('floating' does not);
  // skipTransformProcessType stops macOS from bouncing the dock when it shows.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.loadFile(spec.file);
  win.webContents.on('did-finish-load', () => {
    if (lastPayloads[id]) win.webContents.send('widget:data', lastPayloads[id]);
  });
  win.on('closed', () => { delete widgetWins[id]; });
  widgetWins[id] = win;
  return win;
}

// main app -> show/hide a widget
ipcMain.handle('widget:set', (_e, { id, open } = {}) => {
  if (!WIDGETS[id]) return false;
  if (open) {
    if (!widgetWins[id]) createWidgetWindow(id);
    else widgetWins[id].show();
  } else if (widgetWins[id]) {
    widgetWins[id].close();
  }
  return !!widgetWins[id];
});

// main app -> latest data for a widget
ipcMain.on('widget:push', (_e, { id, payload } = {}) => {
  if (!WIDGETS[id]) return;
  lastPayloads[id] = payload;
  if (widgetWins[id]) widgetWins[id].webContents.send('widget:data', payload);
});

// a widget's close button -> hide + tell the main app so its toggle stays in sync
ipcMain.on('widget:close', (_e, { id } = {}) => {
  if (widgetWins[id]) widgetWins[id].close();
  const w = liveMain();
  if (w) w.webContents.send('widget:closed', { id });
});

// widget -> bring the main app forward, reopening it if it was closed while the
// widget stayed up (otherwise the button is dead and the app is unreachable)
ipcMain.on('widget:open-app', showMain);

// widget -> toggle a task done; hand it to the main app to update state
ipcMain.on('widget:toggle', (_e, payload) => {
  const w = liveMain();
  if (w) w.webContents.send('widget:toggle', payload);
});

// widget -> switch which project the objective widget is following. Only the
// renderer holds state, so this is a no-op while the main window is closed.
ipcMain.on('objective:set-project', (_e, { id } = {}) => {
  const w = liveMain();
  if (w) w.webContents.send('objective:set-project', { id });
});

// widget -> resize its window to hug the content height
ipcMain.on('widget:resize', (_e, { id, height } = {}) => {
  const win = widgetWins[id];
  if (!win) return;
  // the objective widget now shows every step, so it can legitimately grow tall;
  // bound it by the screen it has to sit on rather than a flat 600
  const { workArea } = screen.getPrimaryDisplay();
  const h = Math.max(110, Math.min(Math.max(300, workArea.height - 60), Math.round(height)));
  const [w, was] = win.getSize();
  if (h === was) return;
  // a fixed-size window grows on Windows but ignores a smaller size, which leaves
  // an invisible strip under the card that swallows clicks
  win.setResizable(true);
  win.setSize(w, h);
  win.setResizable(false);
});
