import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { Casebook } from './Casebook';
import type { PartySnapshot } from './types';

function puzzle(): PartySnapshot { return { round:1,total:5,phase:'playing',title:'The Casebook',instruction:'',scores:{Alice:0,Bob:0},locked:[],data:{case_title:'Case file',target:'Compass',suspects:['Mira','Alex','Sam'],places:['Dome','Library','Workshop'],objects:['Compass','Star chart','Lens'],public_clues:['Mira was at the Dome.'],evidence:[{id:'0',label:'Scene report',opened:false}],tokens:3,max_tokens:3} }; }
test('evidence, clues and deduction remain separate actions', () => {
  const state=puzzle();const send=jest.fn();const {rerender}=render(<Casebook state={state} username="Alice" timeRemaining={50} onAction={send}/>);
  const submit=screen.getByRole('button',{name:'Lock deduction'});expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Open · 1 token'}));expect(send).toHaveBeenCalledWith({kind:'inspect',choice:'0'});
  state.data.evidence=[{id:'0',label:'Scene report',opened:true,text:'Private clue'}];state.data.tokens=2;
  rerender(<Casebook state={state} username="Alice" timeRemaining={45} onAction={send}/>);
  expect(screen.getByText('Private clue')).toBeInTheDocument();
  expect(screen.getByText('2 / 3 tokens')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Mira'}));expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Dome'}));expect(submit).toBeEnabled();fireEvent.click(submit);
  expect(send).toHaveBeenCalledWith({kind:'deduce',choices:['Mira','Dome']});
});
test('locked reconnect preserves private choices and disallows new ones', () => {
  const state=puzzle();state.locked=['Alice'];state.data.own_deduction={suspect:'Mira',place:'Dome'};
  const send=jest.fn();render(<Casebook state={state} username="Alice" timeRemaining={30} onAction={send}/>);
  expect(screen.getByRole('button',{name:'Mira'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('button',{name:'Locked in'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'Open · 1 token'})).toBeDisabled();
});
test('spectator cannot unlock evidence or deduce; reveal shows the solution', () => {
  const state=puzzle();const send=jest.fn();const {rerender}=render(<Casebook state={state} username="Watcher" timeRemaining={15} onAction={send}/>);
  expect(screen.getByRole('button',{name:'Open · 1 token'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'Lock deduction'})).toBeDisabled();
  state.phase='reveal';state.data.solution={suspect:'Mira',place:'Dome'};state.data.results=[{player:'Alice',suspect:'Mira',place:'Dome',points:110,correct:true,evidence_used:2}];
  rerender(<Casebook state={state} username="Watcher" timeRemaining={7} onAction={send}/>);
  expect(screen.getByText('Solution revealed')).toBeInTheDocument();
  expect(screen.getByText('+110')).toBeInTheDocument();
});
