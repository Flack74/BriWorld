"""End-to-end Critter Couture player actions; use real socket-admitted pages."""
import re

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
        for page in pages:
            _activate(page,page.get_by_role('button',name=re.compile('Lock my look')))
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
        for page in pages:
            _activate(page,page.get_by_role('button',name=re.compile('Vote for this look')))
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
