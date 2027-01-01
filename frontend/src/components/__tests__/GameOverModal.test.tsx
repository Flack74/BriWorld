import { render, fireEvent, screen } from '@testing-library/react';
import { GameOverModal } from '../GameOverModal';

describe('GameOverModal', () => {
  const mockProps = {
    show: true, gameStats: { correct: 8, incorrect: 2 }, totalRounds: 10,
    onPlayAgain: jest.fn(), onBackToLobby: jest.fn()
  };
  it('does not render when show is false', () => {
    render(<GameOverModal {...mockProps} show={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('renders game stats correctly', () => {
    render(<GameOverModal {...mockProps} />);
    expect(screen.getByLabelText('8 of 10')).toBeTruthy();
    expect(screen.getByText('Correct').parentElement?.textContent).toContain('8');
    expect(screen.getByText('Missed').parentElement?.textContent).toContain('2');
  });
  it('never presents six outcomes for five completed rounds', () => {
    render(<GameOverModal {...mockProps} totalRounds={5} gameStats={{correct:4,incorrect:2}} points={320}/>);
    expect(screen.getByLabelText('4 of 5')).toBeTruthy();
    expect(screen.getByText('Missed').parentElement?.textContent).toContain('1');
    expect(screen.getByText('320')).toBeTruthy();
  });
  it('keeps World Map results distinct from quiz misses',()=>{
    render(<GameOverModal {...mockProps} mapMode totalRounds={197} gameStats={{correct:8,incorrect:0}}/>);
    expect(screen.getByText('Countries claimed')).toBeTruthy();
    expect(screen.queryByText('Missed')).toBeNull();
  });
  it('never attributes missed rounds to a spectator', () => {
    render(<GameOverModal {...mockProps} spectator canPlayAgain={false} points={0}/>);
    expect(screen.getByText('You watched this match as a spectator.')).toBeTruthy();
    expect(screen.queryByText('Missed')).toBeNull();
    expect(screen.queryByText('Game points')).toBeNull();
  });
  it('does not offer rematch to a nonhost', () => {
    render(<GameOverModal {...mockProps} canPlayAgain={false}/>);
    expect(screen.queryByRole('button',{name:/play again/i})).toBeNull();
    expect(screen.getByText('Only the host can start another match.')).toBeTruthy();
  });
  it('does not claim fictional totals for an older server session', () => {
    render(<GameOverModal {...mockProps} resultsAvailable={false} points={320}/>);
    expect(screen.queryByText('Missed')).toBeNull();
    expect(screen.getByText('320')).toBeTruthy();
  });
  it('calls play again', () => {
    render(<GameOverModal {...mockProps} />);
    fireEvent.click(screen.getByRole('button',{name:/Play Again/i}));
    expect(mockProps.onPlayAgain).toHaveBeenCalledTimes(1);
  });
  it('calls back to lobby', () => {
    render(<GameOverModal {...mockProps} />);
    fireEvent.click(screen.getByRole('button',{name:/Back to Lobby/i}));
    expect(mockProps.onBackToLobby).toHaveBeenCalledTimes(1);
  });
});
