import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import SnapshotSwitch from './SnapshotSwitch';
import { SNAPSHOT_VARIANTS, SNAPSHOT_SCENES, isSnapshotScene, SnapshotPropThumb, SnapshotSceneArt, type SnapshotProp } from './SnapshotSwitchArt';
import type { PartySnapshot } from './types';

const objects:SnapshotProp[]=[
  {id:'moon',label:'Moon',variant:0},{id:'telescope',label:'Telescope',variant:1},
  {id:'globe',label:'Planet model',variant:0},{id:'books',label:'Books',variant:2},
  {id:'thermos',label:'Flask',variant:1},{id:'star',label:'Star chart',variant:1},
  {id:'chest',label:'Specimen box',variant:1},{id:'clock',label:'Clock',variant:1},
];
const state=(stage:string,data:Record<string,unknown>={},phase:PartySnapshot['phase']='playing'):PartySnapshot=>({
  round:1,total:4,phase,title:'Snapshot Switch',instruction:'Study',scores:{Ada:0,Bex:0},locked:[],data:{stage,scene:'observatory',scene_name:'Starlight Observatory',objects,change_count:2,...data}
});
test('each authored prop offers three non-color-only described variants',()=>{
  expect(Object.keys(SNAPSHOT_VARIANTS)).toHaveLength(56);
  for(const variants of Object.values(SNAPSHOT_VARIANTS)){
    expect(new Set(variants).size).toBe(3);
  }
});
test('all prop variants change actual geometry rather than only color',()=>{
  for (const id of Object.keys(SNAPSHOT_VARIANTS)) {
    const signatures = [0,1,2].map(variant => {
      const {container,unmount} = render(<SnapshotPropThumb object={{id,label:id,variant}}/>);
      const attrs = ['d','x','y','width','height','cx','cy','r','rx','ry','x1','y1','x2','y2','points','transform'];
      const signature = Array.from(container.querySelectorAll('path,rect,ellipse,circle,line,polygon,polyline,g')).filter(node=>!node.closest('defs')).map(node=>[node.tagName,...attrs.map(attr=>node.getAttribute(attr))].join(':')).join('|');
      unmount(); return signature;
    });
    if(new Set(signatures).size!==3) throw new Error(`Non-distinct variant geometry: ${id}`);
  }
  expect(SNAPSHOT_SCENES).toHaveLength(8);
  expect(SNAPSHOT_SCENES.every(isSnapshotScene)).toBe(true);
});
test('observe stage shows only the visible scene and Ready sends the proper command',()=>{
  const send=jest.fn();
  render(<SnapshotSwitch state={state('observe')} username="Ada" onAction={send} timeRemaining={18}/>);
  expect(screen.getByRole('img',{name:'Moon: Crescent moon'})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/Select Moon/})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Ready for the switch'}));
  expect(send).toHaveBeenCalledWith({kind:'ready'});
});
test('finding stage lets both artwork and notebook select actual props, pin once and lock exactly two distinct objects',()=>{
  const send=jest.fn();
  const current=state('find');
  const {rerender}=render(<SnapshotSwitch state={current} username="Ada" onAction={send} timeRemaining={45}/>);
  const lock=screen.getByRole('button',{name:'Lock observations'});
  expect(lock).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:/Select Moon/}));
  expect(lock).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Books: Four upright books'}));
  fireEvent.click(screen.getByRole('button',{name:'Pin Books'}));
  expect(send).toHaveBeenCalledWith({kind:'pin',choice:'books'});
  fireEvent.click(lock);
  expect(send).toHaveBeenCalledWith({kind:'lock',choices:['moon','books']});
  current.locked=['Ada'];current.data.own_choices=['moon','books'];current.data.own_pin='books';
  rerender(<SnapshotSwitch state={current} username="Ada" onAction={send} timeRemaining={20}/>);
  expect(screen.getByRole('button',{name:'Locked in'})).toBeDisabled();
  expect(screen.getByRole('button',{name:/Select Moon/})).toHaveAttribute('aria-pressed','true');
});
test('after reveal can compare both frames and verified server-scored changes',()=>{
  const after=objects.map(o=>o.id==='moon'?{...o,variant:2}:o.id==='clock'?{...o,variant:0}:o);
  render(<SnapshotSwitch state={state('reveal',{objects:after,before:objects,changed:['moon','clock'],results:[{player:'Ada',choices:['moon','clock'],hits:2,points:120}]},'reveal')} username="Ada" onAction={jest.fn()} timeRemaining={10}/>);
  expect(screen.getByText('+120')).toBeInTheDocument();
  expect(screen.getByRole('img',{name:'Moon: Full moon'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show before snapshot'}));
  expect(screen.getByRole('img',{name:'Moon: Crescent moon'})).toBeInTheDocument();
});

test('a third suspect never silently erases a selected clue and pin follows the actual selection',()=>{
 const send=jest.fn();render(<SnapshotSwitch state={state('find')} username="Ada" onAction={send} timeRemaining={45}/>);
 const pick=(name:RegExp)=>screen.getByRole('button',{name});
 fireEvent.click(pick(/^Select Moon:/));
 fireEvent.click(pick(/^Select Books:/));
 fireEvent.click(pick(/^Select Clock:/));
 expect(screen.getByText('Remove one pick first.')).toBeInTheDocument();
 expect(pick(/^Select Moon:/)).toHaveAttribute('aria-pressed','true');
 expect(pick(/^Select Books:/)).toHaveAttribute('aria-pressed','true');
 expect(pick(/^Select Clock:/)).toHaveAttribute('aria-pressed','false');
 fireEvent.click(pick(/^Select Books:/));expect(screen.getByRole('button',{name:'Pin Moon'})).toBeEnabled();
 fireEvent.click(pick(/^Select Moon:/));expect(screen.getByRole('button',{name:'Select an object to pin'})).toBeDisabled();
});

test('keyboard navigation follows the visual row and confirm locks rather than toggles',()=>{
 const send=jest.fn();render(<SnapshotSwitch state={state('find')} username="Ada" onAction={send} timeRemaining={45}/>);
 const moon=screen.getByRole('button',{name:'Moon: Crescent moon'});
 const books=screen.getByRole('button',{name:'Books: Four upright books'});
 moon.focus();fireEvent.keyDown(moon,{code:'ArrowLeft'});expect(books).toHaveFocus();
 fireEvent.keyDown(books,{code:'Enter'});expect(screen.getByText('Select two objects before confirming.')).toBeInTheDocument();
 fireEvent.keyDown(books,{code:'Space'});fireEvent.keyDown(books,{code:'ArrowRight'});expect(moon).toHaveFocus();
 fireEvent.keyDown(moon,{code:'KeyE'});fireEvent.keyDown(moon,{code:'Enter'});
 expect(send).toHaveBeenCalledWith({kind:'lock',choices:['books','moon']});
});

test('reveal explains a partial guess and timeout, and never credits a missing lock',()=>{
 const after=objects.map(o=>o.id==='moon'||o.id==='clock'?{...o,variant:(o.variant+1)%3}:o);
 render(<SnapshotSwitch state={state('reveal',{objects:after,before:objects,changed:['moon','clock'],results:[
  {player:'Ada',choices:['moon','books'],hits:1,points:50},{player:'Bex',choices:null,hits:0,points:0}
 ]},'reveal')} username="Ada" onAction={jest.fn()} timeRemaining={10}/>);
 expect(screen.getByText('Moon · changed')).toBeInTheDocument();
 expect(screen.getByText('Books · unchanged')).toBeInTheDocument();
 expect(screen.getByText('Missed: Clock')).toBeInTheDocument();
 expect(screen.getByText('No observations locked')).toBeInTheDocument();
});

test('malformed or duplicate props fail closed until valid state arrives',()=>{
 const send=jest.fn();const valid=state('observe');
 const {rerender}=render(<SnapshotSwitch state={state('observe',{objects:[null,...objects.slice(1)]})} username="Ada" onAction={send} timeRemaining={18}/>);
 expect(screen.getByRole('button',{name:'Ready for the switch'})).toBeDisabled();
 expect(screen.getByText(/Waiting for the full photograph/)).toBeInTheDocument();
 rerender(<SnapshotSwitch state={state('observe',{objects:[objects[1],...objects.slice(1)]})} username="Ada" onAction={send} timeRemaining={16}/>);
 expect(screen.getByRole('button',{name:'Ready for the switch'})).toBeDisabled();
 rerender(<SnapshotSwitch state={valid} username="Ada" onAction={send} timeRemaining={15}/>);
 expect(screen.getByRole('button',{name:'Ready for the switch'})).toBeEnabled();
});

test('photographs share one gradient palette with no broken or duplicate local IDs',()=>{
 const {container,rerender}=render(<SnapshotSceneArt scene="observatory" objects={objects}/>);
 const svg=container.querySelector('svg')!;
 const local=Array.from(svg.querySelectorAll('[id]')).map(n=>n.id);
 expect(new Set(local).size).toBe(local.length);
 // Seven shared pigments + five backdrop gradients + one pattern rather
 // than eight independent copies of the palette.
 expect(svg.querySelectorAll('linearGradient')).toHaveLength(11);
 for(const node of svg.querySelectorAll('[fill],[stroke]')){
  for(const attr of ['fill','stroke']){
   const value=node.getAttribute(attr);
   if(value?.startsWith('url(#'))expect(local).toContain(value.slice(5,-1));
  }
 }
 const firstArt=svg.querySelector('[data-object-id="moon"]');
 rerender(<SnapshotSceneArt scene="observatory" objects={objects.map(o=>({...o}))} selected={['moon']}/>);
 expect(svg.querySelector('[data-object-id="moon"]')).toBe(firstArt);
 expect(svg.querySelectorAll('linearGradient')).toHaveLength(11);
});
