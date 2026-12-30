"""Build the coupon rules and the matching set of solvable 3×3 starting boards.

Keep the rest of the scheduler rules unchanged. The rule table uses Pacific
calendar months 2026–2041; extend it before 2042.
"""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,random
r=Path('database.rules.json')
data=json.loads(r.read_text())
rng=random.Random(731430)
starts=[]
def neighbors(p):
    return [q for q in (p-3,p+3,p-1,p+1) if 0<=q<9 and abs(p//3-q//3)+abs(p%3-q%3)==1]
while len(starts)<24:
    b=list(range(9));z=8;prev=-1
    for _ in range(13):
        q=rng.choice([p for p in neighbors(z) if p!=prev]);b[z],b[q]=b[q],b[z];prev,z=z,q
    if sum(i!=x for i,x in enumerate(b))>=6 and b not in starts:starts.append(b)
Path('coupon-challenge-data.json').write_text(json.dumps(starts,separators=(',',':'))+'\n')
owner="(auth != null && auth.token.email_verified === true && auth.token.email != null && auth.token.email === 'nishathreading143@gmail.com')"
member="(auth != null && auth.token.email_verified === true && auth.token.email != null && auth.token.email !== 'nishathreading143@gmail.com' && auth.uid === $uid && root.child('schedulerV1').child('members').child($uid).child('active').val() !== false)"
ownread="(auth != null && auth.token.email_verified === true && auth.token.email != null && auth.uid === $uid)"
def month_start(y,m):return int(datetime(y,m,1,tzinfo=ZoneInfo('America/Los_Angeles')).timestamp()*1000)
years=[]
for y in range(2026,2042):
    clauses=[]
    for m in range(1,13):
        nY,nM=(y+1,1) if m==12 else (y,m+1)
        clauses.append(f"($month === '{y:04}-{m:02}' && now >= {month_start(y,m)} && now < {month_start(nY,nM)})")
    years.append('('+' || '.join(clauses)+')')
monthValid='('+' || '.join(years)+')'
# A rolling 183-day waiting period. Check all historical month-keyed awards,
# including existing awards from the earlier monthly promotion. Time bounds
# short-circuit irrelevant years/months so only recent entries are inspected.
COOLDOWN=183*86400000
cooldown_years=[]
for y in range(2026,2042):
    clauses=[]
    for m in range(1,13):
        nY,nM=(y+1,1) if m==12 else (y,m+1)
        node=f"data.parent().child('{y:04}-{m:02}')"
        clauses.append(f"(now < {month_start(y,m)} || now >= {month_start(nY,nM)+COOLDOWN} || !{node}.exists() || {node}.child('awardedAt').val() <= now - {COOLDOWN})")
    cooldown_years.append(f"(now < {month_start(y,1)} || now >= {month_start(y+1,1)+COOLDOWN} || ("+' && '.join(clauses)+"))")
cooldownValid='('+' && '.join(cooldown_years)+')'

uuid="/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/"
claim_root="newData.parent().parent().parent().child('couponAwards').child($uid).child($month)"
proof_root="newData.parent().parent().parent().child('couponProofs').child($uid).child($month)"
priorClaim="root.child('schedulerV1').child('couponAwards').child($uid).child($month)"
priorProof="root.child('schedulerV1').child('couponProofs').child($uid).child($month)"
score="newData.child('score').val()"
award="newData.child('awardedAt').val()"
rule_int=lambda s,lo,hi:f"{s}.isNumber() && {s}.val() % 1 === 0 && {s}.val() >= {lo} && {s}.val() <= {hi}"
claim={
 ".write":f"{member} && !data.exists() && newData.exists() && !{priorProof}.exists() && {proof_root}.exists() && newData.child('email').val() === auth.token.email && {award} >= now - 10000 && {award} <= now && !newData.child('redeemedAt').exists() && {monthValid} && {cooldownValid}",
 ".validate":f"newData.hasChildren(['rewardId','email','score','awardedAt']) && {proof_root}.child('score').val() === {score}",
 "rewardId":{".validate":f"newData.isString() && newData.val().matches({uuid})"},
 "email":{".validate":"newData.isString() && newData.val().length > 0 && newData.val().length <= 254"},
 "score":{".validate":rule_int('newData',1,100)},
 "awardedAt":{".validate":"newData.isNumber() && newData.val() > 0 && newData.val() <= now"},
 "redeemedAt":{".write":f"{owner} && !data.exists() && data.parent().exists() && newData.isNumber() && now < data.parent().child('awardedAt').val() + 2592000000 && newData.val() >= now - 10000 && newData.val() <= now", ".validate":"newData.isNumber() && newData.val() >= newData.parent().child('awardedAt').val() && newData.val() < newData.parent().child('awardedAt').val() + 2592000000 && newData.val() <= now"},
 "$other":{".validate":False}
}
# One immutable proof and reward must be written atomically. Each step checks its
# index, a legal blank movement, and an exact swap of the two affected positions.
# No missing, skipped or forged board state can satisfy the inductive chain.
pN=lambda i:f"newData.child('p{i}').val()"
i="newData.child('i').val()";blank="newData.child('blank').val()"
prev=f"newData.parent().child('s' + ({i} - 1))"
pb=f"{prev}.child('blank').val()"
startOK='('+' || '.join('('+' && '.join(f"{pN(k)} === {v}" for k,v in enumerate(b))+')' for b in starts)+')'
adj=f"(({blank} === {pb} + 3 || {blank} === {pb} - 3) || ({pb} % 3 !== 2 && {blank} === {pb} + 1) || ({pb} % 3 !== 0 && {blank} === {pb} - 1))"
swap=[]
for k in range(9):
    p=pN(k);pv=f"{prev}.child('p{k}').val()";moved=f"{prev}.child('p' + {blank}).val()"
    swap.append(f"(({blank} === {k} && {p} === 8) || ({pb} === {k} && {p} === {moved}) || ({blank} !== {k} && {pb} !== {k} && {p} === {pv}))")
stepFields=['i','blank']+['p'+str(k) for k in range(9)]
step={".validate":f"newData.hasChildren({json.dumps(stepFields)}) && newData.child('i').isNumber() && {i} % 1 === 0 && {i} >= 0 && {i} <= newData.parent().parent().child('score').val() && $step === ('s' + {i}) && newData.child('blank').isNumber() && {blank} % 1 === 0 && {blank} >= 0 && {blank} <= 8 && newData.child('p' + {blank}).val() === 8 && (({i} === 0 && {startOK}) || ({i} > 0 && {prev}.exists() && {adj} && "+' && '.join(swap)+"))"}
for field in stepFields:step[field]={".validate":rule_int('newData',0,100 if field=='i' else 8)}
step['$other']={'.validate':False}
finish=f"newData.child('steps').child('s' + {score})"
proof={
 ".write":f"{member} && !data.exists() && newData.exists() && !{priorClaim}.exists() && {claim_root}.exists()",
 ".validate":f"newData.hasChildren(['score','steps']) && {score} === {claim_root}.child('score').val() && newData.child('steps/s0').exists() && {finish}.exists() && {finish}.child('blank').val() === 8 && "+' && '.join(f"{finish}.child('p{k}').val() === {k}" for k in range(9)),
 "score":{".validate":rule_int('newData',1,100)},
 "steps":{"$step":step},
 "$other":{".validate":False}
}
rules=data['rules']['schedulerV1']
rules['couponAwards']={'.read':owner,'$uid':{'.read':ownread,'$month':claim}}
rules['couponProofs']={'.read':owner,'$uid':{'$month':proof}}
receipt=rules['inboxRead']['$uid']['$event']['.validate']
rules['inboxRead']['$uid']['$event']['.validate']=receipt.replace('(requested|approved|cancelled|declined|updated)','(requested|approved|cancelled|declined|updated|coupon)')
r.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
print('Generated',len(starts),'solvable boards;',len(monthValid),'month-window characters; rules bytes',r.stat().st_size)
