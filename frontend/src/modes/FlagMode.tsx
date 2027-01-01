import { useState } from "react";
import { Flag, ImageOff } from "lucide-react";
import type { GameState } from "@/types/game";
import { flagImage } from "@/lib/promptImage";
import { ClassicQuestionControls } from "./ClassicQuestionControls";

interface FlagModeProps {
  gameState: GameState;
  username: string;
  onSubmitAnswer: (answer: string) => void;
  roomCode: string;
  roomType: string;
}

function FlagPrompt({image}:{image:string|undefined}){
  const [failed,setFailed]=useState(false);
  if(!image||failed)return <div role="status" className="flex flex-col items-center gap-2 text-muted-foreground"><ImageOff className="h-9 w-9"/><p>Flag could not load. Wait for the next prompt.</p></div>;
  return <img src={image} alt="Identify this country’s national flag" onError={()=>setFailed(true)} className="max-h-full max-w-full object-contain rounded-md shadow-sm border border-border/70"/>;
}
export function FlagMode({gameState,username,onSubmitAnswer}:FlagModeProps){
  if(!gameState.question)return <div className="text-center p-6 text-muted-foreground" role="status">Preparing your flag…</div>;
  const roundKey=gameState.round_id??gameState.current_round;
  const image=flagImage(gameState.question);
  return <article className="mx-auto w-full max-w-xl min-w-0 space-y-3">
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"><Flag className="h-4 w-4" aria-hidden="true"/>Flag challenge</div>
      <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">Which country uses this flag?</h2>
      <p className="mt-1 text-sm text-muted-foreground">Identify the flag before the clock runs out.</p>
      <div className="mt-4 flex h-[clamp(110px,27dvh,250px)] items-center justify-center rounded-xl bg-muted/40 p-3">
        <FlagPrompt key={image??roundKey} image={image}/>
      </div>
    </section>
    <ClassicQuestionControls key={roundKey} gameState={gameState} username={username} onSubmitAnswer={onSubmitAnswer} allowChoices/>
  </article>;
}
