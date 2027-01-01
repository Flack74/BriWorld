"""Real UI-only playthroughs for Sketch Relay and Snapshot Switch.

All actions go through the rendered controls. Snapshot changes are inferred by
remembering the visible descriptions in the original photo; no private server
state or websocket traffic is read.
"""
import re,os
from pathlib import Path

def _single_shot(page,name):
    out=Path(os.environ.get("QA_OUT","/tmp/briworld-qa-results"))
    out.mkdir(parents=True,exist_ok=True)
    path=out/name
    page.screenshot(path=str(path),animations="allow")
    return str(path)

def _keyboard_view(page):
    original=page.viewport_size
    field=page.get_by_role("textbox",name="Your caption")
    value=field.input_value()
    field.focus()
    page.set_viewport_size({"width":390,"height":400})
    field.scroll_into_view_if_needed()
    box=field.bounding_box()
    assert box and box["y"]+box["height"]>0 and box["y"]<400,box
    submit=page.get_by_role("button",name="Pass caption",exact=True)
    submit.scroll_into_view_if_needed()
    box=submit.bounding_box()
    assert submit.is_enabled() and box and box["y"]>=0 and box["y"]+box["height"]<=400,box
    shot=_single_shot(page,"sketch_relay-mobile-keyboard-400.png")
    assert field.input_value()==value
    page.set_viewport_size(original)
    field.evaluate("(element)=>element.blur()")
    return shot

def _visible(page, selector, timeout=25000):
    return page.locator(selector).first.wait_for(state="visible", timeout=timeout)

def _draw(page, variant, touch=False):
    pad=page.get_by_role("application",name=re.compile("Drawing canvas"))
    pad.scroll_into_view_if_needed()
    pad.wait_for(state="visible")
    # Paint a friendly geometric animal face, with the pointer rather than a
    # test-only setter. Different colours and paths exercise the drawing editor.
    p=pad.bounding_box()
    assert p and p["width"]>100 and p["height"]>50,p
    touch_tested=False
    def stroke(points):
        nonlocal touch_tested
        if touch and not touch_tested:
            touch_tested=True
            session=page.context.new_cdp_session(page)
            def contact(pair):
                return {"x":p["x"]+p["width"]*pair[0],"y":p["y"]+p["height"]*pair[1],"id":1,"radiusX":4,"radiusY":4,"force":1}
            session.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[contact(points[0])]})
            for pair in points[1:]:
                session.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[contact(pair)]})
            session.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
            session.detach()
            # Confirm the very first touch alone painted the visible canvas.
            painted=pad.evaluate("(element,[x,y])=>{const data=element.getContext('2d').getImageData(Math.floor(x*element.width),Math.floor(y*element.height),1,1).data;return Array.from(data)}",list(points[0]))
            assert painted[:3]==[35,50,55], f"Touch stroke did not paint: {painted}"
            return
        first=points[0]
        page.mouse.move(p["x"]+p["width"]*first[0],p["y"]+p["height"]*first[1])
        page.mouse.down()
        for x,y in points[1:]:
            page.mouse.move(p["x"]+p["width"]*x,p["y"]+p["height"]*y,steps=2)
        page.mouse.up()
    page.get_by_role("button",name="Ink",exact=True).click()
    page.get_by_role("button",name="Medium brush",exact=True).click()
    pad.scroll_into_view_if_needed()
    p=pad.bounding_box()
    stroke([(0.28,.65),(.24,.34),(.32,.14),(.43,.32),(.58,.32),(.70,.14),(.77,.34),(.71,.65),(.56,.78),(.43,.78),(.28,.65)])
    stroke([(.40,.46),(.42,.50)])
    stroke([(.61,.46),(.59,.50)])
    page.get_by_role("button",name=["Coral","Azure","Fern","Plum"][variant%4],exact=True).click()
    pad.scroll_into_view_if_needed()
    p=pad.bounding_box()
    stroke([(.44,.62),(.50,.66),(.56,.62)])
    # Undo a deliberate accidental mark, exercising the history path.
    stroke([(.86,.80),(.90,.82),(.85,.83)])
    page.get_by_role("button",name="Undo",exact=True).click()
    assert page.get_by_role("button",name="Pass drawing",exact=True).is_enabled()

def play_sketch_relay(pages,capture):
    assert len(pages)>=2
    for pg in pages:_visible(pg,'.sr-stage')
    steps=min(4,len(pages))
    keyboard_shot=None
    for round_number in range(1,3):
        for step in range(steps):
            drawing=step%2==0
            for pg in pages:
                if drawing:_visible(pg,'.sr-draw-pad',25000)
                else:_visible(pg,'.sr-guess-card textarea',25000)
                assert re.sub(r'\s','',pg.locator('.sr-session-strip > div:first-child strong').inner_text())==f'{round_number}/2'
            if drawing:
                for index,pg in enumerate(pages):
                    _draw(pg,index+step,touch=index==len(pages)-1)
                if round_number==1:
                    pages[0].locator(".bw-arena-scroll").evaluate("(el)=>el.scrollTop=0")
                    capture(pages[0],f"sketch-relay-draw-pass-{step+1}")
                    if step==0:
                        mobile=pages[-1]
                        mobile.locator(".bw-arena-scroll").evaluate("(el)=>el.scrollTop=0")
                        for label in ("Pass drawing","Undo","Medium brush"):
                            box=mobile.get_by_role("button",name=label,exact=True).bounding_box()
                            assert box and box["height"]>=44 and box["y"]>=0 and box["y"]+box["height"]<=mobile.viewport_size["height"]-53, f"Mobile control not initially reachable: {label} {box}"
                        capture(mobile,"sketch-relay-mobile-canvas")
                for pg in pages:pg.get_by_role("button",name="Pass drawing",exact=True).click()
            else:
                for index,pg in enumerate(pages):
                    pg.get_by_role('textbox',name='Your caption').fill(["A curious raccoon in a paper hat","A fox doing a silly dance","A cat with round glasses","A rabbit wearing boots"][index%4])
                if round_number==1:
                    keyboard_shot=_keyboard_view(pages[-1])
                    capture(pages[0],f"sketch-relay-caption-{step+1}")
                for pg in pages:pg.get_by_role("button",name="Pass caption",exact=True).click()
        if len(pages)>=3:
            for pg in pages:
                _visible(pg,'.sr-gallery .sr-film-grid')
                assert pg.locator('.sr-film-card').count()==steps
                assert pg.locator('.sr-author').count()==0, "private identities leaked in anonymous vote"
                tabs=pg.locator('.sr-film-tab').all()
                candidate=next(tab for tab in tabs if "Your start" not in tab.inner_text())
                candidate.click()
                assert pg.get_by_role('button',name='Vote for this relay').is_enabled()
            if round_number==1:capture(pages[0],"sketch-relay-anonymous-gallery")
            for pg in pages:pg.get_by_role('button',name='Vote for this relay').click()
        for pg in pages:
            _visible(pg,'.sr-gallery-footer strong')
            text=pg.locator('.sr-gallery-footer strong').inner_text()
            gained=int(re.search(r'\+(\d+)',text).group(1))
            assert gained>=steps*20, (gained,steps,text)
            assert pg.locator('.sr-author').count()==steps
        pages[0].locator(".sr-gallery").scroll_into_view_if_needed()
        capture(pages[0],f"sketch-relay-reveal-round-{round_number}")
    pages[0].get_by_role("button",name="Lobby",exact=True).wait_for(timeout=22000)
    return {"mode":"SKETCH_RELAY","rounds":2,"stages_per_round":steps,"players":len(pages),"keyboard_screenshot":keyboard_shot,"tested": "Pointer and CDP touch strokes, colours, undo, typed captions, anonymous gallery voting, revealed authors and positive participation scoring."}

def _snapshot_observations(page):
    return {node.get_attribute('data-object-id'):node.get_attribute('aria-label') for node in page.locator('[data-object-id]').all()}

def play_snapshot_switch(pages,capture):
    assert len(pages)>=2
    seen_scenes=set()
    original_shot=None
    for round_number in range(1,5):
        memory=[]
        for pg in pages:
            _visible(pg,'.ss-stage[data-stage="observe"]',26000)
            assert re.sub(r'\s','',pg.locator('.ss-photo-header .ss-kicker').inner_text())==f'FILM{round_number:02d}/4'
            memory.append(_snapshot_observations(pg))
            assert len(memory[-1])==8
        scene=pages[0].locator('.ss-photo-header h3').inner_text()
        assert scene not in seen_scenes,scene
        seen_scenes.add(scene)
        if round_number==1:
            original_shot=_single_shot(pages[0],"snapshot_switch-original-observation.png")
        for pg in pages:pg.get_by_role('button',name='Ready for the switch').click()
        for index,pg in enumerate(pages):
            _visible(pg,'.ss-stage[data-stage="find"]')
            current=_snapshot_observations(pg)
            differences=[key for key in memory[index] if memory[index][key]!=current[key]]
            assert len(differences)==2,(differences,memory[index],current)
            # Desktop selects the illustrated objects in the room, mobile uses
            # the accessible object thumbnail buttons.
            for key in differences:
                if index==len(pages)-1:
                    label=current[key]
                    pg.get_by_role("button",name='Select '+label,exact=True).click()
                else:
                    pg.locator(f'[data-object-id="{key}"]').click()
            assert pg.locator('.ss-object-button[aria-pressed="true"]').count()==2
            if index==0 and round_number==1:
                pg.locator('.ss-pin-button').click()
                pg.locator('.ss-pin-board li').first.wait_for(timeout=6000)
        if round_number==1:
            pages[0].locator(".bw-arena-scroll").evaluate("(el)=>el.scrollTop=0")
            capture(pages[0],"snapshot-switch-find-and-pin")
            mobile=pages[-1]
            mobile.locator(".bw-arena-scroll").evaluate("(el)=>el.scrollTop=0")
            box=mobile.get_by_role("button",name="Lock observations").bounding_box()
            assert box and box["height"]>=44 and box["y"]>=0 and box["y"]+box["height"]<=mobile.viewport_size["height"]-53, f"Mobile Lock not initially reachable: {box}"
            capture(mobile,"snapshot-switch-mobile-picks")
        for pg in pages:pg.get_by_role('button',name='Lock observations').click()
        for pg in pages:
            _visible(pg,'.ss-stage[data-stage="reveal"]')
            assert pg.locator('.ss-change-row').count()==2
            score=pg.locator('.ss-result-list li').all_inner_texts()
            assert len(score)==len(pages)
            assert all("+120" in item and "perfect" in item for item in score),score
        if round_number in (1,4):
            capture(pages[0],f"snapshot-switch-reveal-{round_number}")
            pages[0].get_by_role('button',name='Show before snapshot').click()
            assert _snapshot_observations(pages[0])==memory[0]
    pages[0].get_by_role("button",name="Lobby",exact=True).wait_for(timeout=22000)
    return {"mode":"SNAPSHOT_SWITCH","rounds":4,"players":len(pages),"scenes":sorted(seen_scenes),"points_per_player":480,"original_screenshot":original_shot,"tested":"Original photo memory, scene hit areas, mobile accessible thumbnails, sharing a clue, lock choices, exact two visible changes and before/after reveal."}
