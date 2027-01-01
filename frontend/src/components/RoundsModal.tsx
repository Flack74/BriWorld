import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { Check, Clock3, ListOrdered } from "lucide-react";
import { ROUND_OPTIONS, TIMEOUT_OPTIONS } from "@/constants/gameSettings";

interface RoundsModalProps {
  open: boolean;
  onClose: () => void;
  onSelectRounds: (rounds:number)=>void;
  onSelectTimeout: (timeout:number)=>void;
  isLoggedIn: boolean;
  selectedTimeout: number;
  selectedRounds?: number;
}

export function RoundsModal({open,onClose,onSelectRounds,onSelectTimeout,isLoggedIn,selectedTimeout,selectedRounds=10}:RoundsModalProps){
 const roundOptions=isLoggedIn?ROUND_OPTIONS.loggedIn:ROUND_OPTIONS.guest;
 const [rounds,setRounds]=useState(selectedRounds);
 const [timeout,setTimeout]=useState(selectedTimeout);
 useEffect(()=>{if(open){setRounds(selectedRounds);setTimeout(selectedTimeout)}},[open,selectedRounds,selectedTimeout]);
 const apply=()=>{onSelectRounds(rounds);onSelectTimeout(timeout);onClose()};
 const options=(items:typeof TIMEOUT_OPTIONS,selected:number,select:(value:number)=>void,label:string)=><div role="group" aria-label={label} className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2">
  {items.map(o=><button key={o.value} type="button" aria-pressed={selected===o.value} onClick={()=>select(o.value)} className={`flex min-h-14 min-w-0 items-center justify-between gap-1 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${selected===o.value?"border-primary bg-primary/10 text-foreground":"border-border bg-background text-muted-foreground hover:border-primary/50"}`}><span><strong className="block text-foreground tabular-nums">{o.label}</strong><span className="text-xs">{o.description}</span></span>{selected===o.value&&<Check size={16} className="shrink-0 text-primary" aria-hidden/>}</button>)}
 </div>;
 return <Dialog open={open} onOpenChange={value=>{if(!value)onClose()}}>
  <DialogContent className="w-[calc(100%-24px)] max-w-[520px] max-h-[calc(100dvh-24px)] overflow-auto rounded-2xl border-border bg-card p-5 sm:p-6">
   <DialogHeader className="pr-6 text-left">
    <DialogTitle className="font-display text-xl">Game settings</DialogTitle>
    <DialogDescription>Set the pace and length of your quiz.</DialogDescription>
   </DialogHeader>
   <section className="space-y-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 size={17} aria-hidden/>Time per round</h3>{options(TIMEOUT_OPTIONS,timeout,setTimeout,"Time per round")}</section>
   <section className="space-y-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><ListOrdered size={17} aria-hidden/>Number of rounds</h3>{options(roundOptions,rounds,setRounds,"Number of rounds")}{!isLoggedIn&&<p className="text-xs text-muted-foreground">Sign in to play up to 100 rounds.</p>}</section>
   <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
    <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
    <Button className="min-h-11" onClick={apply}>Apply settings</Button>
   </div>
  </DialogContent>
 </Dialog>;
}
