"""UI-only Playwright match drivers for the real BriWorld local test harness.

Each function accepts Playwright synchronous Pages already joined to the same
active room; capture(page,label) records gameplay evidence. No fixture state.
"""
import os, re
from collections import Counter

def _visible(page, selector, timeout=18000):
    return page.locator(selector).first.wait_for(state="visible", timeout=timeout)

def _round_total(page):
    return int(re.search(r"/\s*(\d+)", page.locator(".bw-arena-round strong").inner_text()).group(1))

def _wait_round(page, current, total, timeout=22000):
    header = page.locator(".bw-arena-round strong").filter(has_text=re.compile(rf"^\s*{current}\s*/\s*{total}\s*$"))
    header.wait_for(state="visible", timeout=timeout)

def _route_solver(supplies,orders,k):
    """Independent max-flow over visible private tickets and pantry portions."""
    from collections import defaultdict,deque
    graph=defaultdict(dict)
    start=("start",);finish=("finish",)
    def edge(a,b,c):graph[a][b]=c;graph[b].setdefault(a,0)
    for chef,items in supplies.items():
        pantry=("pantry",chef);edge(start,pantry,k)
        for unit,ingredient in enumerate(items):
            u=("unit",chef,unit);edge(pantry,u,1)
            for target,recipe in orders.items():
                for slot,need in enumerate(recipe):
                    if ingredient==need:edge(u,("need",target,slot),1)
    for target,recipe in orders.items():
        for slot in range(len(recipe)):edge(("need",target,slot),finish,1)
    flow=0
    while True:
        prev={start:None};q=deque([start])
        while q and finish not in prev:
            a=q.popleft()
            for b,c in graph[a].items():
                if c and b not in prev:prev[b]=a;q.append(b)
        if finish not in prev:break
        b=finish
        while prev[b] is not None:
            a=prev[b];graph[a][b]-=1;graph[b][a]+=1;b=a
        flow+=1
    assert flow==len(orders)*k,(flow,len(orders)*k)
    routes={chef:[] for chef in supplies}
    for chef,items in supplies.items():
        for unit in range(len(items)):
            for dest in graph[("unit",chef,unit)]:
                if dest[0]=="need" and graph[dest][("unit",chef,unit)]:
                    routes[chef].append((unit,dest[1]))
    return routes

def _shot(page,name):
    if os.environ.get("QA_SOCIAL_QUICK")=="1":return
    page.evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
    page.screenshot(path=os.path.join(os.environ.get("QA_OUT","/tmp/briworld-qa-results"),name+".png"),animations="allow")

def _layout_check(page):
    metrics=page.evaluate("()=>({w:innerWidth,doc:document.documentElement.scrollWidth,scroll:document.querySelector('.bw-arena-scroll').scrollWidth,client:document.querySelector('.bw-arena-scroll').clientWidth})")
    assert metrics["doc"]<=metrics["w"]+2 and metrics["scroll"]<=metrics["client"]+2,metrics

def _click_ready(page,locator):
    # A real pointer event at an unobscured visible target; avoid Playwright's
    # fragile 'stable' heuristic on compositor-throttled concurrent pages.
    assert locator.is_enabled()
    locator.evaluate("el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
    box=locator.bounding_box();assert box,("target has no layout",locator)
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    assert 0<=x<page.evaluate("innerWidth") and 0<=y<page.evaluate("innerHeight"),(x,y,box)
    hit=locator.evaluate("(el,point)=>{const hit=document.elementFromPoint(point.x,point.y);return hit===el||el.contains(hit)}",{"x":x,"y":y})
    assert hit,"pointer target is obscured"
    if page.evaluate("navigator.maxTouchPoints>0"):page.touchscreen.tap(x,y)
    else:page.mouse.click(x,y)

def inner_height(page):return page.evaluate("innerHeight")

def _rotate_phone(page):
    """Real touch context with portrait/landscape layout change and immersive toggle."""
    page.set_viewport_size({"width":844,"height":390})
    _visible(page,'.bw-arena.is-landscape')
    page.get_by_role("button",name="Enter fullscreen").tap()
    _visible(page,'.bw-arena.is-immersive')
    _layout_check(page)
    if page.locator(".rs-stage[data-stage=dispatch]").count():
        counter=page.locator(".rs-pantry").bounding_box()
        assert counter and counter["y"]<inner_height(page)-44,("pantry below fold",counter)
    if page.locator(".cn-argument-builder").count():
        counter=page.locator(".cn-argument-builder").bounding_box()
        assert counter and counter["y"]<inner_height(page)-44,("argument below fold",counter)
    _shot(page,("room-service" if page.locator(".rs-stage").count() else "court")+"-native-landscape-fullscreen")
    page.get_by_role("button",name="Exit fullscreen").tap()
    page.locator('.bw-arena.is-immersive').wait_for(state="detached",timeout=10000)
    page.set_viewport_size({"width":390,"height":844})
    page.locator('.bw-arena.is-landscape').wait_for(state="detached",timeout=10000)
    _layout_check(page)

def play_room_service(pages,capture):
    """Drive a full match, including two-/three-portion waves and optional audit."""
    assert len(pages)>=2
    audit=os.environ.get("QA_SOCIAL_AUDIT")=="1"
    for p in pages:_visible(p,'.rs-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
    seen_dishes=set();seen_guests=set();summary=[];total_correct=0;total_waste=0
    score_by_chef=Counter();native=pages[-1];reconnect=False;rotated=False
    for wave in range(1,played+1):
        print("SERVICE WAVE",wave,flush=True)
        by_index={};orders={};supplies={}
        for p in pages:
            p.bring_to_front()
            _visible(p,'.rs-supply',22000)
            _wait_round(p,wave,total)
            select=p.locator('.rs-supply select').first
            own_idx=int(select.locator('option').filter(has_text='Your counter').get_attribute('value'))
            by_index[own_idx]=p
            orders[own_idx]=p.locator('.rs-recipe-item strong').all_inner_texts()
            supplies[own_idx]=p.locator('.rs-supply-controls>span').all_inner_texts()
            dish=p.locator('.rs-ticket h3').inner_text()
            guest=p.locator('.rs-ticket p').inner_text().split(' · ')[0]
            assert dish not in seen_dishes and guest not in seen_guests
            seen_dishes.add(dish);seen_guests.add(guest)
        k=2 if wave<3 else 3
        assert all(len(order)==k for order in orders.values())
        assert len(by_index)==len(pages)
        routes=_route_solver(supplies,orders,k)
        for p in by_index.values():
            p.bring_to_front()
            if audit:p.get_by_role("button",name="Call whole ticket").click()
            else:
                for btn in p.locator('.rs-recipe-item button').all():btn.click()
        if audit and wave==2:
            # One hurried chef sends a wrong portion and leaves a second in
            # stock. The server must count both missing and wasted accurately.
            unit,target=routes[0][0];routes[0]=[(unit,(target+1)%len(pages))]
        delivered_expected={i:[] for i in by_index}
        for i,p in by_index.items():
            p.bring_to_front()
            units=p.locator('.rs-supply').all()
            for unit,target in routes[i]:
                supply=units[unit]
                delivered_expected[target].append(supplies[i][unit].lower())
                if supply.locator('.rs-touch-route').is_visible():
                    if audit and p==native:
                        supply.locator('.rs-touch-route').tap()
                        supply.locator('.rs-route-picker button').nth(target+1).tap()
                    else:
                        supply.locator('.rs-touch-route').click()
                        supply.locator('.rs-route-picker button').nth(target+1).click()
                else:supply.locator('select').select_option(str(target))
        if audit and wave==1:
            _rotate_phone(native);rotated=True
            assert native.locator('.rs-supply[data-assigned="true"]').count()==k
        if wave in (1,3):
            _shot(pages[0],f"room-service-dispatch-wave-{wave}")
            _shot(native,f"room-service-native-phone-wave-{wave}")
        for i,p in by_index.items():
            p.bring_to_front()
            if len(routes[i])==k:p.get_by_role('button',name=re.compile(r'Send (two|three) portions')).click()
            else:
                p.get_by_role('button',name=f'Send {len(routes[i])}/{k} portions').click()
                p.get_by_role('button',name=f'Confirm {len(routes[i])}/{k} portions').click()
            if audit and wave==1 and not reconnect:
                p.get_by_role('button',name='Tray sent').wait_for(timeout=8000)
                other=next(q for q in pages if q!=p)
                other.locator('.rs-call-chip[data-covered="true"]').first.wait_for(state="attached",timeout=8000)
                p.reload(wait_until="domcontentloaded")
                _visible(p,'.rs-supply',18000)
                p.get_by_role('button',name='Tray sent').wait_for(timeout=8000)
                assert p.locator('.rs-supply[data-assigned="true"]').count()==len(routes[i])
                reconnect=True
        correct=0;waste=0;wave_points={}
        for i,p in by_index.items():
            p.bring_to_front()
            _visible(p,'.rs-stage[data-stage="plate"]',20000)
            expected=delivered_expected[i]
            delivery=p.locator('.rs-delivery').all()
            assert len(delivery)==len(expected),(len(delivery),expected)
            actual=[btn.locator('span').first.inner_text().split("\n")[0].lower() for btn in delivery]
            assert Counter(actual)==Counter(expected),(actual,expected)
            chosen=set()
            for ingredient in orders[i]:
                for j,btn in enumerate(delivery):
                    if j not in chosen and actual[j]==ingredient.lower():btn.click();chosen.add(j);break
            perfect=len(chosen)==k
            correct+=1 if perfect else 0
            waste+=len(expected)-k if perfect else len(expected)
            if wave==3 and p==pages[0]:_shot(p,"room-service-three-portion-plate")
            p.get_by_role('button',name=re.compile('Serve plate')).click()
            if not perfect:p.get_by_role("button",name="Confirm imperfect plate").click()
            wave_points[i]=70 if perfect else 0
        for i in by_index:
            if len(routes[i]) or delivered_expected[i]:wave_points[i]+=30*correct//len(pages)
            score_by_chef[i]+=wave_points[i]
        total_correct+=correct;total_waste+=waste
        for p in pages:
            _visible(p,'.rs-result',18000)
            assert p.locator('.rs-result-ok').count()==correct
            assert p.locator('.rs-results-grid .rs-result .rs-badge').all_inner_texts()==[f"+{wave_points[i]}" for i in range(len(pages))]
            assert p.get_by_text(f"{total_correct} correct plates across the game · {total_waste} wasted portions",exact=True).is_visible()
        summary.append({"wave":wave,"portions":k,"theme":pages[0].locator('.rs-wave-brief strong').inner_text(),"correct":correct,"waste":waste})
    capture(pages[0],"room-service-finale")
    if audit:assert reconnect and rotated and total_correct<played*len(pages) and total_waste>0
    return {"mode":"ROOM_SERVICE","waves":played,"configured_waves":total,"players":len(pages),"correct_plates":total_correct,"waste":total_waste,"distinct_dishes":len(seen_dishes),"distinct_guests":len(seen_guests),"wave_types":summary,"points_by_chef":dict(score_by_chef),"reconnect":reconnect,"native_landscape_fullscreen":rotated}

def play_court_of_nonsense(pages,capture):
    """Drive each case, read the revealed evidence and vote through the real UI."""
    assert len(pages)>=3
    for p in pages:_visible(p,'.cn-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
    audit=os.environ.get("QA_SOCIAL_AUDIT")=="1"
    native=pages[-1];rotated=False;reconnect=False;keyboard=False;verdicts=[]
    visited=set()
    for case in range(1,played+1):
        advocates=[]
        jury=[]
        for p in pages:
            p.bring_to_front()
            _wait_round(p,case,total)
            _visible(p,'.cn-argument-builder, .cn-wait',18000)
            if p.locator('.cn-argument-builder').count():
                advocates.append(p)
                _click_ready(p,p.locator('.cn-evidence').first)
                _click_ready(p,p.locator('.cn-framing').nth(1))
                if len(advocates)==1:p.get_by_role("textbox",name="Your own closing line").fill("Your Honor, the exhibits deserve a parade!")
                if audit and p==native and not keyboard:
                    field=p.get_by_role("textbox",name="Your own closing line")
                    field.focus();p.set_viewport_size({"width":390,"height":430})
                    field.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
                    rect=field.bounding_box();assert rect and rect["y"]>=0 and rect["y"]+rect["height"]<=432,rect
                    _layout_check(p)
                    if os.environ.get("QA_SOCIAL_QUICK")!="1":p.screenshot(path=os.path.join(os.environ.get("QA_OUT","/tmp/briworld-qa-results"),"court-native-keyboard-sized.png"),animations="allow")
                    p.set_viewport_size({"width":390,"height":844});keyboard=True
                    # Restore first counsel's evidence for standard QA assertion.
                    if len(advocates)==1:field.fill("Your Honor, the exhibits deserve a parade!")
            else:jury.append(p)
        assert len(advocates)==2 and len(jury)==len(pages)-2
        if audit and not rotated and native in advocates:_rotate_phone(native);rotated=True
        case_title=pages[0].locator(".cn-case h3").inner_text();assert case_title not in visited;visited.add(case_title)
        def submit_arguments():
            nonlocal reconnect
            for i,p in enumerate(advocates):
                p.bring_to_front()
                _click_ready(p,p.get_by_role('button',name=re.compile('Submit argument')))
                if audit and i==0 and not reconnect:
                    p.get_by_role("button",name="Argument recorded").wait_for(timeout=8000)
                    p.reload(wait_until="domcontentloaded")
                    _visible(p,'.cn-argument-builder')
                    p.get_by_role("button",name="Argument recorded").wait_for(timeout=8000)
                    assert p.locator('.cn-evidence[aria-pressed=true]').count()==1
                    assert p.locator('.cn-framing[aria-pressed=true]').count()==1
                    reconnect=True
            for p in pages:
                p.bring_to_front()
                _visible(p,'.cn-statements',16000)
                assert p.locator('.cn-statement blockquote').count()==2
                assert 'Your Honor, the exhibits deserve a parade!' in p.locator('.cn-original-quote').inner_text()
            for i,p in enumerate(jury):
                p.bring_to_front()
                assert p.locator('.cn-statement-title strong').all_inner_texts()==['Counsel A','Counsel B']
                choice=(i%2 if case%2==1 else 1) if audit else 0
                choice_btn=p.locator('.cn-votes button').nth(choice)
                assert choice_btn.is_enabled()
                _click_ready(p,choice_btn)
                assert choice_btn.get_attribute("aria-pressed")=="true"
                reason_btn=p.locator('.cn-reasons button').nth((i+case)%3);assert reason_btn.is_enabled()
                _click_ready(p,reason_btn)
                assert reason_btn.get_attribute("aria-pressed")=="true"
        if case==1:_shot(advocates[0],"court-of-nonsense-argument")
        submit_arguments()
        def submit_and_assert_verdict():
            for p in jury:
                p.bring_to_front();btn=p.get_by_role('button',name=re.compile('Lock verdict'));assert btn.is_enabled();_click_ready(p,btn)
            for p in pages:
                _visible(p,'.cn-result-list',15000)
                if audit and case%2==1 and len(jury)==2:
                    assert p.get_by_text("Hung jury — equally absurd!",exact=True).is_visible()
                    assert p.locator('.cn-result-list').get_by_text('+60',exact=True).count()==len(pages)
                else:
                    side="B" if audit else "A"
                    assert p.get_by_text(f"The court rules for Side {side}!",exact=True).is_visible()
                    assert p.locator('.cn-result-list').get_by_text('+100',exact=True).count()==1
                    assert p.locator('.cn-result-list').get_by_text('+20',exact=True).count()==1
                    assert p.locator('.cn-result-list').get_by_text('+60',exact=True).count()==len(jury)
            # Record the verdict before the 12-second reveal times out.
            if case in (1,played) and os.environ.get("QA_SOCIAL_QUICK")!="1":
                juror = jury[0]
                juror.evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
                path=os.path.join(os.environ.get("QA_OUT","/tmp/briworld-qa-results"),f"court_of_nonsense-verdict-{case}-immediate.png")
                juror.screenshot(path=path,animations="allow")
        if case==1:_shot(jury[0],"court-of-nonsense-jury")
        submit_and_assert_verdict()
        verdicts.append(jury[0].locator('.cn-result-banner h3').inner_text())
    capture(pages[0],"court-of-nonsense-finale")
    if audit:assert rotated and reconnect and keyboard
    return {"mode":"COURT_OF_NONSENSE","cases":played,"configured_cases":total,"players":len(pages),"jury_votes_per_case":len(pages)-2,"advocate_rotation":"complete" if played==total else "preview only","distinct_cases":len(visited),"verdicts":verdicts,"reconnect":reconnect,"native_landscape_fullscreen":rotated,"keyboard_sized_viewport":keyboard}


if __name__=="__main__":
    # Isolated audit harness: same local room setup, multiple browser contexts.
    # Disable background renderer throttling to model separate engaged devices.
    # Capture a small metadata-only WS timeline to distinguish harness delays
    # from actual transport failures without persisting private choices.
    import importlib.util,sys,json,traceback
    from pathlib import Path
    os.environ["QA_SOCIAL_AUDIT"]="1"
    harness=Path(__file__).with_name("qa-arcade.py")
    spec=importlib.util.spec_from_file_location("social_runner",harness)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    orig=mod.setname
    def instrument(ctx,name):
        orig(ctx,name)
        ctx.add_init_script("""window.__qaPartyFrames=[];
          const Native=window.WebSocket;class ProbeSocket extends Native{
            constructor(...args){super(...args);this.addEventListener('message',event=>{try{const m=JSON.parse(event.data);
             if(m.type==='party_state'||m.type==='party_error') {const p=m.payload;
              window.__qaPartyFrames.push({time:Date.now(),kind:m.type,stage:p.state?.data?.stage,round:p.state?.round,epoch:p.round_id,version:p.version,locks:p.state?.locked?.length,error:m.type==='party_error'?p.message:undefined});
              if(window.__qaPartyFrames.length>160)window.__qaPartyFrames.shift();
             }}catch{}})}
          }window.WebSocket=ProbeSocket;""")
    mod.setname=instrument
    modes={"ROOM_SERVICE":("Room Service",3,play_room_service),"COURT_OF_NONSENSE":("Court of Nonsense",4,play_court_of_nonsense)}
    failed=False
    for mode in sys.argv[1:] or list(modes):
        title,n,play=modes[mode];report={"mode":mode,"players":n,"page_errors":[],"bad_responses":[],"dialogs":[],"layouts":[],"layout_errors":[],"screens":[]}
        capture,finish=mod.capture_factory(mode,report)
        print("START",mode,flush=True)
        with mod.sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=mod.CHROME,args=["--no-sandbox","--disable-dev-shm-usage","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--mute-audio","--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows"])
            pages=[]
            try:
                _,pages=mod.launch_room(browser,mode,title,n,report)
                report["result"]=play(pages,capture);report["ok"]=True
                print("PASS",mode,report["result"],flush=True)
            except Exception as error:
                failed=True;report["ok"]=False;report["failure"]=str(error);print("FAIL",mode,str(error),flush=True);traceback.print_exc()
            finally:
                report["socket_timelines"]=[]
                for page in pages:
                    try:report["socket_timelines"].append(page.evaluate("window.__qaPartyFrames||[]"))
                    except:pass
                unexpected=[event for timeline in report["socket_timelines"] for event in timeline if event["kind"]=="party_error"]
                report["party_errors"]=unexpected
                if unexpected and report.get("ok"):
                    report["ok"]=False;report["failure"]="Unexpected party action rejection";failed=True
                browser.close()
        finish();(mod.OUT/f"{mode.lower()}-report.json").write_text(json.dumps(report,indent=2,default=str))
    if failed:sys.exit(1)
