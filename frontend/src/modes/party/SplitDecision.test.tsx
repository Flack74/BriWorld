import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { SplitDecision } from "./SplitDecision";
import type { PartySnapshot } from "./types";

function playing(): PartySnapshot {
  return {
    round: 1, total: 6, phase: "playing", title: "Split Decision", instruction: "",
    scores: { Alice: 0, Bob: 0 }, locked: [],
    data: { prompt: "Pick a place", option_a: "Beach", option_b: "Mountain", player_count: 2, players: ["Alice", "Bob"] },
  };
}

test("requires both choices before voting, and sends actual prediction zero", () => {
  const send = jest.fn();
  render(<SplitDecision state={playing()} username="Alice" timeRemaining={20} onAction={send} />);
  const submit = screen.getByRole("button", { name: "Lock vote & prediction" });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Beach/ }));
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "0" }));
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  expect(send).toHaveBeenCalledWith({ kind: "vote", choice: "A", number: 0 });
});

test("reconnect restores private locked choice and cannot submit again", () => {
  const send = jest.fn();
  const state = playing();
  state.locked = ["Alice"];
  state.data.my_choice = "B";
  state.data.my_prediction = 1;
  render(<SplitDecision state={state} username="Alice" timeRemaining={20} onAction={send} />);
  expect(screen.getByRole("button", { name: /Mountain/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /Vote locked/ })).toBeDisabled();
  expect(send).not.toHaveBeenCalled();
});

test("spectator cannot participate and reveal presents score and distribution", () => {
  const state = playing();
  const { rerender } = render(<SplitDecision state={state} username="Spectator" timeRemaining={20} onAction={jest.fn()} />);
  expect(screen.getByRole("button", { name: /Beach/ })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Lock vote & prediction" })).not.toBeInTheDocument();
  state.phase = "reveal";
  state.scores.Alice = 100;
  state.data.count_a = 1;
  state.data.count_b = 1;
  state.data.results = [
    {player:"Alice",choice:"A",prediction:0,actual:0,points:100,abstained:false},
    {player:"Bob",choice:"B",prediction:0,actual:1,points:0,abstained:false},
  ];
  rerender(<SplitDecision state={state} username="Alice" timeRemaining={8} onAction={jest.fn()} />);
  expect(screen.getByText("You called it!")).toBeInTheDocument();
  expect(screen.getByRole("progressbar", { name: "Option A share" })).toHaveAttribute("aria-valuenow", "50");
});

test("unlocked draft is not represented as a committed vote after timeout", () => {
  const state = playing();
  const { rerender } = render(<SplitDecision state={state} username="Alice" timeRemaining={1} onAction={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /Beach/ }));
  fireEvent.click(screen.getByRole("button", { name: "0" }));
  const reveal = {...state, phase:"reveal" as const, data:{...state.data, count_a:0,count_b:1,abstained:1,results:[{player:"Alice",abstained:true,points:0},{player:"Bob",choice:"B",prediction:0,actual:0,points:100,abstained:false}]}};
  rerender(<SplitDecision state={reveal} username="Alice" timeRemaining={10} onAction={jest.fn()} />);
  expect(screen.queryByText(/Your choice/)).not.toBeInTheDocument();
  expect(screen.getByText("No vote")).toBeInTheDocument();
});
