import '@testing-library/jest-dom';
import {fireEvent,render,screen} from '@testing-library/react';
import Tumblewood from './Tumblewood';
import type {PartySnapshot} from './types';
jest.mock('./TumblewoodScene',()=>({__esModule:true,default:()=> <div>Model scene</div>}));
const fixture=():PartySnapshot=>{
 const board=Array(25).fill('grass');board[22]='gate';board[0]='rock';
 return {round:1,total:3,phase:'playing',title:'Tumblewood',instruction:'',scores:{Ranger:0,Friend:0},locked:[],data:{size:5,gate:22,board,terrain:[],stock:{path:8,tree:3,flowers:3,pond:2,bench:3,kiosk:2},guests:[],weather:'morning',budget:16,budget_remaining:16,reachable:[22],accessible:[],owners:{},revision:0,preview:{visits:[],earned:0,bonus:0,guests_happy:0,connected_paths:0}}};
};
test('places one selected piece using canonical action, prevents repeat before receipt',()=>{
 const send=jest.fn();render(<Tumblewood state={fixture()} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 fireEvent.click(screen.getByRole('button',{name:'Tree, 3 left'}));
 fireEvent.click(screen.getByRole('button',{name:'Meadow, row 4, tile 3'}));
 const place=screen.getByRole('button',{name:'Place Tree'});
 expect(place).toBeEnabled();fireEvent.click(place);
 expect(send).toHaveBeenCalledWith({kind:'place',choice:'tree',number:17});
 expect(place).toBeDisabled();
});
test('invalid grass replacement, spectator and locked ranger cannot edit',()=>{
 const s=fixture(),send=jest.fn();
 const {rerender}=render(<Tumblewood state={s} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 fireEvent.click(screen.getByRole('button',{name:'Entrance, row 5, tile 3'}));
 expect(screen.getByRole('button',{name:'Place Path'})).toBeDisabled();
 rerender(<Tumblewood state={s} username="Watcher" onAction={send} timeRemaining={50}/>);
 expect(screen.getByRole('button',{name:'Open the gates'})).toBeDisabled();
 rerender(<Tumblewood state={{...s,locked:['Ranger']}} username="Ranger" onAction={send} timeRemaining={40}/>);
 expect(screen.getByRole('button',{name:'Gates opened'})).toBeDisabled();expect(send).not.toHaveBeenCalled();
});
test('keyboard movement respects bounds and supports interact key',()=>{
 const send=jest.fn();render(<Tumblewood state={fixture()} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 const zone=screen.getByLabelText(/Park editing area/);
 fireEvent.keyDown(zone,{code:'ArrowLeft',key:'ArrowLeft'});
 expect(screen.getByRole('button',{name:'Meadow, row 4, tile 2'})).toHaveAttribute('aria-pressed','true');
 fireEvent.keyDown(zone,{code:'KeyE',key:'e'});
 expect(send).toHaveBeenCalledWith({kind:'place',choice:'path',number:16});
});

test('quick-build sends a single touch placement before the authoritative receipt',()=>{
 localStorage.removeItem('briworld.tumblewood.quickPlace');
 const send=jest.fn(); render(<Tumblewood state={fixture()} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 const quick=screen.getByRole('button',{name:'Tap to build'});
 if(quick.getAttribute('aria-pressed')!=='true')fireEvent.click(quick);
 const tile=screen.getByRole('button',{name:'Meadow, row 4, tile 3'});
 fireEvent.click(tile,{detail:1});fireEvent.click(tile,{detail:1});
 expect(send).toHaveBeenCalledTimes(1);
 expect(send).toHaveBeenCalledWith({kind:'place',choice:'path',number:17});
 expect(tile).toHaveClass('tumblewood-tile-pending');
 localStorage.removeItem('briworld.tumblewood.quickPlace');
});

test('teammate revision cannot release pending placement; own receipt can',()=>{
 const s=fixture(),send=jest.fn();
 const {rerender}=render(<Tumblewood state={s} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 fireEvent.click(screen.getByRole('button',{name:'Place Path'}));
 const board=[...(s.data.board as string[])];board[18]='path';
 const friend={...s,data:{...s.data,board,owners:{18:'Friend'},revision:1,last_move:{player:'Friend',kind:'place',cell:18,tile:'path',revision:1}}};
 rerender(<Tumblewood state={friend} username="Ranger" onAction={send} timeRemaining={59}/>);
 expect(screen.getByText('Planting your piece…')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Building…'})).toBeDisabled();
 const after=[...board];after[17]='path';after[19]='tree';
 rerender(<Tumblewood state={{...friend,data:{...friend.data,board:after,owners:{17:'Ranger',18:'Friend',19:'Friend'},revision:3,own_move:{player:'Ranger',kind:'place',cell:17,tile:'path',revision:2},last_move:{player:'Friend',kind:'place',cell:19,tile:'tree',revision:3}}}} username="Ranger" onAction={send} timeRemaining={58}/>);
 expect(screen.getByRole('button',{name:'Remove selected piece'})).toBeEnabled();
 expect(send).toHaveBeenCalledTimes(1);
});
test('same-meadow conflict releases pending and explains the other ranger won',()=>{
 const s=fixture(),send=jest.fn();const {rerender}=render(<Tumblewood state={s} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));fireEvent.click(screen.getByRole('button',{name:'Place Path'}));
 const board=[...(s.data.board as string[])];board[17]='tree';
 rerender(<Tumblewood state={{...s,data:{...s.data,board,owners:{17:'Friend'},revision:1,last_move:{player:'Friend',kind:'place',cell:17,tile:'tree',revision:1}}}} username="Ranger" onAction={send} timeRemaining={59}/>);
 expect(screen.getByText('Another ranger just used that meadow. Choose a different tile.')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Remove selected piece'})).toBeDisabled();
 expect(send).toHaveBeenCalledTimes(1);
});

test('optional visitor guide highlights matching zones and reachable sites without sending an action',()=>{
 const s=fixture(),send=jest.fn();
 const g={id:'fern',name:'Fern',animal:'fox',wish:'Shade and rest',features:['tree','bench'],zone:'near',pair_distance:1};
 const board=[...(s.data.board as string[])];board[17]='path';board[16]='tree';
 s.data={...s.data,board,guests:[g],reachable:[22,17],accessible:[12,16,18,21,23],preview:{visits:[{guest:g,satisfied:false,points:15,detail:'Connect bench',feature_reached:[true,false]}],earned:15,bonus:0,guests_happy:0,connected_paths:1}};
 const {container}=render(<Tumblewood state={s} username="Ranger" onAction={send} timeRemaining={60}/>);
 fireEvent.click(screen.getByRole('button',{name:'Plan'}));
 fireEvent.click(screen.getAllByRole('button',{name:'Show Fern’s preferred area'})[0]);
 expect(container.querySelector('[data-cell="16"]')).toHaveAttribute('data-guided','reachable');
 expect(container.querySelector('[data-cell="24"]')).toHaveAttribute('data-guided','zone');
 expect(container.querySelector('[data-cell="3"]')).not.toHaveAttribute('data-guided');
 expect(container.querySelector('.tumblewood-guest-features span[data-reached="yes"]')).toHaveTextContent('Tree');
 expect(container.querySelector('.tumblewood-guest-features span[data-reached="no"]')).toHaveTextContent('Bench');
 fireEvent.click(screen.getByRole('button',{name:'Clear visitor area guide'}));
 expect(container.querySelector('[data-cell="16"]')).not.toHaveAttribute('data-guided');
 expect(send).not.toHaveBeenCalled();
});

test('partial positive reveal rewards progress and explains shared contribution without inventing points',()=>{
 const s=fixture();
 const g={id:'fern',name:'Fern',animal:'fox',wish:'Shade and rest',features:['tree','bench'],zone:'any',pair_distance:1};
 const board=[...(s.data.board as string[])];board[17]='path';board[16]='tree';
 const result={visits:[{guest:g,satisfied:false,points:15,detail:'Connect bench',feature_reached:[true,false]}],earned:15,bonus:0,guests_happy:0,connected_paths:1,contract:{satisfied:true,progress:1,target:4,detail:'1 / 4 path tiles used'}};
 render(<Tumblewood state={{...s,phase:'reveal',scores:{Ranger:15,Friend:15},data:{...s.data,board,guests:[g],owners:{17:'Ranger',16:'Friend'},reachable:[22,17],accessible:[16],preview:result,result,contract:{kind:'compact',title:'Small footprint',description:'Use at most 4 paths',target:4}}}} username="Ranger" onAction={jest.fn()} timeRemaining={10}/>);
 expect(screen.getByText('A lovely beginning')).toBeInTheDocument();
 expect(screen.getByText('1 partly delighted guest')).toBeInTheDocument();
 expect(screen.getByText('Your contribution')).toBeInTheDocument();
 expect(screen.getByText('1 retained piece · 1 on the connected route or reachable')).toBeInTheDocument();
 expect(screen.getByText('All guests needed')).toBeInTheDocument();
 expect(screen.getByText('15 total park points')).toBeInTheDocument();
});
