import { useState } from 'react';
import type { PartyModeProps } from './types';

interface Route {
  id: string;
  countries: string[];
}
interface Brief {
  role: string;
  clues: string[];
}
interface Outcome {
  selected: string;
  votes: Record<string, string>;
  success: boolean;
  earned: number;
  problems: string[];
  checkpoint: string;
  closed: string[];
  budget: number;
  costs: Record<string, number>;
  optimal: string[];
}
interface DispatchData {
  start: string;
  destination: string;
  routes: Route[];
  sharedBriefs: Record<string, Brief>;
  missionsSucceeded: number;
  missionsRequired: number;
  captain: string;
  brief?: Brief;
  yourChoice?: string;
  briefShared?: boolean;
  result?: Outcome;
  won?: boolean;
}

export function AtlasDispatch({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const data = state.data as unknown as DispatchData;
  const [selection, setSelection] = useState<{ round: number; route: string }>({ round: 0, route: '' });
  const selected = selection.round === state.round ? selection.route : '';
  const locked = state.locked.includes(username);
  const playing = state.phase === 'playing';
  const member = !!data.brief;
  const canChoose = playing && member && !locked;
  const shownSelection = data.yourChoice || (canChoose ? selected : '');
  const result = data.result;

  return (
    <section className="mx-auto w-full max-w-5xl min-w-0 space-y-4 px-1 pb-5 sm:px-3" aria-label="Atlas Dispatch">
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Expedition · Mission {state.round} / {state.total}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Atlas Dispatch</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Coordinate clues and agree on a route before the deadline. Your team needs {data.missionsRequired} successful missions to complete the expedition.
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-border bg-muted/40 px-3 py-2 text-right">
            <span className="block text-xs text-muted-foreground">{playing ? 'Time left' : 'Missions solved'}</span>
            <strong className="text-xl tabular-nums">
              {playing ? `${Math.max(0, Math.ceil(timeRemaining))}s` : `${data.missionsSucceeded}/${state.total}`}
            </strong>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-lg font-semibold sm:text-xl">
          <span>{data.start}</span>
          <span className="text-primary" aria-hidden="true">→</span>
          <span className="sr-only">to</span>
          <span>{data.destination}</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2" aria-label="Mission progress">
          {Array.from({ length: state.total }, (_, i) => (
            <span className={`h-2 rounded-full ${i < data.missionsSucceeded ? 'bg-primary' : 'bg-muted'}`} key={i}/>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {data.missionsSucceeded} successful · {state.scores[username] ?? Object.values(state.scores)[0] ?? 0} team points
        </p>
      </div>

      {playing && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
          <aside className="min-w-0 space-y-3">
            {member ? (
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Private mission brief</p>
                <h3 className="mt-1 text-lg font-semibold">{data.brief?.role}</h3>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed">
                  {data.brief?.clues.map((clue, i) => <li key={i} className="rounded-lg bg-muted/50 p-3">{clue}</li>)}
                </ul>
                <button type="button" disabled={data.briefShared} onClick={() => onAction({ kind: 'share' })}
                  className="mt-3 min-h-11 w-full rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
                  {data.briefShared ? 'Brief shared' : 'Share brief with crew'}
                </button>
                <p className="mt-2 text-xs text-muted-foreground">Your clues remain private until you choose to share them.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">Watching the expedition. Private briefs are visible only to participating crew members.</div>
            )}
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">Crew intel</h3>
              {Object.keys(data.sharedBriefs ?? {}).length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No clues shared yet.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {Object.entries(data.sharedBriefs).map(([player, brief]) => (
                    <li key={player} className="border-l-2 border-primary/40 pl-3">
                      <p className="break-words text-xs font-semibold">{player} · {brief.role}</p>
                      {brief.clues.map((clue, i) => <p key={i} className="mt-1 text-sm leading-relaxed text-muted-foreground">{clue}</p>)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Choose a route</h3>
              <span className="text-xs text-muted-foreground">{state.locked.length}/{Object.keys(state.scores).length} locked</span>
            </div>
            <div className="space-y-2" role="group" aria-label="Route options">
              {data.routes?.map(route => (
                <button key={route.id} type="button" disabled={!canChoose} aria-pressed={shownSelection === route.id}
                  onClick={() => setSelection({ round: state.round, route: route.id })}
                  className={`flex w-full min-h-14 gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${shownSelection === route.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50'}`}>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold ${shownSelection === route.id ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{route.id}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium">
                    {route.countries.map((country, i) => <span key={i} className="inline-flex items-center gap-1.5"><span>{country}</span>{i < route.countries.length - 1 && <span aria-hidden="true" className="text-muted-foreground">→</span>}</span>)}
                  </span>
                </button>
              ))}
            </div>
            {member && (
              <button type="button" disabled={!canChoose || !selected} onClick={() => onAction({ kind: 'route', choice: selected })}
                className="mt-4 min-h-12 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                {locked ? `Route ${data.yourChoice ?? ''} locked` : 'Lock route'}
              </button>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Most votes win. {data.captain} is the captain for this mission and breaks ties if they voted.</p>
          </div>
        </div>
      )}

      {!playing && result && (
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-6" role="status">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{state.phase === 'done' ? 'Expedition complete' : 'Mission reveal'}</p>
          <h3 className="mt-1 text-xl font-semibold">
            {state.phase === 'done' ? (data.won ? 'Expedition completed!' : 'Expedition incomplete') : (result.success ? 'Mission delivered!' : 'Mission missed')}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {result.selected ? `Crew selected route ${result.selected} · ${result.earned} points` : 'No route locked before the deadline'}
          </p>
          {result.problems.length > 0 && <ul className="mt-3 list-inside list-disc space-y-1 text-sm">{result.problems.map((p,i)=><li key={i}>{p}</li>)}</ul>}
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Checkpoint</p><p className="mt-1 font-medium">{result.checkpoint}</p></div>
            <div className="rounded-xl bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Closed link</p><p className="mt-1 font-medium">{result.closed.join(' – ')}</p></div>
            <div className="rounded-xl bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Fuel budget</p><p className="mt-1 font-medium">{result.budget}</p></div>
          </div>
          <h4 className="mt-4 font-semibold">Route comparison</h4>
          <div className="mt-2 space-y-2 text-sm">
            {data.routes.map(route => (
              <div key={route.id} className={`rounded-lg border p-3 ${result.optimal.includes(route.id) ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">Route {route.id}{result.optimal.includes(route.id) ? ' · Optimal' : ''}{result.selected === route.id ? ' · Chosen' : ''}</span>
                  <span className="tabular-nums text-muted-foreground">Fuel {result.costs[route.id]}</span>
                </div>
                <p className="mt-1 leading-relaxed text-muted-foreground">{route.countries.join(' → ')}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm font-medium">{data.missionsSucceeded} of {state.total} missions succeeded. {state.phase === 'reveal' && state.round < state.total ? 'Next mission starts shortly.' : ''}</p>
        </div>
      )}
    </section>
  );
}
