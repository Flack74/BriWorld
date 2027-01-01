import { useMemo } from "react";
import { Map } from "lucide-react";
import type { GameState } from "@/types/game";
import { ClassicQuestionControls } from "./ClassicQuestionControls";

interface Props{gameState:GameState;username:string;onSubmitAnswer:(answer:string)=>void;}
/** Scale the country outline into a stable vector view without revealing its name. */
function normalizedPath(raw:string|undefined){
  if(!raw)return null;
  const pattern=/(-?\d+\.?\d*),(-?\d+\.?\d*)/g;
  const values=Array.from(raw.matchAll(pattern),m=>({x:Number(m[1]),y:Number(m[2])}));
  if(!values.length)return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const {x,y} of values){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  const w=Math.max(maxX-minX,0.001),h=Math.max(maxY-minY,0.001);
  const scale=Math.min(176/w,156/h),ox=(200-w*scale)/2,oy=(180-h*scale)/2;
  return raw.replace(pattern,(_m,x,y)=>`${((Number(x)-minX)*scale+ox).toFixed(2)},${((maxY-Number(y))*scale+oy).toFixed(2)}`);
}
export function SilhouetteMode({gameState,username,onSubmitAnswer}:Props){
  const path=useMemo(()=>normalizedPath(gameState.question?.silhouette),[gameState.question?.silhouette]);
  if(!gameState.question)return <div className="text-center p-6 text-muted-foreground" role="status">Preparing the outline…</div>;
  return <article className="mx-auto w-full max-w-xl min-w-0 space-y-3">
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"><Map className="h-4 w-4" aria-hidden="true"/>Silhouette challenge</div>
      <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">Recognize the country’s outline</h2>
      <p className="mt-1 text-sm text-muted-foreground">Look at the shape and coastline, not its scale.</p>
      <div className="mt-4 flex h-[clamp(110px,27dvh,250px)] items-center justify-center rounded-xl bg-muted/40 p-3">
        {path?<svg role="img" aria-label="Unknown country silhouette" viewBox="0 0 200 180" className="max-h-full max-w-full w-full h-full"><path d={path} fill="currentColor" className="text-primary" stroke="currentColor" strokeWidth=".5" fillRule="evenodd" clipRule="evenodd"/></svg>:<p role="status" className="text-sm text-muted-foreground">Outline unavailable. Waiting for the next round.</p>}
      </div>
    </section>
    <ClassicQuestionControls key={gameState.round_id??gameState.current_round} gameState={gameState} username={username} onSubmitAnswer={onSubmitAnswer} allowChoices/>
  </article>;
}
