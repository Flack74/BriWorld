import { ArrowLeft, ArrowRight, Check, Globe2, Trophy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

interface GameOverModalProps {
  show: boolean;
  gameStats: { correct: number; incorrect: number };
  /** Number of questions actually resolved, not number of guesses. */
  totalRounds: number;
  points?: number;
  canPlayAgain?: boolean;
  mapMode?: boolean;
  resultsAvailable?: boolean;
  spectator?: boolean;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export const GameOverModal = ({
  show, gameStats, totalRounds, points, mapMode = false, resultsAvailable = true, canPlayAgain = true, spectator = false,
  onPlayAgain, onBackToLobby,
}: GameOverModalProps) => {
  const total=Math.max(0,totalRounds);
  const correct=Math.max(0,Math.min(total,gameStats.correct));
  const missed=total-correct;
  const accuracy=total>0?Math.round(correct/total*100):0;
  if(!show)return null;
  return (
    <Dialog open>
      <DialogContent hideClose onEscapeKeyDown={event=>event.preventDefault()} onInteractOutside={event=>event.preventDefault()} className="bw-result-dialog w-[calc(100%-24px)] max-w-[460px] max-h-[calc(100dvh-24px)] overflow-auto rounded-2xl border-border bg-card p-0 shadow-xl gap-0">
        <div className="border-b border-border px-5 py-5 sm:px-7">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
            {mapMode?<Globe2 size={19}/>:<Trophy size={19}/>} Match complete
          </div>
          <DialogTitle className="font-display text-3xl font-bold leading-tight tracking-tight">Game over</DialogTitle>
          <DialogDescription className="mt-2">{mapMode?'Your atlas results.':'Here’s how you did in this match.'}</DialogDescription>
        </div>
        <div className="space-y-4 px-5 py-5 sm:px-7">
          {spectator ? <p className="rounded-lg border border-border p-3 text-sm text-muted-foreground">You watched this match as a spectator.</p> : resultsAvailable ? <>
            <div className="flex items-end justify-between gap-3">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{mapMode?'Countries claimed':'Score'}</p><p className="mt-1 font-display text-4xl font-bold tabular-nums" aria-label={`${correct} of ${total}`}><span>{correct}</span> <span className="text-xl font-medium text-muted-foreground">/ {total}</span></p></div>
              {!mapMode&&<div className="text-right"><p className="text-xs text-muted-foreground">Accuracy</p><strong className="text-2xl tabular-nums">{accuracy}%</strong></div>}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={mapMode?'Countries claimed':'Correct rounds'} aria-valuemin={0} aria-valuemax={Math.max(1,total)} aria-valuenow={correct}><div className="h-full rounded-full bg-primary" style={{width:`${accuracy}%`}}/></div>
            {!mapMode&&<div className="grid grid-cols-2 divide-x rounded-xl border border-border">
              <div className="p-3"><Check size={19} className="mb-2 text-primary"/><p className="text-2xl font-bold tabular-nums">{correct}</p><p className="text-sm text-muted-foreground">Correct</p></div>
              <div className="p-3"><X size={19} className="mb-2 text-muted-foreground"/><p className="text-2xl font-bold tabular-nums">{missed}</p><p className="text-sm text-muted-foreground">Missed</p></div>
            </div>}
            {!mapMode&&<p className="text-xs text-muted-foreground">Each completed question counts once. Wrong attempts before getting it right do not count as missed.</p>}
          </>:<p role="status" className="rounded-lg border border-border p-3 text-sm text-muted-foreground">Round-by-round results are unavailable for this older server session. Your game points are shown below.</p>}
          {!spectator&&points!==undefined&&<div className="flex items-center justify-between border-t border-border pt-3 text-sm"><span className="text-muted-foreground">Game points</span><strong className="tabular-nums">{points.toLocaleString()}</strong></div>}
          {!canPlayAgain&&<p className="text-xs text-muted-foreground">Only the host can start another match.</p>}
          <div className={`grid gap-2 ${canPlayAgain?"min-[360px]:grid-cols-2":""}`}>
            <Button variant="outline" className="min-h-12 h-auto gap-2 whitespace-normal" onClick={onBackToLobby}><ArrowLeft size={17}/>Back to lobby</Button>
            {canPlayAgain&&<Button className="min-h-12 h-auto gap-2 whitespace-normal" onClick={onPlayAgain} autoFocus>Play again<ArrowRight size={17}/></Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
