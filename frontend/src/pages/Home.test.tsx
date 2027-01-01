import {render,screen,fireEvent,within} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider} from '@/contexts/ThemeContext';
import Home from './Home';
import {GAME_MODES} from '@/constants/gameModes';
import {gameArtwork} from '@/constants/gameArtwork';
jest.mock('@/lib/api',()=>({api:{getProfile:jest.fn()}}));
jest.mock('@/lib/friendsApi',()=>({friendsApi:{list:jest.fn()}}));
const renderHome=()=>render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ThemeProvider><Home/></ThemeProvider></MemoryRouter></QueryClientProvider>);
beforeEach(()=>{localStorage.clear();document.documentElement.classList.remove('dark')});
test('all registered modes retain a real lobby route and matching artwork',()=>{
 renderHome();
 const games=screen.getByRole('region',{name:'Find your next obsession.'});
 for(const mode of Object.values(GAME_MODES)){
    const card=within(games).getByRole('link',{name:'Play '+mode.title});
    expect(card.getAttribute('href')).toBe('/lobby?mode='+mode.id);
    expect(card.querySelector('img')?.getAttribute('src')).toBe(gameArtwork(mode.id));
 }
 expect(within(games).getAllByRole('article')).toHaveLength(Object.keys(GAME_MODES).length);
 expect(within(games).getByText('Split Decision').closest('article')?.textContent).toContain('Multiplayer');
 expect(within(games).getByText('Atlas Daily Circuit').closest('article')?.textContent).toContain('Solo');
});
test('category and search combine, empty state resets both',()=>{
 renderHome();
 fireEvent.click(screen.getByRole('button',{name:'Geography'}));
 expect(screen.getByRole('status').textContent).toContain('4 games');
 fireEvent.change(screen.getByRole('searchbox'),{target:{value:'flag'}});
 expect(screen.getByRole('status').textContent).toContain('1 game');
 fireEvent.change(screen.getByRole('searchbox'),{target:{value:'passport'}});
 expect(screen.getByText('No games on this map.')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Show all games'}));
 expect(screen.getByRole('status').textContent).toContain(Object.keys(GAME_MODES).length+' games');
});
test('theme switches and persists',()=>{
 localStorage.setItem('theme','dark');
 renderHome();
 expect(document.documentElement.classList.contains('dark')).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Switch to light theme'}));
 expect(document.documentElement.classList.contains('dark')).toBe(false);
 expect(localStorage.getItem('theme')).toBe('light');
});
