// Bridge to the Electron main process. In a plain browser (for UI previews) it falls back
// to localStorage and does nothing for window, hotkey and speech calls.
const noop = () => {};
const unsub = () => noop;

const DEFAULTS = {
  micDeviceId: 'default',
  hotkeys: {
    toggleWindow: 'CommandOrControl+Shift+H',
    toggleListening: 'CommandOrControl+Shift+L',
    tickCurrent: 'CommandOrControl+Shift+Enter',
    untickLast: 'CommandOrControl+Shift+Z',
    next: 'CommandOrControl+Shift+Down',
    previous: 'CommandOrControl+Shift+Up',
  },
  sensitivity: 'medium',
  alwaysOnTopLevel: 'screen-saver',
  startWithWindows: false,
  opacity: 0.95,
  fontSize: 16,
  contentProtection: true,
  showTrayIcon: true,
  debugLog: true,
  meaningMatching: true,
  sttEngine: 'auto',
  whisperModel: 'base',
  hasApiKey: false,
  hotkeyStatus: {},
};

const ls = {
  get: (k, d) => {
    try {
      return JSON.parse(localStorage.getItem('st:' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => localStorage.setItem('st:' + k, JSON.stringify(v)),
};

const browserApi = {
  isBrowser: true,
  getSettings: async () => ({ ...DEFAULTS, ...ls.get('settings', {}) }),
  saveSettings: async (patch) => {
    const { apiKey, ...rest } = patch;
    const next = { ...DEFAULTS, ...ls.get('settings', {}), ...rest };
    if (apiKey !== undefined) next.hasApiKey = !!apiKey;
    ls.set('settings', next);
    return next;
  },
  getSessions: async () => ls.get('sessions', []),
  saveSessions: async (list) => (ls.set('sessions', list), list),
  importFile: async () => null,
  copyText: async (t) => navigator.clipboard && navigator.clipboard.writeText(t),
  startListening: noop,
  stopListening: noop,
  sendAudio: noop,
  log: (l) => console.debug('[log]', l),
  warmMeaning: async () => ({ state: 'unavailable' }),
  meaningStatus: async () => ({ state: 'unavailable' }),
  embed: async () => null,
  onMeaningStatus: unsub,
  hideWindow: noop,
  minimize: noop,
  quit: noop,
  onHotkey: unsub,
  onTranscript: unsub,
  onListenStatus: unsub,
};

export const api = window.api ? { ...window.api, isBrowser: false } : browserApi;
