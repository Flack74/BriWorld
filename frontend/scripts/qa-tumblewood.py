"""Exercise actual Tumblewood UI after the root QA harness has created/joined a room."""
from itertools import combinations, product
from collections import Counter
import re
from playwright.sync_api import expect

SUPPLY={"Tree":3,"Flowers":3,"Pond":2,"Bench":3,"Kiosk":2}
GATE=22
SIZE=5
def neighbors(c):
 r=[]
 if c%5:r.append(c-1)
 if c%5<4:r.append(c+1)
 if c>=5:r.append(c-5)
 if c<20:r.append(c+5)
 return r
def dist(a,b):return abs(a%5-b%5)+abs(a//5-b//5)
def match_wishes(wishes,free,assignment=None,i=0,contract=None,path_count=0):
 if assignment is None:assignment={}
 if i==len(wishes):
  assignment=dict(assignment)
  c=contract or {}
  target=int(c.get("target",0))
  kind=c.get("kind")
  counts=Counter(assignment.values())
  spare=[cell for cell in free if cell not in assignment]
  if kind=="duo":
   f=c["feature"].capitalize()
   if f not in SUPPLY:return None
   for _ in range(max(0,target-counts[f])):
    if not spare or counts[f]>=SUPPLY[f]:return None
    assignment[spare.pop(0)]=f;counts[f]+=1
  if kind=="diversity":
   for f in SUPPLY:
    if len(counts)>=target:break
    if f not in counts:
     if not spare:return None
     assignment[spare.pop(0)]=f;counts[f]+=1
   if len(counts)<target:return None
  if len(assignment)+path_count>min(16,target if kind=="budget" else 16):return None
  return assignment
 x,y,zone,*spacing=wishes[i]
 maxdist=spacing[0] if spacing else 2
 available=free
 free=[c for c in free if zone=="any" or (zone=="quiet" and dist(c,GATE)>=3) or (zone=="near" and dist(c,GATE)<=2)]
 for a,b in sorted(((a,b) for a in free for b in free if a!=b and dist(a,b)<=maxdist and assignment.get(a,x)==x and assignment.get(b,y)==y),key=lambda ab:(int(ab[0] not in assignment)+int(ab[1] not in assignment),dist(*ab),ab)):
  nexta=dict(assignment);nexta[a]=x;nexta[b]=y
  if any(v>SUPPLY[k] for k,v in Counter(nexta.values()).items()):continue
  result=match_wishes(wishes,available,nexta,i+1,contract,path_count)
  if result is not None:return result
 return None
def solve(wishes,rocks,gate=GATE,contract=None):
 contract=contract or {}
 wave={frozenset()}
 for depth in range(7):
  if contract.get("kind")=="compact" and depth>int(contract["target"]):break
  nxt=set()
  for paths in sorted(wave,key=lambda p:(sum(abs(c%5-gate%5) for c in p),tuple(sorted(p)))):
   reachable=set(paths)|{gate}
   free=sorted(set(n for c in reachable for n in neighbors(c))-reachable-set(rocks))
   if len(free)>=len(set(sum((list(w[:2]) for w in wishes),[]))) and (contract.get("kind")!="landmark" or int(contract["cell"]) in paths):
    habitats=match_wishes(wishes,free,contract=contract,path_count=len(paths))
    if habitats is not None:
     return sorted(paths),sorted(habitats.items())
   for p in free:nxt.add(paths|{p})
  wave=nxt
 raise RuntimeError(f'No solution: {wishes}, rocks {rocks}')

def switch_plan(page):
    b=page.get_by_role("button",name="Plan",exact=True)
    if b.get_attribute("aria-pressed")!="true": b.click()
    expect(page.locator(".tumblewood-plan-grid")).to_be_visible()
    quick=page.get_by_role("button",name="Tap to build")
    if quick.count() and quick.get_attribute("aria-pressed")=="true":quick.click()

def place(page,cell,kind):
    switch_plan(page)
    page.locator(f'.tumblewood-tile[data-cell="{cell}"]').click()
    page.get_by_role("button",name=re.compile(fr"^{kind}, \d+ left$")).click()
    before=int(page.locator(".tumblewood-budget strong").inner_text())
    page.get_by_role("button",name=f"Place {kind}",exact=True).click()
    expect(page.locator(".tumblewood-budget strong")).to_have_text(str(before-1), timeout=5000)
    expect(page.locator(f'.tumblewood-tile[data-cell="{cell}"]')).to_have_attribute("aria-label", re.compile("^"+kind+","), timeout=5000)

def play_tumblewood(pages,capture):
    """Play all 3 rounds, shared park if multiple pages, and capture actual 3D / reveal."""
    assert 1<=len(pages)<=4
    lead=pages[0]
    expect(lead.get_by_role("region",name="Tumblewood park game")).to_be_visible(timeout=15000)
    for p in pages: switch_plan(p)
    total=0
    for round_num in range(1,4):
        if round_num>1:
            expect(lead.locator(".tumblewood-overline").first).to_contain_text(f"SEASON {round_num}",timeout=25000)
            for p in pages:switch_plan(p)
        wishes=[]
        for card in lead.locator(".tumblewood-guest").all():
            features=card.locator(".tumblewood-guest-features span").all_text_contents()
            wishes.append([v.strip() for v in features]+[card.get_attribute("data-zone") or "any",int(card.get_attribute("data-distance") or "2")])
        assert len(wishes)==3, wishes
        rocks=[int(tile.get_attribute("data-cell")) for tile in lead.locator('.tumblewood-tile[aria-label^="Boulders,"]').all()]
        c=lead.locator(".tumblewood-contract")
        contract={k:c.get_attribute("data-"+k) for k in ["kind","cell","target","feature"]} if c.count() else {}
        paths,solution=solve(wishes,rocks,contract=contract)
        for index,cell in enumerate(paths):
            place(pages[index%len(pages)],cell,"Path")
        for index,(cell,feature) in enumerate(solution):
            place(pages[index%len(pages)],cell,feature)
        expect(lead.locator(".tumblewood-score-preview")).to_have_attribute("aria-label","3 of 3 visitors delighted, 160 points",timeout=5000)
        total+=160
        if round_num==1:
            view=lead.get_by_role("button",name="3D",exact=True)
            if view.count():
                view.click()
                try:
                    expect(lead.locator(".tumblewood-canvas")).to_be_visible(timeout=8000)
                    lead.wait_for_timeout(1200)
                except Exception:
                    switch_plan(lead)
            capture(lead,"Tumblewood-01-building")
            if len(pages)>1:
                capture(pages[-1],"Tumblewood-02-shared-planner")
        for p in pages:
            p.get_by_role("button",name="Open the gates",exact=True).click()
        expect(lead.locator(".tumblewood-reveal-title h3")).to_have_text("A little paradise!",timeout=5000)
        expect(lead.locator(".tumblewood-reveal-title strong")).to_contain_text("+160")
        if round_num==1:
            capture(lead,"Tumblewood-03-visitors-arrive")
        if round_num==3:
            expect(lead.locator(".tumblewood-footer")).to_contain_text(f"{total} total park points")
            capture(lead,"Tumblewood-04-final-park")
    return {"mode":"TUMBLEWOOD","players":len(pages),"rounds":3,"points":total,"all_guests_delighted":True}

def verify_catalog():
    """Proof-of-solvability for all 280 seeded terrain / visitor triples."""
    pairs=[
        ("Tree","Bench","quiet"),("Flowers","Bench","any"),("Pond","Tree","quiet"),("Flowers","Pond","near"),
        ("Tree","Kiosk","quiet"),("Kiosk","Bench","near"),("Flowers","Tree","quiet"),("Pond","Bench","near"),
    ]
    count=0
    for rocks in [(0,24),(12,4),(7,8),(17,5),(11,13)]:
        for wishes in combinations(pairs,3):
            paths,habitats=solve(wishes,rocks)
            assert len(paths)<=6 and len(paths)+len(habitats)<=16
            count+=1
    return count

if __name__=="__main__":
    print(f"{verify_catalog()} seeded Tumblewood terrain/guest combinations solvable")
