import { renderHook } from '@testing-library/react';
import { usePlayers } from '../usePlayers';
import type {GameState} from '@/types/game';
const base:GameState={status:'in_progress',current_round:1,total_rounds:10,time_remaining:15,game_mode:'FLAG',room_type:'PRIVATE',scores:{}};

describe('usePlayers', () => {
  it('should return empty array when no game state', () => {
    const { result } = renderHook(() => usePlayers({
      gameState: null,
      roomUpdate: null,
      username: 'testUser'
    }));

    expect(result.current.players).toEqual([]);
  });

  it('should transform game state scores to players array', () => {
    const gameState = {
      ...base,
      scores: { player1: 100, player2: 50 },
      player_colors: { player1: '#ff0000', player2: '#00ff00' }
    };

    const { result } = renderHook(() => usePlayers({
      gameState,
      roomUpdate: null,
      username: 'player1'
    }));

    expect(result.current.players).toHaveLength(2);
    expect(result.current.players[0].name).toBe('player1');
    expect(result.current.players[0].score).toBe(100);
    expect(result.current.players[0].isLeader).toBe(true);
    expect(result.current.players[0].isYou).toBe(true);
  });

  it('should sort players by score descending', () => {
    const gameState = {
      ...base,
      scores: { player1: 50, player2: 100, player3: 75 }
    };

    const { result } = renderHook(() => usePlayers({
      gameState,
      roomUpdate: null,
      username: 'player1'
    }));

    expect(result.current.players[0].score).toBe(100);
    expect(result.current.players[1].score).toBe(75);
    expect(result.current.players[2].score).toBe(50);
  });
});

it('keeps host identity separate from tied leaders and counts map claims in countries',()=>{
  const {result}=renderHook(()=>usePlayers({gameState:{...base,game_mode:'WORLD_MAP', scores:{Bob:20,Alice:20,Host:10},painted_countries:{FR:'Bob',IN:'Alice',US:'Bob',JP:'Alice',CA:'Host'}},roomUpdate:{players:['Bob','Alice','Host'],current_count:3,status:'in_progress',current_round:1,owner:'Host'},username:'Alice'}));
  expect(result.current.players.map(p=>[p.name,p.score,p.isLeader,p.isHost])).toEqual([['Alice',2,true,false],['Bob',2,true,false],['Host',1,false,true]]);
});
