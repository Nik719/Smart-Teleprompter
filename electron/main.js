const path = require('path');
const { app, BrowserWindow, globalShortcut, ipcMain, screen, dialog, clipboard, shell, systemPreferences, Tray, Menu, nativeImage } = require('electron');

const isMac = process.platform === 'darwin';
const store = require('./store');
const { SpeechRouter } = require('./speech-router');
const { loadWhisper } = require('./whisper');
const { importFile } = require('./importer');
const embedder = require('./embedder');

// Models live in the app data folder (app name is set before ready, so this path is stable).
const modelDir = () => path.join(app.getPath('appData'), 'Smart Teleprompter', 'models');
let meaningStatus = { state: 'idle' };
function warmMeaning() {
  if (meaningStatus.state === 'ready' || meaningStatus.state === 'loading') return;
  meaningStatus = { state: 'loading' };
  send('meaning-status', meaningStatus);
  const t0 = Date.now();
  embedder.load(modelDir()).then(() => {
    meaningStatus = { state: 'ready' };
    log('meaning model ready in ' + (Date.now() - t0) + ' ms');
  }).catch((err) => {
    meaningStatus = { state: 'error', message: err.message };
    log('meaning model failed ' + err.message);
  }).finally(() => send('meaning-status', meaningStatus));
}

let win = null;
let registered = {};

const log = (line) => {
  if (store.getSettings().debugLog) store.appendLog(line);
};

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function defaultBounds() {
  // About 25% of the screen: ~33% wide x 75% tall, docked on the right.
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.round(workArea.width * 0.33);
  const height = Math.round(workArea.height * 0.75);
  return {
    width,
    height,
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + Math.round((workArea.height - height) / 2),
  };
}

function boundsVisible(b) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    b.x < a.x + a.width && b.x + b.width > a.x && b.y < a.y + a.height && b.y + b.height > a.y);
}

function applyWindowSettings(s) {
  if (!win) return;
  win.setAlwaysOnTop(true, s.alwaysOnTopLevel || 'screen-saver');
  // macOS: stay visible over full-screen apps and on every Space.
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setContentProtection(s.contentProtection !== false);
  win.setOpacity(Math.min(1, Math.max(0.4, s.opacity || 1)));
  // Windows: WDA_EXCLUDEFROMCAPTURE. macOS: NSWindowSharingNone, which some newer Mac
  // screen-share apps (ScreenCaptureKit) can still capture. See README.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.startWithWindows });
}

function createWindow() {
  const saved = store.getWindowState();
  const bounds = saved && boundsVisible(saved) ? saved : defaultBounds();

  win = new BrowserWindow({
    ...bounds,
    minWidth: 280,
    minHeight: 220,
    frame: false,
    // Not in the taskbar or Alt+Tab, so a full-screen share shows no trace of it.
    // Reach it with the show/hide hotkey or the tray icon.
    skipTaskbar: true,
    ...(process.platform === 'win32' ? { type: 'toolbar' } : {}),
    ...(isMac ? { titleBarStyle: 'customButtonsOnHover', hasShadow: true } : {}),
    backgroundColor: '#0f1115',
    alwaysOnTop: true,
    show: false,
    title: 'Smart Teleprompter',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Hide from screen share and screenshots (WDA_EXCLUDEFROMCAPTURE on Windows 10 2004+).
  applyWindowSettings(store.getSettings());

  let saveTimer;
  const saveBounds = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => win && !win.isDestroyed() && store.saveWindowState(win.getBounds()), 400);
  };
  win.on('move', saveBounds);
  win.on('resize', saveBounds);
  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  win.on('closed', () => {
    win = null;
  });
}

let tray = null;

function trayMenu() {
  const s = store.getSettings();
  const pretty = (a) => (a || '').replace('CommandOrControl', isMac ? 'Cmd' : 'Ctrl');
  return Menu.buildFromTemplate([
    { label: win && win.isVisible() ? 'Hide window' : 'Show window', accelerator: pretty(s.hotkeys.toggleWindow), click: () => toggleWindow() },
    { label: 'Listening on or off', accelerator: pretty(s.hotkeys.toggleListening), click: () => send('hotkey', 'toggleListening') },
    { type: 'separator' },
    { label: 'Quit Smart Teleprompter', click: () => app.quit() },
  ]);
}

function updateTray() {
  const s = store.getSettings();
  if (s.showTrayIcon === false || isMac) {
    // macOS keeps its Dock icon; on Windows the tray icon can be turned off in Settings.
    if (tray) { tray.destroy(); tray = null; }
    return;
  }
  if (!tray) {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
    tray = new Tray(icon);
    tray.setToolTip(app.getName());
    tray.on('click', () => toggleWindow());
  }
  tray.setContextMenu(trayMenu());
}

function toggleWindow() {
  if (!win) return;
  if (win.isVisible()) win.hide();
  else {
    win.showInactive(); // do not steal focus from the meeting app
    win.setAlwaysOnTop(true, store.getSettings().alwaysOnTopLevel);
  }
  if (tray) tray.setContextMenu(trayMenu());
}

const hotkeyActions = {
  toggleWindow: () => toggleWindow(),
  toggleListening: () => send('hotkey', 'toggleListening'),
  tickCurrent: () => send('hotkey', 'tickCurrent'),
  untickLast: () => send('hotkey', 'untickLast'),
  next: () => send('hotkey', 'next'),
  previous: () => send('hotkey', 'previous'),
};

function registerHotkeys(hotkeys) {
  globalShortcut.unregisterAll();
  registered = {};
  for (const [action, accel] of Object.entries(hotkeys)) {
    if (!accel || !hotkeyActions[action]) continue;
    try {
      registered[action] = globalShortcut.register(accel, hotkeyActions[action]);
    } catch {
      registered[action] = false;
    }
  }
  return registered;
}

const stream = new SpeechRouter({
  getKey: () => store.getApiKey(),
  getSettings: () => store.getSettings(),
  cacheDir: modelDir(),
  onTranscript: (t) => send('transcript', t),
  onStatus: (s) => {
    log('status ' + s.state + (s.message ? ' ' + s.message : ''));
    send('listen-status', s);
  },
  log,
});

function publicSettings() {
  const s = store.getSettings();
  const { apiKeyEnc, ...rest } = s;
  return { ...rest, hasApiKey: !!store.getApiKey(), apiKeySource: apiKeyEnc ? 'settings' : store.envApiKey() ? 'env' : null, hotkeyStatus: registered, logPath: store.logPath() };
}

ipcMain.handle('settings:get', () => publicSettings());
ipcMain.handle('settings:save', (_e, patch) => {
  const { apiKey, ...rest } = patch || {};
  if (apiKey !== undefined) store.setApiKey(apiKey.trim());
  const s = store.saveSettings(rest);
  if (rest.hotkeys) registerHotkeys(s.hotkeys);
  applyWindowSettings(s);
  updateTray();
  return publicSettings();
});
ipcMain.handle('meaning:warm', () => (warmMeaning(), meaningStatus));
ipcMain.handle('meaning:status', () => meaningStatus);
ipcMain.handle('meaning:embed', async (_e, texts) => {
  if (meaningStatus.state !== 'ready') return null; // never block a call on the download
  return embedder.embed(texts, modelDir());
});
ipcMain.handle('sessions:get', () => store.getSessions());
ipcMain.handle('sessions:save', (_e, list) => store.saveSessions(list));
ipcMain.handle('import:file', async () => {
  const res = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Notes', extensions: ['txt', 'docx', 'md'] }],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return importFile(res.filePaths[0]);
});
ipcMain.handle('clipboard:write', (_e, text) => clipboard.writeText(String(text)));
ipcMain.on('listen:start', async (_e, keyterms) => {
  // macOS asks for microphone permission once.
  if (isMac && systemPreferences.getMediaAccessStatus('microphone') !== 'granted') {
    const ok = await systemPreferences.askForMediaAccess('microphone');
    if (!ok) return send('listen-status', { state: 'error', message: 'Allow microphone access in System Settings > Privacy & Security > Microphone.' });
  }
  stream.start(Array.isArray(keyterms) ? keyterms : []);
});
ipcMain.on('listen:stop', () => stream.stop());
ipcMain.on('audio:chunk', (_e, chunk) => stream.send(chunk));
ipcMain.on('log', (_e, line) => log(String(line)));
ipcMain.on('window:hide', () => win && win.hide());
ipcMain.on('window:minimize', () => win && win.hide()); // no taskbar button to restore from
ipcMain.on('app:quit', () => app.quit());

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', () => win && win.showInactive());
  app.whenReady().then(() => {
    createWindow();
    registerHotkeys(store.getSettings().hotkeys);
    updateTray();
    win.on('show', () => tray && tray.setContextMenu(trayMenu()));
    win.on('hide', () => tray && tray.setContextMenu(trayMenu()));
    log('app ready ' + app.getVersion());
    if (store.getSettings().meaningMatching) warmMeaning();
    // Download and load Whisper while online, so the offline fallback is ready when needed.
    const st = store.getSettings();
    if (st.sttEngine !== 'deepgram') {
      const t0 = Date.now();
      loadWhisper(modelDir(), st.whisperModel)
        .then(() => log('whisper model ready in ' + (Date.now() - t0) + ' ms'))
        .catch((err) => log('whisper model not ready ' + err.message));
    }
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  stream.stop();
});
app.on('window-all-closed', () => app.quit());
