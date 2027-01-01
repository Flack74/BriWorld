"""Real browser playthrough of each approved arcade mode, against the local
BriWorld server and disposable PostgreSQL. No mocks, no production requests.
Run with QA_BASE_URL, QA_CHROMIUM, QA_OUT and optional mode list argv.
The runner assumes the standard dev server and local backend are running.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import os,sys,io,time,json,re,importlib.util,traceback
OUT=Path(os.environ.get("QA_OUT","/tmp/briworld-qa-results"))
OUT.mkdir(parents=True,exist_ok=True)
BASE=os.environ.get("QA_BASE_URL","http://localhost:5173")
CHROME=os.environ.get("QA_CHROMIUM","/tmp/chromium")
HERE=Path(__file__).parent
MODES={
 "SKETCH_RELAY":("Sketch Relay",3,"qa-creative-modes.py","play_sketch_relay"),
 "ROOM_SERVICE":("Room Service",2,"qa-social-party.py","play_room_service"),
 "SNAPSHOT_SWITCH":("Snapshot Switch",2,"qa-creative-modes.py","play_snapshot_switch"),
 "COURT_OF_NONSENSE":("Court of Nonsense",3,"qa-social-party.py","play_court_of_nonsense"),
 "MIDNIGHT_MUSEUM":("Midnight Museum",4,"qa-mystery-modes.py","play_midnight_museum"),
 "GHOSTLIGHT_HOTEL":("Ghostlight Hotel",4,"qa-mystery-modes.py","play_ghostlight_hotel"),
 "CRITTER_COUTURE":("Critter Couture",3,"qa-critter-couture.py","play_critter_couture"),
 "TUMBLEWOOD":("Tumblewood",1,"qa-tumblewood.py","play_tumblewood"),
 "CLOUDHOP_CREW":("Cloudhop Crew",2,"qa-cloudhop.py","play_cloudhop_crew"),
}
def module(file):
 spec=importlib.util.spec_from_file_location(file.replace(".","_"),HERE/file)
 m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def setname(ctx,name):
 ctx.add_init_script("localStorage.setItem('username',"+json.dumps(name)+");localStorage.setItem('theme','dark');localStorage.setItem('audioMuted','true');")
def launch_room(browser,id,title,n,report):
 contexts=[];pages=[]
 for i in range(n):
  # Last participant plays on a realistic phone viewport unless alone.
  vp={"width":390,"height":844} if n>1 and i==n-1 else {"width":1920,"height":1080}
  ctx=browser.new_context(viewport=vp,device_scale_factor=1,has_touch=n>1 and i==n-1,is_mobile=n>1 and i==n-1,reduced_motion="reduce" if id=="CRITTER_COUTURE" and i>0 and os.environ.get("QA_FAST_CAPTURE")=="1" else "no-preference")
  setname(ctx,"ArcadeQA-"+id[:5]+"-"+str(i+1)+"-"+str(int(time.time())%100000))
  page=ctx.new_page()
  page.on("pageerror",lambda e:report["page_errors"].append(str(e)))
  page.on("response",lambda response:report["bad_responses"].append(f"{response.status} {response.url.split('?')[0]}") if response.status>=400 and BASE in response.url else None)
  page.on("dialog",lambda dialog:(report["dialogs"].append(dialog.message),dialog.dismiss()))
  page.goto(BASE+"/lobby?mode="+id,wait_until="domcontentloaded")
  page.get_by_role("heading",name="Let's play.").wait_for(timeout=20000)
  contexts.append(ctx);pages.append(page)
  if n==1:
   page.get_by_role("button",name=re.compile(r"^Solo")).click()
   page.get_by_role("button",name="Start game",exact=True).click()
  else:
   page.get_by_role("button",name=re.compile(r"^With friends")).click()
   if i==0:
    page.get_by_role("button",name="Create private room",exact=True).click()
    page.get_by_text("Room code (optional)").wait_for(timeout=20000)
    code=page.locator(".font-mono.tracking-wider").inner_text().strip()
    report["room"]=code
    assert re.fullmatch("[A-HJ-NP-Z2-9]{6}",code),code
   else:
    page.locator("#room-code").fill(code)
    page.get_by_role("button",name="Join room",exact=True).click()
    page.get_by_text("Room code (optional)").wait_for(timeout=20000)
 if n>1:
  first=pages[0]
  first.get_by_text(f"Players ({n}/",exact=False).wait_for(timeout=20000)
  first.get_by_role("button",name="Start game",exact=True).click()
 for page in pages:
  page.wait_for_url("**/game",timeout=20000)
  page.locator(".bw-arcade-stage").wait_for(timeout=25000)
 return contexts,pages

def capture_factory(mode,report):
 frames=[]; first=True;num=0
 fast=os.environ.get("QA_FAST_CAPTURE")=="1" or mode in ("CRITTER_COUTURE","GHOSTLIGHT_HOTEL","TUMBLEWOOD")
 def capture(page,label,action=None):
  nonlocal first,num
  num+=1
  page.bring_to_front()
  label=re.sub(r"[^a-zA-Z0-9-]+","-",label)
  filename=OUT/f"{mode.lower()}-{num:02d}-{label}.png"
  page.screenshot(path=str(filename),animations="allow")
  report["screens"].append(str(filename))
  # Submit a live action before expensive screenshots/reflows so QA capture
  # cannot steal a genuine round deadline. The first still is pre-action.
  if action:
   try: action()
   except TypeError: action(page)
  # Reflow the real playing screen rather than a mock rendering.
  if first:
   first=False
   original=page.viewport_size
   for w,h in ([(390,844),(1920,1080)] if os.environ.get("QA_FAST_CAPTURE")=="1" and mode=="CRITTER_COUTURE" else [(320,640),(390,844),(844,390),(1366,768),(1920,1080)]):
    try:
     page.set_viewport_size({"width":w,"height":h})
     page.wait_for_function("Math.abs(document.querySelector('.bw-arena')?.getBoundingClientRect().width-innerWidth)<2",timeout=5000)
     metrics=page.evaluate("""()=>({width:innerWidth,doc:document.documentElement.scrollWidth,arena:document.querySelector('.bw-arena-scroll')?.scrollWidth,client:document.querySelector('.bw-arena-scroll')?.clientWidth,stage:document.querySelector('.bw-arcade-stage')?.getBoundingClientRect().width})""")
     report["layouts"].append({"mode":mode,"width":w,"height":h,**metrics})
     if metrics["doc"]>w+2 or (metrics["arena"] or 0)>(metrics["client"] or 0)+2:report["layout_errors"].append(f"Horizontal overflow at {w}×{h}: {metrics}")
     if (w,h) in [(390,844),(1920,1080)]:
      shot=OUT/f"{mode.lower()}-{'mobile' if w==390 else 'desktop'}-1080-preview.png"
      page.screenshot(path=str(shot),animations="allow");report["screens"].append(str(shot))
    except Exception as e:report["layout_errors"].append(str(e))
   page.set_viewport_size(original);page.wait_for_timeout(120)
  for j in range(3 if fast else 8):
   raw=page.screenshot(animations="allow")
   im=Image.open(io.BytesIO(raw)).convert("RGB")
   im.thumbnail((960,540))
   bg=Image.new("RGB",(960,540),"#111820");bg.paste(im,((960-im.width)//2,(540-im.height)//2))
   frames.append(bg)
   page.wait_for_timeout(130 if fast else 70)
  print("CAPTURE",mode,label,flush=True)
 def finish():
  if frames:
   # All frames come from the actual game. A compact animated review, not a video recording.
   path=OUT/f"{mode.lower()}-gameplay.gif"
   converted=[f.quantize(colors=128,method=Image.Quantize.MEDIANCUT) for f in frames]
   converted[0].save(path,save_all=True,append_images=converted[1:],duration=120,loop=0,optimize=True,disposal=2)
   report["gif"]=str(path)
 return capture,finish

def main():
 requested=sys.argv[1:] or list(MODES)
 for id in requested:
  title,n,file,function=MODES[id]
  report={"mode":id,"players":n,"page_errors":[],"bad_responses":[],"dialogs":[],"layouts":[],"layout_errors":[],"screens":[]}
  capture,finish=capture_factory(id,report)
  print("START",id,flush=True)
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--disable-dev-shm-usage","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--mute-audio"]+(["--disable-background-timer-throttling","--disable-renderer-backgrounding"] if id=="CLOUDHOP_CREW" else []))
   contexts=[]
   try:
    contexts,pages=launch_room(browser,id,title,n,report)
    result=getattr(module(file),function)(pages,capture)
    report["result"]=result
    report["ok"]=True
    print("PASS",id,result,flush=True)
   except Exception as e:
    report["ok"]=False;report["failure"]=str(e);print("FAIL",id,str(e),flush=True);traceback.print_exc()
    for i,ctx in enumerate(browser.contexts):
     for pg in ctx.pages:
      try:pg.screenshot(path=str(OUT/f"{id.lower()}-failure-{i}.png"));print(pg.locator("body").inner_text()[:1400],flush=True)
      except:pass
   finally:
    browser.close()
  finish()
  (OUT/f"{id.lower()}-report.json").write_text(json.dumps(report,indent=2,default=str))
if __name__=="__main__":main()
