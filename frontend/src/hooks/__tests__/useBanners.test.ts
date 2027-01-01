import { act, renderHook } from '@testing-library/react';
import { useBanners } from '../useBanners';

const socket = () => {
  const target = new EventTarget();
  return { ws: target as unknown as WebSocket,
    send: (type: string, payload: unknown = {}) => target.dispatchEvent(new MessageEvent('message', {
      data: JSON.stringify({ type, payload }),
    })) };
};
describe('round feedback', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('does not display a timeout after a correct answer arriving in the same batch', () => {
    const { ws, send } = socket();
    const { result } = renderHook(() => useBanners({ ws, username: 'Alice' }));
    act(() => {
      send('round_started', { round_id: 1 });
      send('answer_submitted', { player: 'Alice', is_correct: true, country_name: 'India' });
      send('round_ended', { correct_answer: 'India' });
    });
    expect(result.current.showSuccessBanner).toBe(true);
    expect(result.current.lastAnswer?.country).toBe('India');
    expect(result.current.showTimeoutBanner).toBe(false);
  });

  it('clears previous feedback when a new round begins and cancels its old timer', () => {
    const { ws, send } = socket();
    const { result } = renderHook(() => useBanners({ ws, username: 'Alice' }));
    act(() => {
      send('round_started', { round_id: 1 });
      send('round_ended', { correct_answer: 'India' });
      jest.advanceTimersByTime(1000);
      send('round_started', { round_id: 2 });
      send('answer_submitted', { player: 'Alice', is_correct: true, country_name: 'Japan' });
      jest.advanceTimersByTime(1000);
    });
    expect(result.current.showTimeoutBanner).toBe(false);
    expect(result.current.lastAnswer?.country).toBe('Japan');
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.showSuccessBanner).toBe(false);
  });

  it('ignores stale round responses and authoritative results credit a missed feedback event', () => {
    const { ws, send } = socket();
    const { result } = renderHook(() => useBanners({ ws, username: 'Alice' }));
    act(() => {
      send('round_started', { round_id: 5 });
      send('answer_submitted', { player: 'Alice', is_correct: true, round_id: 4, country_name: 'India' });
      send('round_ended', { round_id: 4, correct_answer: 'India' });
      send('round_ended', { round_id: 5, correct_answer: 'Japan', answered: { Alice: true } });
    });
    expect(result.current.showSuccessBanner).toBe(false);
    expect(result.current.showTimeoutBanner).toBe(false);
  });

  it('respects an answered round received via reconnect snapshot', () => {
    const { ws, send } = socket();
    const { result } = renderHook(() => useBanners({ ws, username: 'Alice' }));
    act(() => {
      send('state_snapshot', { round_id: 3, round_active: true, answered: { Alice: true } });
      send('round_ended', { correct_answer: 'Japan' });
    });
    expect(result.current.showTimeoutBanner).toBe(false);
  });
});

it('shows an incorrect answer with the revealed country instead of a timeout',()=>{
 const {ws,send}=socket();
 const {result}=renderHook(()=>useBanners({ws,username:'Alice'}));
 act(()=>{
  send('round_started',{round_id:1});
  send('answer_submitted',{round_id:1,player:'Alice',is_correct:false});
  send('state_snapshot',{round_id:1,round_active:false,submitted:{Alice:true}});
  send('round_ended',{round_id:1,correct_answer:'Japan',submitted:{Alice:true},answered:{}});
 });
 expect(result.current.showErrorBanner).toBe(true);
 expect(result.current.errorCountry).toBe('Japan');
 expect(result.current.showTimeoutBanner).toBe(false);
});
