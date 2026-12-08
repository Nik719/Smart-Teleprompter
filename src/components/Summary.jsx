import React, { useState } from 'react';
import { api } from '../lib/api.js';
import { summary, summaryText } from '../lib/session.js';

export default function Summary({ session, live, onDone, onResume }) {
  const [copied, setCopied] = useState(false);
  const s = summary(session.points, live);
  const section = (title, list, cls) => (
    <div className="mb-3">
      <div className={`mb-1 text-xs font-semibold uppercase tracking-wide ${cls}`}>{title} ({list.length})</div>
      {list.length ? list.map((p) => <div key={p.id} className="py-0.5 text-sm text-slate-200">• {p.text}</div>) : <div className="text-sm text-slate-600">None</div>}
    </div>
  );
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <h2 className="mb-1 text-base font-semibold text-white">{session.title}</h2>
        <p className="mb-3 text-xs text-slate-500">{s.covered.length} of {session.points.length} points covered</p>
        {section('Skipped', s.skipped, 'text-amber')}
        {section('Not reached', s.untouched, 'text-slate-400')}
        {section('Covered', s.covered, 'text-emerald-400')}
      </div>
      <div className="flex gap-2 border-t border-line p-2.5">
        <button onClick={onResume} className="rounded px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/5">‹ Back to call</button>
        <div className="flex-1" />
        <button
          onClick={async () => { await api.copyText(summaryText(session.title, session.points, live)); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="rounded bg-white/10 px-3 py-1.5 text-xs text-slate-100 hover:bg-white/15">{copied ? 'Copied' : 'Copy as text'}</button>
        <button onClick={onDone} className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-white">Done</button>
      </div>
    </div>
  );
}
