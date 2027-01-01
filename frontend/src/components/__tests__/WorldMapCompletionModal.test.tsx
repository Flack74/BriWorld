import { render, screen } from '@testing-library/react';
import { WorldMapCompletionModal } from '../WorldMapCompletionModal';
import type { LeaderboardPlayer } from '@/types/game';

const player = (name: string, score: number): LeaderboardPlayer => ({
  id: name, name, score, isYou: false, isLeader: false,
  color: 'opponent', avatar: name[0],
});
const players = [player('A', 45), player('B', 45), player('C', 40), player('D', 30), player('E', 27), player('F', 10)];
const actions = { onPlayAgain: jest.fn(), onBackToLobby: jest.fn() };

it('shows all six participants and gives tied leaders equal rank without claiming sole ownership', () => {
  render(<WorldMapCompletionModal show players={players} roomType="PRIVATE" username="B" {...actions} />);
  expect(screen.getByRole('dialog', { name: 'You Finished 1st' })).toBeTruthy();
  expect(screen.getByText('You Finished 1st')).toBeTruthy();
  expect(screen.getAllByText('1st place')).toHaveLength(2);
  expect(screen.getByText('F')).toBeTruthy();
  expect(screen.queryByText('Every last country is yours. The map is complete.')).toBeNull();
});

it('does not declare a spectator the winner', () => {
  render(<WorldMapCompletionModal show players={players} roomType="PUBLIC" username="watcher" {...actions} />);
  expect(screen.getByText('World Map Complete')).toBeTruthy();
  expect(screen.queryByText('You Conquered The World')).toBeNull();
});

it('does not offer a restart to guests without owner permission', () => {
  render(<WorldMapCompletionModal show players={players} roomType="PRIVATE" username="B" canPlayAgain={false} {...actions} />);
  expect(screen.queryByRole('button', { name: 'Play Again' })).toBeNull();
  expect(screen.getByText('The room owner can start another game.')).toBeTruthy();
});
