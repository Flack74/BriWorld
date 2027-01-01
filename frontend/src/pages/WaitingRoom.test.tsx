import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import WaitingRoom from './WaitingRoom';

const mockStart=jest.fn();
const mockSocket=jest.fn();
jest.mock('@/hooks/useWebSocket',()=>({useWebSocket:()=>mockSocket()}));
jest.mock('@/lib/api',()=>({api:{createRoom:jest.fn()}}));
jest.mock('@/components/FriendInvitePicker',()=>({FriendInvitePicker:()=>null}));
function setup(roomType:'PUBLIC'|'PRIVATE'='PUBLIC'){
 return render(<MemoryRouter initialEntries={[{pathname:'/waiting',state:{username:'Alice',gameMode:'WORLD_MAP',roomType,roomCode:'ABCDEF',rounds:1,timeout:15}}]}>
 <Routes><Route path="/waiting" element={<WaitingRoom/>}/><Route path="/lobby" element={<h1>Lobby destination</h1>}/></Routes>
 </MemoryRouter>);
}
beforeEach(()=>{sessionStorage.clear();localStorage.clear();mockStart.mockClear();mockSocket.mockReset()});
test('Back is in a separate top header, not in the centered room card',()=>{
 mockSocket.mockReturnValue({isConnected:true,roomUpdate:{players:['Alice'],owner:'Alice',game_mode:'WORLD_MAP',map_mode:'FREE'},startGame:mockStart});
 setup();
 const back=screen.getByRole('button',{name:'Back'});
 const header=screen.getByRole('banner',{name:'Waiting room navigation'});
 const main=screen.getByRole('main',{name:'Waiting room'});
 expect(header.contains(back)).toBe(true);
 expect(main.contains(back)).toBe(false);
 expect(header.compareDocumentPosition(main)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(screen.getByRole('heading',{name:'World Map'})).toBeTruthy();
 expect((screen.getByRole('button',{name:'Waiting for another player'}) as HTMLButtonElement).disabled).toBe(true);
});
test('Back works while connecting; cancel preserves room then leave returns to lobby',async()=>{
 mockSocket.mockReturnValue({isConnected:false,startGame:mockStart});
 setup('PRIVATE');
 expect(screen.getByRole('status').textContent).toContain('Connecting');
 fireEvent.click(screen.getByRole('button',{name:'Back'}));
 expect(screen.getByRole('alertdialog')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Stay'}));
 await waitFor(()=>expect(screen.queryByRole('alertdialog')).toBeNull());
 fireEvent.click(screen.getByRole('button',{name:'Back'}));
 fireEvent.click(screen.getByRole('button',{name:'Leave Permanently'}));
 await waitFor(()=>expect(screen.getByRole('heading',{name:'Lobby destination'})).toBeTruthy());
 expect(sessionStorage.getItem('currentRoomCode')).toBeNull();
});
test('private host retains code and start controls for two players',()=>{
 mockSocket.mockReturnValue({isConnected:true,roomUpdate:{players:['Alice','Bob'],owner:'Alice',game_mode:'WORLD_MAP',map_mode:'FREE'},startGame:mockStart});
 setup('PRIVATE');
 expect(screen.getByText('ABCDEF')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Start game'}));
 expect(mockStart).toHaveBeenCalledTimes(1);
});
