"""Actual browser fullscreen/rotation smoke for the nine arcade modes.
Run against a disposable local backend; do not use on production.
"""
import json,os,re,sys,importlib.util,base64,time,secrets,urllib.request,urllib.parse
from websockets.sync.client import connect
from pathlib import Path
from playwright.sync_api import sync_playwright
P=Path(__file__).parent
spec=importlib.util.spec_from_file_location("qa",P/"qa-arcade.py");qa=importlib.util.module_from_spec(spec);spec.loader.exec_module(qa)
OUT=Path(os.environ.get("QA_OUT","/tmp/bri-display-qa"));OUT.mkdir(parents=True,exist_ok=True)
MODES=sys.argv[1:] or list(qa.MODES)
# Reuse signed test identities across disposable rooms. Creating a fresh
# identity for every peer/mode would correctly trigger the guest IP limiter.
PEER_SESSIONS={}
def settled(page,w,h):
 page.set_viewport_size({"width":w,"height":h})
 page.wait_for_function("""([w,h])=>{const a=document.querySelector('.bw-arena');if(!a)return false;const r=a.getBoundingClientRect();return Math.abs(r.width-w)<2&&Math.abs(r.height-h)<2}""",arg=[w,h],timeout=7000)
 page.wait_for_timeout(150)
def shape(page,w,h):
 d=page.evaluate("""()=>{const a=document.querySelector('.bw-arena'), sc=a.querySelector('.bw-arena-scroll'), btn=a.querySelector('[aria-label="Enter fullscreen"], [aria-label="Exit fullscreen"]'), grid=a.querySelector('.bw-arena-grid');const r=a.getBoundingClientRect(),b=btn.getBoundingClientRect();return {doc:document.documentElement.scrollWidth,stage:sc.scrollWidth,client:sc.clientWidth,arenaW:r.width,arenaH:r.height,buttonVisible:b.x>=0&&b.right<=innerWidth+1&&b.y>=0&&b.bottom<=innerHeight+1,landscape:a.classList.contains('is-landscape'),immersive:a.classList.contains('is-immersive'),gridH:grid.getBoundingClientRect().height}}""")
 assert d["doc"]<=w+2 and d["stage"]<=d["client"]+2 and d["buttonVisible"],d
 return d

def launch_mobile_room(browser,mode,title,n,report):
 """One real phone-sized browser with real signed opponent WebSockets.
 Avoids six GPU-heavy browser processes while exercising the true room UI."""
 ctx=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=1,has_touch=True,is_mobile=True)
 qa.setname(ctx,"DisplayQA-"+mode[:5]+"-"+secrets.token_hex(3))
 page=ctx.new_page();peers=[]
 page.on("pageerror",lambda e:report["page_errors"].append(str(e)))
 # Record parameter names only, never socket credentials or ticket values.
 report["socket_query_keys"]=[]
 page.on("websocket",lambda ws:report["socket_query_keys"].append(sorted(urllib.parse.parse_qs(urllib.parse.urlsplit(ws.url).query))))
 page.on("dialog",lambda d:(report["dialogs"].append(d.message),d.dismiss()))
 try:
  page.goto(qa.BASE+"/lobby?mode="+mode,wait_until="domcontentloaded")
  page.get_by_role("heading",name="Let's play.").wait_for(timeout=20000)
  page.get_by_role("button",name=re.compile(r"^With friends")).tap()
  page.get_by_role("button",name="Create private room",exact=True).tap()
  page.get_by_text("Room code (optional)").wait_for(timeout=20000)
  code=page.locator(".font-mono.tracking-wider").inner_text().strip()
  assert re.fullmatch("[A-HJ-NP-Z2-9]{6}",code),code
  report["room"]=code
  backend=os.environ.get("QA_BACKEND_URL","http://localhost:8085")
  for i in range(n-1):
   if i not in PEER_SESSIONS:
    name="DisplayPeer"+secrets.token_hex(4)
    req=urllib.request.Request(backend+"/api/v2/ws/guest-session",data=json.dumps({"username":name}).encode(),headers={"Content-Type":"application/json","Origin":qa.BASE})
    with urllib.request.urlopen(req,timeout=8) as reply:token=json.load(reply)["token"]
    PEER_SESSIONS[i]=(name,token)
   name,token=PEER_SESSIONS[i]
   url=backend.replace("http","ws",1)+"/ws?"+urllib.parse.urlencode({"room":code,"username":name,"session":secrets.token_hex(12),"mode":mode,"type":"PRIVATE","rounds":4,"timeout":30,"guest_token":token,"join_existing":"true"})
   peer=connect(url,origin=qa.BASE,open_timeout=8,close_timeout=1,max_queue=256);peers.append(peer)
   for k in range(20):
    msg=json.loads(peer.recv(timeout=8))
    if msg["type"]=="room_joined":break
   else:raise RuntimeError("opponent did not join")
  page.get_by_text(f"Players ({n}/",exact=False).wait_for(timeout=20000)
  page.get_by_role("button",name="Start game",exact=True).tap()
  page.wait_for_url("**/game",timeout=20000);page.locator(".bw-arcade-stage").wait_for(timeout=25000)
  return ctx,page,peers
 except Exception:
  for peer in peers:peer.close()
  ctx.close()
  raise

results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=qa.CHROME,args=["--no-sandbox","--disable-dev-shm-usage","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--mute-audio"])
 for mode in MODES:
  title,n,*_=qa.MODES[mode];n=max(2,n);report={"mode":mode,"page_errors":[],"bad_responses":[],"dialogs":[],"layout_errors":[],"checks":[]}
  contexts=[];peers=[]
  try:
   ctx,mobile,peers=launch_mobile_room(browser,mode,title,n,report);contexts=[ctx]
   mobile.bring_to_front()
   settled(mobile,390,844)
   report["checks"].append({"portrait":shape(mobile,390,844)})
   mobile.get_by_role("button",name="Enter fullscreen").tap()
   mobile.wait_for_function("document.querySelector('.bw-arena')?.classList.contains('is-immersive')",timeout=8000)
   report["native_fullscreen"]=mobile.evaluate("!!document.fullscreenElement")
   # Chromium forbids Browser.setWindowBounds while native fullscreen.
   # Simulate a physical Android rotation using CDP device metrics instead.
   cdp=mobile.context.new_cdp_session(mobile)
   cdp.send("Emulation.setDeviceMetricsOverride",{"width":844,"height":390,"deviceScaleFactor":1,"mobile":True,"screenWidth":844,"screenHeight":390,"screenOrientation":{"type":"landscapePrimary","angle":90}})
   mobile.wait_for_function("Math.abs(document.querySelector('.bw-arena').getBoundingClientRect().width-844)<2 && Math.abs(document.querySelector('.bw-arena').getBoundingClientRect().height-390)<2",timeout=8000)
   report["checks"].append({"landscape_fullscreen":shape(mobile,844,390)})
   shot=cdp.send("Page.captureScreenshot",{"format":"png","captureBeyondViewport":False,"clip":{"x":0,"y":0,"width":844,"height":390,"scale":1}})
   (OUT/f"{mode.lower()}-landscape.png").write_bytes(base64.b64decode(shot["data"]))
   # In fullscreen, Radix portals remain visible because the document root is fullscreen.
   if mode in ("SNAPSHOT_SWITCH","ROOM_SERVICE","CLOUDHOP_CREW"):
    mobile.get_by_role("button",name="Customize game controls").tap()
    mobile.get_by_role("dialog").wait_for(timeout=3000)
    mobile.get_by_role("button",name="Portrait",exact=True).scroll_into_view_if_needed()
    mobile.get_by_role("button",name="Portrait",exact=True).tap()
    assert mobile.evaluate("JSON.parse(localStorage.getItem('briworld.arcade.controls.v1')).fullscreenOrientation")=="portrait"
    mobile.keyboard.press("Escape")
    # Escape may also exit native fullscreen; close settings first then normalize below.
    mobile.get_by_role("dialog").wait_for(state="hidden",timeout=6000)
   exit_btn=mobile.get_by_role("button",name="Exit fullscreen")
   if mobile.evaluate("document.querySelector('.bw-arena')?.classList.contains('is-immersive')"):
    if exit_btn.count():exit_btn.tap(timeout=6000)
   mobile.wait_for_function("!document.querySelector('.bw-arena')?.classList.contains('is-immersive')",timeout=6000)
   mobile.wait_for_function("!document.fullscreenElement")
   cdp.send("Emulation.clearDeviceMetricsOverride")
   mobile.wait_for_timeout(150)
   settled(mobile,320,640);report["checks"].append({"narrow":shape(mobile,320,640)})
   settled(mobile,320,568);report["checks"].append({"short_phone":shape(mobile,320,568)})
   settled(mobile,640,360);report["checks"].append({"small_landscape":shape(mobile,640,360)})
   settled(mobile,390,844);mobile.screenshot(path=str(OUT/f"{mode.lower()}-portrait.png"))
   if mode=="SNAPSHOT_SWITCH":
    # Simulate a browser denying fullscreen; ensure explicit in-app fallback stays usable.
    mobile.evaluate("Object.defineProperty(document.documentElement,'requestFullscreen',{value:undefined,configurable:true});Object.defineProperty(document.documentElement,'webkitRequestFullscreen',{value:undefined,configurable:true})")
    mobile.get_by_role("button",name="Enter fullscreen").tap()
    mobile.wait_for_function("document.querySelector('.bw-arena')?.classList.contains('is-immersive')")
    assert not mobile.evaluate("!!document.fullscreenElement"),"Browser reported native fullscreen during unsupported-feature test"
    assert "Focus mode" in mobile.locator(".bw-display-notice").inner_text(),"Focus fallback notice absent"
    mobile.get_by_role("button",name="Exit fullscreen").tap()
   assert report["socket_query_keys"] and all("ticket" in keys and "token" not in keys and "guest_token" not in keys for keys in report["socket_query_keys"]),"Browser socket did not use scoped one-time tickets"
   report["ok"]=not report["page_errors"] and not report["layout_errors"]
  except Exception as e:
   report["ok"]=False;report["error"]=str(e)
   if contexts:
    try:contexts[-1].pages[0].screenshot(path=str(OUT/f"{mode.lower()}-failure.png"))
    except Exception:pass
  finally:
   for peer in peers:peer.close()
   for ctx in contexts:ctx.close()
  results.append(report);print(mode,report["ok"],report.get("error",""),flush=True)
  (OUT/"arcade-display-results.json").write_text(json.dumps(results,indent=2))
 browser.close()
assert all(r["ok"] for r in results),results
