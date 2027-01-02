"""Actual multiplayer browser drivers for Midnight Museum and Ghostlight Hotel.

These use real joined UI pages and server state. The QA orchestration may read
each test player's *own* private role and ticket, then exercise actual controls;
no WebSocket bypass, mock game state, server internals, or production traffic.
"""
import re
import os
from pathlib import Path


def _wait(page, css, timeout=25000):
    page.locator(css).first.wait_for(state="visible",timeout=timeout)


def _top(p):
    p.locator('.bw-arena-scroll').evaluate('(el) => {el.scrollTop=0}')


def _username(p):
    result=p.evaluate("sessionStorage.getItem('username') || localStorage.getItem('username')")
    assert result, 'real joined username missing'
    return result


def _tap_or_click(p,loc):
    if p.evaluate('navigator.maxTouchPoints > 0'):loc.tap(timeout=10000)
    else:loc.click(timeout=10000)

def _orientation(p,width,height,label):
    p.bring_to_front();p.set_viewport_size({'width':width,'height':height})
    p.wait_for_function("Math.abs(document.querySelector('.bw-arena')?.getBoundingClientRect().width-innerWidth)<2",timeout=5000)
    metrics=p.evaluate("()=>({doc:document.documentElement.scrollWidth,arena:document.querySelector('.bw-arena-scroll')?.scrollWidth,client:document.querySelector('.bw-arena-scroll')?.clientWidth})")
    assert metrics['doc']<=width+2 and metrics['arena']<=metrics['client']+2,metrics
    if os.environ.get('QA_OUT'):
        try:p.screenshot(path=str(Path(os.environ['QA_OUT'])/label),animations='allow',timeout=5000)
        except Exception as err:print('Orientation geometry verified; screenshot skipped:',label,str(err).splitlines()[0],flush=True)

def _pick_suspect(p,name):
    target=p.locator('.mm-suspect').filter(has=p.locator('span',has_text=re.compile(r'^'+re.escape(name)+r'(?: \(you\))?$')))
    assert target.count()==1, f'suspect not found: {name}'
    _tap_or_click(p,target)


def play_midnight_museum(pages,capture):
    assert len(pages)>=4
    for p in pages:_wait(p,'.mm-stage')
    total=int(re.search(r'Case\s+\d+/(\d+)',pages[0].locator('.mystery-hero-copy .mystery-kicker').inner_text(),re.I).group(1))
    caught=0;forged_solved=0
    rotated=set();case_titles=set();exhibit_names=set()
    for rnd in range(1,total+1):
        thief=None
        for p in pages:
            p.locator('.mm-role').wait_for(timeout=24000)
            p.locator('.mystery-hero-copy .mystery-kicker').filter(has_text=re.compile(f'Case {rnd}/{total}',re.I)).wait_for(timeout=24000)
            if p.get_by_role('heading',name='You are the thief').is_visible():thief=p
        assert thief is not None
        culprit=_username(thief)
        assert culprit not in rotated;rotated.add(culprit)
        target=thief.locator('.mm-role-copy>p strong').inner_text()
        title=pages[0].locator('.mystery-hero-copy>p').inner_text().split(' · ')[0];assert title not in case_titles;case_titles.add(title)
        names=pages[0].locator('.mm-gallery-strip span').all_inner_texts();assert len(names)==4 and not exhibit_names.intersection(names);exhibit_names.update(names)
        if rnd==1:_orientation(pages[-1],844,390,'museum-landscape-touch.png')
        # The real thief receives a decoy observation; all witnesses get distinct true clues.
        for i,p in enumerate(pages):
            _tap_or_click(p,p.get_by_role('button',name='Pin my clue'))
            _tap_or_click(p,p.locator('.mm-station').nth(i%3))
            _wait(p,'.mm-inspect')
            p.get_by_role('button',name='Share note').click()
            p.get_by_role('textbox',name='Say what you think happened').fill('Check the gallery report from staff '+str(i+1)+'.')
            p.get_by_role('button',name='Post',exact=True).click()
        _wait(pages[0],'.mm-clue-card')
        assert pages[0].locator('.mm-clue-card').count()>=len(pages)
        # Solve the actual published report board, not the test thief's
        # private answer. The recorded target above is only an assertion.
        roster=[_username(p) for p in pages]
        public=pages[0];facts=[]
        for card in public.locator('.mm-clue-clue').all():
            author=card.locator('strong').inner_text();text=card.locator('p').inner_text()
            alibi=[name for name in roster if name in text];exhibit=[name for name in names if name in text]
            assert len(alibi)==1 and len(exhibit)==1,(text,alibi,exhibit)
            facts.append((author,alibi[0],exhibit[0]))
        assert len(facts)==len(pages),facts
        hypotheses=[]
        for suspect in roster:
            known={clear for author,clear,_ in facts if author!=suspect};objects={obj for author,_,obj in facts if author!=suspect}
            if suspect not in known and len(known)==len(roster)-1 and len(objects)==3:
                hypotheses.extend((suspect,obj) for obj in names if obj not in objects)
        assert len(hypotheses)==(1 if rnd==1 else 2),hypotheses
        verified=' '.join(public.locator('.mm-clue-inspection p').all_inner_texts())
        solutions=[(suspect,obj) for suspect,obj in hypotheses if suspect not in verified and obj not in verified]
        assert solutions==[(culprit,target)],(hypotheses,solutions,verified)
        if rnd>1:forged_solved+=1
        solved_suspect,solved_object=solutions[0]
        if rnd==1:
            witness=next(p for p in pages if p!=thief);_top(witness);capture(witness,'midnight-museum-investigation')
        if rnd==1:_orientation(pages[-1],390,844,'museum-portrait-touch.png')
        for p in pages:p.get_by_role('button',name=re.compile('Finish investigation')).click()
        for p in pages:
            _wait(p,'.mm-ballot')
            _pick_suspect(p,solved_suspect)
            _tap_or_click(p,p.locator('.mm-exhibit').filter(has_text=solved_object))
            assert p.get_by_role('button',name=re.compile('Lock accusation')).is_enabled()
        if rnd==1:_top(pages[0]);capture(pages[0],'midnight-museum-ballot')
        for p in pages:p.get_by_role('button',name=re.compile('Lock accusation')).click()
        for p in pages:
            _wait(p,'.mm-reveal-head')
            assert p.get_by_role('heading',name='The thief was caught!').is_visible()
            assert p.locator('.mystery-results').get_by_text('+150',exact=True).count()==len(pages)-1
            assert p.locator('.mystery-results').get_by_text('+0',exact=True).count()==1
        caught+=1
        if rnd==1 or rnd==total:_top(pages[0]);capture(pages[0],f'midnight-museum-reveal-{rnd}')
    return {'mode':'MIDNIGHT_MUSEUM','cases':total,'players':len(pages),'thieves_caught':caught,'distinct_rotating_thieves':len(rotated),'distinct_case_titles':len(case_titles),'distinct_exhibits':len(exhibit_names),'forged_registers_solved_from_public_records':forged_solved,'mobile_orientation_taps':True}


def _cell_number(label):
    return (ord(label[0])-ord('A'))*4+int(label[1])-1


def _ticket(page):
    name=page.locator('.gh-request > div:nth-child(2) > div > strong').inner_text()
    text=page.locator('.gh-request > div:nth-child(2) > div > span').inner_text()
    cells=re.findall(r'[A-D][1-4]',text)
    assert len(cells) in (2,3),(name,text)
    return name,_cell_number(cells[0]),_cell_number(cells[-1]),(_cell_number(cells[1]) if len(cells)==3 else None)


def _neighbor(a,b):
    return abs(a//4-b//4)+abs(a%4-b%4)==1


def _tile(p,i):
    return p.locator(f'[data-cell="{i}"]:visible').first


def _choose_tile(p,i):
    p.bring_to_front()
    try:
        _tap_or_click(p,_tile(p,i))
    except Exception:
        # The accessible floor plan stays available when a small window
        # makes perspective labels hard to target. It is real game UI.
        toggle=p.get_by_role('button',name='Flat view',exact=True)
        if toggle.is_visible():
            toggle.click();_tap_or_click(p,_tile(p,i))
        else:raise


def _board(p):
    result={}
    for i in range(16):
        label=_tile(p,i).get_attribute('aria-label')
        assert label, f'cell {i} missing'
        result[i]=re.sub(r' target$','',label[3:])
    return result


def _plan_move(p,source,dest,kind='Move'):
    p.bring_to_front()
    p.get_by_role('button',name=kind,exact=True).click()
    _choose_tile(p,source);_choose_tile(p,dest)
    assert p.get_by_role('button',name=re.compile('Commit plan')).is_enabled(),(source,dest,kind,p.locator('.gh-plan-preview').inner_text())


def _wait_turn(p,turn):
    p.locator('.mystery-phase strong').filter(has_text=re.compile(f'SERVICE {turn}/')).wait_for(timeout=24000)
    _wait(p,'.gh-plans')


def play_ghostlight_hotel(pages,capture):
    assert len(pages)>=4
    for p in pages:_wait(p,'.gh-stage')
    total=int(re.search(r'Night\s+\d+/(\d+)',pages[0].locator('.mystery-hero-copy .mystery-kicker').inner_text(),re.I).group(1))
    flat_only=os.environ.get('QA_HOTEL_FLAT_ALL')=='1'
    minimal=os.environ.get('QA_HOTEL_MINIMAL_CAPTURE')=='1'
    nights=min(total,int(os.environ.get('QA_HOTEL_NIGHTS',str(total))))
    assert nights>=1
    pranked=0;guarded=0
    delivered=0
    three_d_seen=False
    visual=None
    roles=set();themes=set();prop_names=set();two_steps=0
    for rnd in range(1,nights+1):
        prankster=None
        guests=[]
        for p in pages:
            p.locator('.mystery-hero-copy .mystery-kicker').filter(has_text=re.compile(f'Night {rnd}/{total}',re.I)).wait_for(timeout=25000)
            _wait_turn(p,1)
            if p.get_by_role('heading',name='Secret prankster').is_visible():prankster=p
            else:guests.append(p)
        assert prankster is not None and len(guests)==len(pages)-1
        culprit=_username(prankster)
        assert culprit not in roles;roles.add(culprit)
        # Check the real 3D renderer mounted where supported. The flat board is
        # intentional fallback, so no WebGL doesn't invalidate the server test.
        if rnd==1:
            visual=next((p for p in pages if p.viewport_size['width']>=740 and p.locator('.gh-world-cell:visible').count()==16),next(p for p in guests if p.viewport_size['width']>=740))
            # Real accessibility view choice, not a fixture. Keep one hardware
            # rendering context and use the flat board in the other players;
            # the choice persists across rounds and releases GPU resources.
            for p in pages:
                if p!=visual or flat_only:
                    p.bring_to_front()
                    toggle=p.get_by_role('button',name='Flat view',exact=True)
                    if toggle.is_visible():toggle.click(timeout=12000)
                    _wait(p,'.gh-flat-grid')
            visual.bring_to_front()
            if not flat_only:
                three_toggle=visual.get_by_role('button',name='3D view',exact=True)
                if three_toggle.is_visible():three_toggle.click(timeout=12000)
                _wait(visual,'.gh-world-cell')
                three_d_seen=visual.locator('.gh-world-cell:visible').count()==16
            # Exercise actual keyboard and mobile d-pad navigation before the
            # normal pointer/touch moves.
            visual.locator('.gh-stage').focus()
            visual.keyboard.press('ArrowRight')
            assert 'A2' in visual.locator('.gh-control-action > span').inner_text()
            visual.keyboard.press('ArrowLeft')
            mobile=pages[-1];mobile.bring_to_front()
            mobile.get_by_role('button',name='Move cursor down',exact=True).click()
            assert 'B1' in mobile.locator('.gh-control-action > span').inner_text()
            mobile.get_by_role('button',name='Move cursor up',exact=True).click()
        theme=pages[0].locator('.mystery-hero-copy>p').inner_text().split(' · ')[0];assert theme not in themes;themes.add(theme)
        board_names={v for v in _board(guests[0]).values() if v!='empty'};assert len(board_names)==8 and not prop_names.intersection(board_names);prop_names.update(board_names)
        tickets=[_ticket(p) for p in guests];two_steps+=sum(v is not None for _,_,_,v in tickets)
        if rnd==1:_orientation(pages[-1],844,390,"hotel-landscape-touch.png")
        for p,(_,src,dst,via) in zip(guests,tickets):
            first=via if via is not None else dst;assert _neighbor(src,first)
            _plan_move(p,src,first)
        prankster.bring_to_front()
        prankster.get_by_role('button',name='Wait',exact=True).click()
        if rnd==1 and not flat_only:
            focus=visual
            for p in pages:
                if p!=focus:
                    p.bring_to_front();p.get_by_role('button',name=re.compile('Commit plan')).click()
            _top(focus)
            capture(focus,'ghostlight-hotel-3d-plan',action=lambda:focus.get_by_role('button',name=re.compile('Commit plan')).click())
        else:
            for p in pages:
                p.bring_to_front();p.get_by_role('button',name=re.compile('Commit plan')).click()
        for p in pages:_wait_turn(p,2)
        # One-step requests arrive; two-step requests occupy their private intermediate stop.
        for p,(_,_,dst,via) in zip(guests,tickets):
            _,src_now,dst_now,_=_ticket(p);assert src_now==(via if via is not None else dst) and dst_now==dst
        if rnd==1:_orientation(pages[-1],390,844,'hotel-portrait-touch.png')
        if rnd==1 and not minimal:
            delivery_view=visual if visual in guests else guests[0];_top(delivery_view);capture(delivery_view,'ghostlight-hotel-delivery')
        # Night 1: a bellhop protects their finished one-hop request,
        # a hostile prank deliberately tries to dislodge it, then retries.
        # Later nights exercise normal prank + Secure/Inspect tradeoff.
        targets={t[2] for t in tickets}|{t[3] for t in tickets if t[3] is not None}
        def spare_prank():
            for src,name in _board(prankster).items():
                if src in targets or name=='empty':continue
                for dst in range(16):
                    if dst not in targets and _neighbor(src,dst):return (src,dst)
            raise AssertionError('no feasible neighboring sideboard prank')
        guarder=None
        if rnd==1:
            guarder=next((p for p,(_,_,_,via) in zip(guests,tickets) if via is None),None)
            assert guarder is not None
            protected=_ticket(guarder)[2]
            to=next(i for i in range(16) if _neighbor(protected,i))
            _plan_move(prankster,protected,to,kind='Prank')
        else:_plan_move(prankster,*spare_prank(),kind='Prank')
        for p,(_,_,dst,via) in zip(guests,tickets):
            p.bring_to_front()
            if via is not None:_plan_move(p,via,dst)
            elif p==guarder:_tap_or_click(p,p.get_by_role('button',name='Secure',exact=True))
            else:
                p.get_by_role('button',name='Inspect',exact=True).click();_choose_tile(p,0)
            assert p.get_by_role('button',name=re.compile('Commit plan')).is_enabled()
        if rnd==1 and not minimal:_top(prankster);capture(prankster,'ghostlight-hotel-secret-prank')
        for p in pages:
            p.bring_to_front();p.get_by_role('button',name=re.compile('Commit plan')).click()
        for p in pages:_wait_turn(p,3)
        if guarder is not None:
            assert 'stopped' in prankster.locator('.gh-private-feedback').inner_text().lower()
            assert 'secured' in guarder.locator('.gh-private-feedback').inner_text().lower()
            assert not prankster.get_by_role('button',name='Prank',exact=True).is_disabled()
            _plan_move(prankster,*spare_prank(),kind='Prank')
            guarded+=1
        else:
            assert 'mysterious rattle' in pages[0].locator('.gh-log-list').inner_text().lower()
            prankster.get_by_role('button',name='Wait',exact=True).click()
        for p,(_,_,dst,via) in zip(guests,tickets):
            p.bring_to_front();assert 'Delivered' in p.locator('.gh-request').inner_text()
            if via is None and p!=guarder:
                _wait(p,'.gh-report');p.get_by_role('button',name='Share report').click();_tap_or_click(p,p.get_by_role('button',name='Secure',exact=True))
            else:
                p.get_by_role('button',name='Inspect',exact=True).click();_choose_tile(p,0)
            p.get_by_role('button',name=re.compile('Commit plan')).click()
        prankster.get_by_role('button',name=re.compile('Commit plan')).click()
        pranked+=1
        for p in pages:
            p.bring_to_front()
            _wait(p,'.gh-deduce')
            assert 'mysterious rattle' in pages[0].locator('.gh-log-list').inner_text().lower() if pages[0].locator('.gh-log-list').is_visible() else True
            note=p.get_by_role('button',name='Share my report',exact=True)
            if note.is_visible() and note.is_enabled():note.click()
            _pick_suspect(p,culprit)
        if rnd==1 and not minimal:_top(guests[0]);capture(guests[0],'ghostlight-hotel-staff-vote')
        for p in pages:
            p.bring_to_front();p.get_by_role('button',name='Lock prankster vote').click()
        for p in pages:
            _wait(p,'.gh-reveal-head')
            assert p.get_by_role('heading',name='Mystery solved!').is_visible()
            assert p.locator('.mystery-results').get_by_text('+170',exact=True).count()==len(pages)-1
            assert p.locator('.mystery-results').get_by_text('+0',exact=True).count()==1
        delivered+=len(guests)
        if (not flat_only and rnd in (1,nights)) or (flat_only and rnd==nights):_top(guests[0]);capture(guests[0],f'ghostlight-hotel-audit-{rnd}')
    return {'mode':'GHOSTLIGHT_HOTEL','nights':nights,'configured_nights':total,'players':len(pages),'pranks_tested':pranked,'guarded_prank_blocked_then_retry':guarded,'guest_deliveries':delivered,'distinct_rotating_pranksters':len(roles),'webgl_board_seen':three_d_seen,'two_step_deliveries':two_steps,'distinct_themes':len(themes),'distinct_prop_variants':len(prop_names),'mobile_orientation_taps':True}
