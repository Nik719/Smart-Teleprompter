import React from 'react';
import { api } from '../lib/api.js';

export default function Library({ sessions, activeId, onOpen, onStart, onResume, onNew, onDuplicate, onDelete, onSettings }) {
  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line p-3">
        <h1 className="flex-1 text-base font-semibold text-white">Sessions</h1>
        <button onClick={onSettings} className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-white">Settings</button>
        <button onClick={onNew} className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:brightness-110">+ New</button>
      </div>
      {activeId && (
        <button onClick={onResume} className="mx-3 mt-3 rounded-md border border-accent/50 bg-accent/10 px-3 py-2 text-left text-sm text-sky-100 hover:bg-accent/20">
          A call is in progress. Return to it ›
        </button>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {sorted.map((s) => (
          <div key={s.id} className="group mb-1 flex items-center gap-2 rounded-md px-2.5 py-2 hover:bg-white/5">
            <button onClick={() => onOpen(s.id)} className="min-w-0 flex-1 text-left">
              <div className="truncate text-sm font-medium text-slate-100">{s.title || 'Untitled'}</div>
              <div className="text-xs text-slate-500">{s.points.length} points · edited {new Date(s.updatedAt).toLocaleDateString()}</div>
            </button>
            <div className="flex gap-1 text-xs opacity-0 group-hover:opacity-100">
              <button onClick={() => onDuplicate(s.id)} className="rounded px-1.5 py-0.5 text-slate-400 hover:text-white" title="Duplicate">⧉</button>
              <button onClick={() => { if (confirm(`Delete “${s.title}”?`)) onDelete(s.id); }} className="rounded px-1.5 py-0.5 text-slate-400 hover:text-red-300" title="Delete">✕</button>
            </div>
            <button onClick={() => onStart(s.id)} disabled={!s.points.length}
              className="rounded bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-accent disabled:opacity-30">Start</button>
          </div>
        ))}
      </div>
      <div className="border-t border-line px-3 py-2 text-[11px] text-slate-500">
        Saved on this computer only.{' '}
        {api.isBrowser ? 'Preview mode: speech, hotkeys and capture hiding need the desktop app.' : 'This window is hidden from screen share.'}
      </div>
    </div>
  );
}
