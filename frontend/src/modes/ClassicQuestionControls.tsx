import { useState, useId, useRef, useEffect, type FormEvent } from "react";
import { Check, ChevronDown, CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GameState } from "@/types/game";

interface Props {
  gameState: GameState;
  username: string;
  onSubmitAnswer: (answer: string) => void;
  allowChoices?: boolean;
}

// One compact, keyboard-friendly input for all classic quiz modes. Component
// is keyed to the server round by its caller, so guesses and hints never bleed
// into the next question. No autofocus: mobile keyboard opens only on intent.
export function ClassicQuestionControls({gameState,username,onSubmitAnswer,allowChoices=false}:Props){
  const inputId=useId();
 const [answer,setAnswer]=useState("");
  const [assist,setAssist]=useState(false);
  const [showHint,setShowHint]=useState(false);
  const answered=Boolean(gameState.answered?.[username]);
  const submitted=Boolean(gameState.submitted?.[username] || answered);
  const [pending,setPending]=useState(false);
  const inFlight=useRef(false);
  useEffect(()=>{
    if(!pending)return;
    // If a network interruption prevented acknowledgement, let the same
    // round retry. The server remains the authority on whether it was locked.
    const timer=setTimeout(()=>{inFlight.current=false;setPending(false)},2000);
    return ()=>clearTimeout(timer);
  },[pending]);
  const spectator=!Object.prototype.hasOwnProperty.call(gameState.scores, username);
  const solo=gameState.room_type==="SINGLE";
  const roundActive=(gameState as GameState & {round_active?:boolean}).round_active;
  const disabled=submitted || pending || gameState.status!=="in_progress" || roundActive===false || gameState.time_remaining<=0;
  const options=gameState.question?.options??[];
  const region=gameState.question?.hints?.region;
  const hasChoices=allowChoices&&options.length>1;
  const commit=(value:string)=>{
    if(disabled||inFlight.current||!value.trim())return;
    inFlight.current=true;setPending(true);onSubmitAnswer(value.trim());
  };
  const submit=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    if(disabled||!answer.trim())return;
    commit(answer);setAnswer("");
  };
  if(spectator){
    return <p role="status" className="rounded-xl border border-border bg-card px-3 py-4 text-center text-sm text-muted-foreground">You are watching this round as a spectator.</p>;
  }
  if(answered){
    return <div role="status" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-3 font-semibold text-emerald-700 dark:text-emerald-300"><Check className="h-5 w-5" aria-hidden="true"/> Correct! Waiting for the round to finish.</div>;
  }
  if(submitted){
    return <div role="status" className="flex min-h-12 items-center justify-center rounded-xl border border-border bg-card px-3 py-3 text-sm font-semibold">Answer locked. Waiting for the round to finish.</div>;
  }
  return <section className="bw-classic-answer space-y-3" aria-label="Submit your answer">
    {((solo&&region)||hasChoices)&&<div className="flex flex-wrap items-center justify-between gap-2">
      {solo&&region&&<Button type="button" variant="ghost" className="min-h-11 gap-2 px-2" aria-expanded={showHint} onClick={()=>setShowHint(!showHint)} disabled={disabled}><CircleHelp className="w-4 h-4" aria-hidden="true"/>{showHint?"Hide region hint":"Show region hint"}</Button>}
      {hasChoices&&<Button type="button" variant="outline" aria-pressed={assist} className="min-h-11 ml-auto gap-2" onClick={()=>setAssist(!assist)} disabled={disabled}>{assist?"Type answer":"Choose an answer"}<ChevronDown className="w-4 h-4" aria-hidden="true"/></Button>}
    </div>}
    {solo&&showHint&&region&&<div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"><span className="font-medium">Region:</span> {region}</div>}
    {assist&&hasChoices?
      <div className="bw-classic-choices grid grid-cols-1 min-[360px]:grid-cols-2 gap-2" role="group" aria-label="Country choices">
        {options.map((option,index)=><Button key={option} type="button" variant="outline" disabled={disabled} onClick={()=>commit(option)} className="min-h-12 min-w-0 h-auto justify-start gap-2 px-3 py-3 text-left whitespace-normal">
          <span className="w-7 h-7 shrink-0 grid place-items-center rounded-md bg-muted text-xs font-semibold text-muted-foreground" aria-hidden="true">{String.fromCharCode(65+index)}</span><span className="min-w-0 break-words">{option}</span>
        </Button>)}
      </div>:
      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2">
        <label className="sr-only" htmlFor={inputId}>Country name</label>
        <Input id={inputId} value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type a country name…" maxLength={100} autoComplete="off" spellCheck={false} disabled={disabled} className="h-12 min-w-0 flex-1 text-base" />
        <Button type="submit" className="h-12 sm:min-w-[112px] bw-game-submit" disabled={disabled||!answer.trim()}>Submit</Button>
      </form>
    }
    <p className="text-xs text-muted-foreground">One answer per round. Choose carefully.</p>
    {disabled&&<p className="text-xs text-center text-muted-foreground" role="status">{pending?"Submitting your answer…":"Waiting for the next round…"}</p>}
  </section>;
}
