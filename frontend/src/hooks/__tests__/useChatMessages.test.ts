import {renderHook} from '@testing-library/react';
import {useChatMessages} from '../useChatMessages';
const mockNotify=jest.fn();
jest.mock('@/lib/audioManager',()=>({__esModule:true,default:{getInstance:()=>({playNotification:mockNotify})}}));
const msg=(id:string,content:string)=>({id,sender:'Bob',content,timestamp:new Date()});
test('only pings for whole mentions once, even for usernames with regex punctuation',()=>{
 const {rerender}=renderHook(({messages})=>useChatMessages({messages,username:'A.B',gameState:null,roomUpdate:null,playerAvatars:{}}),{initialProps:{messages:[msg('1','hey @A.B-extra'),msg('2','@AxB')]}});
 expect(mockNotify).not.toHaveBeenCalled();
 const messages=[msg('1','hey @A.B-extra'),msg('3','Hey @A.B!')];
 rerender({messages});expect(mockNotify).toHaveBeenCalledTimes(1);
 rerender({messages:[...messages]});expect(mockNotify).toHaveBeenCalledTimes(1);
});
