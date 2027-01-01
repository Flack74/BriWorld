import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import SketchRelay, { decodeSketch, encodeSketch } from './SketchRelay';
import type { PartySnapshot } from './types';

beforeAll(() => {
  jest.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(() => ({
    imageSmoothingEnabled: false,fillStyle:'',strokeStyle:'',lineWidth:1,fillRect:jest.fn(),strokeRect:jest.fn()
  }) as never);
});
afterAll(()=>jest.restoreAllMocks());

const state=(data:Record<string,unknown>,phase:PartySnapshot['phase']='playing'):PartySnapshot=>({
  round:1,total:2,phase,title:'Sketch Relay',instruction:'Play',scores:{Ada:0,Bex:0,Cai:0},locked:[],data
});
test('compact 48 by 32 drawing encodes to six bounded parser-safe chunks and round trips all palette indexes',()=>{
  const pixels=new Uint8Array(48*32);
  pixels.forEach((_,i)=>pixels[i]=i%8);
  const encoded=encodeSketch(pixels);
  expect(encoded).toHaveLength(6);
  expect(encoded.every(part=>part.length===128&&/^[A-Za-z0-9_-]+$/.test(part))).toBe(true);
  expect(decodeSketch(encoded.join(''))).toEqual(pixels);
  expect(decodeSketch('broken')).toEqual(new Uint8Array(48*32));
  expect(encodeSketch(new Uint8Array(10))).toEqual([]);
});
test('draw editor accepts user keyboard strokes and transmits their real encoded drawing only once',()=>{
  const send=jest.fn();
  const {rerender}=render(<SketchRelay state={state({stage:'draw',step:1,steps:3,prompt:'A smiling fox'})} username="Ada" onAction={send} timeRemaining={60}/>);
  const submit=screen.getByRole('button',{name:'Pass drawing'});
  expect(submit).toBeDisabled();
  const pad=screen.getByRole('application');
  fireEvent.keyDown(pad,{code:'Space'});
  expect(submit).toBeEnabled();
  fireEvent.keyDown(pad,{code:'ArrowRight',shiftKey:true});
  fireEvent.click(submit);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0].kind).toBe('draw');
  expect(decodeSketch(send.mock.calls[0][0].choices.join('')).some(x=>x===1)).toBe(true);
  const locked=state({stage:'draw',step:1,steps:3,prompt:'A smiling fox',own:{kind:'drawing',drawing:send.mock.calls[0][0].choices.join('')}});
  locked.locked=['Ada'];
  rerender(<SketchRelay state={locked} username="Ada" onAction={send} timeRemaining={53}/>);
  expect(screen.getByText('Drawing passed!')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Pass drawing'})).not.toBeInTheDocument();
});
test('only a participant sees a private prompt and captions submit as text',()=>{
  const send=jest.fn();
  const data={stage:'guess',step:2,steps:3,input:{kind:'drawing',drawing:'A'.repeat(768)}};
  const {rerender}=render(<SketchRelay state={state(data)} username="Ada" onAction={send} timeRemaining={25}/>);
  expect(screen.getByRole('button',{name:'Pass caption'})).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox',{name:'Your caption'}),{target:{value:'A strange fox'}});
  fireEvent.click(screen.getByRole('button',{name:'Pass caption'}));
  expect(send).toHaveBeenCalledWith({kind:'caption',text:'A strange fox'});
  rerender(<SketchRelay state={state({stage:'draw',step:1,steps:3,prompt:'Invisible clue'})} username="Watcher" onAction={send} timeRemaining={30}/>);
  expect(screen.queryByText('Invisible clue')).not.toBeInTheDocument();
  expect(screen.getByText('Behind the scenes')).toBeInTheDocument();
});
test('gallery voting excludes own chain and reveals author and actual points only during reveal',()=>{
  const send=jest.fn();
  const gallery=[{id:'film-01',prompt:'First clue',entries:[{kind:'caption',text:'funny'}]}, {id:'film-02',prompt:'Second clue',entries:[{kind:'caption',text:'different'}]}];
  const {rerender}=render(<SketchRelay state={state({stage:'vote',step:3,steps:3,gallery,own_chain:'film-01'})} username="Ada" onAction={send} timeRemaining={40}/>);
  expect(screen.getByRole('button',{name:'Vote for this relay'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Film 02'}));
  fireEvent.click(screen.getByRole('button',{name:'Vote for this relay'}));
  expect(send).toHaveBeenCalledWith({kind:'vote',choice:'film-02'});
  gallery[1].entries[0]= {...gallery[1].entries[0], by:'Cai'} as typeof gallery[number]['entries'][number];
  rerender(<SketchRelay state={state({stage:'reveal',gallery,round_points:{Ada:60}},'reveal')} username="Ada" onAction={send} timeRemaining={7}/>);
  expect(screen.getByText('Cai')).toBeInTheDocument();
  expect(screen.getByText('+60 points this round')).toBeInTheDocument();
});
