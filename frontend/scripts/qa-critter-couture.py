"""End-to-end Critter Couture player actions; use real socket-admitted pages."""
import re, os

OUTFITS = [
    ('Mochi the frog','Frosted crystal crown','Baker’s pocket apron','Glow lantern','Celebration jump'),
    ('Fig the raccoon','Mint café beret','Explorer utility vest','Pocket storybook','A friendly wave'),
    ('Pip the fox','Orbit visor','Stargazer hoodie','Petal teacup','Moonwalk sway'),
]
TABS = ['Critter 1','Headwear 2','Outfit 3','Prop 4','Pose 5']

def _activate(page, locator):
    locator.wait_for(state='visible',timeout=15000)
    assert locator.is_enabled(),f'disabled control {locator}'
    if page.viewport_size['width']<600:
        locator.tap(force=True,timeout=15000)
    else:
        locator.press('Enter',timeout=15000)

def _dress(page, index, full=True):
    page.bring_to_front()
    page.locator('.couture-workspace .couture-tabs').wait_for(state='visible', timeout=10000)
    for slot,(tab,name) in enumerate(zip(TABS,OUTFITS[index%len(OUTFITS)])):
        # One player exercises every wardrobe slot; peers choose distinct valid
        # partial outfits. All untouched slots have explicit legal defaults.
        if not full and slot not in (0,1):
            continue
        _activate(page,page.get_by_role('button',name=tab,exact=True))
        item=page.get_by_role('button',name=re.compile('^'+re.escape(name)+','))
        _activate(page,item)
        assert item.get_attribute('aria-pressed')=='true',f'{name} not selected'
    assert page.get_by_role('button',name=re.compile('Lock my look')).is_enabled(), 'valid outfit should lock'

def play_critter_couture(pages,capture):
    """Play three entire style/vote/reveal rounds and assert the result."""
    assert len(pages)>=2
    for round_index in range(3):
        for index,page in enumerate(pages):
            _dress(page,index,full=(index==0 and round_index==0))
        if round_index==0:
            capture(pages[0],'critter-couture-dressing')
        for i,page in enumerate(pages):
            _activate(page,page.get_by_role('button',name=re.compile('Lock my look')))
            if i==0 and round_index==0 and os.environ.get('QA_COUTURE_RECONNECT')=='1':
                page.get_by_role('button',name='Locked').wait_for(timeout=10000)
                page.reload(wait_until='domcontentloaded')
                page.get_by_role('button',name='Locked').wait_for(timeout=15000)
                page.get_by_role('button',name='Headwear 2').click()
                assert page.get_by_role('button',name=re.compile('^Frosted crystal crown,')).get_attribute('aria-pressed')=='true'
        for page in pages:
            page.bring_to_front()
            page.get_by_role('heading',name='Who wore it best?').wait_for(timeout=12000)
            assert page.locator('.couture-look').count()==len(pages)
            own=page.locator('.couture-look').filter(has_text='Your entry')
            _activate(page,own)
            assert page.get_by_role('button',name=re.compile('Vote for this look')).is_disabled(), 'self-voting must be disabled'
            rival=page.locator('.couture-look').filter(has_text='Preview').first
            _activate(page,rival)
            assert page.get_by_role('button',name=re.compile('Vote for this look')).is_enabled()
        if round_index==0:
            capture(pages[0],'critter-couture-runway')
        for i,page in enumerate(pages):
            _activate(page,page.get_by_role('button',name=re.compile('Vote for this look')))
            if i==0 and round_index==0 and os.environ.get('QA_COUTURE_RECONNECT')=='1':
                page.get_by_role('button',name='Locked').wait_for(timeout=10000)
                page.reload(wait_until='domcontentloaded')
                page.get_by_role('button',name='Locked').wait_for(timeout=15000)
                assert page.locator('.couture-look').filter(has_text='Voted').count()==1
        for page in pages:
            page.get_by_role('heading',name='The results are in').wait_for(timeout=12000)
            assert page.locator('.couture-result').count()==len(pages)
            points=[int(re.search(r'\d+',el.inner_text()).group()) for el in page.locator('.couture-result-points').all()]
            assert sum(points)>0 and all(0<=x<=100 for x in points),points
        if round_index==0:
            capture(pages[0],'critter-couture-reveal')
        if round_index<2:
            for page in pages:
                page.locator('.couture-tabs').wait_for(timeout=20000)

def play_critter_couture_solo(pages,capture):
    """Play a solo brief, verify direct reveal and an objective score."""
    page=pages[0]
    _dress(page,0)
    _activate(page,page.get_by_role('button',name=re.compile('Lock my look')))
    page.get_by_role('heading',name='Your style report').wait_for(timeout=10000)
    assert page.locator('.couture-result').count()==1
    points=int(re.search(r'\d+',page.locator('.couture-result-points').inner_text()).group())
    assert 0<=points<=100
    assert page.locator('.couture-result-stars svg').count()==3
    capture(page,'critter-couture-solo-stars')

def _duel_choose(page, index, optimal=True):
    """Read the visible brief/wardrobe, then select a legal strategy via UI."""
    from itertools import product
    page.bring_to_front()
    rules=page.locator('.couture-targets>span')
    tags=[rules.nth(i).inner_text().split('·')[0].strip().lower() for i in range(rules.count())]
    sig=page.locator('.couture-signature-tip strong').all_text_contents()
    accent=page.locator('.couture-duel-brief>span').first.locator('small').inner_text().strip().split(' ',1)
    slot_names=['critter','headwear','outfit','prop','pose']
    budget=int(re.search(r'\d+',page.locator('.couture-workspace-top strong').inner_text()).group())
    all_options=[]
    for slot,tab in enumerate(TABS):
        _activate(page,page.get_by_role('button',name=tab,exact=True))
        options=[]
        for button in page.locator('.couture-item').all():
            label=button.get_attribute('aria-label')
            name,cost,raw=re.match(r'^(.*), (\d+) tokens, (.*)$',label).groups()
            tags_set=set(raw.split(', '))
            options.append((label,int(cost),tags_set))
        all_options.append(options)
    def score(look):
        cost=sum(o[1] for o in look)
        if cost>budget: return -1
        found=set.union(*(o[2] for o in look))
        hits=sum((t in look[slot_names.index(sig[1].lower())][2]) if t==sig[0].lower() else (t in found) for t in tags)
        return hits*20+20*(accent[0] in look[slot_names.index(accent[1])][2])+20*(hits>=2 and cost<budget)
    # Different opponents choose equally viable but varied outfits; the second
    # deliberately sacrifices polish points to use its preferred wardrobe.
    ranked=[(score((all_options[0][index%len(all_options[0])],*comb)),comb) for comb in product(*all_options[1:])]
    target=100 if optimal else 60
    choices=[c for points,c in ranked if points==target]
    assert choices,f'No {target}-point outfit found'
    pick=(all_options[0][index%len(all_options[0])],*choices[(index*37+len(choices)//2)%len(choices)])
    for tab,option in zip(TABS,pick):
        _activate(page,page.get_by_role('button',name=tab,exact=True))
        item=page.get_by_role('button',name=option[0],exact=True)
        _activate(page,item)
        assert item.get_attribute('aria-pressed')=='true'
    status=page.locator('.couture-status')
    assert status.inner_text().startswith(f'{target}/100 judge score preview'), status.inner_text()
    return target


def play_critter_couture_duel(pages,capture):
    """Complete three real duels, without the old forced vote."""
    assert len(pages)==2
    for i in range(3):
        # Desktop and touch clients use different strategies. Rotate the mobile
        # player once; no component remount should discard the current outfit.
        target_a=_duel_choose(pages[0],i,True)
        target_b=_duel_choose(pages[1],i+1,False)
        if i==0:
            p=pages[1]
            portrait=p.viewport_size.copy()
            selected=p.locator('.couture-item[aria-pressed=true]').get_attribute('aria-label')
            p.set_viewport_size({'width':844,'height':390})
            p.locator('.couture-model').wait_for(timeout=5000)
            assert p.locator('.couture-item[aria-pressed=true]').get_attribute('aria-label')==selected
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 2')
            p.set_viewport_size(portrait)
            # Capture real touch UI, not just a desktop resize.
            capture(p,'critter-duel-wardrobe')
        for p in pages:
            _activate(p,p.get_by_role('button',name=re.compile('Lock my look')))
        for p in pages:
            p.get_by_role('heading',name='The results are in').wait_for(timeout=15000)
            assert p.get_by_role('button',name=re.compile('Vote for this look')).count()==0
            scores=sorted(int(re.search(r'\d+',el.inner_text()).group()) for el in p.locator('.couture-result-points').all())
            assert scores==sorted([target_a,target_b]),scores
        if i==0:
            capture(pages[0],'critter-duel-judge-report')
        if i<2:
            for p in pages:
                p.locator('.couture-tabs').wait_for(timeout=20000)
