import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const project='demo-nisha-spark-default-rtdb',root='http://127.0.0.1:9000/';
function token(uid,verified=true,email=uid+'@example.test'){
 const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const iat=Math.floor(Date.now()/1000);
 return enc({alg:'none',type:'JWT'})+'.'+enc({iss:'https://securetoken.google.com/demo-nisha-spark',aud:'demo-nisha-spark',iat,exp:iat+3600,auth_time:iat,sub:uid,user_id:uid,email,email_verified:verified,firebase:{sign_in_provider:'password',identities:{}}})+'.';
}
async function rest(method,path,data,auth,pass=true){
 let url=root+path+'.json?ns='+project;if(auth&&auth!=='owner')url+='&auth='+encodeURIComponent(auth);
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(auth==='owner'?{Authorization:'Bearer owner'}:{})},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(5000)});
 const body=await r.text();assert.equal(r.ok,pass,method+' '+path+' '+r.status+' '+body.slice(0,500));return JSON.parse(body);
}
const owner=token('owner',true,'nishathreading143@gmail.com'),a=token('a'),b=token('b');
const month=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'America/Los_Angeles'}).format(new Date()).slice(0,7);
const initial=JSON.parse(readFileSync('coupon-challenge-data.json','utf8'))[0];
function solve(b){const q=[[b,[]]],seen=new Set([b.join('')]);for(let j=0;j<q.length;j++){let [a,p]=q[j];if(a.every((x,i)=>x===i))return [b,...p];let z=a.indexOf(8);for(let n=0;n<9;n++)if(Math.abs(z%3-n%3)+Math.abs(Math.floor(z/3)-Math.floor(n/3))===1){let c=a.slice();[c[z],c[n]]=[c[n],c[z]];let k=c.join('');if(!seen.has(k)){seen.add(k);q.push([c,[...p,c]])}}}}
const solution=solve(initial),proof=()=>({score:solution.length-1,steps:Object.fromEntries(solution.map((b,i)=>['s'+i,{i,blank:b.indexOf(8),...Object.fromEntries(b.map((v,k)=>['p'+k,v]))}]))});
const stamp={'.sv':'timestamp'},award=(uid,p=proof())=>({email:uid+'@example.test',rewardId:randomUUID(),awardedAt:stamp,score:p.score});
const base='schedulerV1',awardPath=(uid,m=month)=>'couponAwards/'+uid+'/'+m,proofPath=(uid,m=month)=>'couponProofs/'+uid+'/'+m;
const claim=(auth,uid,p=proof(),pass=true,m=month,r=award(uid,p))=>rest('PATCH',base,{[awardPath(uid,m)]:r,[proofPath(uid,m)]:p},auth,pass);
await rest('PUT','.settings/rules',JSON.parse(readFileSync('database.rules.json','utf8')),'owner');
await rest('PUT','',null,'owner');
await rest('PUT',base+'/'+awardPath('a'),award('a'),a,false);
await rest('PUT',base+'/'+proofPath('a'),proof(),a,false);
await claim(token('unverified',false),'unverified',proof(),false);
await claim(null,'guest',proof(),false);
await claim(a,'a',proof(),false,'2000-01');
{let p=proof();p.steps.s1.p0=8;await claim(a,'a',p,false);}
{let p=proof();delete p.steps.s1;await claim(a,'a',p,false);}
{let p=proof();p.steps.s0.p0=8;await claim(a,'a',p,false);}
{let p=proof();p.steps['s'+p.score].p0=1;await claim(a,'a',p,false);}
{let p=proof();p.score=101;await claim(a,'a',p,false);}
{let p=proof();await claim(a,'a',p,false,month,{...award('a',p),email:'other@example.test'});}
await claim(a,'a');
const got=await rest('GET',base+'/'+awardPath('a'),undefined,a);assert.equal(got.score,solution.length-1);
await claim(a,'a',proof(),false);
await rest('GET',base+'/'+awardPath('a'),undefined,b,false);
await rest('GET',base+'/'+proofPath('a'),undefined,a,false);
await rest('GET',base+'/'+awardPath('a'),undefined,owner);
await rest('GET',base+'/'+proofPath('a'),undefined,owner);
await rest('PUT',base+'/'+awardPath('a')+'/redeemedAt',stamp,a,false);
await rest('PUT',base+'/'+awardPath('a')+'/redeemedAt',stamp,owner,true);
await rest('PUT',base+'/'+awardPath('a')+'/redeemedAt',stamp,owner,false);
await claim(b,'b');
console.log('PASS: Firebase REST emulator verified coupon rules, legal move proof, one-per-month limit, privacy and redemption.');

// Appointment notes: new optional field on the private request, not public slots.
const start=Math.ceil((Date.now()+86400000)/900000)*900000,date=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Los_Angeles'}).format(new Date(start));
await rest('PUT',base+'/config/open',true,owner);
for(let i=0;i<5;i++)await rest('PUT',base+'/slots/'+date+'/'+(start+i*900000),{start:start+i*900000,minute:600+i*15,allow:'all'},owner);
function request(uid,auth,id,slot,notes,pass=true,service='s00'){
 const rec={uid,email:uid+'@example.test',name:'Member '+uid,service,date,start:slot,duration:15,status:'pending',createdAt:stamp,updatedAt:stamp,...(notes===undefined?{}:{notes})};
 return rest('PATCH',base,{['requests/'+id]:rec,['slots/'+date+'/'+slot+'/hold']:id,['memberRate/'+uid]:{id,at:stamp}},auth,pass);
}
const id=randomUUID(),p=base+'/requests/'+id,notes='Please keep my natural brow shape.\nI prefer a soft arch.';
await request('a',a,id,start,notes);
assert.equal((await rest('GET',p,undefined,owner)).notes,notes);
assert.equal((await rest('GET',p,undefined,a)).notes,notes);
await rest('GET',p,undefined,b,false);await rest('GET',p,undefined,null,false);
await rest('GET',base+'/slots/'+date+'/'+start,undefined,b); // slot contains hold, not client notes
await rest('PATCH',p,{notes:'changed',updatedAt:stamp},owner,false);
await rest('PATCH',p,{notes:null,updatedAt:stamp},owner,false);
await rest('PATCH',p,{notes:'changed',updatedAt:stamp},a,false);
await rest('PATCH',p,{status:'approved',approvedAt:stamp,updatedAt:stamp},owner);
assert.equal((await rest('GET',p,undefined,owner)).notes,notes);
await request('b',b,randomUUID(),start+900000,'x'.repeat(501),false);
await request('b',b,randomUUID(),start+900000,{invalid:true},false);
const emptyId=randomUUID();await request('b',b,emptyId,start+900000,undefined);assert.equal((await rest('GET',base+'/requests/'+emptyId,undefined,b)).notes,undefined);
await rest('PATCH',base,{['slots/'+date+'/'+start+'/hold']:null,['requests/'+id+'/status']:'cancelled',['requests/'+id+'/updatedAt']:stamp,['requests/'+id+'/cancelledAt']:stamp,['requests/'+id+'/cancelledBy']:'member',['requests/'+id+'/location']:null},a);
assert.equal((await rest('GET',p,undefined,a)).notes,notes);
console.log('PASS: private optional appointment notes, owner approval, receipt preservation, cancellation and 500-character rule.');

for(const [i,service] of ['s47','s48','s49'].entries()){
 const uid='lash'+i,id=randomUUID(),auth=token(uid),slot=start+(i+2)*900000;
 await request(uid,auth,id,slot,undefined,i<2,service);
 if(i<2)assert.equal((await rest('GET',base+'/requests/'+id,undefined,owner)).service,service);
}
console.log('PASS: both new lash service IDs accepted; unknown service ID rejected.');

// Legacy monthly awards must count towards the new rolling 183-day limit.
function monthAt(ms){return new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'America/Los_Angeles'}).format(new Date(ms)).slice(0,7)}
const cooldown=183*86400000;
for (const [uid,age,allowed] of [['recent',32*86400000,false],['almost',cooldown-86400000,false],['eligible',cooldown+60000,true]]){
 const previous=Date.now()-age,previousMonth=monthAt(previous);
 await rest('PUT',base+'/'+awardPath(uid,previousMonth),{email:uid+'@example.test',rewardId:randomUUID(),score:13,awardedAt:previous},'owner');
 await claim(token(uid),uid,proof(),allowed);
}
console.log('PASS: prior awards from other months enforce a rolling 183-day limit; an older award permits a new win.');
