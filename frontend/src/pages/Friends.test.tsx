import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Friends from './Friends';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { friendsApi, type FriendList } from '@/lib/friendsApi';

jest.mock('@/components/BriWorldNav',()=>({BriWorldNav:()=>null}));
jest.mock('@/lib/friendsApi',()=>({
  friendsApi:{list:jest.fn(),lookup:jest.fn(),request:jest.fn(),act:jest.fn(),invite:jest.fn(),acceptInvite:jest.fn(),declineInvite:jest.fn()},
  friendModeName:()=> 'Atlas Dispatch',
}));
const mock=friendsApi as jest.Mocked<typeof friendsApi>;
const friend={id:'friend-id',username:'Crewmate'};
const empty:FriendList={friends:[],incoming:[],outgoing:[],blocked:[],invites:[]};
const invitations:FriendList={...empty,friends:[friend],invites:[{id:'invite-id',sender:friend,mode:'ATLAS_DISPATCH',expires_at:'2099-01-01T10:00:00Z'}]};

beforeEach(()=>{
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('token','synthetic-token');
  localStorage.setItem('username','local-stale-name');
  mock.list.mockResolvedValue(empty);
});

test('searches exact username and sends the selected immutable account ID', async()=>{
  mock.lookup.mockResolvedValue({user:friend,relationship:'none'});
  mock.request.mockResolvedValue({success:true});
  render(<MemoryRouter><Friends/></MemoryRouter>);
  await screen.findByText('No friends yet');
  fireEvent.change(screen.getByRole('textbox',{name:'Exact username'}),{target:{value:'Crewmate'}});
  expect(mock.lookup).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Find player'}));
  await screen.findByRole('button',{name:'Send request'});
  expect(mock.lookup).toHaveBeenCalledTimes(1);
  expect(mock.lookup).toHaveBeenCalledWith('Crewmate');
  fireEvent.click(screen.getByRole('button',{name:'Send request'}));
  await screen.findByText('Friend request sent.');
  expect(mock.request).toHaveBeenCalledWith(friend.id);
});

test('joins a private invitation using the verified recipient identity and room, not sender',async()=>{
  mock.list.mockResolvedValue(invitations);
  mock.acceptInvite.mockResolvedValue({success:true,room_code:'ABC234',mode:'ATLAS_DISPATCH',username:'CurrentUsername'});
  function Joined(){return <pre>{JSON.stringify(useLocation().state)}</pre>}
  render(<MemoryRouter initialEntries={['/friends']}><Routes><Route path="/friends" element={<Friends/>}/><Route path="/waiting" element={<Joined/>}/></Routes></MemoryRouter>);
  await screen.findByText('Crewmate');
  fireEvent.click(screen.getByRole('button',{name:/Invites 1/}));
  expect(screen.getByText('Atlas Dispatch')).toBeInTheDocument();
  expect(screen.queryByText('ABC234')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Join room'}));
  await waitFor(()=>expect(mock.acceptInvite).toHaveBeenCalledWith('invite-id'));
  await screen.findByText(/CurrentUsername.*|.*ABC234.*/);
  expect(localStorage.getItem('username')).toBe('CurrentUsername');
  expect(sessionStorage.getItem('currentRoomCode')).toBe('ABC234');
});

test('private room invite picker fetches on demand and cannot duplicate a sent invite',async()=>{
  mock.list.mockResolvedValue({...empty,friends:[friend]});
  mock.invite.mockResolvedValue({success:true});
  render(<MemoryRouter><FriendInvitePicker roomCode="ABC234"/></MemoryRouter>);
  expect(mock.list).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Invite friends'}));
  await screen.findByText('Crewmate');
  fireEvent.click(screen.getByRole('button',{name:'Invite'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Sent'})).toBeDisabled());
  expect(mock.invite).toHaveBeenCalledTimes(1);
  expect(mock.invite).toHaveBeenCalledWith(friend.id,'ABC234');
});

test('guest receives sign-in explanation and no friend API traffic',()=>{
  localStorage.removeItem('token');
  render(<MemoryRouter><Friends/><FriendInvitePicker roomCode="ABC234"/></MemoryRouter>);
  expect(screen.getByText('Bring your friends along')).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Invite friends'})).not.toBeInTheDocument();
  expect(mock.list).not.toHaveBeenCalled();
});
