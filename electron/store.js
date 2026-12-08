// Local JSON storage in the app data folder. Nothing is uploaded.
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

const DEFAULT_SETTINGS = {
  micDeviceId: 'default',
  apiKeyEnc: '', // Deepgram key, encrypted with Windows DPAPI via safeStorage
  hotkeys: {
    toggleWindow: 'CommandOrControl+Shift+H',
    toggleListening: 'CommandOrControl+Shift+L',
    tickCurrent: 'CommandOrControl+Shift+Enter',
    untickLast: 'CommandOrControl+Shift+Z',
    next: 'CommandOrControl+Shift+Down',
    previous: 'CommandOrControl+Shift+Up',
  },
  sensitivity: 'medium', // low | medium | high
  alwaysOnTopLevel: 'screen-saver', // floating | pop-up-menu | screen-saver
  startWithWindows: false,
  opacity: 0.95, // 0.4 .. 1
  fontSize: 16, // 12 .. 24
  contentProtection: true,
  showTrayIcon: true, // the window has no taskbar button; the tray icon is the way back besides the hotkey
  debugLog: true,
  meaningMatching: true, // R16: local embedding model
  sttEngine: 'auto', // auto (Deepgram, Whisper when offline) | deepgram | whisper
  whisperModel: 'base', // tiny | base
};

function file(name) {
  return path.join(app.getPath('userData'), name);
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file(name), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(name, data) {
  const target = file(name);
  const tmp = target + '.tmp';
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, target);
}

function getSettings() {
  const saved = readJson('settings.json', {});
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    hotkeys: { ...DEFAULT_SETTINGS.hotkeys, ...(saved.hotkeys || {}) },
  };
}

function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  if (patch.hotkeys) next.hotkeys = { ...getSettings().hotkeys, ...patch.hotkeys };
  writeJson('settings.json', next);
  return next;
}

function setApiKey(key) {
  let enc = '';
  if (key) {
    enc = safeStorage.isEncryptionAvailable()
      ? 'dpapi:' + safeStorage.encryptString(key).toString('base64')
      : 'plain:' + Buffer.from(key).toString('base64');
  }
  return saveSettings({ apiKeyEnc: enc });
}

// .env next to the project (dev) or next to the installed .exe. Never packaged into the app.
function readDotEnv() {
  const dirs = [app.getAppPath(), path.dirname(process.execPath)];
  for (const dir of dirs) {
    try {
      const text = fs.readFileSync(path.join(dir, '.env'), 'utf8');
      const env = {};
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
        if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
      return env;
    } catch {
      /* no .env here */
    }
  }
  return {};
}

function envApiKey() {
  return process.env.DEEPGRAM_API_KEY || readDotEnv().DEEPGRAM_API_KEY || '';
}

function getApiKey() {
  const { apiKeyEnc } = getSettings();
  if (!apiKeyEnc) return envApiKey();
  const [kind, data] = apiKeyEnc.split(':');
  try {
    if (kind === 'dpapi') return safeStorage.decryptString(Buffer.from(data, 'base64'));
    return Buffer.from(data, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function getSessions() {
  return readJson('sessions.json', []);
}

function saveSessions(list) {
  writeJson('sessions.json', list);
  return list;
}

function getWindowState() {
  return readJson('window.json', null);
}

function saveWindowState(bounds) {
  writeJson('window.json', bounds);
}

function appendLog(line) {
  try {
    fs.appendFileSync(file('debug.log'), `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* ignore */
  }
}

module.exports = {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  setApiKey,
  getApiKey,
  envApiKey,
  getSessions,
  saveSessions,
  getWindowState,
  saveWindowState,
  appendLog,
  logPath: () => file('debug.log'),
};
