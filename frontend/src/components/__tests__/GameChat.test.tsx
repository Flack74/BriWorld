import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {ThemeProvider,useTheme} from '@/contexts/ThemeContext';
import GameChat from '../GameChat';
jest.mock('emoji-picker-react',()=>({__esModule:true,default:(props:{theme:string,width:string,height:string,autoFocusSearch:boolean,onEmojiClick:(x:{emoji:string})=>void})=><div data-testid="emoji-picker" data-theme={props.theme} data-width={props.width} data-height={props.height} data-autofocus={String(props.autoFocusSearch)}><button type="button" onClick={()=>props.onEmojiClick({emoji:'😀'})}>Select smile</button></div>}));
function Controls(){const {toggleTheme}=useTheme();return <button onClick={toggleTheme}>Toggle theme</button>}
const messages=[{id:'m1',sender:'Bob',text:'hi',color:'opponent' as const}];
beforeEach(()=>localStorage.clear());
test('picker follows app theme, fills its container, and does not auto-open the keyboard',async()=>{
 localStorage.setItem('theme','dark');render(<ThemeProvider><Controls/><GameChat messages={messages} onSendMessage={jest.fn()}/></ThemeProvider>);
 fireEvent.click(screen.getByRole('button',{name:'Choose emoji'}));
 const picker=await screen.findByTestId('emoji-picker');
 expect(picker.getAttribute('data-theme')).toBe('dark');
 expect(picker.getAttribute('data-width')).toBe('100%');
 expect(picker.getAttribute('data-height')).toBe('100%');
 expect(picker.getAttribute('data-autofocus')).toBe('false');
 fireEvent.click(screen.getByText('Toggle theme'));
 expect(picker.getAttribute('data-theme')).toBe('light');
 fireEvent.keyDown(screen.getByRole('region',{name:'Emoji picker'}),{key:'Escape'});
 expect(screen.queryByTestId('emoji-picker')).toBeNull();
 expect(document.activeElement).toBe(screen.getByRole('button',{name:'Choose emoji'}));
});
test('emoji composition and per-message reaction still work',async()=>{
 const send=jest.fn();render(<ThemeProvider><GameChat messages={messages} onSendMessage={send}/></ThemeProvider>);
 fireEvent.change(screen.getByRole('textbox',{name:'Chat message'}),{target:{value:'Hello '}});
 fireEvent.click(screen.getByRole('button',{name:'Choose emoji'}));
 fireEvent.click(await screen.findByRole('button',{name:'Select smile'}));
 expect((screen.getByRole('textbox',{name:'Chat message'}) as HTMLInputElement).value).toBe('Hello 😀');
 fireEvent.click(screen.getByRole('button',{name:'Send message'}));
 expect(send).toHaveBeenCalledWith('Hello 😀');
 fireEvent.click(screen.getByRole('button',{name:'React to message from Bob'}));
 fireEvent.click(await screen.findByRole('button',{name:'Select smile'}));
 expect(send).toHaveBeenCalledWith('REACTION:m1:😀');
 await waitFor(()=>expect(screen.queryByTestId('emoji-picker')).toBeNull());
});
test("rejected sends retain draft and show warning; UTF-8 cap blocks oversized message",()=>{
 const send=jest.fn(()=>false);render(<ThemeProvider><GameChat messages={messages} onSendMessage={send}/></ThemeProvider>);
 const input=screen.getByRole('textbox',{name:'Chat message'}) as HTMLInputElement;
 fireEvent.change(input,{target:{value:'Keep this draft'}});
 fireEvent.click(screen.getByRole('button',{name:'Send message'}));
 expect(input.value).toBe('Keep this draft');expect(screen.getByRole('alert').textContent).toMatch(/saved/i);
 fireEvent.change(input,{target:{value:'😀'.repeat(126)}});
 expect((screen.getByRole('button',{name:'Send message'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText('504/500 bytes')).toBeTruthy();
});
