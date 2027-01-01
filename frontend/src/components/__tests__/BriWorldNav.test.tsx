import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ThemeProvider} from '@/contexts/ThemeContext';
import {BriWorldNav} from '@/components/BriWorldNav';
import {api} from '@/lib/api';
import {accountIdentityKey} from '@/lib/accountIdentity';
jest.mock('@/lib/api',()=>({api:{getProfile:jest.fn()}}));
jest.mock('@/lib/friendsApi',()=>({friendsApi:{list:jest.fn().mockResolvedValue({incoming:[],invites:[]})}}));
const profile=api.getProfile as jest.Mock;
const menu=()=>screen.getByRole('button',{name:'Open menu'});
beforeEach(()=>{localStorage.clear();jest.clearAllMocks();profile.mockResolvedValue({username:'Explorer',avatar_url:'https://example.test/avatar.png'})});
function setup(loggedIn=true){
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
 const element=(signedIn:boolean)=> <QueryClientProvider client={client}><MemoryRouter><ThemeProvider><BriWorldNav loggedIn={signedIn} username="Explorer"/></ThemeProvider></MemoryRouter></QueryClientProvider>;
 const view=render(element(loggedIn));
 return {client,rerender:(signedIn:boolean)=>view.rerender(element(signedIn))};
}
test('loads the authenticated avatar and reacts to image failure and updated profile',async()=>{
 localStorage.setItem('token','fixture-a');
 const {client}=setup();
 await waitFor(()=>expect(menu().querySelector('img')?.getAttribute('src')).toBe('https://example.test/avatar.png'));
 fireEvent.error(menu().querySelector('img')!);
 expect(within(menu()).getByText('E')).toBeTruthy();
 act(()=>client.setQueryData(accountIdentityKey('fixture-a'),{username:'Explorer',avatar_url:'https://example.test/new.png'}));
 await waitFor(()=>expect(menu().querySelector('img')?.getAttribute('src')).toBe('https://example.test/new.png'));
 act(()=>client.setQueryData(accountIdentityKey('fixture-a'),{username:'Venture',avatar_url:''}));
 await waitFor(()=>expect(within(menu()).getByText('V')).toBeTruthy());
});
test('does not reuse the preceding user avatar on logout or account switch',async()=>{
 localStorage.setItem('token','fixture-a');
 const {rerender}=setup();
 await waitFor(()=>expect(menu().querySelector('img')).toBeTruthy());
 localStorage.removeItem('token');
 rerender(false);
 expect(menu().querySelector('img')).toBeNull();
 localStorage.setItem('token','fixture-b');
 profile.mockResolvedValue({username:'Other',avatar_url:'https://example.test/other.png'});
 rerender(true);
 expect(menu().querySelector('img')).toBeNull();
 await waitFor(()=>expect(menu().querySelector('img')?.getAttribute('src')).toBe('https://example.test/other.png'));
});
test('does not fetch a profile for guest navigation',()=>{
 setup(false);
 expect(profile).not.toHaveBeenCalled();
 expect(menu().querySelector('img')).toBeNull();
});
