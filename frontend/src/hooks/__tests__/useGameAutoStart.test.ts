import { act, renderHook } from '@testing-library/react';
import { useGameAutoStart } from '../useGameAutoStart';
import type { GameState } from '@/types/game';
const waiting = { status: 'waiting', game_mode: 'FLAG' } as GameState;
const startGame = jest.fn();
const setWSMapMode = jest.fn();
describe('game auto-start', () => {
  beforeEach(() => { jest.useFakeTimers(); startGame.mockClear(); });
  afterEach(() => jest.useRealTimers());
  it('retries when a disconnect interrupts the scheduled start', () => {
    const { rerender } = renderHook(({ isConnected }) => useGameAutoStart({
      isConnected, gameState: waiting, roomUpdate: null, gameMode: 'FLAG',
      roomType: 'SINGLE', username: 'Alice', startGame, setWSMapMode,
    }), { initialProps: { isConnected: true } });
    act(() => jest.advanceTimersByTime(100));
    rerender({ isConnected: false });
    act(() => jest.advanceTimersByTime(300));
    expect(startGame).not.toHaveBeenCalled();
    rerender({ isConnected: true });
    act(() => jest.advanceTimersByTime(300));
    expect(startGame).toHaveBeenCalledTimes(1);
  });
  it('does not issue another start for an unchanged waiting snapshot', () => {
    const { rerender } = renderHook(({ gameState }) => useGameAutoStart({
      isConnected: true, gameState, roomUpdate: null, gameMode: 'FLAG',
      roomType: 'SINGLE', username: 'Alice', startGame, setWSMapMode,
    }), { initialProps: { gameState: waiting } });
    act(() => jest.advanceTimersByTime(300));
    rerender({ gameState: { ...waiting } });
    act(() => jest.advanceTimersByTime(300));
    expect(startGame).toHaveBeenCalledTimes(1);
  });
});
