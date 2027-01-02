import "@testing-library/jest-dom";
import {fireEvent,render,screen} from '@testing-library/react';
import GhostlightHotel from './GhostlightHotel';
import type {PartySnapshot} from './types';
import type {HotelSceneProps} from './GhostlightHotelScene';

// Rendering fallback is tested in a real browser. The deterministic DOM board
// here exercises UI action selection without relying on jsdom's nonexistent GPU.
jest.mock('./GhostlightHotelScene',()=>({
 __esModule:true,
 default:(p:HotelSceneProps)=><div>{Array.from({length:16},(_,i)=><button key={i} disabled={p.disabled} onClick={()=>p.onCell(i)} aria-label={'Tile '+i}>{i}</button>)}</div>,
 cellLabel:(i:number)=>String.fromCharCode(65+Math.floor(i/4))+(1+i%4),
 HotelPropIcon:()=>null
}));
const base=():PartySnapshot=>({round:1,total:3,phase:'playing',title:'Ghostlight Hotel',instruction:'',scores:{Mira:0,Niko:0,Tess:0,Kai:0},locked:[],data:{stage:'service',turn:1,turn_total:3,players:['Mira','Niko','Tess','Kai'],props:[{id:'lamp',name:'Golden Lantern',cell:0},{id:'bag',name:'Travel Satchel',cell:1}],fulfilled:0,request_total:3,log:[],reports:[],role:'bellhop',request:{prop:'lamp',name:'Golden Lantern',target:4}}});

test('move requires an adjacent empty tile and sends the server-authored prop ID',()=>{
 const send=jest.fn();render(<GhostlightHotel state={base()} username="Mira" onAction={send} timeRemaining={30}/>);
 const submit=screen.getByRole('button',{name:/Commit plan/});
 expect(submit).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Tile 0'}));fireEvent.click(screen.getByRole('button',{name:'Tile 15'}));expect(submit).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Tile 0'}));fireEvent.click(screen.getByRole('button',{name:'Tile 4'}));fireEvent.click(submit);
 expect(send).toHaveBeenCalledWith({kind:'move',choice:'lamp',number:4});
});
test('prankster can swap an adjacent occupied tile, wardens cannot see prank action',()=>{
 const send=jest.fn(),state=base();state.data.role='prankster';delete state.data.request;
 render(<GhostlightHotel state={state} username="Mira" onAction={send} timeRemaining={25}/>);
 fireEvent.click(screen.getByRole('button',{name:'Prank'}));fireEvent.click(screen.getByRole('button',{name:'Tile 0'}));fireEvent.click(screen.getByRole('button',{name:'Tile 1'}));fireEvent.click(screen.getByRole('button',{name:/Commit plan/}));
 expect(send).toHaveBeenCalledWith({kind:'prank',choice:'lamp',number:1});
});
test('inspection tile zero is a valid action and locked plan cannot repeat',()=>{
 const send=jest.fn(),state=base();
 const {rerender}=render(<GhostlightHotel state={state} username="Mira" onAction={send} timeRemaining={25}/>);
 expect(screen.queryByRole('button',{name:'Prank'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Inspect'}));fireEvent.click(screen.getByRole('button',{name:'Tile 0'}));fireEvent.click(screen.getByRole('button',{name:/Commit plan/}));
 expect(send).toHaveBeenCalledWith({kind:'inspect',number:0});
 rerender(<GhostlightHotel state={{...state,locked:['Mira'],data:{...state.data,own_plan:{kind:'inspect',to:0}}}} username="Mira" onAction={send} timeRemaining={24}/>);
 expect(screen.getByRole('button',{name:/Plan locked/})).toBeDisabled();
});
test('spectator role has no private request; deduction vote is a validated selection',()=>{
 const send=jest.fn(),state=base();delete state.data.role;delete state.data.request;
 const {rerender}=render(<GhostlightHotel state={state} username="Visitor" onAction={send} timeRemaining={30}/>);
 expect(screen.getByText('Lobby observer')).toBeInTheDocument();
 expect(screen.queryByText('Your guest request')).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Tile 0'})).toBeDisabled();
 rerender(<GhostlightHotel state={{...state,data:{...state.data,stage:'deduction',role:'bellhop'}}} username="Mira" onAction={send} timeRemaining={25}/>);
 const submit=screen.getByRole('button',{name:'Lock prankster vote'});
 expect(submit).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:/Niko/}));fireEvent.click(submit);
 expect(send).toHaveBeenCalledWith({kind:'vote',choice:'Niko'});
});
test('two-step private request offers quick source selection and valid route stop',()=>{
 const send=jest.fn(),state=base();state.data.request={prop:'lamp',name:'Violet Storm Lamp',target:8,via:4,guest:'The stargazer',brief:'Before the moon changes.',tint:'#ad9ae5'};
 render(<GhostlightHotel state={state} username="Mira" onAction={send} timeRemaining={30}/>);
 expect(screen.getByText('The stargazer')).toBeInTheDocument();
 expect(screen.getByText(/Two-step delivery/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Select request item'}));
 fireEvent.click(screen.getByRole('button',{name:'Tile 8'}));
 expect(screen.getByRole('button',{name:/Commit plan/})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Select request item'}));
 fireEvent.click(screen.getByRole('button',{name:'Tile 4'}));
 fireEvent.click(screen.getByRole('button',{name:/Commit plan/}));
 expect(send).toHaveBeenCalledWith({kind:'move',choice:'lamp',number:4});
});
test('secure a completed delivery intentionally and restore private feedback',()=>{
 const send=jest.fn(),state=base();
 state.data.props=[{id:'lamp',name:'Golden Lantern',cell:4},{id:'bag',name:'Travel Satchel',cell:1}];
 state.data.turn=2;state.data.plan_feedback='Golden Lantern reached B1.';
 const {rerender}=render(<GhostlightHotel state={state} username="Mira" onAction={send} timeRemaining={30}/>);
 expect(screen.getByText('Golden Lantern reached B1.')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Secure'}));
 expect(screen.getByText('Protect your completed delivery from moves and pranks this shift.')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:/Commit plan/}));
 expect(send).toHaveBeenCalledWith({kind:'guard',choice:'lamp'});
 rerender(<GhostlightHotel state={{...state,locked:['Mira'],data:{...state.data,own_plan:{kind:'guard',prop:'lamp'}}}} username="Mira" onAction={send} timeRemaining={20}/>);
 expect(screen.getByRole('button',{name:/Plan locked/})).toBeDisabled();
 expect(screen.getByText(/Secure delivery · Plan locked/)).toBeInTheDocument();
});
