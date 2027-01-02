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
