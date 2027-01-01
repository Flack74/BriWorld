// Deliberate local/staging WebSocket smoke only. Never target production by default.
// Run with: k6 run -e URL=http://localhost:8085 -e PLAYERS=6 -e ROOMS=2 load-test.js
import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const base = (__ENV.URL || 'http://localhost:8085').replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('This test is intentionally restricted to a local server.');
const players = Math.max(2, Math.min(6, Number(__ENV.PLAYERS || 6)));
const rooms = Math.max(1, Math.min(3, Number(__ENV.ROOMS || 2)));
const origin = __ENV.ORIGIN || 'http://localhost:5173';
const ack = new Trend('party_answer_ack_ms', true);
const matched = new Rate('party_answer_ack_matched');

export const options = {
  scenarios:{ party:{executor:'per-vu-iterations',vus:players*rooms,iterations:1,maxDuration:'2m'} },
  thresholds:{ checks:['rate>0.99'],party_answer_ack_matched:['rate>0.99'],party_answer_ack_ms:['p(95)<500'] }
};
export function setup(){
  const codes=[];
  for(let i=0;i<rooms;i++){
    const response=http.post(base+'/api/v2/rooms',JSON.stringify({game_mode:'SIGNAL_GARDEN',room_type:'PRIVATE'}),{headers:{'Content-Type':'application/json','Origin':origin}});
    check(response,{'room created':r=>r.status===200});
    codes.push(response.json('room_code'));
  }
  return {codes};
}
export default function({codes}){
  const username='LoadFixture'+__VU+'_'+Date.now().toString(36);
  const tokenResponse=http.post(base+'/api/v2/ws/guest-session',JSON.stringify({username}),{headers:{'Content-Type':'application/json','Origin':origin}});
  if(!check(tokenResponse,{'signed guest issued':r=>r.status===200})){matched.add(false);return}
  const room=codes[Math.floor((__VU-1)/players)];
  const params={room,username,session:'fixture-'+__VU,mode:'SIGNAL_GARDEN',type:'PRIVATE',guest_token:tokenResponse.json('token')};
  const url=base.replace('http:','ws:')+'/ws?'+Object.keys(params).map(k=>k+'='+encodeURIComponent(params[k])).join('&');
  let sentRound=0,sentAt=0,observed=false,started=false;
  const response=ws.connect(url,{headers:{Origin:origin}},socket=>{
    socket.on('message',raw=>{
      try{
        const event=JSON.parse(raw),p=event.payload;
        if(event.type==='room_update'&&p.owner===username&&p.current_count===players&&p.status==='waiting'&&!started){started=true;socket.send(JSON.stringify({type:'start_game'}));}
        if(event.type==='party_state'){
          const s=p.state;
          if(!sentRound&&s.phase==='playing'){
            const tiles=s.data.tiles;
            const index=tiles.findIndex((t,i)=>(i%6!==5&&tiles[i+1]===t)||tiles[i+6]===t);
            if(index<0){socket.close();return}
            sentRound=p.round_id;sentAt=Date.now();
            socket.send(JSON.stringify({type:'party_action',payload:{round_id:sentRound,action:{kind:'claim',choice:String(index)}}}));
          }
          if(!observed&&sentRound&&p.round_id>=sentRound&&s.locked.includes(username)){
            observed=true;ack.add(Date.now()-sentAt);matched.add(true);
          }
          if(s.phase==='reveal'||s.phase==='done'){socket.close();}
        }
      }catch{socket.close()}
    });
    socket.setTimeout(()=>socket.close(),40000);
  });
  check(response,{'websocket upgrade':r=>r&&r.status===101});
  if(!observed)matched.add(false);
  sleep(.1);
}
