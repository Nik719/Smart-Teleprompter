import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib/api.js';
import { startMic } from './lib/mic.js';
import { findMatch } from './lib/matcher.js';
import { SpeechTracker } from './lib/tracker.js';
import {
  uid, makePoint, startLive, syncLive, tick, untickLast, move, candidates, strictTargets, currentIndex,
} from './lib/session.js';
import LiveView from './components/LiveView.jsx';
import Editor from './components/Editor.jsx';
import Library from './components/Library.jsx';
import Settings from './components/Settings.jsx';
import Summary from './components/Summary.jsx';
import TitleBar from './components/TitleBar.jsx';

const SAMPLE = {
  title: 'Client discovery call',
  points: [
    'What is your budget for this project?',
    'Who are the decision makers on your team?',
    'What timeline are you working towards?',
    'Which tools do you currently use for invoicing?',
    'How do you measure success after launch?',
    'Any concerns about pricing or contracts?',
  ],
};

export default function App() {
  const [settings, setSettings] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [view, setView] = useState('library');
  const [live, setLive] = useState(null);
  const [listen, setListen] = useState({ state: 'off' });
  const [heard, setHeard] = useState('');
  const [flash, setFlash] = useState(null);

  const session = sessions && sessions.find((s) => s.id === activeId);
  const points = session ? session.points : [];

  // Refs so hotkey and transcript handlers always see the latest state.
  const ref = useRef({});
  ref.current = { settings, session, points, live, listen };
  const speech = useRef(new SpeechTracker());
  const micStop = useRef(null);

  // ---------- load ----------
  useEffect(() => {
    (async () => {
      const [s, list] = await Promise.all([api.getSettings(), api.getSessions()]);
      setSettings(s);
      if (!list.length) {
        list.push({ id: uid(), title: SAMPLE.title, points: SAMPLE.points.map((t) => makePoint(t)), updatedAt: Date.now() });
      }
      setSessions(list);
    })();
  }, []);

  // Save sessions locally (debounced).
  useEffect(() => {
    if (!sessions) return;
    const t = setTimeout(() => api.saveSessions(sessions), 300);
    return () => clearTimeout(t);
  }, [sessions]);

  // Keep live state in step with edits made during the call.
  useEffect(() => {
    if (live && session) setLive((l) => syncLive(l, session.points));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session && session.points]);

  const updateSession = useCallback((id, patch) => {
    setSessions((list) => list.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)));
  }, []);

  const saveSettings = useCallback(async (patch) => {
    const next = await api.saveSettings(patch);
    setSettings(next);
    return next;
  }, []);

  // ---------- listening ----------
  const stopListening = useCallback(async () => {
    api.stopListening();
    if (micStop.current) {
      const stop = micStop.current;
      micStop.current = null;
      await stop().catch(() => {});
    }
    speech.current.reset();
    setListen({ state: 'off' });
  }, []);

  const startListening = useCallback(async () => {
    const { settings: s, points: pts } = ref.current;
    if (!s) return;
    if (!s.hasApiKey && !api.isBrowser && s.sttEngine === 'deepgram') {
      setListen({ state: 'error', message: 'Add your Deepgram API key in Settings to listen.' });
      return;
    }
    try {
      const keyterms = [...new Set(pts.flatMap((p) => p.keywords || []))].slice(0, 50);
      api.startListening(keyterms);
      setListen({ state: 'connecting' });
      micStop.current = await startMic(s.micDeviceId, (chunk) => api.sendAudio(chunk));
      if (api.isBrowser) setListen({ state: 'listening', message: 'Preview mode: speech is simulated from Settings.' });
    } catch (err) {
      api.stopListening();
      setListen({ state: 'error', message: 'Microphone unavailable: ' + (err.message || err.name) });
    }
  }, []);

  const toggleListening = useCallback(() => {
    const st = ref.current.listen.state;
    if (st === 'off' || st === 'error') startListening();
    else stopListening();
  }, [startListening, stopListening]);

  useEffect(() => api.onListenStatus((s) => setListen((prev) => (prev.state === 'off' && s.state === 'off' ? prev : s))), []);

  // ---------- ticking ----------
  const doTick = useCallback((idx, by, matched, heard) => {
    const { points: pts, live: l } = ref.current;
    if (!l || !pts[idx]) return;
    const next = tick(pts, l, idx, by);
    ref.current.live = next; // next transcript event may arrive before the re-render
    setLive(next);
    setFlash({ id: pts[idx].id, at: Date.now() });
    // delay_ms: from the end of the spoken words (Deepgram audio clock) to the tick.
    const now = Date.now();
    const parts = [`tick #${idx + 1}`, `by=${by}`];
    if (matched) parts.push('keywords=' + matched.join('|'));
    if (heard && heard.spokenEnd) parts.push('delay_ms=' + Math.max(0, now - heard.spokenEnd));
    if (heard) parts.push('match_ms=' + (now - heard.at), heard.isFinal ? 'final' : 'interim');
    if (next.lastSkipped && next.lastSkipped.length) parts.push('skipped=' + next.lastSkipped.length);
    api.log(parts.join(' '));
  }, []);

  const handleSpeech = useCallback((t) => {
    const { settings: s, points: pts, live: l, listen: ls } = ref.current;
    if (!l || (ls.state === 'off' && !t.simulated)) return;
    const sp = speech.current;
    const recent = sp.push(t);
    setHeard(recent.split(/\s+/).slice(-14).join(' '));
    const m = findMatch(pts, candidates(pts, l), recent, s.sensitivity, strictTargets(pts, l));
    if (m) {
      doTick(m.index, 'voice', m.matched, t.simulated ? null : t);
      sp.consume(t);
      return;
    }
    // No keyword match: for a finished sentence, try matching by meaning (local model).
    if (t.isFinal && s.meaningMatching) {
      const embed = async (texts) => {
        const v = await api.embed(texts);
        if (!v) throw new Error('model not ready');
        return v;
      };
      sp.handleMeaning(t, pts, l, s.sensitivity, embed)
        .then((res) => {
          // Skip if the call moved on while the model was thinking.
          if (res.ticked === null || ref.current.live !== l) return;
          doTick(res.ticked, 'meaning', [`similarity ${res.score}`], t.simulated ? null : t);
        })
        .catch(() => {});
    }
  }, [doTick]);

  useEffect(() => api.onTranscript(handleSpeech), [handleSpeech]);

  // ---------- hotkeys ----------
  const onHotkey = useCallback((action) => {
    const { points: pts, live: l } = ref.current;
    if (action === 'toggleListening') return toggleListening();
    if (!l) return;
    if (action === 'tickCurrent') {
      const i = currentIndex(pts, l);
      if (i >= 0) doTick(i, 'manual');
    } else if (action === 'untickLast') {
      setLive(untickLast(l));
      api.log('untick last');
    } else if (action === 'next') setLive(move(pts, l, 1));
    else if (action === 'previous') setLive(move(pts, l, -1));
  }, [doTick, toggleListening]);

  useEffect(() => api.onHotkey(onHotkey), [onHotkey]);

  // In-window keyboard shortcuts work too (useful in the browser preview).
  useEffect(() => {
    const fn = (e) => {
      if (!api.isBrowser || !e.ctrlKey || !e.shiftKey) return;
      const map = { L: 'toggleListening', Enter: 'tickCurrent', Z: 'untickLast', ArrowDown: 'next', ArrowUp: 'previous' };
      const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (map[key]) {
        e.preventDefault();
        onHotkey(map[key]);
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onHotkey]);

  // ---------- navigation ----------
  const startCall = (id) => {
    const s = sessions.find((x) => x.id === id);
    setActiveId(id);
    setLive(startLive(s.points));
    setView('live');
    api.log(`call start points=${s.points.length}`);
  };

  const endCall = async () => {
    await stopListening();
    api.log('call end');
    setView('summary');
  };

  const createSession = () => {
    const s = { id: uid(), title: 'New session', points: [], updatedAt: Date.now() };
    setSessions((list) => [s, ...list]);
    setActiveId(s.id);
    setLive(null);
    setView('edit');
  };

  const fontStyle = useMemo(() => ({ '--fs': `${settings ? settings.fontSize : 16}px` }), [settings]);

  if (!settings || !sessions) return <div className="p-4 text-sm text-slate-400">Loading…</div>;

  const inCall = !!live && !!session;

  return (
    <div className="flex h-full flex-col" style={fontStyle}>
      <TitleBar
        view={view}
        title={view === 'live' && session ? session.title : 'Smart Teleprompter'}
        listen={listen}
        progress={inCall ? { done: Object.values(live.status).filter((x) => x === 'covered').length, total: points.length } : null}
        showProgress={view === 'live'}
        onToggleListen={toggleListening}
        onHide={api.hideWindow}
        onBack={inCall && view !== 'live' && view !== 'summary' ? () => setView('live') : null}
      />
      {(listen.state === 'offline' || listen.state === 'error' || listen.state === 'local') && (
        <div className="no-drag border-b border-amber/40 bg-amber/15 px-3 py-1.5 text-xs text-amber">
          {listen.message || 'Not connected.'} {listen.state === 'local' ? 'Will switch back when the connection returns.' : 'Hotkeys still work.'}
        </div>
      )}
      <div className="min-h-0 flex-1">
        {view === 'library' && (
          <Library
            sessions={sessions}
            activeId={inCall ? activeId : null}
            onOpen={(id) => { setActiveId(id); setView('edit'); }}
            onStart={startCall}
            onResume={() => setView('live')}
            onNew={createSession}
            onDuplicate={(id) => {
              const s = sessions.find((x) => x.id === id);
              setSessions((list) => [{ ...s, id: uid(), title: s.title + ' (copy)', points: s.points.map((p) => ({ ...p, id: uid() })), updatedAt: Date.now() }, ...list]);
            }}
            onDelete={(id) => setSessions((list) => list.filter((s) => s.id !== id))}
            onSettings={() => setView('settings')}
          />
        )}
        {view === 'edit' && session && (
          <Editor
            session={session}
            inCall={inCall}
            onChange={(patch) => updateSession(session.id, patch)}
            onStart={() => startCall(session.id)}
            onBack={() => setView(inCall ? 'live' : 'library')}
          />
        )}
        {view === 'live' && inCall && (
          <LiveView
            points={points}
            live={live}
            heard={listen.state === 'listening' || listen.state === 'local' ? heard : ''}
            flash={flash}
            settings={settings}
            onTick={(i) => doTick(i, 'manual')}
            onUntick={() => onHotkey('untickLast')}
            onSetCurrent={(id) => setLive({ ...live, currentId: id })}
            onEdit={() => setView('edit')}
            onEnd={endCall}
            onSettings={() => setView('settings')}
            onSaveSettings={saveSettings}
          />
        )}
        {view === 'settings' && (
          <Settings
            settings={settings}
            onSave={saveSettings}
            onBack={() => setView(inCall ? 'live' : 'library')}
            onSimulate={(text) => handleSpeech({ text, isFinal: true, at: Date.now(), simulated: true })}
            canSimulate={inCall}
          />
        )}
        {view === 'summary' && session && live && (
          <Summary
            session={session}
            live={live}
            onDone={() => { setLive(null); setView('library'); }}
            onResume={() => setView('live')}
          />
        )}
      </div>
    </div>
  );
}
