import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { SignalGarden } from './SignalGarden';
import type { PartySnapshot } from './types';

function garden(): PartySnapshot {
  const tiles: string[] = Array.from({ length:36 }, (_,i) => (i + Math.floor(i/6)) % 2 === 0 ? 'star' : 'moon');
  tiles[0] = tiles[1] = 'leaf';
  return { round:1, total:6, phase:'playing', title:'Signal Garden', instruction:'', scores:{ Alice:0,Bob:0 }, locked:[], data:{size:6,tiles} };
}
test('selects an entire cluster before submitting one canonical server action', () => {
  const send = jest.fn();
  render(<SignalGarden state={garden()} username="Alice" onAction={send} timeRemaining={30} />);
  const lock = screen.getByRole('button',{name:'Lock cluster'});
  expect(lock).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:/Leaf, row 1, column 2/}));
  expect(screen.getByRole('button',{name:/Leaf, row 1, column 1/})).toHaveAttribute('aria-pressed','true');
  expect(lock).toBeEnabled();
  fireEvent.click(lock);
  expect(send).toHaveBeenCalledWith({kind:'claim',choice:'1'});
});
test('locked reconnect restores private cluster and disables repeated claims', () => {
  const state = garden();state.locked=['Alice'];state.data.own_cluster=[0,1];
  const send = jest.fn();render(<SignalGarden state={state} username="Alice" onAction={send} timeRemaining={15} />);
  expect(screen.getByRole('button',{name:/Leaf, row 1, column 1/})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('button',{name:'Locked in'})).toBeDisabled();
  expect(send).not.toHaveBeenCalled();
});
test('spectator cannot claim and collision reveal displays split points', () => {
  const state = garden();const send = jest.fn();
  const {rerender}=render(<SignalGarden state={state} username="Watcher" onAction={send} timeRemaining={15} />);
  expect(screen.getByRole('button',{name:/Leaf, row 1, column 1/})).toBeDisabled();
  state.phase='reveal';state.data.harvested=[0,1];state.data.reveals=[{player:'Alice',cells:[0,1],points:10,claimants:2},{player:'Bob',cells:[0,1],points:10,claimants:2}];
  rerender(<SignalGarden state={state} username="Watcher" onAction={send} timeRemaining={7} />);
  expect(screen.getAllByText('2 tiles · split 2 ways')).toHaveLength(2);
  expect(screen.getAllByText('+10')).toHaveLength(2);
});

test('solo featured cluster previews exact bonus and reveals awarded points', () => {
  const state = garden();
  state.scores = { Alice:0 };
  state.data.featured_symbol='leaf';
  state.data.featured_bonus=25;
  const send = jest.fn();
  const {rerender} = render(<SignalGarden state={state} username="Alice" onAction={send} timeRemaining={30} />);
  expect(screen.getByText('Featured: Leaf')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Leaf, row 1, column 2, cluster of 2, featured bonus 25 points/}));
  expect(screen.getByText('45')).toBeInTheDocument();
  expect(screen.getByText(/Includes \+25 featured bonus/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Lock cluster'}));
  expect(send).toHaveBeenCalledWith({kind:'claim',choice:'1'});
  state.phase='reveal';
  state.data.own_cluster=[0,1];
  state.data.harvested=[0,1];
  state.data.reveals=[{player:'Alice',cells:[0,1],points:45,claimants:1,bonus:25}];
  rerender(<SignalGarden state={state} username="Alice" onAction={send} timeRemaining={7} />);
  expect(screen.getByText('2 tiles · +25 featured bonus')).toBeInTheDocument();
  expect(screen.getByText('+45')).toBeInTheDocument();
});

test('arrow navigation skips unplayable tiles and does not wrap to a new row', () => {
  const state = garden();
  const tiles = state.data.tiles as string[];
  tiles[3] = tiles[4] = tiles[5] = 'drop';
  tiles[6] = tiles[7] = 'sun';
  render(<SignalGarden state={state} username="Alice" onAction={jest.fn()} timeRemaining={30}/>);
  const start = screen.getByRole('button', { name: /Leaf, row 1, column 2/ });
  const next = screen.getByRole('button', { name: /Drop, row 1, column 4/ });
  const end = screen.getByRole('button', { name: /Drop, row 1, column 6/ });
  start.focus();
  fireEvent.keyDown(start, { key: 'ArrowRight' });
  expect(next).toHaveFocus();
  end.focus();
  fireEvent.keyDown(end, { key: 'ArrowRight' });
  expect(end).toHaveFocus();
});

test('timed-out player has no claim at reveal or match completion', () => {
  const state=garden(); state.phase='reveal'; state.data.reveals=[{player:'Alice',cells:null,points:0,claimants:0},{player:'Bob',cells:null,points:0,claimants:0}];
  const {rerender}=render(<SignalGarden state={state} username="Alice" onAction={jest.fn()} timeRemaining={7}/>);
  expect(screen.getAllByText('No claim')).toHaveLength(2);
  state.phase='done';
  rerender(<SignalGarden state={state} username="Alice" onAction={jest.fn()} timeRemaining={0}/>);
  expect(screen.getByText('Garden complete')).toBeInTheDocument();
  expect(screen.getAllByText('No claim')).toHaveLength(2);
});
