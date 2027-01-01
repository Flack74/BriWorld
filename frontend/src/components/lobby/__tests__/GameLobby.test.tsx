import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {MemoryRouter,Routes,Route,useLocation} from 'react-router-dom';
import {GameLobby} from '../GameLobby';
const mockProfile=jest.fn();
jest.mock('@/lib/api',()=>({api:{getProfile:()=>mockProfile(),getRooms:jest.fn()}}));
function Arrival(){const loc=useLocation();return <output data-testid="arrival">{(loc.state as {username:string})?.username}</output>}
function setup(){return render(<MemoryRouter initialEntries={['/lobby?mode=FLAG']}><Routes><Route path="/lobby" element={<GameLobby/>}/><Route path="/game" element={<Arrival/>}/></Routes></MemoryRouter>)}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();mockProfile.mockReset()});
test('a renamed account starts with its current server username, not a stale cache',async()=>{
 localStorage.setItem('token','fixture-token');localStorage.setItem('username','OldName');
 mockProfile.mockResolvedValue({username:'NewName'});
 setup();
 fireEvent.click(screen.getByRole('button',{name:'Start game'}));
 await waitFor(()=>expect(screen.getByTestId('arrival').textContent).toContain('NewName'));
 expect(localStorage.getItem('username')).toBe('NewName');expect(mockProfile).toHaveBeenCalledTimes(1);
});
test('guest starts without an account lookup',async()=>{
 localStorage.setItem('username','GuestFixture');
 setup();
 fireEvent.click(screen.getByRole('button',{name:'Start game'}));
 await waitFor(()=>expect(screen.getByTestId('arrival').textContent).toContain('GuestFixture'));
 expect(mockProfile).not.toHaveBeenCalled();
});
