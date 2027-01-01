import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CritterCouture from './CritterCouture';
import type { PartySnapshot } from './types';

jest.mock('./CritterCoutureScene',()=>({__esModule:true,default:()=> <div aria-label="Mock 3D critter"/>}));
const catalog=[
 {id:'fox',slot:'base',name:'Pip',cost:0,tags:[],color:'#dba'},
 {id:'frog',slot:'base',name:'Mochi',cost:0,tags:[],color:'#ada'},
 {id:'bare',slot:'hat',name:'No hat',cost:0,tags:[],color:'#eaa'},
 {id:'crown',slot:'hat',name:'Crown',cost:3,tags:['royal'],color:'#edc'},
 {id:'plain',slot:'wear',name:'Plain',cost:0,tags:[],color:'#aaa'},
 {id:'cape',slot:'wear',name:'Cape',cost:3,tags:['royal','dramatic'],color:'#93b'},
 {id:'empty',slot:'prop',name:'Free paws',cost:0,tags:[],color:'#aaa'},
 {id:'scepter',slot:'prop',name:'Scepter',cost:2,tags:['royal','dramatic'],color:'#edc'},
 {id:'wave',slot:'pose',name:'Wave',cost:0,tags:['sunny','playful'],color:'#aaa'},
 {id:'twirl',slot:'pose',name:'Twirl',cost:1,tags:['glam'],color:'#aaa'},
];
const dress: PartySnapshot={round:1,total:3,phase:'playing',title:'Critter Couture',instruction:'Create your look',scores:{Ada:0,Ben:0},locked:[],data:{stage:'dress',catalog,budget:8,brief:{title:'Royal beach',prompt:'Dress to impress.',tags:['royal','sunny','dramatic']}}};
test('builds a look, prevents overspending and sends an ordered server action',async()=>{
 const action=jest.fn();
 render(<CritterCouture state={dress} username="Ada" onAction={action} timeRemaining={45}/>);
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
 fireEvent.click(screen.getByRole('button',{name:'Headwear 2'}));
 fireEvent.click(screen.getByRole('button',{name:'Crown, 3 tokens, royal'}));
 fireEvent.click(screen.getByRole('button',{name:'Outfit 3'}));
 fireEvent.click(screen.getByRole('button',{name:'Cape, 3 tokens, royal, dramatic'}));
 fireEvent.click(screen.getByRole('button',{name:'Prop 4'}));
 fireEvent.click(screen.getByRole('button',{name:'Scepter, 2 tokens, royal, dramatic'}));
 fireEvent.click(screen.getByRole('button',{name:'Pose 5'}));
 expect(screen.getByRole('button',{name:'Twirl, 1 tokens, glam'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:/Lock my look/}));
 expect(action).toHaveBeenCalledWith({kind:'wardrobe_lock',choices:['fox','crown','cape','scepter','wave']});
});
test('anonymous runway never permits self voting',async()=>{
 const action=jest.fn();
 const vote={...dress,data:{...dress.data,stage:'vote',own_id:'look-1',looks:[{id:'look-1',items:['fox','crown','plain','empty','wave']},{id:'look-2',items:['frog','bare','cape','empty','wave']}]}};
 render(<CritterCouture state={vote} username="Ada" onAction={action} timeRemaining={35}/>);
 fireEvent.click(screen.getByRole('button',{name:/Look 1 Your entry/i}));
 expect(screen.getByRole('button',{name:/Vote for this look/i})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:/Look 2 Preview/i}));
 fireEvent.click(screen.getByRole('button',{name:/Vote for this look/i}));
 expect(action).toHaveBeenCalledWith({kind:'runway_vote',choice:'look-2'});
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});
test('spectators may inspect; they cannot lock a look',async()=>{
 render(<CritterCouture state={dress} username="Watcher" onAction={jest.fn()} timeRemaining={50}/>);
 expect(screen.getByRole('button',{name:/Lock my look/})).toBeDisabled();
 expect(screen.getByText(/Watching the show/)).toBeInTheDocument();
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});
