import "@testing-library/jest-dom";
import {fireEvent,render,screen,within} from "@testing-library/react";
import RoomService from "./RoomService";
import type {PartySnapshot} from "./types";
const initial=():PartySnapshot=>({
  round:1,total:4,phase:"playing",title:"Room Service",instruction:"",scores:{Ada:0,Ben:0},locked:[],
  data:{stage:"dispatch",players:["Ada","Ben"],stations:["Pantry","Grill"],guests:["Pip","Momo"],total_correct:0,total_waste:0,calls:[],ticket:{guest:"Pip",station:"Pantry",recipe:["tomato","cheese"]},supply:[{id:"0-0",ingredient:"tomato"},{id:"0-1",ingredient:"carrot"},{id:"0-2",ingredient:"rice"}]},
});
test("call private ticket and assign exactly two pantry portions",()=>{
  const send=jest.fn();render(<RoomService state={initial()} username="Ada" onAction={send} timeRemaining={40}/>);
  const calls=screen.getAllByRole("button",{name:"Call"});
  fireEvent.click(calls[0]);
  expect(send).toHaveBeenCalledWith({kind:"call",choice:"tomato"});
  const submit=screen.getByRole("button",{name:/Send two portions/});
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("combobox",{name:/Destination for tomato/}),{target:{value:"0"}});
  fireEvent.change(screen.getByRole("combobox",{name:/Destination for carrot/}),{target:{value:"1"}});
  expect(screen.getByRole("combobox",{name:/Destination for rice/})).toBeDisabled();
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  expect(send).toHaveBeenLastCalledWith({kind:"dispatch",choices:["0-0:0","0-1:1"]});
});
test("call updates and reconnect preserve committed state",()=>{
  const state=initial();state.locked=["Ada"];state.data.calls=[{player:"Ada",guest:"Pip",ingredient:"tomato"}];state.data.sent=[{id:"0-0",ingredient:"tomato",from:"Ada",to:"Ada"},{id:"0-1",ingredient:"carrot",from:"Ada",to:"Ben"}];
  const send=jest.fn();render(<RoomService state={state} username="Ada" onAction={send} timeRemaining={10}/>);
  expect(screen.getByRole("button",{name:"Called"})).toBeDisabled();
  expect(screen.getByRole("combobox",{name:/Destination for tomato/})).toHaveValue("0");
  expect(screen.getByRole("button",{name:/Tray sent/})).toBeDisabled();
});
test("plate selection uses delivered IDs, not ingredient labels",()=>{
  const state=initial();state.data.stage="plate";state.data.deliveries=[{id:"0-0",ingredient:"tomato",from:"Ada",to:"Ada"},{id:"1-0",ingredient:"cheese",from:"Ben",to:"Ada"}];
  const send=jest.fn();render(<RoomService state={state} username="Ada" timeRemaining={20} onAction={send}/>);
  fireEvent.click(screen.getByRole("button",{name:/tomato From you/i}));
  fireEvent.click(screen.getByRole("button",{name:/cheese From Ben/i}));
  fireEvent.click(screen.getByRole("button",{name:/Serve plate/}));
  expect(send).toHaveBeenCalledWith({kind:"plate",choices:["0-0","1-0"]});
});
test("spectator view contains no actionable private order",()=>{
  const state=initial();delete state.data.ticket;delete state.data.supply;
  render(<RoomService state={state} username="Spectator" timeRemaining={15} onAction={jest.fn()}/>);
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Call"})).not.toBeInTheDocument();
});
test("touch station targets route a three-ingredient wave with cap",()=>{
 const state=initial();state.round=3;Object.assign(state.data,{portion_count:3,wave_name:"Chef's table",wave_detail:"Three portions",ticket:{guest:"Pip",dish:"Breakfast club",station:"Pantry",recipe:["tomato","cheese","bread"]},supply:[{id:"0-0",ingredient:"tomato"},{id:"0-1",ingredient:"carrot"},{id:"0-2",ingredient:"rice"},{id:"0-3",ingredient:"bread"}]});
 const send=jest.fn();render(<RoomService state={state} username="Ada" onAction={send} timeRemaining={40}/>);
 const submit=screen.getByRole("button",{name:/Send three portions/});
 for(const name of ["tomato","carrot","rice"]){
  fireEvent.click(screen.getByRole("button",{name:new RegExp("Choose station for "+name)}));
  fireEvent.click(within(screen.getByRole("group",{name:new RegExp("Send "+name+" to station")})).getByRole("button",{name:/Grill/}));
 }
 expect(screen.getByRole("button",{name:/Choose station for bread/})).toBeDisabled();
 fireEvent.click(submit);expect(send).toHaveBeenCalledWith({kind:"dispatch",choices:["0-0:1","0-1:1","0-2:1"]});
});
test("third plate slot accepts one more, not four",()=>{
 const state=initial();state.round=3;Object.assign(state.data,{stage:"plate",portion_count:3,ticket:{guest:"Pip",station:"Pantry",recipe:["tomato","cheese","bread"]},deliveries:[{id:"0-0",ingredient:"tomato",from:"Ada",to:"Ada"},{id:"1-0",ingredient:"cheese",from:"Ben",to:"Ada"},{id:"1-1",ingredient:"bread",from:"Ben",to:"Ada"},{id:"1-2",ingredient:"rice",from:"Ben",to:"Ada"}]});
 const send=jest.fn();render(<RoomService state={state} username="Ada" onAction={send} timeRemaining={25}/>);
 for(const name of ["tomato","cheese","bread"])fireEvent.click(screen.getByRole("button",{name:new RegExp(name+" From")}));
 expect(screen.getByRole("button",{name:/rice From/})).toBeDisabled();expect(screen.getByText("3/3 portions")).toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:/Serve plate/}));expect(send).toHaveBeenCalledWith({kind:"plate",choices:["0-0","1-0","1-1"]});
});
