(() => {
'use strict';
const $=id=>document.getElementById(id), shell=$('ns-shell');
if(!shell)return;
const OWNER='nishathreading143@gmail.com',ZONE='America/Los_Angeles',D=900000,HORIZON=60;
const config={apiKey:'AIzaSyBy9O2lWBVni5UCQzHp6Q5iq4siProujKE',authDomain:'nisha-threading-website.firebaseapp.com',databaseURL:'https://nisha-threading-website-default-rtdb.firebaseio.com',projectId:'nisha-threading-website',storageBucket:'nisha-threading-website.firebasestorage.app',messagingSenderId:'24198526859',appId:'1:24198526859:web:13de5e87f0f4567f20e18e'};
// Persist stable service IDs across menu changes so previously booked appointments retain the correct services.
const services=[...document.querySelectorAll('.price-list li span[data-en]')].map((el,i)=>{const id=el.dataset.serviceId||'s'+String(i).padStart(2,'0');return {id,en:el.dataset.en,es:el.dataset.es,restricted:/^s(2[2-9]|3[89]|4[0-2])$/.test(id)}});
const lang=()=>document.documentElement.lang==='es'?'es':'en',tr=(en,es)=>lang()==='es'?es:en;
const copy={
 pending:['Pending approval','Pendiente de aprobación'],approved:['Approved','Aprobada'],rejected:['Declined','Rechazada'],cancelled:['Cancelled','Cancelada'],
};
let app,auth,db,A,B,user=null,owner=false,ready=false,started=false,open=false,visible=false,unsubs=[],offset=0,slots={},closed={},requests={},selectedDate='',month='',selectedSlot=null,busy=false;
const field=id=>$(id).value;
function msg(en,es,type=''){const n=$('ns-status');n.textContent=tr(en,es);n.className='ns-status'+(type?' is-'+type:'');}
function clearMsg(){$('ns-status').textContent='';}
function hide(id,value=true){$(id).hidden=value;}
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;}
function btn(text,cls,handler){const x=el('button',text,cls);x.type='button';x.addEventListener('click',handler);return x;}
const now=()=>Date.now()+offset;
const dateFmt=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function parts(ms){return Object.fromEntries(dateFmt.formatToParts(new Date(ms)).map(p=>[p.type,p.value]));}
function laDate(ms=now()){let p=parts(ms);return p.year+'-'+p.month+'-'+p.day;}
function addDays(d,n){let x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
function monthOf(d){return d.slice(0,7);}
function monthAdd(m,n){const x=new Date(m+'-01T00:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);return x.toISOString().slice(0,7);}
function dayLabel(d){return new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{timeZone:'UTC',weekday:'long',month:'short',day:'numeric',year:'numeric'}).format(new Date(d+'T00:00:00Z'));}
function timeLabel(ms){return new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{timeZone:ZONE,hour:'numeric',minute:'2-digit'}).format(new Date(ms));}
function epoch(date,minute){
 const [y,m,d]=date.split('-').map(Number),h=Math.floor(minute/60),min=minute%60;
 const target=Date.UTC(y,m-1,d,h,min);let guess=target;
 for(let i=0;i<3;i++){const p=parts(guess);guess+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);}
 return guess;
}
function sameMonday(d){return new Date(d+'T00:00:00Z').getUTCDay()===1;}
function service(id){return services.find(s=>s.id===id);}
function serviceLabel(id){return service(id)?.[lang()]||id;}
function statusLabel(s){return copy[s]?tr(...copy[s]):s;}
function isActive(a){return a.status==='pending'||a.status==='approved';}
const path=(p='')=>B.ref(db,'schedulerV1'+(p?'/'+p:''));
async function setup(){
 if(started)return;started=true;
 msg('Connecting to the appointment calendar…','Conectando al calendario de citas…');
 try{
  const v='11.10.0',sdk='https://www.gstatic.com/firebasejs/'+v+'/';
  const [F,Auth,Database]=await Promise.all([import(sdk+'firebase-app.js'),import(sdk+'firebase-auth.js'),import(sdk+'firebase-database.js')]);A=Auth;B=Database;
  app=F.getApps().find(x=>x.name==='nisha-booking')||F.initializeApp(config,'nisha-booking');
  auth=A.getAuth(app);db=B.getDatabase(app);auth.languageCode=lang();
  // A successful config read confirms the required scheduler rules are installed.
  const cfg=await B.get(path('config'));open=cfg.val()?.open===true;ready=true;
  clearMsg();A.onAuthStateChanged(auth,u=>handleUser(u));
  B.onValue(B.ref(db,'.info/serverTimeOffset'),s=>{offset=Number(s.val())||0;});
 }catch(e){ready=false;started=false;msg('Online scheduling is being activated. Please check back soon.','Estamos activando las citas en línea. Vuelve pronto.');}

}
function stopWatch(){unsubs.forEach(unsub=>{try{unsub()}catch{}});unsubs=[];}
function watch(p,cb){unsubs.push(B.onValue(p,s=>{cb(s.val()||{});},()=>msg('Calendar access is unavailable. Please sign in again or try later.','El calendario no está disponible. Inicia sesión de nuevo o inténtalo más tarde.','error')));}
function handleUser(u){
 const label=$('header-signin-label');if(label){label.dataset.en=u?'My account':'Sign in';label.dataset.es=u?'Mi cuenta':'Entrar';label.textContent=label.dataset[lang()];}
 stopWatch();user=u;owner=!!(u&&u.emailVerified&&u.email===OWNER);requests={};slots={};closed={};selectedSlot=null;busy=false;
 hide('ns-auth-panel',!!u||!ready);hide('ns-account',!u);hide('ns-verify',!u||u.emailVerified);hide('ns-member',true);hide('ns-owner',true);
 if(!u){msg(open?'Sign in or create an account to request an appointment.':'Online requests are not open yet. Owner sign-in is available.',open?'Inicia sesión o crea una cuenta para solicitar una cita.':'Las solicitudes todavía no están abiertas. La propietaria puede iniciar sesión.');return;}
 $('ns-user').textContent=u.email||tr('Signed in','Sesión iniciada');
 if(!u.emailVerified){msg('Send or resend a verification email to the address shown above. Check Spam if it does not arrive.','Envía o reenvía el correo de verificación a la dirección indicada. Revisa el correo no deseado si no llega.');return;}
 if(!visible)return;
 clearMsg();
 if(owner){hide('ns-owner',false);$('ns-owner-date').value=$('ns-owner-date').value||laDate();}
 else{hide('ns-member',false);selectedDate=selectedDate||laDate();month=month||monthOf(selectedDate);if(u.displayName&&!field('ns-name'))$('ns-name').value=u.displayName;}
 watch(path('config'),val=>{open=val.open===true;render();});
 watch(path('slots'),val=>{slots=val;render();});
 watch(path('closedDays'),val=>{closed=val;render();});
 const q=owner?path('requests'):B.query(path('requests'),B.orderByChild('uid'),B.equalTo(u.uid));
 watch(q,val=>{requests=val;render();});
 render();
}
function withBusy(cond){busy=cond;['ns-publish','ns-toggle','ns-close-day','ns-create','ns-reset','ns-send-verify','ns-refresh-verify'].forEach(id=>$(id).disabled=cond);if(visible&&user?.emailVerified)render();}
async function act(task,successEn,successEs){
 if(busy)return;withBusy(true);clearMsg();
 try{await task();if(successEn)msg(successEn,successEs,'success');}
 catch(e){
 const code=String(e?.code||'');
 if(code.startsWith('auth/')){
 const messages={
 'auth/invalid-credential':['Sign-in failed. Check your email and password or reset your password.','No se pudo iniciar sesión. Revisa tu correo y contraseña o restablece tu contraseña.'],
 'auth/wrong-password':['Sign-in failed. Check your password or reset it.','No se pudo iniciar sesión. Revisa o restablece la contraseña.'],
 'auth/user-not-found':['Sign-in failed. Check your email and password or create an account.','No se pudo iniciar sesión. Revisa tu correo y contraseña o crea una cuenta.'],
 'auth/email-already-in-use':['An account already exists for this address. Sign in or reset your password.','Ya hay una cuenta para este correo. Inicia sesión o restablece la contraseña.'],
 'auth/too-many-requests':['Firebase has temporarily limited repeated requests. Please wait before trying again.','Firebase limitó temporalmente las solicitudes repetidas. Espera antes de intentarlo otra vez.'],
 'auth/quota-exceeded':['Firebase email quota has been reached. Please try again later or contact the salon.','Se alcanzó el límite de correo de Firebase. Inténtalo más tarde o contacta al salón.'],
 'auth/network-request-failed':['Could not reach Firebase. Check your connection and retry.','No se pudo conectar con Firebase. Revisa tu conexión e inténtalo de nuevo.'],
 'auth/unauthorized-domain':['This website domain is not authorized in Firebase Authentication. Please contact the salon.','Este dominio no está autorizado en Firebase Authentication. Contacta al salón.'],
 'auth/operation-not-allowed':['This account action is not enabled in Firebase Authentication. Please contact the salon.','Esta acción no está habilitada en Firebase Authentication. Contacta al salón.'],
 'auth/requires-recent-login':['Please sign out and sign in again, then retry.','Cierra sesión e inicia sesión de nuevo para intentarlo otra vez.'],
 'auth/user-token-expired':['Your sign-in session expired. Please sign in again.','Tu sesión caducó. Inicia sesión nuevamente.'],
 'auth/invalid-email':['Check that your email address is spelled correctly.','Comprueba que tu correo esté escrito correctamente.']
 };const detail=messages[code]||['Firebase could not complete the account action. Please retry or share this error with the salon.','Firebase no pudo completar la acción. Inténtalo de nuevo o comparte este error con el salón.'];
 msg(detail[0]+' ('+code+')',detail[1]+' ('+code+')','error');
 }
 else msg('Unable to complete the action. The slot may have changed, or the calendar may not be activated. Refresh the calendar and try again.','No se pudo completar. Es posible que el horario haya cambiado o que el calendario no esté activado. Actualiza e inténtalo de nuevo.','error');
 }
 finally{withBusy(false);}
}
function renderServices(){
 let old=field('ns-service');$('ns-service').replaceChildren();
 services.forEach(s=>{const o=el('option',s[lang()]);o.value=s.id;$('ns-service').append(o);});
 if(services.some(s=>s.id===old))$('ns-service').value=old;
}
function available(date,code){
 if(!open||closed[date]||date<laDate()||date>addDays(laDate(),HORIZON-1))return [];
 const s=service(code);return Object.values(slots[date]||{}).filter(x=>x.start>now()&&!x.hold&&(x.allow==='all'||s?.restricted)).sort((a,b)=>a.start-b.start);
}
function dayGrid(){
 const today=laDate(),last=addDays(today,HORIZON-1);
 if(!month)month=monthOf(today);
 const first=month+'-01',firstDay=new Date(first+'T00:00:00Z').getUTCDay(),days=new Date(monthAdd(month,1)+'-01T00:00:00Z');days.setUTCDate(0);
 $('ns-month').textContent=new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{timeZone:'UTC',month:'long',year:'numeric'}).format(new Date(first+'T00:00:00Z'));
 $('ns-prev').disabled=month<=monthOf(today);$('ns-next').disabled=month>=monthOf(last);
 $('ns-prev').setAttribute('aria-label',tr('Previous month','Mes anterior'));$('ns-next').setAttribute('aria-label',tr('Next month','Mes siguiente'));
 const weekdays=lang()==='es'?['D','L','M','X','J','V','S']:['S','M','T','W','T','F','S'];$('ns-week').replaceChildren(...weekdays.map(d=>el('span',d)));
 const grid=$('ns-calendar');grid.replaceChildren();
 for(let i=0;i<firstDay;i++)grid.append(el('span',''));
 for(let i=1;i<=days.getUTCDate();i++){
  const date=month+'-'+String(i).padStart(2,'0'),ok=available(date,field('ns-service')).length>0;
  const x=btn(i,'ns-day'+(ok?' is-open':'')+(date===selectedDate?' is-selected':''),()=>{selectedDate=date;selectedSlot=null;clearMsg();renderMember();});
  x.disabled=!ok;x.setAttribute('aria-label',dayLabel(date)+(ok?', '+tr('available','disponible'):', '+tr('unavailable','no disponible')));x.setAttribute('aria-pressed',String(date===selectedDate));grid.append(x);
 }
}
function appointmentCard(a,admin=false){
 const card=el('div',undefined,'ns-appt'),head=el('div',undefined,'ns-appt-head');head.append(el('strong',serviceLabel(a.service)),el('span',statusLabel(a.status),'ns-tag '+a.status));card.append(head);
 card.append(el('div',dayLabel(a.date)+' · '+timeLabel(a.start)+' – '+timeLabel(a.start+a.duration*60000)+' · '+a.duration+' '+tr('min','min')));
 if(admin)card.append(el('small',a.name+' · '+a.email));
 if(admin&&isActive(a)){
  let edits=el('div',undefined,'ns-edit'),label=el('label'),input=el('input');label.append(el('span',tr('Duration (minutes)','Duración (minutos)')));input.type='number';input.min=5;input.max=240;input.step=5;input.value=a.duration;label.append(input);edits.append(label);
  const save=btn(tr('Save length','Guardar duración'),'ns-secondary',()=>{const v=Number(input.value);if(!input.checkValidity()||!Number.isInteger(v)){msg('Choose a duration from 5 to 240 minutes, in 5-minute steps.','Elige una duración de 5 a 240 minutos, en intervalos de 5.','error');return;}editAppointment(a.id,'duration',v);});
  save.disabled=busy;edits.append(save);
  if(a.status==='pending'){const okay=btn(tr('Approve','Aprobar'),'ns-primary',()=>editAppointment(a.id,'approved'));okay.disabled=busy;edits.append(okay);const reject=btn(tr('Decline','Rechazar'),'ns-secondary',()=>{if(window.confirm(tr('Decline this request and release its time?','¿Rechazar esta solicitud y liberar su hora?')))editAppointment(a.id,'rejected');});reject.disabled=busy;edits.append(reject);}
  else{const cancel=btn(tr('Cancel appointment','Cancelar cita'),'ns-secondary',()=>{if(window.confirm(tr('Cancel this appointment and release its time?','¿Cancelar esta cita y liberar su hora?')))editAppointment(a.id,'cancelled');});cancel.disabled=busy;edits.append(cancel);}
  card.append(edits);
 }
 return card;
}
function allRequests(){return Object.entries(requests).map(([id,v])=>({...v,id})).sort((a,b)=>a.start-b.start);}
function renderMember(){
 if(!user?.emailVerified||owner)return;
 dayGrid();
 $('ns-selected-date').textContent=selectedDate?dayLabel(selectedDate):tr('Choose a date','Elige una fecha');
 const choices=available(selectedDate,field('ns-service'));if(!choices.some(s=>s.start===selectedSlot))selectedSlot=null;
 const wrap=$('ns-slots');wrap.replaceChildren();
 if(!choices.length)wrap.append(el('span',!open?tr('Online appointment requests are currently closed.','Las solicitudes están cerradas.'):sameMonday(selectedDate)&&!service(field('ns-service'))?.restricted?tr('Mondays are reserved for permanent brows and facials.','Los lunes se reservan para cejas permanentes y faciales.'):tr('No available times. Choose another date.','No hay horas disponibles. Elige otra fecha.'),'ns-empty'));
 for(const s of choices){const b=btn(timeLabel(s.start),'ns-time'+(s.start===selectedSlot?' is-selected':''),()=>{selectedSlot=s.start;renderMember();});b.setAttribute('aria-pressed',String(s.start===selectedSlot));wrap.append(b);}
 $('ns-submit').disabled=busy||!selectedSlot||!open;
 const list=$('ns-my-list');list.replaceChildren();
 const own=allRequests();if(!own.length)list.append(el('p',tr('You have no appointment requests yet.','Todavía no tienes solicitudes.')));
 else own.forEach(a=>list.append(appointmentCard(a)));
}
function renderOwner(){
 if(!owner)return;
 const date=field('ns-owner-date')||laDate();$('ns-toggle').textContent=open?tr('Pause new requests','Pausar nuevas solicitudes'):tr('Open requests','Abrir solicitudes');
 $('ns-close-day').textContent=closed[date]?tr('Reopen selected day','Reabrir día seleccionado'):tr('Close selected day','Cerrar día seleccionado');
 $('ns-close-day').disabled=busy;
 const day=allRequests().filter(a=>a.date===date),active=day.filter(isActive),remaining=Object.values(slots[date]||{}).filter(s=>s.start>now()&&!s.hold).length;
 $('ns-owner-summary').textContent=dayLabel(date)+' · '+active.length+' '+tr('active requests','solicitudes activas')+' · '+remaining+' '+tr('unheld slots','bloques libres')+(closed[date]?' · '+tr('Closed','Cerrado'):'');
 const list=$('ns-owner-list');list.replaceChildren();if(!day.length)list.append(el('p',tr('No appointments on this date.','No hay citas en esta fecha.')));else day.forEach(a=>list.append(appointmentCard(a,true)));
 const pending=$('ns-pending-list');pending.replaceChildren();const listP=allRequests().filter(a=>a.status==='pending');
 if(!listP.length)pending.append(el('p',tr('No pending requests.','No hay solicitudes pendientes.')));
 else listP.forEach(a=>{const c=el('div',undefined,'ns-appt');c.append(el('strong',dayLabel(a.date)+' · '+timeLabel(a.start)+' · '+serviceLabel(a.service)),el('small',a.name));c.append(btn(tr('Review on calendar','Revisar en el calendario'),'ns-secondary',()=>{$('ns-owner-date').value=a.date;renderOwner();$('ns-owner-date').focus();}));pending.append(c);});
}
function render(){if(!visible||!user?.emailVerified)return;owner?renderOwner():renderMember();}
function uuid(){if(crypto.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const s=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20);}
let lastOpener=$('ns-open');
function openPanel(fromHeader=false){
 lastOpener=fromHeader?$('header-signin'):$('ns-open');visible=true;shell.hidden=false;$('ns-open').setAttribute('aria-expanded','true');
 if(!started)setup();else if(ready)handleUser(auth.currentUser);
 shell.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:fromHeader?'start':'nearest'});
}
$('ns-open').addEventListener('click',()=>openPanel(false));
$('header-signin')?.addEventListener('click',e=>{e.preventDefault();openPanel(true);});
$('ns-close').addEventListener('click',()=>{visible=false;shell.hidden=true;stopWatch();$('ns-open').setAttribute('aria-expanded','false');lastOpener?.focus({preventScroll:true});});
$('ns-auth-form').addEventListener('submit',e=>{e.preventDefault();act(async()=>{await A.signInWithEmailAndPassword(auth,field('ns-email').trim(),field('ns-password'));$('ns-password').value='';});});
$('ns-create').addEventListener('click',()=>{const form=$('ns-auth-form');if(!form.reportValidity())return;if(field('ns-password').length<8){msg('Use at least eight characters for your new password.','Usa al menos ocho caracteres en tu contraseña.','error');return;}act(async()=>{const c=await A.createUserWithEmailAndPassword(auth,field('ns-email').trim(),field('ns-password'));$('ns-password').value='';await A.sendEmailVerification(c.user);},'Verification email requested successfully. Check your inbox and Spam. If no message arrives, use Send / resend verification email.','Se solicitó correctamente el correo de verificación. Revisa tu bandeja y el correo no deseado. Si no llega, usa Enviar / reenviar correo de verificación.');});
$('ns-reset').addEventListener('click',()=>{if(!$('ns-email').reportValidity())return;act(async()=>{try{await A.sendPasswordResetEmail(auth,field('ns-email').trim());}catch(e){if(e.code!=='auth/user-not-found')throw e;}},'If the email is registered, you will receive a reset link.','Si el correo está registrado, recibirás un enlace.');});
$('ns-send-verify').addEventListener('click',()=>act(()=>A.sendEmailVerification(auth.currentUser),'Firebase accepted the verification email request. Look in your inbox and Spam for the link.','Firebase aceptó la solicitud. Busca el enlace en tu bandeja y en el correo no deseado.'));
$('ns-refresh-verify').addEventListener('click',()=>act(async()=>{await A.reload(auth.currentUser);await auth.currentUser.getIdToken(true);handleUser(auth.currentUser);}));
$('ns-logout').addEventListener('click',()=>act(()=>A.signOut(auth)));
$('ns-service').addEventListener('change',()=>{selectedSlot=null;renderMember();});
$('ns-prev').addEventListener('click',()=>{month=monthAdd(month,-1);dayGrid();});$('ns-next').addEventListener('click',()=>{month=monthAdd(month,1);dayGrid();});
$('ns-request').addEventListener('submit',e=>{e.preventDefault();if(!user?.emailVerified||!selectedSlot||!available(selectedDate,field('ns-service')).some(s=>s.start===selectedSlot))return;const date=selectedDate,start=selectedSlot,code=field('ns-service'),name=field('ns-name').trim().replace(/\s+/g,' '),id=uuid();if(name.length<2){$('ns-name').focus();return;}
 act(async()=>{const stamp=B.serverTimestamp(),u={};u['requests/'+id]={uid:user.uid,email:user.email,name,service:code,date,start,duration:15,status:'pending',createdAt:stamp,updatedAt:stamp};u['slots/'+date+'/'+start+'/hold']=id;u['memberRate/'+user.uid]={id,at:stamp};await B.update(path(),u);selectedSlot=null;},'Request received. Your time is held, pending Nisha’s approval.','Solicitud recibida. Tu hora queda reservada, pendiente de aprobación de Nisha.');
});
$('ns-publish').addEventListener('click',()=>{if(!owner)return;act(async()=>{
 const old=(await B.get(path('slots'))).val()||{},today=laDate();let updates={};
 for(let i=0;i<HORIZON;i++){
  const date=addDays(today,i),allow=sameMonday(date)?'brow-facial':'all';
  for(let minute=600;minute<1140;minute+=15){
   const start=epoch(date,minute);if(start<=now()||old[date]?.[start])continue;
   updates['slots/'+date+'/'+start]={start,minute,allow};
  }
  if(i%7===6||i===HORIZON-1){if(Object.keys(updates).length)await B.update(path(),updates);updates={};}
 }
 },'The next 60 days have been published. Open requests when you are ready.','Se publicaron los próximos 60 días. Abre las solicitudes cuando estés lista.');});
$('ns-toggle').addEventListener('click',()=>{if(!owner)return;if(!open&&!Object.values(slots).some(day=>Object.values(day).some(s=>s.start>now()))){msg('Publish available dates before opening requests.','Publica fechas disponibles antes de abrir solicitudes.','error');return;}
 const next=!open;act(()=>B.set(path('config/open'),next),next?'Appointment requests are open.':'New appointment requests are paused.',next?'Las solicitudes están abiertas.':'Las nuevas solicitudes están pausadas.');});
$('ns-close-day').addEventListener('click',()=>{if(!owner)return;const date=field('ns-owner-date');if(!date)return;const reopen=!!closed[date];if(!reopen&&!window.confirm(tr('Close this date to new requests? Existing appointments stay on the calendar.','¿Cerrar esta fecha para nuevas solicitudes? Las citas existentes se mantienen.')))return;act(()=>B.set(path('closedDays/'+date),reopen?null:true),reopen?'Day reopened.':'Day closed to new requests.',reopen?'Día reabierto.':'Día cerrado a nuevas solicitudes.');});
$('ns-owner-date').addEventListener('change',renderOwner);
async function editAppointment(id,action,duration){
 if(!owner||busy)return;
 act(async()=>{
 const snap=await B.get(path('requests/'+id)),a=snap.val();if(!a||!isActive(a))throw Error('No active request');
 const day=(await B.get(path('slots/'+a.date))).val()||{};
 let status=action==='duration'?a.status:action,newDuration=action==='duration'?duration:a.duration,updates={};
 if(action==='duration'&&(!Number.isInteger(duration)||duration<5||duration>240||duration%5!==0))throw Error('Invalid duration');
 if(status==='pending'||status==='approved'){
  for(let t=a.start;t<a.start+newDuration*60000;t+=D){
   const s=day[t];if(!s||s.hold&&s.hold!==id)throw Error('Conflict');
   if(s.hold!==id)updates['slots/'+a.date+'/'+t+'/hold']=id;
  }
 }
 for(const [key,s] of Object.entries(day))if(s.hold===id&&(!['pending','approved'].includes(status)||s.start>=a.start+newDuration*60000))updates['slots/'+a.date+'/'+key+'/hold']=null;
 updates['requests/'+id+'/duration']=newDuration;updates['requests/'+id+'/status']=status;updates['requests/'+id+'/updatedAt']=B.serverTimestamp();
 await B.update(path(),updates);
 },'Calendar updated. Availability changed immediately.','Calendario actualizado. La disponibilidad cambió de inmediato.');
}
renderServices();
new MutationObserver(()=>{renderServices();if(auth)auth.languageCode=lang();render();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
