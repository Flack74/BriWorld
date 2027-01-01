import { useState } from "react";
import { CalendarDays, Check, Clock3, Copy, Flag, MapPin, Search, Share2, X } from "lucide-react";
import type { PartyModeProps } from "./types";

interface DailyFlag {
  pattern: "horizontal" | "vertical" | "circle" | "offset_circle" | "cross";
  colors: string[];
  description: string;
}

interface DailyLocation {
  lat: number;
  lon: number;
  hint: string;
}

interface DailyResult {
  kind: string;
  correct: boolean;
  points: number;
  timed_out: boolean;
}

interface DailyData {
  challenge_id: string;
  kind: "flag" | "map" | "deduction";
  prompt: string;
  options: string[];
  flag?: DailyFlag;
  location?: DailyLocation;
  my_answer?: string;
  correct_answer?: string;
  explanation?: string;
  results: DailyResult[];
}

const labels = {
  flag: "Flag recognition",
  map: "Map pin",
  deduction: "Country deduction",
};

function FlagArt({ flag }: { flag: DailyFlag }) {
  const width = 300, height = 180;
  const colors = flag.colors;
  return (
    <svg className="mx-auto h-auto max-h-40 w-full max-w-[300px] overflow-hidden rounded-md border shadow-sm sm:max-h-48" viewBox="0 0 300 180" role="img" aria-label={flag.description}>
      <title>{flag.description}</title>
      {flag.pattern === "horizontal" && colors.map((c, i) => <rect fill={c} key={i} x={0} y={i * height / colors.length} width={width} height={height / colors.length} />)}
      {flag.pattern === "vertical" && colors.map((c, i) => <rect fill={c} key={i} x={i * width / colors.length} y={0} width={width / colors.length} height={height} />)}
      {(flag.pattern === "circle" || flag.pattern === "offset_circle") && <>
        <rect width={width} height={height} fill={colors[0]} />
        <circle cx={flag.pattern === "circle" ? 150 : 135} cy={90} r={54} fill={colors[1]} />
      </>}
      {flag.pattern === "cross" && <>
        <rect width={width} height={height} fill={colors[0]} />
        <rect x="0" y="72" width={width} height="36" fill={colors[1]} />
        <rect x="90" y="0" width="36" height={height} fill={colors[1]} />
      </>}
    </svg>
  );
}

// Low-detail continent silhouettes for orientation only. No political
// boundaries, no claimed coastline accuracy. Pin positions are projected
// from the curated approximate coordinates, not from the silhouettes.
const continentOutlines: number[][][] = [
  [[-168,66],[-146,70],[-123,72],[-100,78],[-72,74],[-55,56],[-63,47],[-80,28],[-97,18],[-86,14],[-79,9],[-83,8],[-98,16],[-106,23],[-124,40],[-136,54],[-156,58],[-168,66]],
  [[-82,11],[-67,12],[-50,3],[-35,-9],[-39,-23],[-53,-34],[-66,-55],[-75,-48],[-74,-29],[-81,-12],[-82,11]],
  [[-73,60],[-53,60],[-20,75],[-25,84],[-57,81],[-73,72],[-73,60]],
  [[-11,36],[-7,55],[6,60],[17,71],[28,70],[38,64],[48,69],[68,74],[98,74],[130,70],[162,61],[179,66],[179,54],[158,53],[145,45],[137,35],[123,25],[108,13],[103,1],[92,10],[80,8],[73,21],[61,25],[52,29],[44,25],[34,30],[29,41],[19,42],[9,36],[-11,36]],
  [[-17,36],[2,37],[19,32],[33,31],[43,12],[51,11],[43,1],[40,-14],[34,-27],[19,-35],[8,-30],[-1,-7],[-16,12],[-17,36]],
  [[42,29],[58,25],[54,13],[43,13],[36,30],[42,29]],
  [[112,-11],[129,-13],[142,-10],[154,-25],[151,-39],[135,-34],[119,-35],[112,-23],[112,-11]],
  [[95,5],[102,1],[108,-6],[120,-9],[132,-5],[141,-9],[141,-3],[130,0],[120,5],[108,6],[95,5]],
  [[129,31],[133,34],[140,36],[145,43],[143,45],[139,41],[136,36],[129,31]],
  [[-10,50],[-6,58],[-2,58],[1,50],[-10,50]],
  [[-24,63],[-20,66],[-14,66],[-14,63],[-24,63]],
  [[166,-33],[176,-35],[178,-40],[174,-42],[171,-37],[166,-33]],
  [[166,-43],[173,-42],[170,-47],[166,-47],[166,-43]],
  [[-180,-68],[-145,-72],[-95,-78],[-50,-71],[0,-76],[60,-70],[105,-75],[160,-70],[180,-68],[180,-90],[-180,-90],[-180,-68]],
];
const outlinePath = (outline: number[][]) => outline.map(([lon, lat], i) => `${i ? "L" : "M"} ${lon + 180} ${90 - lat}`).join(" ") + " Z";

function CoordinateMap({ location }: { location: DailyLocation }) {
  const x = location.lon + 180;
  const y = 90 - location.lat;
  const lat = `${Math.abs(location.lat).toFixed(1)}° ${location.lat >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(location.lon).toFixed(1)}° ${location.lon >= 0 ? "E" : "W"}`;
  return (
    <figure className="mx-auto w-full max-w-[480px]">
      <svg viewBox="0 0 360 180" role="img" aria-label={`Approximate map coordinates ${lat}, ${lon}; ${location.hint}`} className="block h-auto w-full rounded-xl border bg-primary/5">
        <title>{`Map pin at ${lat}, ${lon}`}</title>
        {continentOutlines.map((outline, i) => <path key={i} d={outlinePath(outline)} fill="hsl(var(--game-land))" fillOpacity=".22" stroke="hsl(var(--game-land))" strokeOpacity=".45" strokeWidth=".65" strokeLinejoin="round" />)}
        {Array.from({ length: 7 }, (_, i) => i * 60).map(v => <line x1={v} y1="0" x2={v} y2="180" key={v} stroke="currentColor" strokeWidth={v === 180 ? 1.25 : 0.5} opacity={0.26} />)}
        {[0,45,90,135,180].map(v => <line x1="0" y1={v} x2="360" y2={v} key={v} stroke="currentColor" strokeWidth={v === 90 ? 1.25 : 0.5} opacity={0.26} />)}
        <text x="5" y="85" fill="currentColor" opacity=".75" fontSize="8">Equator</text>
        <text x="184" y="12" fill="currentColor" opacity=".75" fontSize="8">0°</text>
        <text x="7" y="174" fill="currentColor" opacity=".75" fontSize="8">180°W</text>
        <text x="325" y="174" fill="currentColor" opacity=".75" fontSize="8">180°E</text>
        <circle cx={x} cy={y} r="12" fill="hsl(var(--primary))" opacity=".18" />
        <circle cx={x} cy={y} r="5.5" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="2" />
        <path d={`M ${x} ${y + 6} l -3 -7 h 6 z`} fill="hsl(var(--primary))" />
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{location.hint} · schematic map</span>
        <span className="tabular-nums">{lat}, {lon}</span>
      </figcaption>
    </figure>
  );
}

function DailyRound({ state, username, timeRemaining, onAction }: PartyModeProps) {
  const data = state.data as unknown as DailyData;
  const [choice, setChoice] = useState(data.my_answer ?? "");
  const [shareStatus, setShareStatus] = useState("");
  const playing = state.phase === "playing";
  // Draft choices are not answers until the server acknowledges the lock.
  const selected = data.my_answer ?? (playing ? choice : "");
  const done = state.phase === "done";
  const locked = state.locked.includes(username);
  const mine = Object.prototype.hasOwnProperty.call(state.scores, username);
  const score = state.scores[username] ?? Object.values(state.scores)[0] ?? 0;
  const result = data.results?.[state.round - 1];
  const icon = data.kind === "flag" ? Flag : data.kind === "map" ? MapPin : Search;
  const StageIcon = icon;
  const shareText = `Atlas Daily Circuit · ${data.challenge_id}\n${(data.results ?? []).map(r => r.timed_out ? "⬜" : r.correct ? "🟩" : "🟥").join("")} ${score}/300 points\nSame three challenges for everyone.\nPlay: ${window.location.origin}/lobby?mode=DAILY_CIRCUIT`;
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Atlas Daily Circuit", text: shareText });
        setShareStatus("Scorecard shared.");
      } else {
        await navigator.clipboard.writeText(shareText);
        setShareStatus("Scorecard copied.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setShareStatus("Copy the scorecard below to share it.");
    }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(shareText); setShareStatus("Scorecard copied."); }
    catch { setShareStatus("Select and copy the scorecard text."); }
  }

  return (
    <section className="bw-party-stage mx-auto w-full max-w-2xl space-y-4 px-3 pb-3 text-foreground sm:px-5" aria-label="Atlas Daily Circuit" data-party="daily">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><CalendarDays aria-hidden className="size-6" /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Daily challenge · {data.challenge_id}</p>
            <h2 className="text-xl font-bold sm:text-2xl">Today’s circuit</h2>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
          <span className="rounded-full border bg-card px-3 py-1.5 tabular-nums">{score}/300 pts</span>
        </div>
      </header>

      <ol className="grid grid-cols-3 gap-2" aria-label="Challenge progress">
        {(["flag", "map", "deduction"] as const).map((kind, i) => {
          const r = data.results?.[i];
          const current = i + 1 === state.round && !done;
          return <li key={kind} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center sm:py-3 ${current ? "border-primary bg-primary/10" : "bg-card"}`}>
            <span className="grid size-7 place-items-center rounded-full bg-muted text-sm font-bold">
              {r ? r.correct ? <Check aria-label="Correct" className="size-4 text-game-success" /> : <X aria-label={r.timed_out ? "No answer" : "Incorrect"} className="size-4 text-destructive" /> : i + 1}
            </span>
            <span className="text-[11px] font-medium leading-tight sm:text-xs">{labels[kind]}</span>
          </li>;
        })}
      </ol>

      {done ? (
        <div className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Circuit complete</p>
            <h3 className="mt-3 text-4xl font-bold tracking-tight tabular-nums">{score}<span className="text-xl text-muted-foreground">/300</span></h3>
            <p className="mt-2 text-sm text-muted-foreground">{(data.results ?? []).filter(r => r.correct).length} of 3 correct · Play again tomorrow for a new challenge.</p>
          </div>
          <ul className="divide-y rounded-xl border">
            {(data.results ?? []).map(r => <li className="flex items-center justify-between gap-3 p-3 text-sm" key={r.kind}><span>{labels[r.kind as keyof typeof labels] ?? r.kind}</span><span className="font-semibold tabular-nums">{r.correct ? "+100" : r.timed_out ? "Timed out" : "0 pts"}</span></li>)}
          </ul>
          {mine && <>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" onClick={share} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Share2 aria-hidden className="size-4" />Share scorecard</button>
              <button type="button" onClick={copy} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Copy aria-hidden className="size-4" />Copy text</button>
            </div>
            <textarea aria-label="Shareable scorecard" readOnly value={shareText} className="w-full resize-none rounded-xl border bg-background p-3 text-xs leading-relaxed" rows={4} onFocus={e => e.target.select()} />
            <p aria-live="polite" className="text-center text-xs text-muted-foreground">{shareStatus || "Share privately with friends; no global leaderboard."}</p>
          </>}
        </div>
      ) : (
        <article className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><StageIcon aria-hidden className="size-4" />Stage {state.round}: {labels[data.kind]}</p>
          <h3 className="mb-4 text-xl font-bold leading-snug tracking-tight sm:text-2xl">{data.prompt}</h3>
          {data.flag && <div className="mb-5 rounded-xl bg-muted/60 p-4 sm:p-6"><FlagArt flag={data.flag} /></div>}
          {data.location && <div className="mb-5 rounded-xl bg-muted/40 p-3"><CoordinateMap location={data.location} /></div>}
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Choose your answer">
            {(data.options ?? []).map((option, i) => {
              const active = selected === option;
              const right = !playing && option === data.correct_answer;
              const wrong = !playing && active && option !== data.correct_answer;
              return (
                <button key={option} type="button" disabled={!playing || locked || !mine} onClick={() => setChoice(option)} aria-pressed={active}
                  className={`flex min-h-[56px] items-center gap-3 rounded-xl border p-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default ${right ? "border-game-success bg-game-success/10" : wrong ? "border-destructive bg-destructive/10" : active ? "border-primary bg-primary/10" : "bg-background hover:border-primary/60 hover:bg-muted"}`}>
                  <span className={`grid size-7 shrink-0 place-items-center rounded-md text-xs ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{String.fromCharCode(65 + i)}</span>
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                  {right ? <Check aria-label="Correct answer" className="size-5 shrink-0 text-game-success" /> : wrong ? <X aria-label="Incorrect answer" className="size-5 shrink-0 text-destructive" /> : active && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
          {playing && mine ? <button type="button" disabled={locked || !selected} onClick={() => { if (!locked && selected) onAction({ kind: "answer", choice: selected }); }} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60">{locked ? <><Check className="size-5" aria-hidden />Answer locked</> : "Lock answer"}</button> : null}
          {!playing && <div className="mt-5 space-y-2 rounded-xl border bg-muted/40 p-4" aria-live="polite">
            <p className="font-bold">{result?.correct ? "Correct! +100 points" : result?.timed_out ? "Time's up" : "Not this time"}</p>
            <p className="text-sm font-medium">Answer: {data.correct_answer}</p>
            <p className="text-sm text-muted-foreground">{data.explanation}</p>
          </div>}
        </article>
      )}
    </section>
  );
}

export function DailyCircuit(props: PartyModeProps) {
  return <DailyRound key={props.state.round} {...props} />;
}
