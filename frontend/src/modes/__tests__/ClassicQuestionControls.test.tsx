import { fireEvent,render,screen } from "@testing-library/react";
import { ClassicQuestionControls } from "../ClassicQuestionControls";
import type { GameState } from "@/types/game";
const fixture:GameState={status:"in_progress",current_round:1,total_rounds:5,scores:{alice:0},time_remaining:15,game_mode:"SILHOUETTE",room_type:"SINGLE",question:{type:"silhouette",country_name:"",time_limit:15,options:["Japan","China","India","Indonesia"],hints:{region:"Asia"}}};
describe("Classic question controls",()=>{
 it("supports semantic answer form without autofocusing mobile keyboards",()=>{
  const submit=jest.fn();
  render(<ClassicQuestionControls gameState={fixture} username="alice" onSubmitAnswer={submit} allowChoices/>);
  const input=screen.getByRole("textbox",{name:"Country name"});
  expect(document.activeElement).not.toBe(input);
  fireEvent.change(input,{target:{value:"  India  "}});
  fireEvent.click(screen.getByRole("button",{name:"Submit"}));
  expect(submit).toHaveBeenCalledWith("India");
 });
 it("enables optional solo region hints and multiple choice",()=>{
  const submit=jest.fn();
  render(<ClassicQuestionControls gameState={fixture} username="alice" onSubmitAnswer={submit} allowChoices/>);
  expect(screen.queryByText("Asia")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Show region hint"}));
  expect(screen.getByText("Region:")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Choose an answer"}));
  fireEvent.click(screen.getByRole("button",{name:"India"}));
  expect(submit).toHaveBeenCalledWith("India");
 });
 it("does not offer solo assists in a multiplayer room",()=>{
  render(<ClassicQuestionControls gameState={{...fixture,room_type:"PRIVATE"}} username="alice" onSubmitAnswer={jest.fn()} allowChoices/>);
  expect(screen.queryByRole("button",{name:"Show region hint"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Choose an answer"})).toBeNull();
 });
 it("disables answering after expiry or a confirmed correct answer",()=>{
  const submit=jest.fn();
  const {rerender}=render(<ClassicQuestionControls gameState={{...fixture,time_remaining:0}} username="alice" onSubmitAnswer={submit}/>);
  expect((screen.getByRole("textbox") as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByRole("button",{name:"Submit"}) as HTMLButtonElement).disabled).toBe(true);
  rerender(<ClassicQuestionControls gameState={{...fixture,answered:{alice:true}}} username="alice" onSubmitAnswer={submit}/>);
  expect(screen.getByRole("status").textContent).toContain("Correct!");
  expect(screen.queryByRole("textbox")).toBeNull();
 });
});

it("does not offer answer controls to a spectator",()=>{
 const submit=jest.fn();
 render(<ClassicQuestionControls gameState={{...fixture,room_type:"PUBLIC"}} username="watcher" onSubmitAnswer={submit}/>);
 expect(screen.queryByRole("textbox")).toBeNull();
 expect(screen.getByText("You are watching this round as a spectator.")).toBeTruthy();
});

it("locks a choice immediately and prevents switching to text for a second try",()=>{
 const submit=jest.fn();
 const {rerender}=render(<ClassicQuestionControls gameState={fixture} username="alice" onSubmitAnswer={submit} allowChoices/>);
 fireEvent.click(screen.getByRole("button",{name:"Choose an answer"}));
 fireEvent.click(screen.getByRole("button",{name:"Japan"}));
 fireEvent.click(screen.getByRole("button",{name:"India"}));
 fireEvent.click(screen.getByRole("button",{name:"Type answer"}));
 expect(submit).toHaveBeenCalledTimes(1);
 expect(submit).toHaveBeenCalledWith("Japan");
 rerender(<ClassicQuestionControls gameState={{...fixture,submitted:{alice:true},answered:{alice:false}}} username="alice" onSubmitAnswer={submit} allowChoices/>);
 expect(screen.getByText("Answer locked. Waiting for the round to finish.")).toBeTruthy();
 expect(screen.queryByRole("textbox")).toBeNull();
 expect(screen.queryByRole("button",{name:"India"})).toBeNull();
});
