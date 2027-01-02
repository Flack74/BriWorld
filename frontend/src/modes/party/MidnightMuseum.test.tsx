import "@testing-library/jest-dom";
import { fireEvent,render,screen } from '@testing-library/react';
import MidnightMuseum from './MidnightMuseum';
import type {PartySnapshot} from './types';

const base=():PartySnapshot=>({round:1,total:3,phase:'playing',title:'Midnight Museum',instruction:'',scores:{Mira:0,Niko:0,Tess:0,Kai:0},locked:[],data:{stage:'investigate',role:'witness',clue:'The Moon Opal cabinet remained sealed.',players:['Mira','Niko','Tess','Kai'],board:[],stations:[{id:'camera',title:'Security camera',description:'Review the log.'}],exhibits:[{id:'opal',name:'Moon Opal',gallery:'Moon Gallery'},{id:'bird',name:'Jade Bird',gallery:'Botanical Wing'}]}});

test('witness can pin, inspect, post a short statement and lock investigation',()=>{
 const send=jest.fn(); render(<MidnightMuseum state={base()} username="Mira" onAction={send} timeRemaining={45}/>);
 fireEvent.click(screen.getByRole('button',{name:'Pin my clue'}));
 fireEvent.click(screen.getByRole('button',{name:/Security camera/}));
 fireEvent.change(screen.getByRole('textbox',{name:'Say what you think happened'}),{target:{value:'I checked the case.'}});
 fireEvent.click(screen.getByRole('button',{name:'Post'}));
 fireEvent.click(screen.getByRole('button',{name:/Finish investigation/}));
 expect(send.mock.calls.map(x=>x[0])).toEqual([{kind:'pin'},{kind:'inspect',choice:'camera'},{kind:'statement',text:'I checked the case.'},{kind:'ready'}]);
});
test('ballot requires both selections and reconnect restores locked choices',()=>{
 const send=jest.fn(),state=base();state.data.stage='vote';
 const {rerender}=render(<MidnightMuseum state={state} username="Mira" onAction={send} timeRemaining={25}/>);
 const submit=screen.getByRole('button',{name:/Lock accusation/});
 expect(submit).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:/Niko/}));
 expect(submit).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:/Jade Bird/}));fireEvent.click(submit);
 expect(send).toHaveBeenCalledWith({kind:'vote',choices:['Niko','bird']});
 rerender(<MidnightMuseum state={{...state,locked:['Mira'],data:{...state.data,own_ballot:{suspect:'Niko',object:'bird'}}}} username="Mira" onAction={send} timeRemaining={22}/>);
 expect(screen.getByRole('button',{name:/Niko/})).toHaveAttribute('aria-pressed','true');
 expect(screen.getByRole('button',{name:/Accusation locked/})).toBeDisabled();
});
test('spectator never sees private clue and cannot act',()=>{
 const send=jest.fn(),state=base();delete state.data.role;delete state.data.clue;
 render(<MidnightMuseum state={state} username="Spectator" onAction={send} timeRemaining={41}/>);
 expect(screen.getByText('Gallery observer')).toBeInTheDocument();
 expect(screen.queryByText(/The Moon Opal cabinet/)).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:/Security camera/})).toBeDisabled();
 expect(send).not.toHaveBeenCalled();
});
test('authored new artifact ID and scenario remain selectable without assumptions about the original four',()=>{
 const send=jest.fn(),state=base();state.data.stage='vote';state.data.case_title='The Masked Gala';
 state.data.exhibits=[{id:'reefmask',name:'Reef Festival Mask',gallery:'Ocean Archive',shape:'mask',tint:'#9ac7b6'},{id:'vase',name:'Thistle Vase',gallery:'Pottery Archive',shape:'vessel',tint:'#a9c78a'}];
 render(<MidnightMuseum state={state} username="Mira" onAction={send} timeRemaining={30}/>);
 expect(screen.getByText('The Masked Gala')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:/Niko/}));fireEvent.click(screen.getByRole('button',{name:/Reef Festival Mask/}));fireEvent.click(screen.getByRole('button',{name:/Lock accusation/}));
 expect(send).toHaveBeenCalledWith({kind:'vote',choices:['Niko','reefmask']});
});
test('forged register tells every participant to verify disputed reports',()=>{
 const state=base();state.data.forged_register=true;state.data.case_rule='Two records may clear their own authors. Verify a station before accusing.';
 const {rerender}=render(<MidnightMuseum state={state} username="Mira" onAction={jest.fn()} timeRemaining={44}/>);
 expect(screen.getByText('Forged register · verify a station')).toBeInTheDocument();
 rerender(<MidnightMuseum state={{...state,data:{...state.data,stage:'vote'}}} username="Mira" onAction={jest.fn()} timeRemaining={23}/>);
 expect(screen.getByText('Forged register · verify a station')).toBeInTheDocument();
});
