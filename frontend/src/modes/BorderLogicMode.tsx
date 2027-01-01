import { Network } from "lucide-react";
import type { GameState } from "@/types/game";
import { ClassicQuestionControls } from "./ClassicQuestionControls";

interface Props{gameState:GameState;username:string;onSubmitAnswer:(answer:string)=>void;}
export function BorderLogicMode({gameState,username,onSubmitAnswer}:Props){
  if(!gameState.question)return <div className="text-center p-6 text-muted-foreground" role="status">Preparing the deduction puzzle…</div>;
  const neighbors=gameState.question.neighbors??[];
  return <article className="mx-auto w-full max-w-xl min-w-0 space-y-3">
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"><Network className="h-4 w-4" aria-hidden="true"/>Border deduction</div>
      <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">Which country shares these borders?</h2>
      <p className="mt-1 text-sm text-muted-foreground">The list gives every land neighbor in this puzzle. Find the one country that fits all clues.</p>
      <div className="mt-4 rounded-xl border bg-muted/30 p-3 sm:p-4">
        <div className="flex justify-between items-center gap-2 mb-3 text-sm"><span className="font-semibold">Land neighbors</span><span className="text-muted-foreground">{neighbors.length} clues</span></div>
        {neighbors.length?<ul className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2" aria-label="All land neighbors">
          {neighbors.map(neighbor=><li className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium break-words" key={neighbor}>{neighbor}</li>)}
        </ul>:<p role="status" className="text-muted-foreground">Clues are unavailable.</p>}
      </div>
    </section>
    <ClassicQuestionControls key={gameState.round_id??gameState.current_round} gameState={gameState} username={username} onSubmitAnswer={onSubmitAnswer}/>
  </article>;
}
