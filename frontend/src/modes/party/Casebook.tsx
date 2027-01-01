import { useEffect, useState } from 'react';
import { Check, CircleHelp, ClipboardList, FileSearch, Fingerprint, LockKeyhole, MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PartyModeProps } from './types';

type Evidence = { id: string; label: string; opened: boolean; text?: string };
type Deduction = { suspect: string; place: string };
type Result = Deduction & { player: string; points: number; correct: boolean; evidence_used: number };
type NoteMark = 'unknown' | 'no' | 'yes';
const nextMark: Record<NoteMark, NoteMark> = { unknown: 'no', no: 'yes', yes: 'unknown' };
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function Notebook({ suspects, columns, label, marks, onMark, kind, disabled }: { suspects: string[]; columns: string[]; label: string; marks: Record<string, NoteMark>; onMark: (key: string) => void; kind: string; disabled: boolean }) {
  return <div className="min-w-0">
    <h4 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</h4>
    <table className="w-full table-fixed border-separate border-spacing-1 text-left text-xs">
      <thead><tr><th className="w-1/4">Suspect</th>{columns.map(col => <th key={col} className="break-words p-1 text-center font-medium text-muted-foreground">{col}</th>)}</tr></thead>
      <tbody>{suspects.map(suspect => <tr key={suspect}><th scope="row" className="break-words pr-1 font-medium">{suspect}</th>{columns.map(col => {
        const key = `${kind}:${suspect}:${col}`;
        const mark = marks[key] ?? 'unknown';
        return <td key={col}><button type="button" disabled={disabled} aria-label={`${suspect}, ${col}: ${mark === 'unknown' ? 'unsure' : mark === 'yes' ? 'match' : 'ruled out'}. Cycle note.`} onClick={() => onMark(key)} className={`flex h-10 w-full items-center justify-center rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${mark === 'yes' ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : mark === 'no' ? 'border-rose-400 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-border bg-muted/40 text-muted-foreground'}`}>{mark === 'yes' ? <Check className="h-4 w-4" aria-hidden="true" /> : mark === 'no' ? <X className="h-4 w-4" aria-hidden="true" /> : <CircleHelp className="h-4 w-4" aria-hidden="true" />}</button></td>;
      })}</tr>)}</tbody>
    </table>
  </div>;
}

export function Casebook({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const [suspect, setSuspect] = useState('');
  const [place, setPlace] = useState('');
  const [mobileView,setMobileView] = useState<"evidence"|"deduction">("evidence");
  const [notes, setNotes] = useState<Record<string, NoteMark>>({});
  useEffect(() => { setSuspect(''); setPlace(''); setNotes({}); setMobileView('evidence'); }, [state.round]);
  const data = state.data;
  const suspects = strings(data.suspects);
  const places = strings(data.places);
  const objects = strings(data.objects);
  const publicClues = strings(data.public_clues);
  const evidence = (Array.isArray(data.evidence) ? data.evidence : []) as Evidence[];
  const results = (Array.isArray(data.results) ? data.results : []) as Result[];
  const tokens = Number(data.tokens ?? 0);
  const active = Object.prototype.hasOwnProperty.call(state.scores, username);
  const playing = state.phase === 'playing';
  const locked = state.locked.includes(username);
  const editable = active && playing && !locked;
  const own = data.own_deduction as Deduction | undefined;
  const chosenSuspect = locked ? own?.suspect ?? '' : suspect;
  const chosenPlace = locked ? own?.place ?? '' : place;
  const solution = data.solution as Deduction | undefined;
  const title = typeof data.case_title === 'string' ? data.case_title : 'Case file';
  const target = typeof data.target === 'string' ? data.target : 'Missing item';

  return <section aria-label="The Casebook game" data-case-view={mobileView} data-case-playing={playing} className="bw-party-stage mx-auto w-full max-w-5xl min-w-0 space-y-4 p-1 sm:p-2" data-party="casebook">
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><Fingerprint className="h-4 w-4 shrink-0 text-primary" /> File {String(state.round).padStart(2, '0')} / {state.total}</div><h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">{title}</h2><p className="mt-2 text-sm text-muted-foreground">Find who carried the <span className="font-semibold text-foreground">{target}</span> and at which place.</p></div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">{[{ label: 'Suspects', values: suspects }, { label: 'Places', values: places }, { label: 'Objects', values: objects }].map(({ label, values }) => <div className="min-w-0 rounded-xl border border-border bg-muted/30 px-3 py-2" key={label}><p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{values.join(' · ')}</p></div>)}</div>
    </div>
    {!playing && solution && <div role="status" className="rounded-2xl border border-primary/45 bg-primary/10 p-4 sm:p-5"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Solution revealed</p><h3 className="mt-2 font-display text-2xl font-bold break-words">{solution.suspect} · {solution.place}</h3><p className="mt-1 text-sm text-muted-foreground">The {target} was carried by {solution.suspect} at the {solution.place}.</p></div>}
    {playing&&<div className="bw-case-mobile-tabs" role="group" aria-label="Casebook workspace"><button type="button" aria-pressed={mobileView==="evidence"} onClick={()=>setMobileView("evidence")}><FileSearch size={16}/> Evidence <small>{tokens} tokens</small></button><button type="button" aria-pressed={mobileView==="deduction"} onClick={()=>setMobileView("deduction")}><Fingerprint size={16}/> Make deduction</button></div>}
    <div className="bw-case-workspace grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="bw-case-evidence min-w-0 space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <h3 className="flex items-center gap-2 font-display text-base font-bold"><ClipboardList className="h-4 w-4 text-primary" /> Initial briefing</h3><p className="mt-1 text-xs text-muted-foreground">Each suspect visited one distinct place and carried one distinct object.</p>
          <ul className="mt-3 space-y-2">{publicClues.map((clue, i) => <li key={i} className="flex items-start gap-3 rounded-xl border border-border bg-background/50 p-3 text-sm"><span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-primary">{String(i + 1).padStart(2, '0')}</span><span className="min-w-0 break-words">{clue}</span></li>)}</ul>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-display text-base font-bold"><FileSearch className="h-4 w-4 text-primary" /> Evidence desk</h3>{playing && active && <span aria-live="polite" className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{tokens} / {Number(data.max_tokens ?? 3)} tokens</span>}</div>
          <p className="mt-1 text-xs text-muted-foreground">{playing ? 'Each file costs one token to open. Any three will solve the complete puzzle. Unused tokens give a correct deduction bonus.' : 'Review every evidence file now that the case has been revealed.'}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{evidence.map((card, i) => <div key={card.id} className={`min-w-0 rounded-xl border p-3 ${card.text ? 'border-primary/35 bg-primary/5' : 'border-border bg-background/40'}`}>
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Evidence {String(i+1).padStart(2,'0')}</p><p className="mt-0.5 break-words text-sm font-semibold">{card.label}</p></div>{card.text ? <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : <LockKeyhole className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}</div>
            {card.text ? <p className="mt-2 break-words text-sm leading-relaxed" aria-live="polite">{card.text}</p> : <Button type="button" variant="outline" size="sm" className="mt-3 h-10 w-full" disabled={!editable || tokens <= 0 || card.opened} onClick={() => onAction({ kind:'inspect', choice: card.id })}>Open · 1 token</Button>}
          </div>)}</div>
        </div>
        <details className="bw-deduction-notes group rounded-2xl border border-border bg-card p-4 sm:p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-display text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span>Deduction notebook</span><span className="text-xs font-normal text-muted-foreground">Optional notes ▾</span></summary>
          <p className="mt-2 text-xs text-muted-foreground">Tap a square to cycle unsure → ruled out → match. Notes are private to this browser and do not affect your score.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"><Notebook suspects={suspects} columns={places} label="Suspects × places" kind="place" marks={notes} disabled={!playing} onMark={key => setNotes(prev => ({...prev, [key]:nextMark[prev[key] ?? 'unknown']}))}/><Notebook suspects={suspects} columns={objects} label="Suspects × objects" kind="object" marks={notes} disabled={!playing} onMark={key => setNotes(prev => ({...prev, [key]:nextMark[prev[key] ?? 'unknown']}))}/></div>
        </details>
      </div>
      <aside className="bw-case-deduction min-w-0 space-y-4">
        {playing ? <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your deduction</p><h3 className="mt-2 font-display text-xl font-bold">{locked ? 'Deduction locked' : 'Make your call'}</h3><p className="mt-1 text-sm text-muted-foreground">{state.locked.length} / {Object.keys(state.scores).length} players locked. Answers remain hidden until reveal.</p>
          <fieldset className="mt-4"><legend className="mb-2 flex items-center gap-2 text-sm font-semibold"><Fingerprint className="h-4 w-4 text-primary" /> Who carried the item?</legend><div className="grid gap-2 min-[360px]:grid-cols-3 lg:grid-cols-3">{suspects.map(person => <button key={person} type="button" aria-pressed={chosenSuspect === person} disabled={!editable} onClick={() => setSuspect(person)} className={`min-h-11 min-w-0 rounded-xl border px-3 py-2 text-left text-sm font-semibold break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${chosenSuspect === person ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-background/60 hover:bg-muted/50'}`}>{person}</button>)}</div></fieldset>
          <fieldset className="mt-4"><legend className="mb-2 flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" /> Where?</legend><div className="grid gap-2 min-[360px]:grid-cols-3 lg:grid-cols-3">{places.map(location => <button key={location} type="button" aria-pressed={chosenPlace === location} disabled={!editable} onClick={() => setPlace(location)} className={`min-h-11 min-w-0 rounded-xl border px-3 py-2 text-left text-sm font-semibold break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${chosenPlace === location ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-background/60 hover:bg-muted/50'}`}>{location}</button>)}</div></fieldset>
          <Button type="button" className="mt-5 h-12 w-full" disabled={!editable || !suspect || !place} onClick={() => onAction({ kind: 'deduce', choices: [suspect, place] })}>{locked ? <><Check /> Locked in</> : <><Search /> Lock deduction</>}</Button>
          <p className="mt-3 text-xs text-muted-foreground">{!active ? 'You are spectating this case.' : '100 points for the correct pair, plus 10 per unused evidence token.'}</p>
        </div> : <div className="rounded-2xl border border-border bg-card p-4 sm:p-5"><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Investigation results</p><h3 className="mt-2 font-display text-xl font-bold">{state.phase === 'done' ? 'Casebook complete' : 'Deduction reveal'}</h3><div className="mt-4 space-y-2">{results.map(result => <div key={result.player} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/60 p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold" title={result.player}>{result.player}</p><p className="mt-1 text-xs text-muted-foreground break-words">{result.suspect ? `${result.suspect} · ${result.place}` : 'No deduction'}</p><p className="mt-1 text-xs text-muted-foreground">{result.correct ? 'Correct' : 'No points'} · {result.evidence_used} evidence used</p></div><span className="shrink-0 text-right"><span className="block font-display text-lg font-bold tabular-nums text-primary">+{result.points}</span>{state.phase === 'done' && <span className="text-xs text-muted-foreground">{state.scores[result.player]} total</span>}</span></div>)}</div></div>}
      </aside>
    </div>
  </section>;
}
