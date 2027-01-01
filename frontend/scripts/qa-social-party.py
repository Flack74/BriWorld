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

def play_room_service(pages,capture):
    """Drive every service wave, using actual private ingredient tickets."""
    assert len(pages)>=2
    for p in pages:_visible(p,'.rs-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
    for wave in range(1,played+1):
        by_index={}
        orders={}
        for p in pages:
            _visible(p,'.rs-supply select',22000)
            _wait_round(p,wave,total)
            select=p.locator('.rs-supply select').first
            own_idx=int(select.locator('option').filter(has_text='Your counter').get_attribute('value'))
            by_index[own_idx]=p
            orders[own_idx]=p.locator('.rs-recipe-item strong').all_inner_texts()
            assert len(orders[own_idx])==2
        assert len(by_index)==len(pages)
        for i,p in by_index.items():
            # Calls are public, but every requested ingredient is validated
            # against the owner's private ticket on the server.
            for btn in p.locator('.rs-recipe-item button').all():btn.click()
        for i,p in by_index.items():
            targets=[i,(i+len(pages)-1)%len(pages)]
            desired=[orders[i][0],orders[targets[1]][1]]
            used=set()
            supplies=p.locator('.rs-supply').all()
            for ingredient,target in zip(desired,targets):
                matching=None
                for j,s in enumerate(supplies):
                    if j not in used and s.locator('label > span').inner_text()==ingredient:
                        matching=(j,s)
                        break
                assert matching is not None, f"No matching stock for {ingredient}"
                used.add(matching[0]);matching[1].locator('select').select_option(str(target))
        if wave==1:
            by_index[0].evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
            capture(by_index[0],"room-service-dispatch")
        for p in by_index.values():
            p.get_by_role('button',name=re.compile('Send two portions')).click()
        for p in pages:
            _visible(p,'.rs-delivery',16000)
            delivered=p.locator('.rs-delivery').all()
            assert len(delivered)==2, f"Expected two delivered portions, got {len(delivered)}"
            for btn in delivered:btn.click()
            assert p.locator('.rs-delivery[aria-pressed="true"]').count()==2
        if wave==1:capture(by_index[0],"room-service-plating")
        for p in pages:
            p.get_by_role('button',name=re.compile('Serve plate')).click()
        for p in pages:
            _visible(p,'.rs-result',18000)
            assert p.locator('.rs-result-ok').count()==len(pages)
            assert p.locator('.rs-results-grid').get_by_text('+100',exact=True).count()==len(pages)
            assert p.get_by_text(f"{wave*len(pages)} correct plates across the game · 0 wasted portions",exact=True).is_visible()
        if wave==1 or wave==total:capture(by_index[0],f"room-service-reveal-{wave}")
    return {"mode":"ROOM_SERVICE","waves":played,"configured_waves":total,"players":len(pages),"correct_plates":played*len(pages),"waste":0,"points_per_player":played*100}

def play_court_of_nonsense(pages,capture):
    """Drive each case, read the revealed evidence and vote through the real UI."""
    assert len(pages)>=3
    for p in pages:_visible(p,'.cn-stage')
    total=_round_total(pages[0])
    played=1 if os.environ.get("QA_SOCIAL_CAPTURE_ONLY")=="1" else total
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
        if case==1:
            advocates[0].evaluate("()=>{document.activeElement?.blur();document.querySelector('.bw-arena-scroll').scrollTop=0}")
            # The real timer keeps running. Submit as soon as the still/reflow
            # capture is finished, before collecting animation frames.
            capture(advocates[0],"court-of-nonsense-argument",submit_arguments)
        else:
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
        if case==1:
            capture(jury[0],"court-of-nonsense-jury",submit_and_assert_verdict)
        else:
            submit_and_assert_verdict()
        if case==played and case!=1:
            if jury[0].locator('.cn-result-list').count():
                capture(jury[0],f"court-of-nonsense-verdict-{case}")
    return {"mode":"COURT_OF_NONSENSE","cases":played,"configured_cases":total,"players":len(pages),"jury_votes_per_case":len(pages)-2,"advocate_rotation":"complete" if played==total else "preview only"}
