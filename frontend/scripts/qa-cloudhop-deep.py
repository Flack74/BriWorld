"""Cloudhop edge-case browser QA against the disposable local Go server.

True CDP touch verifies multi-finger contact, cancel and no stuck movement.
Frame-timed synthetic PointerEvents (explicitly distinguished) exercise the
real UI and generate its movement log, never inject scores or game state.
"""
from pathlib import Path
import importlib.util, os, json, time, re
from playwright.sync_api import sync_playwright
HERE=Path(__file__).parent
def load(name):
 spec=importlib.util.spec_from_file_location(name,HERE/name);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
a=load("qa-arcade.py")
h=load("qa-cloudhop.py")
OUT=Path(os.environ.get("QA_OUT","/tmp/cloudhop-deep-qa"));OUT.mkdir(parents=True,exist_ok=True)
BASE=os.environ.get("QA_BASE_URL","http://localhost:5173")
CHROME=os.environ.get("QA_CHROMIUM","/tmp/chromium")
def pose(p):return h._pose(p)
def wait(p,body,timeout=5000):return p.wait_for_function(body,polling=16,timeout=timeout)
def points(p,label): 
 r=p.get_by_role("button",name=label,exact=True).bounding_box();assert r
 return {"x":r["x"]+r["width"]/2,"y":r["y"]+r["height"]/2,"id":1,"radiusX":3,"radiusY":3}
def solo(browser,name,vp):
 ctx=browser.new_context(viewport=vp,has_touch=True,is_mobile=True,device_scale_factor=1)
 a.setname(ctx,name);ctx.add_init_script("localStorage.setItem('bw.cloudhop.autoRun','false')")
 page=ctx.new_page();sent=[];errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 page.on("websocket",lambda ws:ws.on("framesent",lambda m:sent.append(m) if isinstance(m,str) else None))
 page.goto(BASE+"/lobby?mode=CLOUDHOP_CREW",wait_until="domcontentloaded")
 page.get_by_role("button",name=re.compile(r"^Solo")).click()
 page.get_by_role("button",name="Start game",exact=True).click()
 page.wait_for_url("**/game",timeout=20000);page.get_by_role("button",name="Start run",exact=True).wait_for(timeout=20000)
 return ctx,page,sent,errors
def enter_fullscreen(p,width,height):
 if p.get_by_role("button",name="Exit fullscreen").count():p.get_by_role("button",name="Exit fullscreen").tap()
 p.set_viewport_size({"width":width,"height":height})
 p.get_by_role("button",name="Enter fullscreen").tap()
 wait(p,"()=>document.querySelector('.bw-arena.is-immersive.is-landscape')")
def geometry(p):
 return p.evaluate("""()=>{
 const view={width:visualViewport.width,height:visualViewport.height};
 const buttons=[...document.querySelectorAll('.cloudhop-control,.cloudhop-quick-lock,.cloudhop-pause')].filter(x=>!x.disabled&&x.getBoundingClientRect().width>0).map(x=>{const r=x.getBoundingClientRect();return {label:x.getAttribute('aria-label'),x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right}});
 return {view,buttons,canvas:document.querySelector('.cloudhop-canvas').getBoundingClientRect().toJSON(),scroll:document.querySelector('.bw-arena-scroll')?.scrollTop};
 }""")
def validate_geometry(g):
 for b in g["buttons"]:
  assert b["x"]>=-1 and b["y"]>=-1 and b["right"]<=g["view"]["width"]+1 and b["bottom"]<=g["view"]["height"]+1,b
  assert b["width"]>=44 and b["height"]>=44,b
def lifecycle(browser):
 ctx,p,sent,errors=solo(browser,"CloudDeep-life-"+str(int(time.time())%100000),{"width":390,"height":844})
 p.get_by_role("button",name="Start run").tap()
 wait(p,"()=>document.querySelector('.cloudhop-stage')?.dataset.hopStatus==='running'")
 # Frame-boundary unit via actual DOM handlers (synthetic pointer events):
 # a canceled same-task jump must not remain queued, while a genuine tap
 # (down/up pair) must survive until the next physics frame.
 def pulse(end):
  p.evaluate("""end=>{const b=document.querySelector('.cloudhop-control[aria-label="Jump"]');
   for(const type of ["pointerdown",end])b.dispatchEvent(new PointerEvent(type,{pointerId:821,pointerType:"touch",button:0,bubbles:true,cancelable:true,buttons:type==="pointerdown"?1:0}));}""",end)
 pulse("pointercancel");p.wait_for_timeout(120)
 assert pose(p)[1]==390,("phantom canceled jump",pose(p))
 pulse("pointerup")
 wait(p,"()=>Number(document.querySelector('.cloudhop-canvas').dataset.hopTelemetry.split(',')[1])<385")
 wait(p,"()=>Number(document.querySelector('.cloudhop-canvas').dataset.hopTelemetry.split(',')[2])>=0")
 cdp=ctx.new_cdp_session(p)
 right=points(p,"Move right")
 cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[right]})
 wait(p,"()=>document.querySelector('.cloudhop-control.pressed[aria-label=\"Move right\"]')")
 wait(p,"()=>Number(document.querySelector('.cloudhop-canvas').dataset.hopTelemetry.split(',')[0])>70")
 cdp.send("Input.dispatchTouchEvent",{"type":"touchCancel","touchPoints":[]})
 wait(p,"()=>!document.querySelector('.cloudhop-control.pressed')")
 p.wait_for_timeout(200)
 stopped=pose(p);p.wait_for_timeout(180)
 assert pose(p)[0]==stopped[0],("stuck direction",stopped,pose(p))
 # Genuine simultaneous touches: jump + right; cancel releases both.
 right=points(p,"Move right");jump=points(p,"Jump");jump["id"]=2
 cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[right,jump]})
 wait(p,"()=>document.querySelectorAll('.cloudhop-control.pressed').length===2")
 p.wait_for_timeout(90)
 cdp.send("Input.dispatchTouchEvent",{"type":"touchCancel","touchPoints":[]})
 wait(p,"()=>!document.querySelector('.cloudhop-control.pressed')")
 # Quick finish is a reversible review pause, not a submission.
 p.get_by_role("button",name="Review current run").tap()
 p.get_by_role("heading",name="Run paused").wait_for()
 frozen=pose(p);p.wait_for_timeout(250);assert pose(p)[3]==frozen[3]
 saved=p.evaluate("()=>JSON.parse(sessionStorage.getItem('bw.cloudhop.resume.v1')||'null')")
 assert saved and saved["current"]
 p.screenshot(path=str(OUT/"paused-portrait.png"))
 # Reload the actual game page and reconnect with the same tab session.
 p.reload(wait_until="domcontentloaded")
 p.get_by_role("heading",name="Run paused").wait_for(timeout=18000)
 assert p.get_by_text("Your run was safely recovered.",exact=False).is_visible()
 restored=pose(p)
 assert restored[:4]==frozen[:4],(restored,frozen)
 p.get_by_role("button",name="Resume run").tap();wait(p,"()=>document.querySelector('.cloudhop-stage')?.dataset.hopStatus==='running'")
 p.set_viewport_size({"width":320,"height":568})
 p.wait_for_timeout(150)
 g320=geometry(p)
 print("320 active geometry",json.dumps(g320),flush=True)
 p.screenshot(path=str(OUT/"active-320-portrait.png"))
 validate_geometry(g320)
 # Actual fullscreen, 640×360 and 844×390. A real hold after rotate is
 # checked from public telemetry, not internal state.
 p.get_by_role("button",name="Pause run").tap()
 enter_fullscreen(p,640,360)
 p.get_by_role("button",name="Resume run").tap()
 wait(p,"()=>document.querySelector('.cloudhop-stage')?.dataset.hopStatus==='running'")
 g640=geometry(p);validate_geometry(g640)
 p.screenshot(path=str(OUT/"active-640-landscape.png"))
 p.get_by_role("button",name="Pause run").tap()
 enter_fullscreen(p,844,390)
 p.get_by_role("button",name="Resume run").tap()
 wait(p,"()=>document.querySelector('.cloudhop-stage')?.dataset.hopStatus==='running'")
 g844=geometry(p);validate_geometry(g844)
 p.screenshot(path=str(OUT/"active-844-landscape.png"))
 # Force real blur by opening a second page; resumed run must pause and
 # not move or retain held inputs. Browser visibility is measured.
 other=ctx.new_page();other.goto("about:blank");other.bring_to_front()
 p.wait_for_timeout(300);p.bring_to_front()
 if p.locator(".cloudhop-stage").get_attribute("data-hop-status")=="running":
  p.evaluate("()=>window.dispatchEvent(new Event('blur'))") # explicit fallback, report it
  used_fallback=True
 else:used_fallback=False
 p.get_by_role("heading",name="Run paused").wait_for()
 assert not p.locator(".cloudhop-control.pressed").count()
 p.get_by_role("button",name="Lock best run").first.tap()
 p.locator(".cloudhop-results").wait_for(timeout=12000)
 row=p.locator(".cloudhop-result-row.mine").inner_text();assert "No run submitted" not in row,row
 report={"frozen":frozen,"restored":restored,"320":g320,"640":g640,"844":g844,"blur_fallback":used_fallback,"result":row,"page_errors":errors}
 print("Lifecycle",json.dumps(report),flush=True)
 ctx.close();return report

def packed(browser):
 ctx,p,sent,errors=solo(browser,"CloudDeep-packed-"+str(int(time.time())%100000),{"width":390,"height":844})
 p.get_by_role("button",name="Start run").tap()
 # Rapid alternate input through the visible control buttons. This is
 # intentionally adversarial frame-timed synthetic pointer input, not a
 # claim of human speed. The application records the real movement replay.
 p.evaluate("""()=>{
 let last=-1,held;
 const button=label=>document.querySelector('.cloudhop-control[aria-label="'+label+'"]');
 const send=(el,type)=>el?.dispatchEvent(new PointerEvent(type,{pointerId:991,pointerType:'touch',button:0,buttons:type==='pointerdown'?1:0,bubbles:true,cancelable:true}));
 window.__packedDriver=setInterval(()=>{
  const stage=document.querySelector('.cloudhop-stage'),canvas=document.querySelector('.cloudhop-canvas');
  if(stage?.dataset.hopStatus!=='running'){if(held)send(held,'pointerup');clearInterval(window.__packedDriver);return;}
  const tick=Number(canvas?.dataset.hopTelemetry?.split(',')[3]);if(!Number.isFinite(tick)||tick===last)return;
  if(held)send(held,'pointerup');
  held=button(tick%2?'Move left':'Move right');send(held,'pointerdown');last=tick;
 },2);
 }""")
 wait(p,"()=>document.querySelector('.cloudhop-stage')?.dataset.hopStatus==='finished'",55000)
 p.get_by_role("button",name="Lock best run").first.tap()
 p.locator(".cloudhop-results").wait_for(timeout=15000)
 row=p.locator(".cloudhop-result-row.mine").inner_text();assert "No run submitted" not in row,row
 frames=[]
 for s in sent:
  try:
   obj=json.loads(s)
   # The socket protocol sends Action under payload, select without
   # printing unrelated guest/session traffic.
   payload=obj.get("payload") or obj.get("data") or {}
   action=payload.get("action") if isinstance(payload,dict) else None
   if isinstance(action,dict) and action.get("kind")=="run":frames.append(action.get("choices",[]))
  except Exception:pass
 packed_frames=[c for c in frames if c and c[0].startswith("~")]
 if not packed_frames:
  # Some engines wrap the action more deeply; inspect only the known
  # movement run fields, not other admission frames.
  for s in sent:
   if '"kind":"run"' not in s or '"choices":[' not in s:continue
   match=re.search(r'"choices":(\[[^\]]+\])',s)
   if match:
    choices=json.loads(match.group(1))
    if choices and choices[0].startswith("~"):packed_frames.append(choices)
 assert packed_frames,"No packed WS replay observed"
 c=packed_frames[0];assert len(c)<=12 and all(len(part)<=160 for part in c) and len("".join(c))<=1203
 report={"choices":len(c),"wire_chars":sum(map(len,c)),"verified_result":row,"errors":errors}
 print("Packed WS",json.dumps(report),flush=True)
 p.screenshot(path=str(OUT/"packed-server-reveal.png"));ctx.close();return report

def main():
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--disable-dev-shm-usage","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--mute-audio","--disable-background-timer-throttling","--disable-renderer-backgrounding"])
  report={}
  report["lifecycle"]=lifecycle(browser)
  report["packed"]=packed(browser)
  browser.close()
 (OUT/"deep-cloudhop-report.json").write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
