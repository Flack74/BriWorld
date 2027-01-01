import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {AvatarEditorDialog} from '../AvatarEditorDialog';

test('failed uploads preserve the crop and allow retry',async()=>{
 const originalImage=global.Image;
 const originalResize=global.ResizeObserver;
 global.ResizeObserver=class {observe(){} unobserve(){} disconnect(){}} as typeof ResizeObserver;
 const create=URL.createObjectURL, revoke=URL.revokeObjectURL;
 const width=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'clientWidth');
 const height=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'clientHeight');
 const ctx={beginPath:jest.fn(),arc:jest.fn(),clip:jest.fn(),drawImage:jest.fn()};
 const context=jest.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as never);
 const blob=jest.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(callback=>callback(new Blob(['fixture'],{type:'image/png'})));
 Object.defineProperty(HTMLElement.prototype,'clientWidth',{configurable:true,get:()=>240});
 Object.defineProperty(HTMLElement.prototype,'clientHeight',{configurable:true,get:()=>240});
 URL.createObjectURL=jest.fn(()=> 'blob:fixture');URL.revokeObjectURL=jest.fn();
 class FakeImage {
  naturalWidth=480;naturalHeight=240;onload:()=>void=()=>{};
  set src(_value:string){queueMicrotask(()=>this.onload());}
 }
 global.Image=FakeImage as unknown as typeof Image;
 const save=jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),close=jest.fn();
 try{
  render(<AvatarEditorDialog open file={new File(['fixture'],'photo.png',{type:'image/png'})} onClose={close} onSave={save}/>);
  fireEvent.click(screen.getByRole('button',{name:'Save Avatar'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Your crop is preserved'));
  expect(close).not.toHaveBeenCalled();expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'Save Avatar'}));
  await waitFor(()=>expect(close).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledTimes(2);
  expect(ctx.drawImage).toHaveBeenCalled();
 }finally{
  cleanup();global.ResizeObserver=originalResize;global.Image=originalImage;URL.createObjectURL=create;URL.revokeObjectURL=revoke;
  if(width)Object.defineProperty(HTMLElement.prototype,'clientWidth',width);
  if(height)Object.defineProperty(HTMLElement.prototype,'clientHeight',height);
  context.mockRestore();blob.mockRestore();
 }
});
