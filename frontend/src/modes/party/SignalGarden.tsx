import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Droplets, Leaf, LockKeyhole, Moon, Sprout, Star, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PartyModeProps } from './types';

const symbols = {
  leaf: { label: 'Leaf', Icon: Leaf, color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300', edge: 'border-emerald-300 dark:border-emerald-800' },
  sun: { label: 'Sun', Icon: Sun, color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300', edge: 'border-amber-300 dark:border-amber-800' },
  drop: { label: 'Drop', Icon: Droplets, color: 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300', edge: 'border-sky-300 dark:border-sky-800' },
  star: { label: 'Star', Icon: Star, color: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/80 dark:text-fuchsia-300', edge: 'border-fuchsia-300 dark:border-fuchsia-800' },
  moon: { label: 'Moon', Icon: Moon, color: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300', edge: 'border-indigo-300 dark:border-indigo-800' },
};
type SymbolName = keyof typeof symbols;
type Reveal = { player: string; cells: number[] | null; points: number; claimants: number; bonus?: number };

function clusterAt(tiles: string[], size: number, anchor: number): number[] {
  const seen = new Set([anchor]);
  const queue = [anchor];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const i = queue[cursor];
    const adjacent = [i % size > 0 ? i - 1 : -1, i % size < size - 1 ? i + 1 : -1, i - size, i + size];
    adjacent.forEach(j => {
      if (j >= 0 && j < tiles.length && !seen.has(j) && tiles[j] === tiles[anchor]) { seen.add(j); queue.push(j); }
    });
  }
  return queue;
}

export function SignalGarden({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const size = typeof state.data.size === 'number' ? state.data.size : 6;
  const tiles = (Array.isArray(state.data.tiles) ? state.data.tiles : []) as SymbolName[];
  const clusterMap = useMemo(() => tiles.map((_, i) => clusterAt(tiles, size, i)), [tiles, size]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => { setAnchor(null); }, [state.round]);
  const active = Object.prototype.hasOwnProperty.call(state.scores, username);
  const locked = state.locked.includes(username);
  const playing = state.phase === 'playing';
  const selectable = active && playing && !locked;
  const revealed = (Array.isArray(state.data.reveals) ? state.data.reveals : []) as Reveal[];
  const harvested = new Set((Array.isArray(state.data.harvested) ? state.data.harvested : []) as number[]);
  const owned = (Array.isArray(state.data.own_cluster) ? state.data.own_cluster : []) as number[];
  const selected = new Set(locked || !playing ? owned : anchor != null ? clusterMap[anchor] : []);
  const featured = typeof state.data.featured_symbol === 'string' && Object.prototype.hasOwnProperty.call(symbols, state.data.featured_symbol) ? state.data.featured_symbol as SymbolName : undefined;
  const bonus = featured && typeof state.data.featured_bonus === 'number' ? state.data.featured_bonus : 0;
  const selectedBonus = featured && selected.size >= 2 && [...selected].every(i => tiles[i] === featured) ? bonus : 0;
  const potential = selected.size >= 2 ? selected.size * 10 + selectedBonus : 0;
  const selectedName = selected.size ? symbols[tiles[[...selected][0]]]?.label : undefined;

  return (
    <section aria-label="Signal Garden game" className="bw-party-stage mx-auto w-full max-w-5xl min-w-0 space-y-4 p-1 sm:p-2" data-party="garden">
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-300"><Sprout className="h-4 w-4" /> {featured ? 'Solo harvest' : 'Shared board'} · Round {state.round} of {state.total}</p>
            <h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">Harvest your signals</h2>
            <p className="mt-1 text-sm text-muted-foreground">{featured ? 'Match neighbouring signals, plan your harvest and look for the featured bonus.' : 'Matching neighbours form a cluster. Bigger clusters score more, but shared claims split the points.'}</p>
          </div>
        </div>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-2 sm:p-4">
          <div className="mx-auto mb-3 flex max-w-[30rem] flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium text-muted-foreground"><span>{size} × {size} · Connected signals</span><span>{state.locked.length} / {Object.keys(state.scores).length} locked</span></div>
          {featured && <div className={`bw-featured-signal flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs font-semibold ${symbols[featured].color} ${symbols[featured].edge}`}><span>Featured: {symbols[featured].label}</span><span className="shrink-0 tabular-nums">+{bonus} pts</span></div>}
          <div role="group" aria-label="Signal Garden board; select any connected tile" className="bw-garden-board mx-auto grid w-full max-w-[30rem] gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${size}, minmax(0,1fr))` }}>
            {tiles.map((tile, i) => {
              const meta = symbols[tile] ?? symbols.leaf;
              const Icon = meta.Icon;
              const chosen = selected.has(i);
              const collected = harvested.has(i);
              const eligible = clusterMap[i]?.length >= 2;
              const number = clusterMap[i]?.length ?? 1;
              const featuredTile = tile === featured && eligible;
              return <button key={i} ref={el => { refs.current[i] = el; }} type="button" aria-label={`${meta.label}, row ${Math.floor(i / size) + 1}, column ${i % size + 1}, cluster of ${number}${featuredTile ? `, featured bonus ${bonus} points` : ''}${collected ? ', harvested' : ''}`} aria-pressed={chosen} disabled={!selectable || !eligible} onClick={() => setAnchor(i)} onKeyDown={event => {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size }[event.key];
                if (step == null) return;
                event.preventDefault();
                // Do not wrap onto another row or stop on an ineligible tile.
                for (let next = i + step; next >= 0 && next < tiles.length; next += step) {
                  if (Math.abs(step) === 1 && Math.floor(next / size) !== Math.floor(i / size)) break;
                  if (refs.current[next] && !refs.current[next]!.disabled) {
                    refs.current[next]?.focus();
                    break;
                  }
                }
              }} className={`relative aspect-square min-w-0 rounded-lg border-2 p-0 motion-safe:transition-[background,transform,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${meta.color} ${meta.edge} ${chosen ? 'ring-2 ring-primary ring-offset-1 ring-offset-background z-10 scale-[0.95]' : ''} ${collected && !chosen ? 'opacity-50' : ''} ${!eligible && playing ? 'opacity-45' : ''} ${selectable && eligible ? 'hover:brightness-95 active:scale-95 cursor-pointer' : 'cursor-default'}`}>
                <Icon className="mx-auto h-1/2 w-1/2" strokeWidth={2.2} aria-hidden="true" />
                {featuredTile && !chosen && <span className="absolute right-0.5 top-0.5 rounded bg-foreground px-1 text-[9px] font-bold leading-4 text-background" aria-hidden="true">+</span>}
                {chosen && <span className="absolute right-0.5 top-0.5 rounded-full bg-primary p-0.5 text-primary-foreground"><Check className="h-2.5 w-2.5" aria-hidden="true" /></span>}
              </button>;
            })}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-2 text-[11px] text-muted-foreground" aria-label="Signal legend">
            {Object.values(symbols).map(({ label, Icon, color }) => <span key={label} className="inline-flex items-center gap-1"><span className={`rounded-md p-1 ${color}`}><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>{label}</span>)}
          </div>
        </div>
        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            {playing ? <>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your claim</p>
              
              <div className="mt-3 flex items-end gap-3"><span className="font-display text-4xl font-bold tabular-nums leading-none">{potential}</span><span className="pb-1 text-sm text-muted-foreground">potential points</span></div>
              <p aria-live="polite" className="mt-3 min-h-10 text-sm text-muted-foreground">{locked ? 'Claim locked. Waiting for the harvest.' : !active ? 'You are watching. Claims are reserved for active players.' : selected.size > 0 ? `${selected.size} ${selectedName ?? 'matching'} signals selected. ${featured ? (selectedBonus ? `Includes +${selectedBonus} featured bonus.` : 'No featured bonus.') : 'If another player claims the same cluster, the points are split.'}` : 'Tap a connected group of at least two identical signals to preview a claim.'}</p>
              <Button type="button" className="mt-4 h-12 w-full" disabled={!selectable || selected.size < 2 || anchor == null} onClick={() => anchor != null && onAction({ kind: 'claim', choice: String(anchor) })}>{locked ? <><Check /> Locked in</> : <><LockKeyhole /> Lock cluster</>}</Button>
              {selectable && <Button type="button" variant="ghost" className="mt-2 w-full" disabled={anchor == null} onClick={() => setAnchor(null)}>Clear selection</Button>}
            </> : <>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{state.phase === 'done' ? 'Final harvest' : 'Round reveal'}</p>
              <h3 className="mt-2 font-display text-xl font-bold">{state.phase === 'done' ? 'Garden complete' : 'Harvest results'}</h3>
              <div className="mt-3 space-y-2" aria-live="polite">
                {revealed.map(result => <div key={result.player} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold" title={result.player}>{result.player}</p><p className="text-xs text-muted-foreground">{(result.cells?.length ?? 0) === 0 ? 'No claim' : `${result.cells?.length ?? 0} tiles${result.claimants > 1 ? ` · split ${result.claimants} ways` : ''}${result.bonus ? ` · +${result.bonus} featured bonus` : ''}`}</p></div><span className="shrink-0 text-right"><span className="block font-display text-lg font-bold tabular-nums text-primary">+{result.points}</span>{state.phase === 'done' && <span className="text-xs text-muted-foreground">{state.scores[result.player]} total</span>}</span></div>)}
              </div>
              {state.phase !== 'done' && <p className="mt-3 text-xs text-muted-foreground">Harvested tiles refill for the next round.</p>}
            </>}
          </div>
          <div className="bw-garden-strategy rounded-xl border border-border bg-muted/25 p-4 text-sm text-muted-foreground"><span className="font-semibold text-foreground">The strategy:</span> {featured ? 'Compare the featured reward with a larger group, and plan for the tiles that refill after each harvest.' : 'Hunt the biggest group, or choose a smaller cluster your rivals might overlook.'} Diagonal tiles do not connect.</div>
        </aside>
      </div>
    </section>
  );
}
