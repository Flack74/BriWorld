import { ArrowLeft, ArrowRight, Globe2, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { LeaderboardPlayer } from '@/types/game';

interface WorldMapCompletionModalProps {
  show: boolean;
  players: LeaderboardPlayer[];
  username: string;
  roomType: 'SINGLE' | 'PRIVATE' | 'PUBLIC';
  onPlayAgain: () => void;
  canPlayAgain?: boolean;
  onBackToLobby: () => void;
}

function getOrdinal(rank: number) {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  return `${rank}${['th', 'st', 'nd', 'rd'][rank % 10] ?? 'th'}`;
}

export function WorldMapCompletionModal({
  show, players, username, roomType, onPlayAgain, canPlayAgain = true, onBackToLobby,
}: WorldMapCompletionModalProps) {
  if (!show) return null;
  const standings = [...players].sort((a, b) => b.score - a.score);
  const ownPlayer = standings.find(player => player.name === username);
  const rank = ownPlayer ? standings.filter(player => player.score > ownPlayer.score).length + 1 : undefined;
  const soloWin = roomType === 'SINGLE' && rank === 1;
  const title = soloWin ? 'You Conquered The World' : rank === undefined ? 'World Map Complete' : `You Finished ${getOrdinal(rank)}`;
  const subtitle = soloWin ? 'Every last country is yours. The map is complete.'
    : ownPlayer ? `You claimed ${ownPlayer.score} countries. Together, the players completed the map.`
    : 'All countries have been claimed by the players.';
  return <Dialog open>
    <DialogContent hideClose aria-label="World Map results" onEscapeKeyDown={e => e.preventDefault()} onInteractOutside={e => e.preventDefault()}
      className="bw-result-dialog w-[calc(100%-24px)] max-w-lg max-h-[calc(100dvh-24px)] overflow-auto rounded-2xl border-border bg-card p-0 shadow-xl gap-0">
      <header className="border-b border-border px-5 py-5 sm:px-7">
        <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary"><Globe2 size={19}/> Atlas complete</p>
        <DialogTitle className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{title}</DialogTitle>
        <DialogDescription className="mt-2">{subtitle}</DialogDescription>
      </header>
      <div className="space-y-4 px-5 py-5 sm:px-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Final map progress</p><p className="mt-1 font-display text-3xl font-bold tabular-nums">197 <span className="text-lg text-muted-foreground">/ 197 countries</span></p></div>
          {rank !== undefined && <div className="text-right"><p className="text-xs text-muted-foreground">Your rank</p><strong className="text-2xl tabular-nums">{getOrdinal(rank)}</strong></div>}
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-primary" role="progressbar" aria-label="Map completion" aria-valuemin={0} aria-valuemax={197} aria-valuenow={197}/>
        <section aria-label="Final ranking">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Trophy className="size-4 text-primary"/> World Map Standings</h3>
          <ol className="divide-y rounded-xl border border-border">
            {standings.map(player => {
              const place = standings.filter(other => other.score > player.score).length + 1;
              return <li key={player.id} className={`flex items-center gap-3 px-3 py-2.5 first:rounded-t-xl last:rounded-b-xl ${player.name === username ? 'bg-primary/5' : ''}`}>
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg font-bold tabular-nums ${place === 1 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`} aria-label={`${getOrdinal(place)} place`}>{place}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{player.name}{player.name === username ? ' · You' : ''}</p>
                  <p className="text-xs text-muted-foreground">{getOrdinal(place)} place</p>
                </div>
                <div className="text-right"><p className="font-bold tabular-nums">{player.score}</p><p className="text-xs text-muted-foreground">Countries</p></div>
              </li>;
            })}
          </ol>
        </section>
        {!canPlayAgain && <p className="text-sm text-muted-foreground">The room owner can start another game.</p>}
        <div className={`grid gap-2 ${canPlayAgain ? 'min-[360px]:grid-cols-2' : ''}`}>
          <Button variant="outline" className="min-h-12 h-auto gap-2 whitespace-normal" onClick={onBackToLobby}><ArrowLeft size={17}/>Back To Lobby</Button>
          {canPlayAgain && <Button className="min-h-12 h-auto gap-2 whitespace-normal" onClick={onPlayAgain}>Play Again<ArrowRight size={17}/></Button>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
