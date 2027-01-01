import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { DailyCircuit } from "./DailyCircuit";
import type { PartySnapshot } from "./types";

function flagRound(): PartySnapshot {
  return {
    round: 1, total: 3, phase: "playing", title: "Atlas Daily Circuit", instruction: "",
    scores: { Alice: 0 }, locked: [],
    data: {
      challenge_id: "2027-01-01", kind: "flag", prompt: "Which country uses this flag?",
      options: ["France", "Italy", "Ireland", "Nigeria"], results: [],
      flag: { pattern: "vertical", colors: ["#0055A4", "#FFFFFF", "#EF4135"], description: "Blue, white, red vertical bands" },
    },
  };
}

test("flag illustration and answer locking work without revealing correct answer", () => {
  const state = flagRound();
  const send = jest.fn();
  render(<DailyCircuit state={state} username="Alice" timeRemaining={30} onAction={send} />);
  expect(screen.getByRole("img", { name: "Blue, white, red vertical bands" })).toBeInTheDocument();
  expect(screen.queryByText("Answer: France")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lock answer" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Ireland/ }));
  fireEvent.click(screen.getByRole("button", { name: "Lock answer" }));
  expect(send).toHaveBeenCalledWith({ kind: "answer", choice: "Ireland" });
});

test("map challenge has accessible coordinates and clears previous selection", () => {
  const state = flagRound();
  const { rerender } = render(<DailyCircuit state={state} username="Alice" timeRemaining={30} onAction={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /Ireland/ }));
  const next: PartySnapshot = {
    ...state, round: 2, data: {
      challenge_id: "2027-01-01", kind: "map", prompt: "Which capital is closest?", options: ["Tokyo", "Beijing", "Seoul", "Ulaanbaatar"],
      results: [{kind:"flag",correct:false,points:0,timed_out:false}], location: {lat:35.7,lon:139.7,hint:"East Asia"},
    },
  };
  rerender(<DailyCircuit state={next} username="Alice" timeRemaining={45} onAction={jest.fn()} />);
  expect(screen.getByRole("img", { name: /35.7° N, 139.7° E/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lock answer" })).toBeDisabled();
});

test("completed circuit has a truthful copyable scorecard without global leaderboard", () => {
  const state = flagRound();
  state.phase = "done";
  state.round = 3;
  state.scores.Alice = 200;
  state.data.results = [
    {kind:"flag",correct:true,points:100,timed_out:false},
    {kind:"map",correct:false,points:0,timed_out:true},
    {kind:"deduction",correct:true,points:100,timed_out:false},
  ];
  render(<DailyCircuit state={state} username="Alice" timeRemaining={0} onAction={jest.fn()} />);
  expect(screen.getByText("Circuit complete")).toBeInTheDocument();
  expect((screen.getByRole("textbox", { name: "Shareable scorecard" }) as HTMLTextAreaElement).value).toContain("🟩⬜🟩 200/300 points");
  expect(screen.getByRole("button", { name: "Share scorecard" })).toBeInTheDocument();
});

test("unlocked draft is not an answer when time expires", () => {
  const state = flagRound();
  const { rerender } = render(<DailyCircuit state={state} username="Alice" timeRemaining={1} onAction={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /Ireland/ }));
  const reveal = { ...state, phase: "reveal" as const, data: {...state.data, correct_answer:"France", results: [{kind:"flag",correct:false,points:0,timed_out:true}]} };
  rerender(<DailyCircuit state={reveal} username="Alice" timeRemaining={8} onAction={jest.fn()} />);
  expect(screen.getByText("Time's up")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Ireland/ })).toHaveAttribute("aria-pressed", "false");
  expect(screen.queryByLabelText("Incorrect answer")).not.toBeInTheDocument();
});
