import React, { useState } from 'react';
import { api } from '../lib/api.js';
import { pointsFromText, makePoint } from '../lib/session.js';
import { suggestKeywords } from '../lib/matcher.js';

function KeywordInput({ keywords, onChange }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const words = draft.split(',').map((w) => w.trim()).filter(Boolean);
    if (words.length) onChange([...keywords, ...words.filter((w) => !keywords.includes(w))]);
    setDraft('');
  };
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {keywords.map((k) => (
        <span key={k} className="flex items-center gap-1 rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-sky-200">
          {k}
          <button onClick={() => onChange(keywords.filter((x) => x !== k))} className="text-sky-300/60 hover:text-white" title="Remove keyword">×</button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
          if (e.key === 'Backspace' && !draft && keywords.length) onChange(keywords.slice(0, -1));
        }}
        onBlur={add}
        placeholder={keywords.length ? '+ keyword' : 'add keywords'}
        className="w-20 bg-transparent text-[11px] text-slate-300 outline-none placeholder:text-slate-600"
      />
    </div>
  );
}

export default function Editor({ session, inCall, onChange, onStart, onBack }) {
  const [paste, setPaste] = useState('');
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [msg, setMsg] = useState('');
  const points = session.points;

  const setPoints = (pts) => onChange({ points: pts });
  const update = (id, patch) => setPoints(points.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const addPasted = () => {
    const added = pointsFromText(paste);
    if (!added.length) return;
    setPoints([...points, ...added]);
    setPaste('');
    setMsg(`Added ${added.length} point${added.length === 1 ? '' : 's'}.`);
  };

  const importFile = async () => {
    const res = await api.importFile();
    if (!res) return;
    const added = res.points.map((t) => makePoint(t));
    onChange({ points: [...points, ...added], title: session.title === 'New session' ? res.title : session.title });
    setMsg(`Imported ${added.length} points from ${res.title}.`);
  };

  const drop = (targetIdx) => {
    if (drag === null || drag === targetIdx) return;
    const next = [...points];
    const [item] = next.splice(drag, 1);
    next.splice(targetIdx, 0, item);
    setPoints(next);
    setDrag(null);
    setOver(null);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-line p-3">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="text-sm text-slate-400 hover:text-white">‹ {inCall ? 'Call' : 'Sessions'}</button>
          <input
            value={session.title}
            onChange={(e) => onChange({ title: e.target.value })}
            className="min-w-0 flex-1 rounded bg-transparent px-1 text-base font-semibold text-white outline-none focus:bg-white/5"
            placeholder="Session title"
          />
        </div>
        <textarea
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) addPasted(); }}
          rows={3}
          placeholder={'Type or paste points, one per line.\nCtrl+Enter to add.'}
          className="w-full resize-none rounded-md border border-line bg-ink p-2 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-accent"
        />
        <div className="flex items-center gap-2 text-xs">
          <button onClick={addPasted} disabled={!paste.trim()} className="rounded bg-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/15 disabled:opacity-40">Add points</button>
          {!api.isBrowser && <button onClick={importFile} className="rounded bg-white/5 px-2.5 py-1 text-slate-300 hover:bg-white/10">Import .txt / .docx</button>}
          <span className="truncate text-slate-500">{msg}</span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!points.length && <p className="p-4 text-center text-sm text-slate-500">No points yet. Paste your agenda or questions above.</p>}
        {points.map((p, i) => (
          <div
            key={p.id}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => { e.preventDefault(); setOver(i); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}
            onDrop={() => drop(i)}
            className={`group mb-1 flex gap-2 rounded-md border px-2 py-1.5 ${over === i && drag !== i ? 'border-accent' : 'border-transparent hover:border-line'} ${drag === i ? 'opacity-40' : ''}`}
          >
            <span className="cursor-grab pt-0.5 text-slate-600" title="Drag to reorder">⋮⋮</span>
            <span className="w-4 pt-0.5 text-right text-xs tabular-nums text-slate-500">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <input
                value={p.text}
                onChange={(e) => update(p.id, { text: e.target.value })}
                onBlur={(e) => { if (!p.keywords.length) update(p.id, { keywords: suggestKeywords(e.target.value) }); }}
                className="w-full bg-transparent text-sm text-slate-100 outline-none"
              />
              <KeywordInput keywords={p.keywords} onChange={(k) => update(p.id, { keywords: k })} />
            </div>
            <div className="flex flex-col items-end gap-1 opacity-0 group-hover:opacity-100">
              <button onClick={() => setPoints(points.filter((x) => x.id !== p.id))} className="text-xs text-slate-500 hover:text-red-300" title="Delete point">✕</button>
              <button onClick={() => update(p.id, { keywords: suggestKeywords(p.text) })} className="text-[10px] text-slate-500 hover:text-sky-300" title="Suggest keywords again">↻ kw</button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-line p-2.5 text-xs text-slate-500">
        <span>{points.length} points · keywords tick each point when you say them</span>
        <div className="flex-1" />
        {inCall ? (
          <button onClick={onBack} className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-white hover:brightness-110">Back to call</button>
        ) : (
          <button onClick={onStart} disabled={!points.length} className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40">Start call</button>
        )}
      </div>
    </div>
  );
}
