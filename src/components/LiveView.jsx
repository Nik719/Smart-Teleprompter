import React, { useRef, useState } from 'react';
import { useFlip } from './useFlip.js';

const UPCOMING_SHOWN = 4;

export default function LiveView({ points, live, heard, flash, settings, onTick, onUntick, onSetCurrent, onEdit, onEnd, onSettings, onSaveSettings }) {
  const [showDone, setShowDone] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const box = useRef(null);

  const idx = (p) => points.indexOf(p);
  const skipped = points.filter((p) => live.status[p.id] === 'skipped');
  const current = points.find((p) => p.id === live.currentId && live.status[p.id] !== 'covered');
  const curIdx = current ? idx(current) : -1;
  const upcoming = points.filter((p, i) => live.status[p.id] === 'open' && p !== current && i > curIdx);
  const earlierOpen = points.filter((p, i) => live.status[p.id] === 'open' && p !== current && i < curIdx);
  const covered = points.filter((p) => live.status[p.id] === 'covered');
  const shownUpcoming = showAll ? upcoming : upcoming.slice(0, UPCOMING_SHOWN);

  useFlip(box, [live.currentId, live.status, showDone, showAll]);

  const flashing = (p) => flash && flash.id === p.id && Date.now() - flash.at < 1200;
  const num = (p) => <span className="mr-2 text-xs tabular-nums text-slate-500">{idx(p) + 1}</span>;

  return (
    <div className="group relative flex h-full flex-col">
      <div ref={box} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {skipped.length > 0 && (
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber">Skipped ({skipped.length})</div>
        )}
        {skipped.map((p) => (
          <div key={p.id} data-flip={p.id} onDoubleClick={() => onTick(idx(p))} title="Double-click to tick"
            className="pt rounded-md border border-amber/50 bg-amber/15 px-2.5 py-1.5 text-amber-100">
            {num(p)}{p.text}
          </div>
        ))}

        {current ? (
          <div key={current.id} data-flip={current.id}
            className="pt-current rounded-lg border-2 border-accent bg-accent/10 px-3 py-2.5 font-semibold text-white shadow-[0_0_0_4px_rgba(79,140,255,.08)]">
            <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent">Now</div>
            {num(current)}{current.text}
          </div>
        ) : (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-center text-emerald-200">
            {skipped.length ? 'All other points covered. Go back to the skipped ones above.' : 'All points covered.'}
          </div>
        )}

        {shownUpcoming.map((p) => (
          <div key={p.id} data-flip={p.id} onClick={() => onSetCurrent(p.id)}
            className="pt cursor-default rounded-md px-2.5 py-1.5 text-slate-200 hover:bg-white/5">
            {num(p)}{p.text}
          </div>
        ))}
        {upcoming.length > UPCOMING_SHOWN && (
          <button onClick={() => setShowAll((v) => !v)} className="px-2.5 text-xs text-slate-500 hover:text-slate-300">
            {showAll ? 'Show fewer' : `+${upcoming.length - UPCOMING_SHOWN} more`}
          </button>
        )}
        {earlierOpen.map((p) => (
          <div key={p.id} data-flip={p.id} onClick={() => onSetCurrent(p.id)}
            className="pt rounded-md px-2.5 py-1.5 text-slate-400 hover:bg-white/5">
            {num(p)}{p.text}
          </div>
        ))}

        {covered.length > 0 && (
          <button onClick={() => setShowDone((v) => !v)}
            className="mt-2 flex w-full items-center gap-2 border-t border-line pt-2 text-xs text-slate-500 hover:text-slate-300">
            <span>{showDone ? '▾' : '▸'}</span> Done ({covered.length})
          </button>
        )}
        {showDone && covered.map((p) => (
          <div key={p.id} data-flip={p.id}
            className={`pt rounded-md px-2.5 py-1 text-slate-500 line-through ${flashing(p) ? 'bg-emerald-500/15' : ''}`}>
            {num(p)}{p.text}
            <span className="ml-2 text-[10px] no-underline">{live.coveredBy[p.id] === 'voice' ? '🎙' : live.coveredBy[p.id] === 'meaning' ? '≈' : '✓'}</span>
          </div>
        ))}
        {!showDone && covered.filter(flashing).map((p) => (
          <div key={p.id} className="pt rounded-md bg-emerald-500/15 px-2.5 py-1 text-emerald-200 line-through">✓ {p.text}</div>
        ))}
      </div>

      {heard && (
        <div className="truncate border-t border-line px-3 py-1 text-[11px] italic text-slate-500" title="What the app heard recently. Not saved.">
          “…{heard}”
        </div>
      )}

      {/* Footer only while hovering */}
      <div className="hover-footer no-drag absolute inset-x-0 bottom-0 border-t border-line bg-panel/95 px-2.5 py-2 text-xs">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1 text-slate-400" title="Window opacity">
            ◐
            <input type="range" min="40" max="100" value={Math.round(settings.opacity * 100)}
              onChange={(e) => onSaveSettings({ opacity: Number(e.target.value) / 100 })} className="w-16 accent-accent" />
          </label>
          <label className="flex items-center gap-1 text-slate-400" title="Font size">
            A
            <input type="range" min="12" max="24" value={settings.fontSize}
              onChange={(e) => onSaveSettings({ fontSize: Number(e.target.value) })} className="w-16 accent-accent" />
          </label>
          <div className="flex-1" />
          <button onClick={onUntick} className="text-slate-400 hover:text-white" title="Untick last (Ctrl+Shift+Z)">↶</button>
          <button onClick={onEdit} className="text-slate-400 hover:text-white">Edit</button>
          <button onClick={onSettings} className="text-slate-400 hover:text-white">Settings</button>
          <button onClick={onEnd} className="rounded bg-red-500/20 px-2 py-0.5 text-red-200 hover:bg-red-500/30">End call</button>
        </div>
      </div>
    </div>
  );
}
