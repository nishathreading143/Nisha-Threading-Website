import { initializeTestEnvironment,assertSucceeds,assertFails } from '@firebase/rules-unit-testing';
import {ref,set,update,get,serverTimestamp} from 'firebase/database';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const env=await initializeTestEnvironment({projectId:'demo-nisha-spark',database:{rules:fs.readFileSync('database.rules.json','utf8'),host:'127.0.0.1',port:9000}});
const base='schedulerV1', customer=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:verified}).database(), owner=env.authenticatedContext('owner',{email:'nishathreading143@gmail.com',email_verified:true}).database();
const month=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'America/Los_Angeles'}).format(new Date()).slice(0,7);
const initial=JSON.parse(fs.readFileSync('coupon-challenge-data.json','utf8'))[0];
function pathToGoal(initial){
 const q=[[initial,[]]], seen=new Set([initial.join('')]);
 for(let j=0;j<q.length;j++){
  const [b,p]=q[j];if(b.every((x,i)=>x===i))return [initial,...p];
  const z=b.indexOf(8);
  for(let i=0;i<9;i++)if(Math.abs(i%3-z%3)+Math.abs(Math.floor(i/3)-Math.floor(z/3))===1){const n=b.slice();[n[i],n[z]]=[n[z],n[i]];const k=n.join('');if(!seen.has(k)){seen.add(k);q.push([n,[...p,n]]);}}
 }
 throw Error('Unsolvable puzzle');
}
const solution=pathToGoal(initial), proof=()=>({score:solution.length-1,steps:Object.fromEntries(solution.map((b,i)=>['s'+i,{i,blank:b.indexOf(8),...Object.fromEntries(b.map((v,k)=>['p'+k,v]))}]))});
const awardRef=(db,uid,m=month)=>ref(db,base+'/couponAwards/'+uid+'/'+m);
const proofRef=(db,uid,m=month)=>ref(db,base+'/couponProofs/'+uid+'/'+m);
const award=(uid,p=proof())=>({email:uid+'@example.test',rewardId:randomUUID(),awardedAt:serverTimestamp(),score:p.score});
function claim(db,uid,p=proof(),m=month,a=award(uid,p)){return update(ref(db,base),{['couponAwards/'+uid+'/'+m]:a,['couponProofs/'+uid+'/'+m]:p});}
try{
 await env.clearDatabase(); const a=customer('a'),b=customer('b');
 await assertFails(set(awardRef(a,'a'),award('a')));
 await assertFails(set(proofRef(a,'a'),proof()));
 await assertFails(claim(customer('unverified',false),'unverified'));
 await assertFails(claim(env.unauthenticatedContext().database(),'guest'));
 await assertFails(claim(a,'a',proof(),'2000-01'));
 {const p=proof();p.steps.s1.p0=8;await assertFails(claim(a,'a',p));}
 {const p=proof();delete p.steps.s1;await assertFails(claim(a,'a',p));}
 {const p=proof();p.steps.s0.p0=8;await assertFails(claim(a,'a',p));}
 {const p=proof();p.steps['s'+p.score].p0=1;await assertFails(claim(a,'a',p));}
 {const p=proof();p.score=101;await assertFails(claim(a,'a',p));}
 {const p=proof();await assertFails(claim(a,'a',p,month,{...award('a',p),email:'other@example.test'}));}
 await assertSucceeds(claim(a,'a'));const got=(await assertSucceeds(get(awardRef(a,'a')))).val();assert.equal(got.score,solution.length-1);
 await assertFails(claim(a,'a'));
 await assertFails(get(awardRef(b,'a')));
 await assertFails(get(proofRef(a,'a')));
 await assertSucceeds(get(awardRef(owner,'a')));
 await assertSucceeds(get(proofRef(owner,'a')));
 await assertFails(set(ref(a,base+'/couponAwards/a/'+month+'/redeemedAt'),serverTimestamp()));
 await assertFails(set(ref(b,base+'/couponAwards/a/'+month+'/redeemedAt'),serverTimestamp()));
 await assertSucceeds(set(ref(owner,base+'/couponAwards/a/'+month+'/redeemedAt'),serverTimestamp()));
 await assertFails(set(ref(owner,base+'/couponAwards/a/'+month+'/redeemedAt'),serverTimestamp()));
 await assertSucceeds(claim(b,'b'));
 console.log('PASS: monthly awards, valid/invalid legal move proof, verification, identity, data privacy, duplicate prevention, and owner redemption.');
}finally{await env.cleanup();}
