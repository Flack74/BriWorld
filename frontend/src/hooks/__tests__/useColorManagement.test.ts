import { act, renderHook } from '@testing-library/react';
import { useColorManagement } from '../useColorManagement';
import type { RoomUpdate } from '@/types/game';
const selectColor = jest.fn();
const roster: RoomUpdate = { players: ['Alice'], current_count: 1, current_round: 0, status: 'waiting' };
describe('map color selection', () => {
  beforeEach(() => { selectColor.mockClear(); sessionStorage.clear(); });
  it('does not open a mandatory picker for a spectator', () => {
    const { result } = renderHook(() => useColorManagement({
      isConnected: true, gameMode: 'WORLD_MAP', roomUpdate: roster, username: 'Guest',
      roomCode: 'room', selectColor,
    }));
    expect(result.current.showColorModal).toBe(false);
  });
  it('never traps an uncolored player behind the picker after the match finishes', () => {
    const { result } = renderHook(() => useColorManagement({
      isConnected: true, gameMode: 'WORLD_MAP', roomUpdate: { ...roster, status:'completed' },
      username: 'Alice', roomCode: 'room', selectColor,
    }));
    expect(result.current.showColorModal).toBe(false);
  });
  it('waits for server confirmation before closing and persisting a selection', () => {
    const { result, rerender } = renderHook(({ roomUpdate }) => useColorManagement({
      isConnected: true, gameMode: 'WORLD_MAP', roomUpdate, username: 'Alice',
      roomCode: 'room', selectColor,
    }), { initialProps: { roomUpdate: roster } });
    expect(result.current.showColorModal).toBe(true);
    act(() => result.current.handleColorSelect('#123456'));
    expect(selectColor).toHaveBeenCalledWith('#123456');
    expect(result.current.showColorModal).toBe(true);
    expect(sessionStorage.getItem('color_room_Alice')).toBeNull();
    rerender({ roomUpdate: { ...roster, player_colors: { Alice: '#123456' } } });
    expect(result.current.showColorModal).toBe(false);
    expect(result.current.selectedColor).toBe('#123456');
    expect(sessionStorage.getItem('color_room_Alice')).toBe('#123456');
  });
});
