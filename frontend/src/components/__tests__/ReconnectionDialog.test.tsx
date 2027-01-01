import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReconnectionDialog } from '../ReconnectionDialog';

describe('Reconnect dialog', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('does not close a new connection attempt when an older success timer expires', () => {
    const done = jest.fn();
    const { rerender } = render(<ReconnectionDialog isReconnecting onReconnected={done}/>);
    rerender(<ReconnectionDialog isReconnecting={false} onReconnected={done}/>);
    act(() => jest.advanceTimersByTime(500));
    rerender(<ReconnectionDialog isReconnecting onReconnected={done}/>);
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('Reconnecting…')).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
  });

  it('releases the pending timer when Continue is used', () => {
    const done = jest.fn();
    const { rerender } = render(<ReconnectionDialog isReconnecting onReconnected={done}/>);
    rerender(<ReconnectionDialog isReconnecting={false} onReconnected={done}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    act(() => jest.advanceTimersByTime(1500));
    expect(done).toHaveBeenCalledTimes(1);
  });
});
