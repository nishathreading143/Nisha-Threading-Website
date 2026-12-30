import { initializeTestEnvironment,assertSucceeds,assertFails } from '@firebase/rules-unit-testing';
import {ref,set,update,get,query,orderByChild,equalTo,serverTimestamp} from 'firebase/database';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const env=await initializeTestEnvironment({projectId:'demo-nisha-spark',database:{rules:fs.readFileSync('database.rules.json','utf8'),host:'127.0.0.1',port:9000}});
const owner=env.authenticatedContext('owner',{email:'nishathreading143@gmail.com',email_verified:true}).database();
const fakeOwner=env.authenticatedContext('fake',{email:'nishathreading143@gmail.com',email_verified:false}).database();
const A=env.authenticatedContext('a',{email:'a@example.test',email_verified:true}).database();
const B=env.authenticatedContext('b',{email:'b@example.test',email_verified:true}).database();
const no=env.unauthenticatedContext().database();
const base='schedulerV1', root=db=>ref(db,base);
const start=Math.ceil((Date.now()+86400000)/900000)*900000,date='2030-01-02',mon='2030-01-07';
const makeId=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const aId=makeId(1),bId=makeId(2),mId=makeId(3);
function create(db,uid,id,d,t,service='s00',email=uid+'@example.test'){
 const stamp=serverTimestamp();return update(root(db),{['requests/'+id]:{uid,email,name:'Member '+uid,date:d,start:t,service,duration:15,status:'pending',createdAt:stamp,updatedAt:stamp},['slots/'+d+'/'+t+'/hold']:id,['memberRate/'+uid]:{id,at:stamp}});
}
try{
 await env.clearDatabase();
 await assertSucceeds(set(ref(owner,base+'/config/open'),true));
 await assertFails(set(ref(fakeOwner,base+'/config/open'),false));
 const slots={};for(let i=0;i<6;i++)slots['slots/'+date+'/'+(start+i*900000)]={start:start+i*900000,minute:600+i*15,allow:'all'};
 for(let i=0;i<3;i++)slots['slots/'+mon+'/'+(start+i*900000)]={start:start+i*900000,minute:600+i*15,allow:'brow-facial'};
 await assertSucceeds(update(root(owner),slots));
 await assertSucceeds(get(ref(no,base+'/config')));
 await assertFails(get(ref(no,base+'/slots')));
 await assertFails(get(ref(fakeOwner,base+'/requests')));
 await assertFails(set(ref(A,base+'/slots/'+date+'/'+start+'/hold'),aId));
 await assertSucceeds(create(A,'a',aId,date,start));
 await assertFails(create(B,'b',bId,date,start));
 await assertSucceeds(get(query(ref(A,base+'/requests'),orderByChild('uid'),equalTo('a'))));
 await assertFails(get(ref(A,base+'/requests')));
 await assertFails(get(ref(B,base+'/requests/'+aId)));
 await assertSucceeds(get(ref(owner,base+'/requests')));
 await assertSucceeds(create(B,'b',bId,date,start+1800000));
 await assertFails(update(root(A),{['requests/'+aId+'/status']:'approved',['requests/'+aId+'/updatedAt']:serverTimestamp()}));
 await assertSucceeds(update(root(owner),{['requests/'+aId+'/status']:'approved',['requests/'+aId+'/updatedAt']:serverTimestamp()}));
 // Expanding into an occupied slot is rejected; a 20-minute appointment occupies 2 slots.
 await assertFails(update(root(owner),{['requests/'+aId+'/duration']:45,['requests/'+aId+'/updatedAt']:serverTimestamp(),['slots/'+date+'/'+(start+900000)+'/hold']:aId,['slots/'+date+'/'+(start+1800000)+'/hold']:aId}));
 await assertFails(update(root(owner),{['requests/'+aId+'/duration']:20,['requests/'+aId+'/updatedAt']:serverTimestamp()}));
 await assertSucceeds(update(root(owner),{['requests/'+aId+'/duration']:20,['requests/'+aId+'/updatedAt']:serverTimestamp(),['slots/'+date+'/'+(start+900000)+'/hold']:aId}));
 assert.equal((await get(ref(owner,base+'/slots/'+date+'/'+(start+900000)+'/hold'))).val(),aId);
 await assertSucceeds(update(root(owner),{['requests/'+aId+'/duration']:15,['requests/'+aId+'/updatedAt']:serverTimestamp(),['slots/'+date+'/'+(start+900000)+'/hold']:null}));
 // A cancellation cannot forget to release a hold.
 await assertFails(update(root(owner),{['requests/'+aId+'/status']:'cancelled',['requests/'+aId+'/updatedAt']:serverTimestamp()}));
 await assertSucceeds(update(root(owner),{['requests/'+aId+'/status']:'cancelled',['requests/'+aId+'/updatedAt']:serverTimestamp(),['slots/'+date+'/'+start+'/hold']:null}));
 // Monday restrictions; use a third verified account, as the throttle applies per member.
 const C=env.authenticatedContext('c',{email:'c@example.test',email_verified:true}).database();
 await assertFails(create(C,'c',mId,mon,start,'s00'));
 await assertSucceeds(create(C,'c',mId,mon,start,'s22'));
 await assertFails(create(C,'c',makeId(4),mon,start+900000,'s39'));
 await assertSucceeds(update(root(owner),{['requests/'+mId+'/status']:'rejected',['requests/'+mId+'/updatedAt']:serverTimestamp(),['slots/'+mon+'/'+start+'/hold']:null}));
 await assertSucceeds(set(ref(owner,base+'/closedDays/'+date),true));
 const D=env.authenticatedContext('d',{email:'d@example.test',email_verified:true}).database();
 await assertFails(create(D,'d',makeId(5),date,start+900000));
 // No unrelated private data is readable.
 await assertFails(get(ref(A,'schedulerV1')));
 console.log('PASS: verified identities, calendar privacy, atomic claim, overlap prevention, owner-only approval, duration edits, rejection/cancellation, Monday restrictions, throttling and closed days.');
}finally{await env.cleanup();}
