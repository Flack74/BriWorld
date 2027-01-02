"""UI-only Playwright match drivers for the real BriWorld local test harness.

Each function accepts Playwright synchronous Pages already joined to the same
active room; capture(page,label) records gameplay evidence. No fixture state.
"""
import os, re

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
    page.evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
    page.screenshot(path=os.path.join(os.environ.get("QA_OUT","/tmp/briworld-qa-results"),name+".png"),animations="allow")

def play_room_service(pages,capture):
    """Drive a full match, including two- and three-portion waves."""
    assert len(pages)>=2
    for p in pages:_visible(p,'.rs-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
    seen_dishes=set();seen_guests=set();summary=[]
    for wave in range(1,played+1):
        by_index={};orders={};supplies={}
        for p in pages:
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
            for btn in p.locator('.rs-recipe-item button').all():btn.click()
        for i,p in by_index.items():
            units=p.locator('.rs-supply').all()
            assert len(routes[i])==k
            for unit,target in routes[i]:
                supply=units[unit]
                if supply.locator('.rs-touch-route').is_visible():
                    supply.locator('.rs-touch-route').click()
                    supply.locator('.rs-route-picker button').nth(target+1).click()
                else:supply.locator('select').select_option(str(target))
        if wave in (1,3):
            _shot(pages[0],f"room-service-dispatch-wave-{wave}")
            _shot(pages[-1],f"room-service-native-phone-wave-{wave}")
        for p in by_index.values():p.get_by_role('button',name=re.compile(r'Send (two|three) portions')).click()
        for p in pages:
            _visible(p,'.rs-delivery',16000)
            delivered=p.locator('.rs-delivery').all()
            assert len(delivered)==k, f"Expected {k} delivered portions, got {len(delivered)}"
            for btn in delivered:btn.click()
            assert p.locator('.rs-delivery[aria-pressed="true"]').count()==k
        if wave==3:_shot(pages[0],"room-service-three-portion-plate")
        for p in pages:p.get_by_role('button',name=re.compile('Serve plate')).click()
        for p in pages:
            _visible(p,'.rs-result',18000)
            assert p.locator('.rs-result-ok').count()==len(pages)
            assert p.locator('.rs-results-grid').get_by_text('+100',exact=True).count()==len(pages)
            assert p.get_by_text(f"{wave*len(pages)} correct plates across the game · 0 wasted portions",exact=True).is_visible()
        summary.append({"wave":wave,"portions":k,"theme":pages[0].locator('.rs-wave-brief strong').inner_text()})
    # Final reveal remains visible after match completion; do costly multi-size
    # reflows only now so illustration captures do not burn active timers.
    capture(pages[0],"room-service-finale")
    return {"mode":"ROOM_SERVICE","waves":played,"configured_waves":total,"players":len(pages),"correct_plates":played*len(pages),"waste":0,"points_per_player":played*100,"distinct_dishes":len(seen_dishes),"distinct_guests":len(seen_guests),"wave_types":summary}

def play_court_of_nonsense(pages,capture):
    """Drive each case, read the revealed evidence and vote through the real UI."""
    assert len(pages)>=3
    for p in pages:_visible(p,'.cn-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
    visited=set()
    for case in range(1,played+1):
        advocates=[]
        jury=[]
        for p in pages:
            _wait_round(p,case,total)
            _visible(p,'.cn-argument-builder, .cn-wait',18000)
            if p.locator('.cn-argument-builder').count():
                advocates.append(p)
                p.locator('.cn-evidence').first.click()
                p.locator('.cn-framing').nth(1).click()
                if len(advocates)==1:p.get_by_role("textbox",name="Your own closing line").fill("Your Honor, the exhibits deserve a parade!")
            else:jury.append(p)
        assert len(advocates)==2 and len(jury)==len(pages)-2
        case_title=pages[0].locator(".cn-case h3").inner_text();assert case_title not in visited;visited.add(case_title)
        def submit_arguments():
            for p in advocates:p.get_by_role('button',name=re.compile('Submit argument')).click(timeout=8000)
            for p in pages:
                _visible(p,'.cn-statements',16000)
                assert p.locator('.cn-statement blockquote').count()==2
                assert 'Your Honor, the exhibits deserve a parade!' in p.locator('.cn-original-quote').inner_text()
            for p in jury:
                assert p.locator('.cn-statement-title strong').all_inner_texts()==['Counsel A','Counsel B']
                p.locator('.cn-votes button').first.click(timeout=8000)
                p.locator('.cn-reasons button').nth(1).click(timeout=8000)
        if case==1:_shot(advocates[0],"court-of-nonsense-argument")
        submit_arguments()
        def submit_and_assert_verdict():
            for p in jury:p.get_by_role('button',name=re.compile('Lock verdict')).click(timeout=8000)
            for p in pages:
                _visible(p,'.cn-result-list',15000)
                assert p.get_by_text("The court rules for Side A!",exact=True).is_visible()
                assert p.locator('.cn-result-list').get_by_text('+100',exact=True).count()==1
                assert p.locator('.cn-result-list').get_by_text('+20',exact=True).count()==1
                assert p.locator('.cn-result-list').get_by_text('+60',exact=True).count()==len(jury)
            # Record the verdict before the 12-second reveal times out.
            if case in (1,played):
                juror = jury[0]
                juror.evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
                path=os.path.join(os.environ.get("QA_OUT","/tmp/briworld-qa-results"),f"court_of_nonsense-verdict-{case}-immediate.png")
                juror.screenshot(path=path,animations="allow")
        if case==1:_shot(jury[0],"court-of-nonsense-jury")
        submit_and_assert_verdict()
    capture(pages[0],"court-of-nonsense-finale")
    return {"mode":"COURT_OF_NONSENSE","cases":played,"configured_cases":total,"players":len(pages),"jury_votes_per_case":len(pages)-2,"advocate_rotation":"complete" if played==total else "preview only","distinct_cases":len(visited)}
