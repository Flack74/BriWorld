import { useState } from "react";
import { Check, Users, Vote, Crown, Clock3, Target } from "lucide-react";
import type { PartyModeProps } from "./types";

interface SplitResult {
  player: string;
  choice: "A" | "B" | "";
  prediction: number;
  actual: number;
  points: number;
  abstained: boolean;
}

interface SplitData {
  prompt: string;
  option_a: string;
  option_b: string;
  player_count: number;
  players: string[];
  my_choice?: "A" | "B";
  my_prediction?: number;
  count_a?: number;
  count_b?: number;
  abstained?: number;
  results?: SplitResult[];
}

export function SplitDecision(props: PartyModeProps) {
  return <SplitRound key={props.state.round} {...props} />;
}

function SplitRound({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const data = state.data as unknown as SplitData;
  const [choice, setChoice] = useState<"A" | "B" | null>(data.my_choice ?? null);
  const [prediction, setPrediction] = useState<number | null>(data.my_prediction ?? null);
  const locked = state.locked.includes(username);
  const playing = state.phase === "playing";
  const mine = data.players?.includes(username);
  const count = data.player_count ?? 0;
  const reveal = !playing;
  const aCount = data.count_a ?? 0;
  const bCount = data.count_b ?? 0;
  const votes = aCount + bCount;
  const percentA = votes ? Math.round((aCount / votes) * 100) : 0;
  const percentB = votes ? 100 - percentA : 0;
  const latest = data.results?.find(result => result.player === username);
  const ranked = Object.entries(state.scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  // Reveal uses the committed server vote, never a timed-out local draft.
  const selectedChoice = playing ? data.my_choice ?? choice : latest?.abstained ? null : latest?.choice ?? data.my_choice ?? null;
  const selectedPrediction = playing ? data.my_prediction ?? prediction : latest?.abstained ? null : latest?.prediction ?? data.my_prediction ?? null;
  const canSubmit = !!mine && !locked && playing && selectedChoice !== null && selectedPrediction !== null;

  return (
    <section className="bw-party-stage mx-auto w-full max-w-3xl space-y-4 px-3 pb-3 text-foreground sm:px-5" aria-label="Split Decision game" data-party="split">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Vote aria-hidden className="size-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Social prediction</p>
            <h2 className="text-xl font-bold sm:text-2xl">Predict the room</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">
          <span className="text-muted-foreground">Choose, then predict</span>
        </div>
      </header>

      <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {reveal ? <Target aria-hidden className="size-4" /> : <Users aria-hidden className="size-4" />}
          {reveal ? "The room has spoken · explain your choice" : "The dilemma"}
        </div>
        <h3 className="mb-5 text-xl font-bold leading-snug tracking-tight sm:text-2xl">{data.prompt}</h3>
        <div className="grid gap-3 sm:grid-cols-2" role={playing ? "group" : undefined} aria-label="Vote choices">
          {([["A", data.option_a, aCount, percentA], ["B", data.option_b, bCount, percentB]] as const).map(([letter, label, n, pct]) => {
            const active = selectedChoice === letter;
            return reveal ? (
              <div className="overflow-hidden rounded-xl border p-4" key={letter}>
                <p className="flex items-center gap-2 font-semibold"><span className="text-xs font-bold text-muted-foreground">{letter}</span>{label}</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Option ${letter} share`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div className={`h-full rounded-full ${letter === "A" ? "bg-primary" : "bg-game-timer"}`} style={{width: `${pct}%`}} />
                </div>
                <p className="mt-2 text-sm tabular-nums text-muted-foreground">{n} {n === 1 ? "vote" : "votes"} · {pct}%{active && " · Your choice"}</p>
              </div>
            ) : (
              <button key={letter} type="button" onClick={() => setChoice(letter)} disabled={locked || !mine} aria-pressed={active}
                className={`flex min-h-[82px] items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default ${active ? "border-primary bg-primary/10" : "bg-background hover:border-primary/60 hover:bg-muted"}`}>
                <span className={`grid size-10 shrink-0 place-items-center rounded-lg text-sm font-bold ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{letter}</span>
                <span className="min-w-0 flex-1 break-words text-sm font-semibold sm:text-base">{label}</span>
                {active && <Check className="size-5 shrink-0 text-primary" aria-hidden />}
              </button>
            );
          })}
        </div>

        {playing ? (
          <div className="mt-6 border-t pt-4">
            <h4 className="font-semibold leading-snug">How many other players will pick A?</h4>
            <p className="mt-1 text-sm text-muted-foreground">Exclude your own vote. Exact predictions earn 100 points{count >= 3 ? "; one away earns 30." : "."}</p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Predicted number of other A votes">
              {Array.from({ length: Math.max(0, count) }, (_, n) => (
                <button key={n} type="button" onClick={() => setPrediction(n)} disabled={locked || !mine} aria-pressed={selectedPrediction === n}
                  className={`min-h-11 min-w-11 rounded-lg border px-3 font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${selectedPrediction === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{n}</button>
              ))}
            </div>
            {mine && (
              <button type="button" onClick={() => { if (canSubmit) onAction({ kind: "vote", choice: selectedChoice!, number: selectedPrediction! }); }}
                disabled={!canSubmit}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                {locked ? <><Check aria-hidden className="size-5" />Vote locked</> : "Lock vote & prediction"}
              </button>
            )}
            <p className="mt-3 text-center text-xs text-muted-foreground" aria-live="polite">
              {locked ? "Your choice stays hidden until the reveal." : !mine ? "You're watching this round." : "Choose honestly. Only predictions earn points."}
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3 border-t pt-4">
            {!!data.abstained && <p className="text-xs text-muted-foreground">{data.abstained} {data.abstained === 1 ? "player abstained" : "players abstained"}.</p>}
            {!!latest && !latest.abstained && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/10 p-4">
                <div>
                  <p className="font-semibold">{latest.points === 100 ? "You called it!" : latest.points ? "Nearly nailed it" : "That was unexpected"}</p>
                  <p className="text-sm text-muted-foreground">You predicted {latest.prediction}; actual {latest.actual} other A votes.</p>
                </div>
                <span className="shrink-0 text-lg font-bold tabular-nums text-primary">+{latest.points}</span>
              </div>
            )}
            <h4 className="text-sm font-semibold">Round reveal</h4>
            <ul className="divide-y rounded-xl border">
              {(data.results ?? []).map(result => (
                <li className="flex items-center justify-between gap-3 p-3" key={result.player}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{result.player}</p>
                    <p className="text-xs text-muted-foreground">{result.abstained ? "No vote" : `Picked ${result.choice} · Predicted ${result.prediction} / actual ${result.actual}`}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">+{result.points}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {playing ? (
        <aside className="rounded-xl border bg-card p-3" aria-label="Players locked in">
          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
            <span>Players ready</span><span aria-live="polite">{state.locked.length}/{count}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(data.players ?? []).map(player => (
              <span key={player} className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ${state.locked.includes(player) ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                {state.locked.includes(player) ? <Check className="size-3" aria-hidden /> : <Clock3 className="size-3" aria-hidden />}
                <span className="truncate">{player}</span>
              </span>
            ))}
          </div>
        </aside>
      ) : (
        <aside className="rounded-xl border bg-card p-3" aria-label="Game standings">
          <h4 className="mb-2 flex items-center gap-2 text-sm font-bold"><Crown aria-hidden className="size-4 text-accent" />{state.phase === "done" ? "Final standings" : "Standings"}</h4>
          <ol className="space-y-1">
            {ranked.map(([player, points]) => (
              <li key={player} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm">
                <span className="min-w-0 truncate"><span className="mr-2 tabular-nums text-muted-foreground">{ranked.findIndex(([, otherPoints]) => otherPoints === points) + 1}.</span>{player}</span>
                <span className="shrink-0 font-semibold tabular-nums">{points}</span>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </section>
  );
}
