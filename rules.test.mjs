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

// Extended owner control center: private member records and booking access.
 const E=env.authenticatedContext('e',{email:'e@example.test',email_verified:true}).database();
 const mref=db=>ref(db,base+'/members/e');
 const profile={kind:'member',name:'Verified Member',email:'e@example.test',loginEmail:'e@example.test',phone:'',active:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertSucceeds(set(mref(E),profile));
 await assertFails(get(mref(A)));
 await assertFails(get(ref(E,base+'/members')));
 await assertSucceeds(get(ref(owner,base+'/members')));
 await assertFails(update(mref(E),{active:false,updatedAt:serverTimestamp()}));
 await assertSucceeds(update(mref(owner),{active:false,updatedAt:serverTimestamp()}));
 await assertFails(update(mref(E),{active:true,updatedAt:serverTimestamp()}));
 const date2='2030-01-04',date3='2030-01-05',date4='2030-01-06',more={};
 for(const day of [date2,date3,date4])for(let i=0;i<8;i++)more['slots/'+day+'/'+(start+i*900000)]={start:start+i*900000,minute:600+i*15,allow:'all'};
 await assertSucceeds(update(root(owner),more));
 await assertFails(create(E,'e',makeId(10),date2,start));
 await assertSucceeds(update(mref(owner),{active:true,updatedAt:serverTimestamp()}));
 await assertSucceeds(create(E,'e',makeId(10),date2,start));
 const contactId='contact_'+makeId(55);
 await assertSucceeds(set(ref(owner,base+'/members/'+contactId),{kind:'contact',name:'Walk In',email:'',loginEmail:'',phone:'',active:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(get(ref(E,base+'/members/'+contactId)));
 const mid=makeId(11),manual=(db,id,d,t,duration=30)=>{const stamp=serverTimestamp(),p={['requests/'+id]:{uid:contactId,email:'',name:'Walk In',service:'s00',date:d,start:t,duration,status:'approved',source:'manual',createdAt:stamp,updatedAt:stamp}};for(let x=t;x<t+duration*60000;x+=900000)p['slots/'+d+'/'+x+'/hold']=id;return update(root(db),p);};
 await assertFails(manual(A,makeId(12),date2,start+2700000));
 await assertFails(manual(owner,makeId(12),date2,start));
 await assertSucceeds(manual(owner,mid,date2,start+2700000));
 await assertFails(get(ref(E,base+'/requests/'+mid)));
 const move={['requests/'+mid+'/date']:date3,['requests/'+mid+'/start']:start+900000,['requests/'+mid+'/duration']:30,['requests/'+mid+'/updatedAt']:serverTimestamp(),['slots/'+date3+'/'+(start+900000)+'/hold']:mid,['slots/'+date3+'/'+(start+1800000)+'/hold']:mid};
 await assertFails(update(root(owner),move)); // forgetting to release the old slots is forbidden
 const validMove={...move,['slots/'+date2+'/'+(start+2700000)+'/hold']:null,['slots/'+date2+'/'+(start+3600000)+'/hold']:null};
 await assertSucceeds(update(root(owner),validMove));
 assert.equal((await get(ref(owner,base+'/slots/'+date2+'/'+(start+2700000)+'/hold'))).val(),null);
 // Overlapping reschedule remains atomic.
 const block=makeId(13);await assertSucceeds(manual(owner,block,date3,start+3600000,15));
 const overlap={['requests/'+mid+'/start']:start+2700000,['requests/'+mid+'/updatedAt']:serverTimestamp(),['slots/'+date3+'/'+(start+900000)+'/hold']:null,['slots/'+date3+'/'+(start+1800000)+'/hold']:null,['slots/'+date3+'/'+(start+2700000)+'/hold']:mid,['slots/'+date3+'/'+(start+3600000)+'/hold']:mid};
 await assertFails(update(root(owner),overlap));
 // Same-day move to an earlier start must release tail; cancellation frees both slots.
 const earlier={['requests/'+mid+'/start']:start,['requests/'+mid+'/updatedAt']:serverTimestamp(),['slots/'+date3+'/'+start+'/hold']:mid,['slots/'+date3+'/'+(start+1800000)+'/hold']:null};
 await assertSucceeds(update(root(owner),earlier));
 await assertSucceeds(update(root(owner),{['requests/'+mid+'/status']:'cancelled',['requests/'+mid+'/updatedAt']:serverTimestamp(),['slots/'+date3+'/'+start+'/hold']:null,['slots/'+date3+'/'+(start+900000)+'/hold']:null}));
 // Registered customer's owner-made booking appears only to that customer.
 const rid=makeId(14),rstart=start+5400000,stamp=serverTimestamp();
 await assertSucceeds(update(root(owner),{['requests/'+rid]:{uid:'e',email:'e@example.test',name:'Verified Member',service:'s00',date:date4,start:rstart,duration:15,status:'approved',source:'manual',createdAt:stamp,updatedAt:stamp},['slots/'+date4+'/'+rstart+'/hold']:rid}));
 await assertSucceeds(get(ref(E,base+'/requests/'+rid)));await assertFails(get(ref(A,base+'/requests/'+rid)));
 console.log('PASS: directory privacy and deactivation, owner-made appointments, cross-day and same-day reschedule, conflict protection and cancellation.');

 // Private appointment arrival details and inbox milestones.
 const venue={address:'123 Example Street, Test City',directions:'Building A, level 2. Parking available.',phone:'555-010-0000'};
 await assertFails(set(ref(E,base+'/venue'),venue));await assertSucceeds(set(ref(owner,base+'/venue'),venue));await assertFails(get(ref(E,base+'/venue')));await assertFails(get(ref(no,base+'/venue')));
 const F=env.authenticatedContext('f',{email:'f@example.test',email_verified:true}).database(),G=env.authenticatedContext('g',{email:'g@example.test',email_verified:true}).database();
 const idF=makeId(21),idG=makeId(22),date5='2030-01-08',idOther=makeId(23),slotData={};
 for(let i=0;i<8;i++)slotData['slots/'+date5+'/'+(start+i*900000)]={start:start+i*900000,minute:600+i*15,allow:'all'};
 await assertSucceeds(update(root(owner),slotData));
 const fakeStamp=serverTimestamp();
 await assertFails(update(root(F),{['requests/'+idF]:{uid:'f',email:'f@example.test',name:'Fake Approval',date:date5,start,service:'s00',duration:15,status:'pending',createdAt:fakeStamp,updatedAt:fakeStamp,approvedAt:fakeStamp,location:venue},['slots/'+date5+'/'+start+'/hold']:idF,['memberRate/f']:{id:idF,at:fakeStamp}}));
 await assertSucceeds(create(F,'f',idF,date5,start));
 assert.equal((await get(ref(F,base+'/requests/'+idF+'/location'))).val(),null);
 await assertFails(get(ref(G,base+'/requests/'+idF)));
 await assertFails(update(root(owner),{['requests/'+idF+'/status']:'approved',['requests/'+idF+'/updatedAt']:serverTimestamp()})); // no private arrival details
 const approveStamp=serverTimestamp();
 await assertSucceeds(update(root(owner),{['requests/'+idF+'/status']:'approved',['requests/'+idF+'/approvedAt']:approveStamp,['requests/'+idF+'/updatedAt']:approveStamp,['requests/'+idF+'/location']:venue}));
 assert.deepEqual((await get(ref(F,base+'/requests/'+idF+'/location'))).val(),venue);
 await assertFails(get(ref(G,base+'/requests/'+idF+'/location')));
 const approved=(await get(ref(F,base+'/requests/'+idF))).val();const eventKey=idF+'_approved_'+approved.approvedAt;
 await assertSucceeds(set(ref(F,base+'/inboxRead/f/'+eventKey),true));
 await assertFails(get(ref(G,base+'/inboxRead/f')));
 await assertFails(set(ref(G,base+'/inboxRead/f/'+eventKey),true));
 await assertSucceeds(get(ref(F,base+'/inboxRead/f')));
 // A member cannot fabricate an update, cancel another member, or release slots without cancelling.
 await assertFails(update(root(F),{['requests/'+idF+'/detailsUpdatedAt']:serverTimestamp(),['requests/'+idF+'/updatedAt']:serverTimestamp()}));
 const cancelStamp=serverTimestamp(),cancelPatch={['requests/'+idF+'/status']:'cancelled',['requests/'+idF+'/cancelledBy']:'member',['requests/'+idF+'/cancelledAt']:cancelStamp,['requests/'+idF+'/updatedAt']:cancelStamp,['requests/'+idF+'/location']:null};
 await assertFails(update(root(G),{...cancelPatch,['slots/'+date5+'/'+start+'/hold']:null}));
 await assertFails(update(root(F),cancelPatch));await assertFails(set(ref(F,base+'/slots/'+date5+'/'+start+'/hold'),null));
 await assertSucceeds(update(root(F),{...cancelPatch,['slots/'+date5+'/'+start+'/hold']:null}));
 const afterCancel=(await get(ref(owner,base+'/requests/'+idF))).val();assert.equal(afterCancel.status,'cancelled');assert.equal(afterCancel.cancelledBy,'member');assert.equal(afterCancel.approvedAt,approved.approvedAt);assert.equal(afterCancel.location,undefined);assert.equal((await get(ref(owner,base+'/slots/'+date5+'/'+start+'/hold'))).val(),null);
 // Customer can cancel a pending request too; approved notifications are not forged.
 const gStart=start+900000;await assertSucceeds(create(G,'g',idG,date5,gStart));
 const gStamp=serverTimestamp();await assertSucceeds(update(root(G),{['requests/'+idG+'/status']:'cancelled',['requests/'+idG+'/cancelledBy']:'member',['requests/'+idG+'/cancelledAt']:gStamp,['requests/'+idG+'/updatedAt']:gStamp,['slots/'+date5+'/'+gStart+'/hold']:null}));
 // Owner-created approved appointment and owner cancellation share verified snapshots and release all holds.
 const oStamp=serverTimestamp(),oStart=start+2700000;
 await assertSucceeds(update(root(owner),{['requests/'+idOther]:{uid:'f',email:'f@example.test',name:'F Customer',service:'s00',date:date5,start:oStart,duration:30,status:'approved',source:'manual',createdAt:oStamp,updatedAt:oStamp,approvedAt:oStamp,location:venue},['slots/'+date5+'/'+oStart+'/hold']:idOther,['slots/'+date5+'/'+(oStart+900000)+'/hold']:idOther}));
 const oCancel=serverTimestamp();await assertSucceeds(update(root(owner),{['requests/'+idOther+'/status']:'cancelled',['requests/'+idOther+'/cancelledAt']:oCancel,['requests/'+idOther+'/cancelledBy']:'owner',['requests/'+idOther+'/updatedAt']:oCancel,['requests/'+idOther+'/location']:null,['slots/'+date5+'/'+oStart+'/hold']:null,['slots/'+date5+'/'+(oStart+900000)+'/hold']:null}));
 // New brow services must book as their own stable IDs, without expanding the Monday category.
 const newDate='2030-01-09',browSlots={};
 for(let i=0;i<5;i++)browSlots['slots/'+newDate+'/'+(start+i*900000)]={start:start+i*900000,minute:600+i*15,allow:'all'};
 await assertSucceeds(update(root(owner),browSlots));
 for(const [i,service] of ['s43','s44','s45','s46'].entries()){
   const uid='newbrow'+i,customer=env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true}).database(),id=makeId(31+i);
   await assertFails(create(customer,uid,id,mon,start,service));
   await assertFails(create(customer,uid,id,newDate,start+4*900000,'s47'));
   await assertSucceeds(create(customer,uid,id,newDate,start+i*900000,service));
   assert.equal((await get(ref(customer,base+'/requests/'+id+'/service'))).val(),service);
 }
 console.log('PASS: four new brow services, individual IDs, unchanged Monday restrictions, unknown IDs rejected.');
 console.log('PASS: private venue, approval snapshot, durable inbox receipt privacy, member and owner cancellation, release of slots, and forged-event rejection.');
 console.log('PASS: verified identities, calendar privacy, atomic claim, overlap prevention, owner-only approval, duration edits, rejection/cancellation, Monday restrictions, throttling and closed days.');
}finally{await env.cleanup();}
