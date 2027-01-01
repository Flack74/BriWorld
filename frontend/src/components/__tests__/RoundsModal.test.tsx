import {fireEvent,render,screen} from '@testing-library/react';
import {RoundsModal} from '../RoundsModal';

test('cancels without mutating selected round and timeout settings',()=>{
 const rounds=jest.fn(),timeout=jest.fn(),close=jest.fn();
 render(<RoundsModal open onClose={close} onSelectRounds={rounds} onSelectTimeout={timeout} isLoggedIn={false} selectedRounds={10} selectedTimeout={15}/>);
 fireEvent.click(screen.getByRole('button',{name:/^5 Rounds/}));
 fireEvent.click(screen.getByRole('button',{name:/30s/}));
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
 expect(close).toHaveBeenCalledTimes(1);expect(rounds).not.toHaveBeenCalled();expect(timeout).not.toHaveBeenCalled();
});
test('applies only the chosen settings and does not launch a match',()=>{
 const rounds=jest.fn(),timeout=jest.fn(),close=jest.fn();
 render(<RoundsModal open onClose={close} onSelectRounds={rounds} onSelectTimeout={timeout} isLoggedIn={false} selectedRounds={10} selectedTimeout={15}/>);
 fireEvent.click(screen.getByRole('button',{name:/^5 Rounds/}));
 fireEvent.click(screen.getByRole('button',{name:/30s/}));
 fireEvent.click(screen.getByRole('button',{name:'Apply settings'}));
 expect(rounds).toHaveBeenCalledWith(5);expect(timeout).toHaveBeenCalledWith(30);expect(close).toHaveBeenCalledTimes(1);
});
