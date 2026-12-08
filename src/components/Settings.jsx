import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { listMics } from '../lib/mic.js';
import { SENSITIVITY } from '../lib/matcher.js';

const HOTKEY_LABELS = {
  toggleWindow: 'Show or hide window',
  toggleListening: 'Listening on or off',
  tickCurrent: 'Tick current point',
  untickLast: 'Untick last point',
  next: 'Next point',
  previous: 'Previous point',
};

const pretty = (a) => (a || '').replace('CommandOrControl', api.platform === 'darwin' ? 'Cmd' : 'Ctrl').split('+').join(' + ');

function toAccelerator(e) {
  const keyMap = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space', Escape: 'Esc' };
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  const key = keyMap[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  const mods = [];
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (!mods.length) return null; // global hotkeys need a modifier
  return [...mods, key].join('+');
}

function Row({ label, hint, children }) {
  return (
    <div className="py-2">
      <div className="mb-1 text-xs font-medium text-slate-300">{label}</div>
      {children}
      {hint && <div className="mt-1 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}

const field = 'w-full rounded-md border border-line bg-ink px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-accent';

export default function Settings({ settings, onSave, onBack, onSimulate, canSimulate }) {
  const [mics, setMics] = useState([]);
  const [key, setKey] = useState('');
  const [recording, setRecording] = useState(null);
  const [sim, setSim] = useState('');
  const [saved, setSaved] = useState('');

  const [meaning, setMeaning] = useState({ state: 'idle' });

  useEffect(() => {
    listMics().then(setMics).catch(() => setMics([]));
    api.meaningStatus().then(setMeaning);
    return api.onMeaningStatus(setMeaning);
  }, []);

  useEffect(() => {
    if (!recording) return;
    const fn = (e) => {
      e.preventDefault();
      if (e.key === 'Escape') return setRecording(null);
      const acc = toAccelerator(e);
      if (!acc) return;
      onSave({ hotkeys: { [recording]: acc } });
      setRecording(null);
    };
    window.addEventListener('keydown', fn, true);
    return () => window.removeEventListener('keydown', fn, true);
  }, [recording, onSave]);

  const note = (t) => { setSaved(t); setTimeout(() => setSaved(''), 1800); };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line p-3">
        <button onClick={onBack} className="text-sm text-slate-400 hover:text-white">‹ Back</button>
        <h1 className="flex-1 text-base font-semibold text-white">Settings</h1>
        <span className="text-xs text-emerald-400">{saved}</span>
      </div>
      <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-3">
        <Row label="Microphone" hint="Only this microphone is captured. System audio is never recorded. Use headphones so the other person's voice doesn't reach the mic.">
          <select value={settings.micDeviceId} onChange={(e) => onSave({ micDeviceId: e.target.value })} className={field}>
            <option value="default">System default</option>
            {mics.filter((m) => m.deviceId !== 'default' && m.deviceId !== 'communications').map((m) => (
              <option key={m.deviceId} value={m.deviceId}>{m.label || 'Microphone'}</option>
            ))}
          </select>
        </Row>

        <Row label="Speech-to-text" hint={{
          auto: 'Uses Deepgram, and switches to Whisper on this PC if the internet or Deepgram drops. Whisper downloads once (about 80 MB) and is a little slower.',
          deepgram: 'Cloud only. If the connection drops, a banner shows and hotkeys keep working.',
          whisper: 'Runs on this PC with no internet and no API key. Ticks take about 1 to 2 seconds longer.',
        }[settings.sttEngine || 'auto']}>
          <div className="flex gap-1">
            {[['auto', 'Auto'], ['deepgram', 'Deepgram (cloud)'], ['whisper', 'Whisper (offline)']].map(([k, label]) => (
              <button key={k} onClick={() => onSave({ sttEngine: k })}
                className={`flex-1 rounded px-2 py-1.5 text-xs ${(settings.sttEngine || 'auto') === k ? 'bg-accent text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{label}</button>
            ))}
          </div>
          {(settings.sttEngine || 'auto') !== 'deepgram' && (
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
              <span className="flex-1">Whisper model</span>
              <select value={settings.whisperModel || 'base'} onChange={(e) => onSave({ whisperModel: e.target.value })} className="rounded border border-line bg-ink px-2 py-1">
                <option value="base">Base (more accurate)</option>
                <option value="tiny">Tiny (faster, for older PCs)</option>
              </select>
            </label>
          )}
        </Row>

        <Row label="Deepgram API key" hint={<>
          {settings.apiKeySource === 'env' ? 'Using the key from your .env file. A key saved here would take its place.' : settings.hasApiKey ? 'A key is saved, encrypted with your Windows account.' : 'Needed for speech-to-text. You can also put DEEPGRAM_API_KEY in a .env file.'}{' '}
          <a href="https://console.deepgram.com/signup" target="_blank" rel="noreferrer" className="text-accent hover:underline">Get a key</a> (comes with free credit).
        </>}>
          <div className="flex gap-2">
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={settings.hasApiKey ? '•••••••••• (saved)' : 'Paste key'} className={field} />
            <button onClick={async () => { await onSave({ apiKey: key }); setKey(''); note(key ? 'Key saved' : 'Key removed'); }}
              className="shrink-0 rounded bg-white/10 px-3 text-xs text-slate-100 hover:bg-white/15">{key ? 'Save' : settings.hasApiKey ? 'Remove' : 'Save'}</button>
          </div>
        </Row>

        <Row label="Matching sensitivity" hint="How many of a point's keywords you must say before it ticks. Medium is a good default; use High if points with few keywords aren't ticking.">
          <div className="flex gap-1">
            {Object.entries(SENSITIVITY).map(([k, v]) => (
              <button key={k} onClick={() => onSave({ sensitivity: k })}
                className={`flex-1 rounded px-2 py-1.5 text-xs ${settings.sensitivity === k ? 'bg-accent text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{v.label}</button>
            ))}
          </div>
        </Row>

        <Row label="Match by meaning" hint="Also ticks a point when a finished sentence means the same thing in other words. It never jumps ahead: only the current point, or a skipped one you come back to. Runs on this PC with a small model (about 23 MB, downloaded once).">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={!!settings.meaningMatching}
              onChange={async (e) => { await onSave({ meaningMatching: e.target.checked }); if (e.target.checked) api.warmMeaning().then(setMeaning); }} />
            <span className="flex-1">On</span>
            <span className={meaning.state === 'ready' ? 'text-emerald-400' : meaning.state === 'error' ? 'text-amber' : 'text-slate-500'}>
              {{ ready: 'Model ready', loading: 'Downloading model…', error: 'Model unavailable (needs internet once)', idle: 'Model not loaded', unavailable: 'Desktop app only' }[meaning.state] || ''}
            </span>
          </label>
        </Row>

        <Row label="Hotkeys" hint="Work while another app has focus. Click a hotkey, then press the new keys (Esc to cancel).">
          <div className="space-y-1">
            {Object.entries(HOTKEY_LABELS).map(([action, label]) => (
              <div key={action} className="flex items-center gap-2 text-xs">
                <span className="flex-1 text-slate-400">{label}</span>
                {settings.hotkeyStatus && settings.hotkeyStatus[action] === false && (
                  <span className="text-amber" title="Another app already uses this hotkey">in use</span>
                )}
                <button onClick={() => setRecording(action)}
                  className={`min-w-36 rounded border px-2 py-1 text-right font-mono ${recording === action ? 'border-accent text-accent' : 'border-line text-slate-200 hover:border-slate-500'}`}>
                  {recording === action ? 'Press keys…' : pretty(settings.hotkeys[action])}
                </button>
              </div>
            ))}
          </div>
        </Row>

        <Row label="Window">
          <div className="space-y-2 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <span className="flex-1">Always-on-top level</span>
              <select value={settings.alwaysOnTopLevel} onChange={(e) => onSave({ alwaysOnTopLevel: e.target.value })} className="rounded border border-line bg-ink px-2 py-1">
                <option value="screen-saver">Highest (above full-screen apps)</option>
                <option value="pop-up-menu">High</option>
                <option value="floating">Normal</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="flex-1">Opacity {Math.round(settings.opacity * 100)}%</span>
              <input type="range" min="40" max="100" value={Math.round(settings.opacity * 100)} onChange={(e) => onSave({ opacity: Number(e.target.value) / 100 })} className="accent-accent" />
            </label>
            <label className="flex items-center gap-2">
              <span className="flex-1">Font size {settings.fontSize}px</span>
              <input type="range" min="12" max="24" value={settings.fontSize} onChange={(e) => onSave({ fontSize: Number(e.target.value) })} className="accent-accent" />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.contentProtection} onChange={(e) => onSave({ contentProtection: e.target.checked })} />
              <span>Hide from screen share and screenshots</span>
            </label>
            {api.platform !== 'darwin' && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={settings.showTrayIcon !== false} onChange={(e) => onSave({ showTrayIcon: e.target.checked })} />
                <span>Show tray icon <span className="text-slate-500">(the window has no taskbar button; without the icon, use {pretty(settings.hotkeys.toggleWindow)} to bring it back)</span></span>
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.startWithWindows} onChange={(e) => onSave({ startWithWindows: e.target.checked })} />
              <span>{api.platform === 'darwin' ? 'Open at login' : 'Start with Windows'}</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.debugLog} onChange={(e) => onSave({ debugLog: e.target.checked })} />
              <span>Write a debug log of ticks and timings (no transcripts)</span>
            </label>
            {settings.logPath && <div className="truncate text-[11px] text-slate-500" title={settings.logPath}>{settings.logPath}</div>}
          </div>
        </Row>

        <Row label="Test matching" hint={canSimulate ? 'Type what you would say and press Enter. It is matched exactly like live speech.' : 'Start a call to try this.'}>
          <input value={sim} disabled={!canSimulate} onChange={(e) => setSim(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && sim.trim()) { onSimulate(sim); note('Sent'); setSim(''); } }}
            placeholder="e.g. what budget have you set for this project" className={field + ' disabled:opacity-40'} />
        </Row>

        {!api.isBrowser && (
          <div className="py-3">
            <button onClick={api.quit} className="rounded bg-red-500/15 px-3 py-1.5 text-xs text-red-200 hover:bg-red-500/25">Quit Smart Teleprompter</button>
          </div>
        )}
      </div>
    </div>
  );
}
