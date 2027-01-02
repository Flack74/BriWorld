import "@testing-library/jest-dom";
import {fireEvent,render,screen} from "@testing-library/react";
import CourtOfNonsense, {limitCourtLine} from "./CourtOfNonsense";
import type {PartySnapshot} from "./types";
const initial=():PartySnapshot=>({
 round:1,total:3,phase:"playing",title:"Court of Nonsense",instruction:"",scores:{Ada:0,Ben:0,Cal:0},locked:[],
 data:{stage:"argument",players:["Ada","Ben","Cal"],advocates:["Ada","Ben"],case_title:"Moon biscuit",brief:"A cookie disappeared.",sides:["Gravity guilty","Rabbit ate it"],role:"A",evidence:["Floating spoon","Cloud of crumbs","Moon"],framing:["Gravity did it","Physics is serious","Defend cookies"]},
});
test("advocate requires both evidence and closing argument before submitting",()=>{
  const send=jest.fn();render(<CourtOfNonsense state={initial()} username="Ada" timeRemaining={20} onAction={send}/>);
  const submit=screen.getByRole("button",{name:/Submit argument/});
  expect(submit).toBeDisabled();fireEvent.click(screen.getByRole("button",{name:"Floating spoon"}));
  expect(submit).toBeDisabled();fireEvent.click(screen.getByRole("button",{name:/Physics is serious/}));
  expect(submit).toBeEnabled();fireEvent.click(submit);
  expect(send).toHaveBeenCalledWith({kind:"argue",choices:["Floating spoon","Physics is serious"]});
});
test("juror cannot argue and secret ballot requires a reason",()=>{
  const state=initial();state.data.role="jury";state.data.stage="vote";state.data.reasons=["Best evidence","Biggest laugh","Clearest logic"];state.data.arguments=[{player:"Ada",side:"A",evidence:"Floating spoon",framing:"Gravity did it"},{player:"Ben",side:"B",evidence:"Crumbs",framing:"Rabbit ate it"}];
  const send=jest.fn();render(<CourtOfNonsense state={state} username="Cal" timeRemaining={20} onAction={send}/>);
  expect(screen.queryByRole("button",{name:/Submit argument/})).not.toBeInTheDocument();
  const submit=screen.getByRole("button",{name:/Lock verdict/});expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:/Vote A/}));expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Best evidence"}));fireEvent.click(submit);
  expect(send).toHaveBeenCalledWith({kind:"vote",choice:"A",number:0});
});
test("spectator has no private argument controls",()=>{
  const state=initial();delete state.data.role;delete state.data.evidence;delete state.data.framing;
  render(<CourtOfNonsense state={state} username="Spectator" timeRemaining={20} onAction={jest.fn()}/>);
  expect(screen.queryByRole("button",{name:/Submit argument/})).not.toBeInTheDocument();
  expect(screen.getByText(/Private evidence is sealed/)).toBeInTheDocument();
});

test("optional original line is included in the private argument action",()=>{
 const send=jest.fn();
 render(<CourtOfNonsense state={initial()} username="Ada" timeRemaining={20} onAction={send}/>);
 fireEvent.click(screen.getByRole("button",{name:"Floating spoon"}));
 fireEvent.click(screen.getByRole("button",{name:/Physics is serious/}));
 fireEvent.change(screen.getByRole("textbox",{name:"Your own closing line"}),{target:{value:"The cookie demands justice!"}});
 fireEvent.click(screen.getByRole("button",{name:/Submit argument/}));
 expect(send).toHaveBeenCalledWith({kind:"argue",choices:["Floating spoon","Physics is serious"],text:"The cookie demands justice!"});
});
test("absent counsel cannot receive votes, submitted case remains eligible",()=>{
 const state=initial();state.data.role="jury";state.data.stage="vote";state.data.reasons=["Best evidence","Biggest laugh","Clearest logic"];state.data.arguments=[{player:"",side:"A",evidence:"Floating spoon",framing:"Gravity did it"}];
 const send=jest.fn();render(<CourtOfNonsense state={state} username="Cal" timeRemaining={20} onAction={send}/>);
 expect(screen.getByRole("button",{name:/Side B · no argument/})).toBeDisabled();
 fireEvent.click(screen.getByRole("button",{name:/Vote A/}));fireEvent.click(screen.getByRole("button",{name:"Best evidence"}));fireEvent.click(screen.getByRole("button",{name:/Lock verdict/}));
 expect(send).toHaveBeenCalledWith({kind:"vote",choice:"A",number:0});
});
test("empty court has no eligible ballot",()=>{
 const state=initial();state.data.role="jury";state.data.stage="vote";state.data.reasons=["Best evidence"];state.data.arguments=[];
 const send=jest.fn();render(<CourtOfNonsense state={state} username="Cal" timeRemaining={3} onAction={send}/>);
 expect(screen.getByRole("button",{name:/Side A · no argument/})).toBeDisabled();expect(screen.getByRole("button",{name:/Side B · no argument/})).toBeDisabled();expect(screen.getByRole("button",{name:/Lock verdict/})).toBeDisabled();
 expect(screen.getByText(/Court will declare a hung jury shortly/)).toBeInTheDocument();
});


test("UTF-8 budget avoids rejected international closing lines",()=>{
 expect(limitCourtLine("界".repeat(100))).toBe("界".repeat(85));
 expect(limitCourtLine("😀".repeat(100))).toBe("😀".repeat(64));
 expect(limitCourtLine("x".repeat(120))).toHaveLength(100);
 const send=jest.fn();render(<CourtOfNonsense state={initial()} username="Ada" timeRemaining={20} onAction={send}/>);
 fireEvent.change(screen.getByRole("textbox",{name:"Your own closing line"}),{target:{value:"界".repeat(100)}});
 expect(screen.getByRole("textbox",{name:"Your own closing line"})).toHaveValue("界".repeat(85));
});
test("sealed argument acknowledgement overrides stale local draft and disables duplicate submit",()=>{
 const state=initial(),send=jest.fn();const {rerender}=render(<CourtOfNonsense state={state} username="Ada" timeRemaining={20} onAction={send}/>);
 fireEvent.click(screen.getByRole("button",{name:"Floating spoon"}));fireEvent.click(screen.getByRole("button",{name:/Physics is serious/}));
 const submit=screen.getByRole("button",{name:/Submit argument/});fireEvent.click(submit);fireEvent.click(submit);expect(send).toHaveBeenCalledTimes(1);
 rerender(<CourtOfNonsense state={{...state,locked:["Ada"],data:{...state.data,my_argument:{player:"Ada",side:"A",evidence:"Moon",framing:"Defend cookies",custom:"A cosmic cookie"}}}} username="Ada" timeRemaining={12} onAction={send}/>);
 expect(screen.getByRole("button",{name:"Moon"})).toHaveAttribute("aria-pressed","true");
 expect(screen.getByRole("textbox",{name:"Your own closing line"})).toHaveValue("A cosmic cookie");
 expect(screen.getByRole("button",{name:"Argument recorded"})).toBeDisabled();
});
