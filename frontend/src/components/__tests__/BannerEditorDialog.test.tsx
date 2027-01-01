import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {BannerEditorDialog} from '../BannerEditorDialog';
jest.mock('@/components/LottieRenderer',()=>({LottieRenderer:()=>null}));
test('banner editor preserves settings after save failure and accepts a retry',async()=>{
 const original=global.ResizeObserver;
 global.ResizeObserver=class {observe(){} unobserve(){} disconnect(){}} as typeof ResizeObserver;
 const save=jest.fn().mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce(undefined),close=jest.fn();
 try{
  render(<BannerEditorDialog open bannerUrl="https://example.invalid/banner.png" initialScale={1.5} initialOffsetX={24} initialOffsetY={-10} onSave={save} onClose={close}/>);
  fireEvent.click(screen.getByRole('button',{name:'Save Banner Layout'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Network unavailable'));
  expect(close).not.toHaveBeenCalled();
  expect(save).toHaveBeenLastCalledWith({scale:1.5,offsetX:24,offsetY:-10});
  fireEvent.click(screen.getByRole('button',{name:'Save Banner Layout'}));
  await waitFor(()=>expect(close).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenLastCalledWith({scale:1.5,offsetX:24,offsetY:-10});
 }finally{cleanup();global.ResizeObserver=original;}
});
