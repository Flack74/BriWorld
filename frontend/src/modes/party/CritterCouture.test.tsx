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

test('signature tag only matches its named slot and brief filter keeps affordable clearing choices',async()=>{
 const action=jest.fn();
 const signature={...dress,data:{...dress.data,budget:6,brief:{title:'Signature challenge',prompt:'Royal headwear',tags:['royal','sunny','dramatic'],signature_tag:'royal',signature_slot:'hat'}}};
 render(<CritterCouture state={signature} username="Ada" onAction={action} timeRemaining={42}/>);
 fireEvent.click(screen.getByRole('button',{name:'Outfit 3'}));
 fireEvent.click(screen.getByRole('button',{name:'Cape, 3 tokens, royal, dramatic'}));
 expect(screen.getByText(/2 brief tags matched/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Headwear 2'}));
 fireEvent.click(screen.getByRole('button',{name:'Crown, 3 tokens, royal'}));
 expect(screen.getByText(/3 brief tags matched/)).toBeInTheDocument();
 expect(screen.getByText(/0 tokens remaining/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Brief picks only'}));
 expect(screen.getByRole('button',{name:'Show all pieces'})).toHaveAttribute('aria-pressed','true');
 expect(screen.getByRole('button',{name:'No hat, 0 tokens, no tags'})).toBeEnabled();
 fireEvent.click(screen.getByRole('button',{name:'No hat, 0 tokens, no tags'}));
 expect(screen.getByText(/2 brief tags matched/)).toBeInTheDocument();
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});

test('equal scores receive equal rank and audience score is itemized',async()=>{
 const items=['fox','crown','plain','empty','wave'];
 const result:PartySnapshot={...dress,phase:'reveal',data:{...dress.data,stage:'results',results:[
  {id:'look-1',items,author:'Ada',tags:['royal','sunny'],objective:40,votes:2,points:80},
  {id:'look-2',items,author:'Ben',tags:['royal','sunny','dramatic'],objective:60,votes:1,points:80},
  {id:'look-3',items,author:'Cora',tags:['royal'],objective:20,votes:1,points:40}
 ]}};
 render(<CritterCouture state={result} username="Ada" onAction={jest.fn()} timeRemaining={10}/>);
 expect(screen.getAllByLabelText('Tied for place 1')).toHaveLength(2);
 expect(screen.getByLabelText('Place 3')).toBeInTheDocument();
 expect(screen.getByText('40 brief + 40 audience pts')).toBeInTheDocument();
 expect(screen.getByText('60 brief + 20 audience pts')).toBeInTheDocument();
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});

test('two-player duel shows exact scoring and no audience vote',async()=>{
 const duel:PartySnapshot={...dress,data:{...dress.data,budget:6,duel:true,duel_accent:{slot:'pose',tag:'playful'},brief:{title:'Duel',prompt:'Test',tags:['royal','sunny','dramatic'],signature_slot:'hat',signature_tag:'royal'}}};
 const action=jest.fn();
 const {rerender}=render(<CritterCouture state={duel} username="Ada" onAction={action} timeRemaining={50}/>);
 expect(screen.getByText(/Judge’s accent · \+20/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Headwear 2'}));
 fireEvent.click(screen.getByRole('button',{name:'Crown, 3 tokens, royal'}));
 expect(screen.getByText(/80\/100 judge score preview/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Outfit 3'}));
 fireEvent.click(screen.getByRole('button',{name:'Cape, 3 tokens, royal, dramatic'}));
 expect(screen.getByText(/80\/100 judge score preview/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:/Lock my look/}));
 expect(action).toHaveBeenCalledWith({kind:'wardrobe_lock',choices:['fox','crown','cape','empty','wave']});
 const review:PartySnapshot={...duel,phase:'reveal',data:{...duel.data,stage:'results',results:[{id:'look-1',items:['fox','crown','cape','empty','wave'],author:'Ada',tags:['royal','sunny','dramatic'],objective:60,accent_bonus:20,points:80}]}};
 rerender(<CritterCouture state={review} username="Ada" onAction={action} timeRemaining={10}/>);
 expect(screen.getByText('60 brief + 20 accent + 0 spend pts')).toBeInTheDocument();
 expect(screen.queryByText(/audience votes/)).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:/Vote for this look/})).not.toBeInTheDocument();
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});

test('illustrated preview can be selected and survives a new render without 3D',async()=>{
 localStorage.removeItem('bw.couture.preview');
 const a=render(<CritterCouture state={dress} username="Ada" onAction={jest.fn()} timeRemaining={40}/>);
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
 fireEvent.click(screen.getByRole('button',{name:'Use lightweight illustrated preview'}));
 expect(screen.queryByLabelText('Mock 3D critter')).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Use interactive 3D preview'})).toBeInTheDocument();
 a.unmount();
 render(<CritterCouture state={dress} username="Ada" onAction={jest.fn()} timeRemaining={40}/>);
 expect(screen.getByRole('button',{name:'Use interactive 3D preview'})).toHaveAttribute('aria-pressed','true');
 fireEvent.click(screen.getByRole('button',{name:'Use interactive 3D preview'}));
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
 localStorage.removeItem('bw.couture.preview');
});

test('short runway clearly explains why judging replaced the audience vote',async()=>{
 const review:PartySnapshot={...dress,phase:'reveal',data:{...dress.data,stage:'results',judges_only:true,results:[{id:'look-1',items:['fox','crown','cape','empty','wave'],author:'Ada',tags:['royal','sunny'],objective:40,points:66}]}};
 render(<CritterCouture state={review} username="Ada" onAction={jest.fn()} timeRemaining={10}/>);
 expect(screen.getByText(/Fewer than three looks arrived/)).toBeInTheDocument();
 expect(screen.getByText('Brief score scaled to 100')).toBeInTheDocument();
 expect(screen.queryByText(/audience votes/)).not.toBeInTheDocument();
 await waitFor(()=>expect(screen.getByLabelText('Mock 3D critter')).toBeInTheDocument());
});
