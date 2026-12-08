import React from 'react';

const DOT = {
  listening: { c: 'bg-emerald-400 dot-live', label: 'Listening' },
  local: { c: 'bg-emerald-400 dot-live', label: 'Listening offline' },
  connecting: { c: 'bg-sky-400 dot-live', label: 'Connecting' },
  offline: { c: 'bg-amber', label: 'Offline' },
  error: { c: 'bg-red-500', label: 'Not listening' },
  off: { c: 'bg-slate-600 ring-2 ring-slate-500/60', label: 'Muted' },
};

export default function TitleBar({ title, listen, progress, showProgress, onToggleListen, onHide, onBack }) {
  const d = DOT[listen.state] || DOT.off;
  return (
    <div className="drag flex h-9 shrink-0 items-center gap-2 border-b border-line bg-panel px-2 text-sm">
      {onBack && (
        <button onClick={onBack} className="rounded px-1.5 text-slate-400 hover:bg-white/5 hover:text-white" title="Back to call">‹</button>
      )}
      <button
        onClick={onToggleListen}
        title={`${d.label}. Click or Ctrl+Shift+L to toggle listening`}
        className="flex items-center gap-1.5 rounded px-1.5 py-0.5 hover:bg-white/5"
      >
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${d.c}`} />
        <span className={`text-[11px] uppercase tracking-wide ${listen.state === 'listening' || listen.state === 'local' ? 'text-emerald-300' : 'text-slate-500'}`}>{d.label}</span>
      </button>
      <div className="min-w-0 flex-1 truncate text-center font-medium text-slate-200">{title}</div>
      {showProgress && progress && (
        <span className="rounded bg-white/5 px-1.5 py-0.5 text-xs tabular-nums text-slate-300">
          {progress.done} of {progress.total}
        </span>
      )}
      <button onClick={onHide} title="Hide (Ctrl+Shift+H)" className="rounded px-2 text-slate-400 hover:bg-white/5 hover:text-white">—</button>
    </div>
  );
}
