import { useState } from 'react';
import type { PartyModeProps } from './types';

interface Country {
  id: string;
  name: string;
  region: string;
  coastal: boolean;
  cost: number;
}
interface Contract {
  region: string;
  coastal: boolean;
  goals: string[];
}
interface Reservation {
  primary: string;
  backup?: string;
  priority: number;
  passed: boolean;
}
interface Award {
  player: string;
  country?: Country;
  primary?: string;
  backup?: string;
  priority: number;
  spent: number;
  method: string;
}
interface MarketData {
  cards: Country[];
  budgets: Record<string, number>;
  collections: Record<string, Country[]>;
  maxPriority: number;
  tiePriority: string;
  solo: boolean;
  soloTarget: number;
  contract?: Contract;
  progress?: boolean[];
  yourChoice?: Reservation;
  awards?: Award[];
  contracts?: Record<string, Contract>;
  contractProgress?: Record<string, boolean[]>;
  won?: boolean;
  winners?: string[];
}
interface Draft {
  round: number;
  primary: string;
  backup: string;
  priority: number;
}

export function PassportMarket({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const data = state.data as unknown as MarketData;
  const [draft, setDraft] = useState<Draft>({ round: 0, primary: '', backup: '', priority: 0 });
  const current: Draft = draft.round === state.round ? draft : { round: state.round, primary: '', backup: '', priority: 0 };
  const member = !!data.contract;
  const locked = state.locked.includes(username);
  const playing = state.phase === 'playing';
  const editable = playing && member && !locked;
  const budget = data.budgets[username] ?? 0;
  const primary = data.cards.find(c => c.id === current.primary);
  const maxPriority = primary ? (data.solo ? 0 : Math.max(0, Math.min(data.maxPriority, budget - primary.cost))) : 0;
  const priority = Math.min(current.priority, maxPriority);
  const choice = data.yourChoice;
  const selected = locked ? choice?.primary || '' : current.primary;
  const availableBackup = data.cards.filter(c => c.id !== current.primary && c.cost <= budget);
  const backup = availableBackup.some(c => c.id === current.backup) ? current.backup : '';
  const canReserve = editable && !!primary && primary.cost + priority <= budget;
  const inventory = data.collections[username] ?? [];
  const goals = data.contract?.goals ?? [];

  const select = (card: Country) => {
    if (!editable || card.cost > budget) return;
    setDraft({ round: state.round, primary: card.id, backup: '', priority: 0 });
  };

  return (
    <section className="mx-auto w-full min-w-0 max-w-5xl space-y-4 px-1 pb-5 sm:px-3" aria-label="Passport Market">
      <header className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Station · Round {state.round} / {state.total}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Passport Market</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Choose destinations that fulfil your secret contract without running out of travel points. {data.solo ? `Aim for ${data.soloTarget} points.` : 'Predict friends’ choices and reserve strategically.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {member && <div className="rounded-xl border border-border bg-muted/40 px-3 py-2"><span className="block text-xs text-muted-foreground">Travel points</span><strong className="text-xl tabular-nums">{budget}</strong></div>}
            {playing && <div className="rounded-xl border border-border bg-muted/40 px-3 py-2"><span className="block text-xs text-muted-foreground">Time left</span><strong className="text-xl tabular-nums">{Math.max(0, Math.ceil(timeRemaining))}s</strong></div>}
          </div>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <aside className="min-w-0 space-y-3">
          {member && (
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your secret contract</p>
              <ul className="mt-3 space-y-2">
                {goals.map((goal, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-sm leading-relaxed">
                    <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${data.progress?.[i] ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'}`}>{data.progress?.[i] ? '✓' : '○'}</span>
                    <span>{goal} <span className="text-xs text-muted-foreground">· +3 pts</span>{data.progress?.[i] && <span className="sr-only">completed</span>}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">One point per collected country, then 3 points per completed goal at the end.</p>
            </div>
          )}
          {member && (
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="font-semibold">Your passport <span className="text-sm font-normal text-muted-foreground">· {inventory.length} stamps</span></h3>
              {inventory.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Your first destination is waiting.</p> : (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {inventory.map(card => <li key={card.id} className="rounded-md border border-border bg-muted/30 px-2 py-1 text-xs font-medium">{card.name}</li>)}
                </ul>
              )}
            </div>
          )}
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold">{data.solo ? 'Solo expedition' : 'Room progress'}</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {Object.entries(state.scores).map(([player, score]) => (
                <li key={player} className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words">{player}</span>
                  <span className="shrink-0 text-right text-muted-foreground">{score} pts{playing && (state.locked.includes(player) ? ' · ready' : ' · choosing')}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div className="min-w-0 space-y-4">
          {playing && (
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Today's departure board</h3>
                <span className="text-xs text-muted-foreground">{state.locked.length}/{Object.keys(state.scores).length} ready</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Country cards">
                {data.cards.map(card => (
                  <button type="button" key={card.id} aria-pressed={selected === card.id} disabled={!editable || card.cost > budget} onClick={() => select(card)}
                    className={`min-h-28 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-3 ${selected === card.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50'} ${card.cost > budget ? 'opacity-50' : ''}`}>
                    <span className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                      <span className="font-mono">{card.id}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{card.cost} pts</span>
                    </span>
                    <strong className="mt-2 block break-words text-sm sm:text-base">{card.name}</strong>
                    <span className="mt-1 block text-xs leading-snug text-muted-foreground">{card.region}</span>
                    <span className="mt-2 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px]">{card.coastal ? 'Coastal' : 'Landlocked'}</span>
                  </button>
                ))}
              </div>
              {editable && (
                <>
                  {!data.solo && (
                    <div className="mt-4 space-y-3 border-t border-border pt-4">
                      <div>
                        <label htmlFor="market-backup" className="block text-sm font-medium">Backup country <span className="font-normal text-muted-foreground">(optional)</span></label>
                        <select id="market-backup" disabled={!primary} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          value={backup} onChange={e=>setDraft({...current,backup:e.target.value})}>
                          <option value="">No backup</option>
                          {availableBackup.map(card=><option key={card.id} value={card.id}>{card.name} · {card.cost} pts</option>)}
                        </select>
                      </div>
                      <div>
                        <p className="text-sm font-medium">Reservation priority</p>
                        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Extra priority points">
                          {[0,1,2].map(n => (
                            <button type="button" key={n} disabled={!primary || n > maxPriority} aria-pressed={priority===n} onClick={()=>setDraft({...current,priority:n})}
                              className={`min-h-11 rounded-lg border text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 ${priority===n ? 'border-primary bg-primary/10' : 'border-border'}`}>{n === 0 ? 'None' : `+${n} pt${n===1?'':'s'}`}</button>
                          ))}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Highest priority wins a contested booking. Ties rotate; this round {data.tiePriority} has first priority. Extra points are charged only when you receive your primary country. If both picks are taken, you may receive an affordable reserve.</p>
                      </div>
                    </div>
                  )}
                  <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <button type="button" disabled={!canReserve} onClick={()=>onAction({kind:'reserve',choice:current.primary,number:priority,choices:backup?[backup]:[]})}
                      className="min-h-12 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                      {primary ? `Book ${primary.name} · ${primary.cost+priority} pts` : 'Choose a destination'}
                    </button>
                    <button type="button" onClick={()=>onAction({kind:'pass'})}
                      className="min-h-12 rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Pass this round</button>
                  </div>
                </>
              )}
              {playing && locked && member && <p className="mt-4 rounded-lg bg-muted/50 p-3 text-sm font-medium"> {choice?.passed ? 'You passed this round.' : `Reservation locked: ${data.cards.find(c=>c.id===choice?.primary)?.name ?? 'selected'}.`} Waiting for other choices.</p>}
              {!member && <p className="mt-4 text-sm text-muted-foreground">Spectating the market. Contracts remain private during play.</p>}
            </div>
          )}

          {!playing && (
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5" role="status">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{state.phase === 'done' ? 'Final passport' : 'Reservations revealed'}</p>
              {state.phase === 'done' && (
                <h3 className="mt-1 text-xl font-semibold">{data.solo ? (data.won ? 'Contract completed!' : 'Try another route next time') : `${(data.winners??[]).join(', ')} ${data.winners?.length===1?'wins':'tie'}!`}</h3>
              )}
              <ul className="mt-3 space-y-2">
                {data.awards?.map(award=>(
                  <li className="rounded-xl border border-border p-3" key={award.player}>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="break-words font-medium">{award.player}</span>
                      <span className="text-xs text-muted-foreground">{award.spent} points spent</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{award.country? `${award.country.name} · ${award.method} reservation`:award.method==='timeout'?'No reservation before deadline':award.method==='pass'?'Passed':'No affordable country available'}</p>
                  </li>
                ))}
              </ul>
              {state.phase==='done'&&data.contracts&&(
                <div className="mt-5">
                  <h4 className="font-semibold">Contracts revealed</h4>
                  <div className="mt-2 space-y-2">
                    {Object.entries(data.contracts).map(([player,contract])=>(
                      <div className="rounded-xl bg-muted/40 p-3" key={player}>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-sm"><span>{player}</span><span>{state.scores[player]} pts</span></div>
                        {contract.goals.map((goal,i)=><p className="mt-1 text-xs text-muted-foreground" key={i}>{data.contractProgress?.[player]?.[i]?'✓':'○'} {goal}</p>)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {state.phase==='reveal'&&state.round<state.total&&<p className="mt-4 text-xs text-muted-foreground">The next departure board opens shortly.</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
