import { act, renderHook } from '@testing-library/react';
import { readBriViewport, useBriViewport } from '../useBriViewport';

const initialDescriptor = Object.getOwnPropertyDescriptor(window, 'visualViewport');
function viewport(width = 390, height = 844) {
  const target = Object.assign(new EventTarget(), { width, height, offsetTop: 0, offsetLeft: 0, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { value: target, configurable: true });
  return target;
}
describe('arena visual viewport', () => {
  afterEach(() => {
    if (initialDescriptor) Object.defineProperty(window, 'visualViewport', initialDescriptor);
    else Reflect.deleteProperty(window, 'visualViewport');
    jest.useRealTimers();
  });
  it('follows keyboard resize, pan-only changes, and blur restoration', () => {
    jest.useFakeTimers();
    const visual = viewport();
    const { result, unmount } = renderHook(() => useBriViewport());
    expect(result.current).toEqual({ width: 390, height: 844, top: 0, left: 0 });
    act(() => {
      Object.assign(visual, { height: 370, offsetTop: 200 });
      visual.dispatchEvent(new Event('resize'));
      jest.advanceTimersByTime(20);
    });
    expect(result.current).toEqual({ width: 390, height: 370, top: 200, left: 0 });
    act(() => {
      visual.offsetTop = 250;
      visual.dispatchEvent(new Event('scroll'));
      jest.advanceTimersByTime(20);
    });
    expect(result.current.top).toBe(250);
    act(() => {
      Object.assign(visual, { height: 844, offsetTop: 0 });
      visual.dispatchEvent(new Event('resize'));
      jest.advanceTimersByTime(20);
    });
    expect(result.current).toEqual({ width: 390, height: 844, top: 0, left: 0 });
    unmount();
  });
  it('uses ordinary window dimensions if visual viewport unavailable or pinch zoomed', () => {
    const visual = viewport();
    visual.scale = 2;
    expect(readBriViewport()).toEqual({ width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 });
    Reflect.deleteProperty(window, 'visualViewport');
    expect(readBriViewport()).toEqual({ width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 });
  });
});
