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
// Email links only navigate. The verified owner must confirm the pending request.
const REVIEW_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function parseEmailReview(hash){
 const m=/^#nt-review\/([a-f0-9-]+)\/(accept|decline)$/.exec(hash);
 return m&&REVIEW_ID.test(m[1])?{id:m[1],action:m[2]==='accept'?'approved':'rejected'}:null;
}
function sameReviewAppointment(expected,live){
 return !!live&&live.status==='pending'&&expected.updatedAt===live.updatedAt&&expected.start===live.start&&expected.date===live.date&&expected.duration===live.duration&&expected.service===live.service;
}
let emailReview=null,emailReviewResult=null,requestsReady=null;
let bookingDraft=null,bookingPhase='review',bookingSending=false,suppressNamePrefill=false;
let historyMonth='',historyService='';
// The new counter is private, per account and server-enforced after rules activation.
let memberRate=null,rateReady=null,limitMode=null;
const DAILY_MAX=2;
const emailReviewPanel=el('section',undefined,'ns-appt ns-email-review');emailReviewPanel.id='ns-email-review';emailReviewPanel.hidden=true;emailReviewPanel.setAttribute('aria-label','Appointment email review');$('ns-status').after(emailReviewPanel);
function dismissEmailReview(){
 emailReview=null;emailReviewResult=null;
 if(parseEmailReview(location.hash))history.replaceState(history.state,'',location.pathname+location.search+'#contact');
 renderEmailReview();
}
function renderEmailReview(){
 if(!visible||!emailReview){emailReviewPanel.hidden=true;emailReviewPanel.replaceChildren();return;}
 const review=emailReview;emailReviewPanel.hidden=false;emailReviewPanel.replaceChildren();
 const title=el('h4',review.action==='approved'?tr('Accept appointment','Aceptar cita'):tr('Decline appointment','Rechazar cita'));
 const head=el('div',undefined,'ns-appt-head');head.append(title,btn(tr('Close review','Cerrar revisión'),'ns-link',dismissEmailReview));emailReviewPanel.append(head);
 if(!user||!user.emailVerified||!owner){
  emailReviewPanel.append(el('p',!user?tr('Sign in as the salon owner to review this appointment.','Inicia sesión como propietaria para revisar esta cita.'):!user.emailVerified?tr('Verify the salon owner email before reviewing the appointment.','Verifica el correo de la propietaria antes de revisar la cita.'):tr('This link is only for the verified salon owner. Sign out and sign in as Nisha.','Este enlace es solo para la propietaria verificada. Cierra sesión e inicia sesión como Nisha.')));return;
 }
 if(emailReviewResult?.id===review.id&&emailReviewResult.action===review.action){
  emailReviewPanel.append(el('strong',review.action==='approved'?tr('Appointment confirmed.','Cita confirmada.'):tr('Appointment declined.','Cita rechazada.')),el('p',tr('The calendar and customer website inbox have been updated.','El calendario y la bandeja del cliente se han actualizado.')));return;
 }
 if(requestsReady!==true){
  emailReviewPanel.append(el('p',requestsReady===false?tr('Unable to load the request. Sign out and sign in again to retry.','No se pudo cargar la solicitud. Vuelve a iniciar sesión.'):tr('Loading appointment…','Cargando cita…')));return;
 }
 const a=requests[review.id];
 if(!a){emailReviewPanel.append(el('p',tr('This appointment is no longer available.','Esta cita ya no está disponible.')));return;}
 emailReviewPanel.append(el('strong',serviceLabel(a.service)),el('p',a.name+' · '+dayLabel(a.date)+' · '+timeLabel(a.start)+' · '+a.duration+' '+tr('minutes','minutos')),el('span',statusLabel(a.status),'ns-tag '+a.status));appendNotes(emailReviewPanel,a);
 if(a.status!=='pending'||a.start<=now()){
  emailReviewPanel.append(el('p',tr('This request has already been handled or its time has passed. No changes can be made from this email.','Esta solicitud ya fue procesada o su horario pasó. No se pueden hacer cambios desde este correo.')));return;
 }
 if(inboxReady!==true){emailReviewPanel.append(el('p',inboxReady===false?tr('Appointment inbox is unavailable. Check Firebase rules and sign in again.','La bandeja de citas no está disponible. Revisa las reglas e inicia sesión otra vez.'):tr('Connecting to your appointment inbox…','Conectando con la bandeja de citas…')));return;}
 const isApproval=review.action==='approved';
 const confirm=btn(isApproval?tr('Confirm acceptance','Confirmar aceptación'):tr('Confirm decline','Confirmar rechazo'),isApproval?'ns-primary':'ns-secondary',()=>editAppointment(review.id,review.action,undefined,{...a}));
 confirm.disabled=busy||(isApproval&&venueReady===null);
 const actions=el('div',undefined,'ns-actions');actions.append(confirm,btn(tr('Review on calendar','Revisar en el calendario'),'ns-secondary',()=>{dismissEmailReview();showAppointment({...a,id:review.id});}));emailReviewPanel.append(actions);
 emailReviewPanel.append(el('small',isApproval?tr('Confirming reserves the appointment and updates the customer’s website inbox.','La confirmación reserva la cita y actualiza la bandeja del cliente.'):tr('Declining releases the reserved time and updates the customer’s website inbox.','El rechazo libera el horario y actualiza la bandeja del cliente.')));
}
function openLocalReview(id,action){
 if(!owner||!REVIEW_ID.test(id)||!['approved','rejected'].includes(action))return;
 if(parseEmailReview(location.hash))history.replaceState(history.state,'',location.pathname+location.search+'#contact');
 emailReview={id,action};emailReviewResult=null;renderEmailReview();emailReviewPanel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
}
function syncEmailReview(){
 emailReview=parseEmailReview(location.hash);emailReviewResult=null;
 if(emailReview)openPanel(true);else renderEmailReview();
}
let setupTask=null;
function setup(){
 if(setupTask)return setupTask;started=true;
 setupTask=(async()=>{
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
 })().finally(()=>{if(!ready)setupTask=null;});
 return setupTask;
}
function stopWatch(){unsubs.forEach(unsub=>{try{unsub()}catch{}});unsubs=[];}
function watch(p,cb,onError){unsubs.push(B.onValue(p,s=>{cb(s.val()||{});},()=>{msg('Calendar access is unavailable. Please sign in again or try later.','El calendario no está disponible. Inicia sesión de nuevo o intenta más tarde.','error');if(onError)onError();}));}
function handleUser(u){
 const label=$('header-signin-label');if(label){label.dataset.en=u?'My account':'Sign in';label.dataset.es=u?'Mi cuenta':'Entrar';label.textContent=label.dataset[lang()];}
 if(user?.uid!==u?.uid||user?.email!==u?.email||user?.emailVerified!==u?.emailVerified){$('ns-notes').value='';updateNotesCount();resetInboxFilters();resetHistoryFilters();suppressNamePrefill=false;resetBookingDialog();}
 stopWatch();user=u;owner=!!(u&&u.emailVerified&&u.email===OWNER);requests={};requestsReady=null;memberRate=null;rateReady=null;limitMode=null;slots={};closed={};selectedSlot=null;busy=false;members={};memberProfile=null;directoryReady=null;memberEditId=null;manualEditId=null;shell.classList.toggle('is-owner',owner);hide('ns-member-form');hide('ns-manual-form');inboxRead={};inboxReady=null;couponAwards={};couponReady=null;venue=null;venueReady=null;venueLoaded=false;accountView='appointments';hide('ns-account-nav');hide('ns-inbox');hide('ns-account-search');hide('ns-account-history');hide('ns-history');hide('ns-inbox-filters');['ns-inbox-list','ns-my-list','ns-history-list','ns-owner-list','ns-pending-list','ns-directory-list','ns-admin-grid','ns-manual-contact','ns-manual-time'].forEach(id=>$(id).replaceChildren());['ns-venue-address','ns-venue-directions','ns-venue-phone','ns-manual-name','ns-manual-email','ns-member-name','ns-member-email','ns-member-phone','ns-name'].forEach(id=>$(id).value='');['ns-member-login','ns-manual-note','ns-user','ns-owner-summary','ns-directory-count','ns-inbox-summary'].forEach(id=>$(id).textContent='');
 hide('ns-auth-panel',!!u||!ready);hide('ns-account',!u);hide('ns-verify',!u||u.emailVerified);hide('ns-member',true);hide('ns-owner',true);
 if(!u){renderEmailReview();msg(open?'Sign in or create an account to request an appointment.':'Online requests are not open yet. Owner sign-in is available.',open?'Inicia sesión o crea una cuenta para solicitar una cita.':'Las solicitudes todavía no están abiertas. La propietaria puede iniciar sesión.');return;}
 $('ns-user').textContent=u.email||tr('Signed in','Sesión iniciada');
 if(!u.emailVerified){renderEmailReview();msg('Send or resend a verification email to the address shown above. Check Spam if it does not arrive.','Envía o reenvía el correo de verificación a la dirección indicada. Revisa el correo no deseado si no llega.');return;}
 window.dispatchEvent(new CustomEvent('nisha:reward-auth'));
 if(!visible)return;
 clearMsg();
 if(owner){hide('ns-owner',false);$('ns-owner-date').value=$('ns-owner-date').value||laDate();}
 else{hide('ns-member',false);selectedDate=selectedDate||laDate();month=month||monthOf(selectedDate);if(!suppressNamePrefill&&u.displayName&&!field('ns-name'))$('ns-name').value=u.displayName;}
 watch(path('config'),val=>{open=val.open===true;render();});
 watch(path('slots'),val=>{slots=val;render();});
 watch(path('closedDays'),val=>{closed=val;render();});
 const q=owner?path('requests'):B.query(path('requests'),B.orderByChild('uid'),B.equalTo(u.uid));
 watch(q,val=>{requests=val;requestsReady=true;render();},()=>{requestsReady=false;render();});
 if(!owner)watchBookingLimit(u);
 watchDirectory(u);watchInbox(u);
 render();
}
function withBusy(cond){busy=cond;['ns-publish','ns-toggle','ns-close-day','ns-create','ns-reset','ns-send-verify','ns-refresh-verify','ns-member-save','ns-member-add','ns-manual-save','ns-venue-save','ns-inbox-read-all'].forEach(id=>$(id).disabled=cond);if(visible&&user?.emailVerified)render();}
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
 if(!activeMember()||!open||closed[date]||date<laDate()||date>addDays(laDate(),HORIZON-1))return [];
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
function updateNotesCount(){$('ns-notes-count').textContent=$('ns-notes').value.length+' / 500';}
$('ns-notes').addEventListener('input',updateNotesCount);
function appointmentNotes(a){
 if(typeof a.notes!=='string'||!a.notes.trim())return null;
 const box=el('div',undefined,'ns-appointment-notes');
 box.append(el('strong',tr('Customer’s appointment notes','Notas de la cita del cliente')),el('p',a.notes));
 return box;
}
function appendNotes(card,a){const notes=appointmentNotes(a);if(notes)card.append(notes);}
function appointmentCard(a,admin=false){
 const card=el('div',undefined,'ns-appt'),head=el('div',undefined,'ns-appt-head');head.append(el('strong',serviceLabel(a.service)),el('span',statusLabel(a.status),'ns-tag '+a.status));card.append(head);
 card.append(el('div',dayLabel(a.date)+' · '+timeLabel(a.start)+' – '+timeLabel(a.start+a.duration*60000)+' · '+a.duration+' '+tr('min','min')));
 card.id='ns-appt-'+a.id;card.tabIndex=-1;
 if(admin)card.append(el('small',a.name+(a.email?' · '+a.email:'')));
 appendNotes(card,a);
 if(!admin&&a.status==='approved'&&a.location)card.append(displayArrival(a.location));
 if(!admin&&inboxReady===true&&isActive(a)&&a.start>now()){const cancel=btn(tr('Cancel appointment','Cancelar cita'),'ns-secondary',()=>ownCancellation(a));cancel.disabled=busy;card.append(cancel);}
 if(admin&&isActive(a)){
  let edits=el('div',undefined,'ns-edit'),label=el('label'),input=el('input');label.append(el('span',tr('Duration (minutes)','Duración (minutos)')));input.type='number';input.min=5;input.max=240;input.step=5;input.value=a.duration;label.append(input);edits.append(label);
  const save=btn(tr('Save length','Guardar duración'),'ns-secondary',()=>{const v=Number(input.value);if(!input.checkValidity()||!Number.isInteger(v)){msg('Choose a duration from 5 to 240 minutes, in 5-minute steps.','Elige una duración de 5 a 240 minutos, en intervalos de 5.','error');return;}editAppointment(a.id,'duration',v);});
  save.disabled=busy;edits.append(save);if(directoryReady===true){const change=btn(tr('Edit details / reschedule','Editar detalles / reprogramar'),'ns-secondary',()=>openManual(a.date,a.start,a.id));change.disabled=busy;edits.append(change);}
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
 if(!choices.length)wrap.append(el('span',!activeMember()?tr('Your booking access is deactivated. Contact the salon for assistance.','Tu acceso a reservas está desactivado. Contacta al salón.'):!open?tr('Online appointment requests are currently closed.','Las solicitudes están cerradas.'):sameMonday(selectedDate)&&!service(field('ns-service'))?.restricted?tr('Mondays are reserved for permanent brows and facials.','Los lunes se reservan para cejas permanentes y faciales.'):tr('No available times. Choose another date.','No hay horas disponibles. Elige otra fecha.'),'ns-empty'));
 for(const s of choices){const b=btn(timeLabel(s.start),'ns-time'+(s.start===selectedSlot?' is-selected':''),()=>{selectedSlot=s.start;renderMember();});b.setAttribute('aria-pressed',String(s.start===selectedSlot));wrap.append(b);}
 const quota=renderDailyUsage();
 $('ns-submit').disabled=busy||!selectedSlot||!open||quota.blocked||requestsReady!==true||rateReady!==true;
 renderRecentAppointment();
}
// Member history is a local view of the same owner-scoped-by-UID query.
function memberRequests(){return allRequests().filter(a=>a.uid===user?.uid);}
function bookingDayKey(t=now()){return Date.parse(laDate(t)+'T00:00:00Z');}
function sameBookingDay(t,day=bookingDayKey()){return Number.isFinite(t)&&bookingDayKey(t)===day;}
// Run after loading the customer's own request records. Cancelled, rejected and
// approved online requests all count, because createdAt never changes.
// Salon-created manual appointments do not consume the member's own quota.
function dailyUsage(rate=memberRate,mode=limitMode,rows=memberRequests(),day=bookingDayKey()){
 const past=rows.filter(a=>a.source!=='manual'&&sameBookingDay(a.createdAt,day)).length;
 const counter=rate?.dayKey===day&&Number.isInteger(rate.count)?rate.count:0;
 const used=Math.max(past,counter);
 // Old rules saved just the latest request timestamp, not a daily count.
 // On activation day, refusing any uncounted same-day legacy request is the
 // only safe migration without enumerating other members' private data.
 const legacy=mode===true&&rate&&rate.dayKey==null&&sameBookingDay(rate.at,day);
 return {used,legacy:!!legacy,blocked:used>=DAILY_MAX||!!legacy,day};
}
const FEE_NOTICE=['If you cancel two or more appointments in the same day, a $5 cancellation fee may apply at Nisha’s discretion.','Si cancelas dos o más citas en un mismo día, se podría aplicar un cargo de $5 por cancelación, a discreción de Nisha.'];
function limitMessage(quota){
 if(quota.used>=DAILY_MAX)return ['Daily limit reached. You have used both appointment requests for today, including cancelled requests. You can request again after midnight Pacific time.','Alcanzaste el límite diario de dos solicitudes, incluidas las canceladas. Puedes solicitar otra cita después de la medianoche, hora del Pacífico.'];
 if(quota.legacy)return ['You requested an appointment earlier today before our booking-limit update. To prevent duplicate bookings, please request again after midnight Pacific time.','Solicitaste una cita hoy antes de actualizar el límite. Para evitar solicitudes duplicadas, vuelve después de la medianoche, hora del Pacífico.'];
 return ['Unable to check your daily appointment limit. Please try again.','No se pudo comprobar tu límite diario de citas. Inténtalo de nuevo.'];
}
function renderDailyUsage(){
 const quota=dailyUsage(),box=$('ns-daily-usage');
 box.className='ns-daily-usage'+(quota.blocked?' is-limit':'');
 const text=quota.blocked?tr(...limitMessage(quota)):requestsReady===false||rateReady===false?tr('Unable to verify today’s booking allowance. Please sign in again.','No se pudo comprobar tu límite de solicitudes de hoy. Inicia sesión de nuevo.'):requestsReady!==true||rateReady!==true?tr('Checking today’s booking allowance…','Comprobando el límite de solicitudes de hoy…'):tr('Today: '+Math.min(quota.used,DAILY_MAX)+' of 2 requests used. Cancelled requests still count. Resets at midnight Pacific time.','Hoy: '+Math.min(quota.used,DAILY_MAX)+' de 2 solicitudes usadas. Las canceladas también cuentan. Se restablece a medianoche, hora del Pacífico.');
 if(box.textContent!==text)box.textContent=text;
 return quota;
}
function permissionDenied(e){return /permission[_ -]?denied/i.test(String(e?.code||'')+' '+String(e?.message||''));}
async function detectBookingLimit(){
 try{await B.get(path('bookingLimitV1'));return true;}
 catch(e){if(permissionDenied(e))return false;throw e;}
}
function watchBookingLimit(u){
 unsubs.push(B.onValue(path('memberRate/'+u.uid),snap=>{if(user?.uid!==u.uid)return;memberRate=snap.val();rateReady=true;render();},()=>{if(user?.uid!==u.uid)return;rateReady=false;render();}));
 detectBookingLimit().then(active=>{if(user?.uid===u.uid&&visible){limitMode=active;render();}}).catch(()=>{/* Recheck before submitting; never approve an unchecked request. */});
}
async function refreshDailyQuota(a){
 // Check the read-only activation marker and the live private records before
 // every submission. If the owner has not published new rules yet, retain the
 // old atomic payload; the UI limit still applies and is not a security boundary.
 const [mode,rateSnap,reqSnap]=await Promise.all([
  detectBookingLimit(),B.get(path('memberRate/'+a.uid)),B.get(B.query(path('requests'),B.orderByChild('uid'),B.equalTo(a.uid)))
 ]);
 if(!sameBookingAccount(a))throw Error('Account changed');
 const rate=rateSnap.val(),rows=Object.values(reqSnap.val()||{}).filter(row=>row.uid===a.uid);
 limitMode=mode;memberRate=rate;rateReady=true;
 return {mode,rate,quota:dailyUsage(rate,mode,rows)};
}
function cancellationCountToday(){return memberRequests().filter(a=>a.cancelledBy==='member'&&a.status==='cancelled'&&sameBookingDay(a.cancelledAt)).length;}

function mostRecentRequest(){return memberRequests().sort((a,b)=>(b.createdAt||b.start)-(a.createdAt||a.start)||b.start-a.start||a.id.localeCompare(b.id))[0];}
function memberLoadMessage(){
 return requestsReady===null?tr('Loading your appointments…','Cargando tus citas…'):requestsReady===false?tr('Unable to load appointments. Please sign in again.','No se pudieron cargar tus citas. Inicia sesión de nuevo.'):null;
}
function renderRecentAppointment(){
 const list=$('ns-my-list');list.replaceChildren();$('ns-history-list').replaceChildren();
 const pending=memberLoadMessage(),recent=mostRecentRequest();
 if(pending)list.append(el('p',pending));
 else if(recent)list.append(appointmentCard(recent));
 else list.append(el('p',tr('You have no appointment requests yet.','Todavía no tienes solicitudes.')));
 $('ns-view-history').disabled=requestsReady!==true;
}
function resetHistoryFilters(){historyMonth='';historyService='';}
function historySelect(id,items,current,emptyText){
 const select=$(id),all=el('option',emptyText);all.value='';select.replaceChildren(all);
 for(const [value,label] of items){const option=el('option',label);option.value=value;select.append(option);}
 // Retain the chosen filter even if its last matching record changes.
 if(current&&!items.some(([value])=>value===current)){const o=el('option',id==='ns-history-service'?serviceLabel(current):current);o.value=current;select.append(o);}
 select.value=current;
}
function renderHistory(){
 if(owner||!user?.emailVerified)return;
 $('ns-my-list').replaceChildren();
 const own=memberRequests().sort((a,b)=>b.start-a.start||(b.createdAt||0)-(a.createdAt||0)||a.id.localeCompare(b.id));
 const months=[...new Set(own.map(a=>monthOf(a.date)))].sort().reverse();
 const monthLabel=m=>new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
 historySelect('ns-history-month',months.map(m=>[m,monthLabel(m)]),historyMonth,tr('All months','Todos los meses'));
 const codes=[...new Set(own.map(a=>a.service))].sort((a,b)=>serviceLabel(a).localeCompare(serviceLabel(b),lang()));
 historySelect('ns-history-service',codes.map(code=>[code,serviceLabel(code)]),historyService,tr('All services','Todos los servicios'));
 $('ns-history-clear').disabled=!historyMonth&&!historyService;
 const list=$('ns-history-list'),count=$('ns-history-count'),loading=memberLoadMessage();list.replaceChildren();
 if(loading){count.textContent=loading;return;}
 const filtered=own.filter(a=>(!historyMonth||monthOf(a.date)===historyMonth)&&(!historyService||a.service===historyService));
 count.textContent=tr('Showing '+filtered.length+' of '+own.length+' appointments','Mostrando '+filtered.length+' de '+own.length+' citas');
 if(!filtered.length){list.append(el('p',own.length?tr('No appointments match these filters.','Ninguna cita coincide con estos filtros.'):tr('You have no appointment history yet.','Todavía no tienes historial de citas.')));return;}
 for(const a of filtered)list.append(appointmentCard(a));
}
// Owner control center, using the same atomic Realtime Database slot holds.
let adminView='day',adminTab='calendar',members={},memberProfile=null,directoryReady=null,memberEditId=null,manualEditId=null;
const activeMember=()=>memberProfile?.active!==false;
const currentOwnerDate=()=>field('ns-owner-date')||laDate();
const dateObj=d=>new Date(d+'T00:00:00Z');
const monthLabel=d=>new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{timeZone:'UTC',month:'long',year:'numeric'}).format(dateObj(d));
const shortDay=d=>new Intl.DateTimeFormat(lang()==='es'?'es-US':'en-US',{timeZone:'UTC',weekday:'short',month:'numeric',day:'numeric'}).format(dateObj(d));
const daySlots=(d)=>Object.values(slots[d]||{}).sort((a,b)=>a.start-b.start);
const startOfWeek=d=>addDays(d,-dateObj(d).getUTCDay());
const dayStats=(d)=>{const entries=allRequests().filter(a=>a.date===d&&isActive(a)),ss=daySlots(d);return {pending:entries.filter(a=>a.status==='pending').length,approved:entries.filter(a=>a.status==='approved').length,held:ss.filter(s=>s.hold).length,total:ss.length,free:closed[d]?0:ss.filter(s=>s.start>now()&&!s.hold).length};};
function selectOwnerDate(date,view=adminView){$('ns-owner-date').value=date;adminView=view;renderOwner();}
function highlightBooking(date,id){
 selectOwnerDate(date,'day');const card=document.getElementById('ns-appt-'+id);
 if(card){card.dataset.highlight='true';card.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});card.focus({preventScroll:true});}
}
function renderAdminCalendar(date){
 const grid=$('ns-admin-grid'),period=$('ns-owner-period');grid.replaceChildren();
 document.querySelectorAll('.ns-view-switch [data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===adminView)));
 $('ns-owner-prev').setAttribute('aria-label',tr('Previous '+adminView,'Periodo anterior'));
 $('ns-owner-next').setAttribute('aria-label',tr('Next '+adminView,'Periodo siguiente'));
 if(adminView==='month'){
  period.textContent=monthLabel(date);const wrap=el('div',undefined,'ns-month-owner'),first=monthOf(date)+'-01',last=addDays(monthAdd(monthOf(date),1)+'-01',-1),weekdays=lang()==='es'?['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  weekdays.forEach(w=>wrap.append(el('div',w,'ns-month-weekday')));
  for(let i=0;i<dateObj(first).getUTCDay();i++)wrap.append(el('div','','ns-month-cell is-outside'));
  for(let d=first;d<=last;d=addDays(d,1)){
   const day=d,t=dayStats(day),unavailable=closed[day]||!t.total||day<laDate();
   const b=btn(undefined,'ns-month-cell'+(unavailable?' is-unavailable':'')+(day===date?' is-selected':''),()=>selectOwnerDate(day,'day'));
   b.append(el('span',String(dateObj(day).getUTCDate()),'ns-month-number'));
   const counts=el('div',undefined,'ns-month-count');if(t.approved)counts.append(el('b',t.approved+' '+tr('booked','citas')));if(t.pending)counts.append(el('b',t.pending+' '+tr('pending','pend.'),'ns-month-pending'));if(counts.childElementCount)b.append(counts);
   b.append(el('small',closed[day]?tr('Closed','Cerrado'):!t.total?tr('Unpublished','Sin publicar'):day<laDate()?tr('Past','Pasado'):t.free+' '+tr('free','libres')));
   if(t.total){const meter=el('div',undefined,'ns-fill-meter'),fill=el('i');fill.style.width=Math.min(100,100*t.held/t.total)+'%';meter.append(fill);b.append(meter);}
   b.setAttribute('aria-label',dayLabel(day)+', '+t.approved+' '+tr('confirmed','confirmadas')+', '+t.pending+' '+tr('pending','pendientes')+', '+t.free+' '+tr('available slots','bloques disponibles'));
   wrap.append(b);
  }
  grid.append(wrap);return;
 }
 const days=adminView==='day'?[date]:Array.from({length:7},(_,i)=>addDays(startOfWeek(date),i));
 period.textContent=adminView==='day'?dayLabel(date):shortDay(days[0])+' – '+shortDay(days[6])+', '+dateObj(days[6]).getUTCFullYear();
 const timeline=el('div',undefined,'ns-timeline '+(adminView==='day'?'is-day':'is-week'));
 timeline.append(el('div',tr('Time','Hora'),'ns-timeline-cell ns-time-axis ns-cal-header'));
 for(const day of days){
  const t=dayStats(day),b=btn(undefined,'ns-timeline-cell ns-cal-header'+(day===date?' is-selected':''),()=>selectOwnerDate(day,'day'));
  b.append(el('strong',shortDay(day)),el('small',closed[day]?tr('Closed','Cerrado'):!t.total?tr('Unpublished','Sin publicar'):(t.approved+t.pending)+' '+tr('booked','citas')+' · '+t.free+' '+tr('free','libres')));timeline.append(b);
 }
 for(let m=600;m<1140;m+=15){
  const stamp=epoch(days[0],m);timeline.append(el('div',timeLabel(stamp),'ns-timeline-cell ns-time-axis'));
  for(const day of days){
   const t=epoch(day,m),s=slots[day]?.[t],a=s?.hold?requests[s.hold]:null;
   if(s?.hold){
    const heldId=s.hold,b=btn(undefined,'ns-timeline-cell '+(a?.status==='approved'?'is-approved':'is-pending'),()=>highlightBooking(day,heldId));
    b.append(el('strong',a?(t===a.start?a.name:'↳ '+a.name):tr('Reserved','Reservado')));
    if(a&&(t===a.start||adminView==='day'))b.append(el('small',serviceLabel(a.service)+(t===a.start?' · '+a.duration+' min':'')));
    b.setAttribute('aria-label',dayLabel(day)+' '+timeLabel(t)+', '+(a?a.name+', '+serviceLabel(a.service)+', '+statusLabel(a.status):tr('Reserved','Reservado')));
    timeline.append(b);
   }else{
    const free=!!s&&!closed[day]&&t>now()&&day<=addDays(laDate(),HORIZON-1),label=free?(sameMonday(day)?tr('Brows / facials','Cejas / faciales'):tr('Available','Disponible')):closed[day]?tr('Closed','Cerrado'):!s?tr('Unpublished','Sin publicar'):tr('Unavailable','No disponible');
    if(free&&directoryReady){const b=btn(label,'ns-timeline-cell is-free',()=>openManual(day,t));b.setAttribute('aria-label',dayLabel(day)+' '+timeLabel(t)+', '+label);timeline.append(b);}else timeline.append(el('div',label,'ns-timeline-cell '+(free?'is-free':'is-unavailable')));
   }
  }
 }
 grid.append(timeline);
}
function ownerPeriodShift(dir){
 const d=currentOwnerDate(),newDate=adminView==='day'?addDays(d,dir):adminView==='week'?addDays(d,dir*7):monthAdd(monthOf(d),dir)+'-01';
 selectOwnerDate(newDate);
}
function switchOwnerTab(tab){
 adminTab=tab;hide('ns-admin-calendar',tab!=='calendar');hide('ns-admin-members',tab!=='members');
 $('ns-tab-calendar').setAttribute('aria-pressed',String(tab==='calendar'));$('ns-tab-members').setAttribute('aria-pressed',String(tab==='members'));renderOwner();
}
function directoryEntries(){
 const data=Object.fromEntries(Object.entries(members).map(([id,v])=>[id,{...v,id}]));
 // Bring previously booked, verified members into view even before their next sign-in.
 for(const a of allRequests()){
  if(a.source==='manual'||!a.uid||a.uid.startsWith('walkin_')||a.uid.startsWith('contact_')||a.email===OWNER||!a.email||data[a.uid])continue;
  data[a.uid]={id:a.uid,kind:'member',name:a.name,email:a.email,loginEmail:a.email,phone:'',active:true,createdAt:a.createdAt,legacy:true};
 }
 return Object.values(data).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}
function memberById(id){return directoryEntries().find(m=>m.id===id);}
async function registerProfile(u){
 if(!u||u.email===OWNER||!u.emailVerified)return;
 try{
  const ref=path('members/'+u.uid),val=(await B.get(ref)).val(),stamp=B.serverTimestamp();
  if(auth.currentUser?.uid!==u.uid)return;
  if(!val){const n=(u.displayName||u.email.split('@')[0]||'Member').trim().slice(0,80);await B.set(ref,{kind:'member',name:n.length>=2?n:'Member',email:u.email,loginEmail:u.email,phone:'',active:true,createdAt:stamp,updatedAt:stamp});}
  else if(val.loginEmail!==u.email&&val.kind==='member')await B.update(ref,{loginEmail:u.email,updatedAt:stamp});
 }catch(e){/* Existing rules may not have the directory yet. Booking rules remain authoritative. */}
}
function watchDirectory(u){
 const p=owner?path('members'):path('members/'+u.uid);
 unsubs.push(B.onValue(p,s=>{
  directoryReady=true;if(owner)members=s.val()||{};else{memberProfile=s.val()||null;if(!suppressNamePrefill&&memberProfile?.name&&!field('ns-name'))$('ns-name').value=memberProfile.name;}
  render();
 },()=>{directoryReady=false;if(owner)renderOwner();}));
 if(!owner)registerProfile(u);
}
function renderDirectory(){
 hide('ns-directory-disabled',directoryReady!==false);hide('ns-directory-content',directoryReady!==true);
 if(directoryReady!==true)return;
 const query=field('ns-member-search').trim().toLowerCase(),filter=field('ns-member-filter'),all=directoryEntries(),filtered=all.filter(m=>(filter==='all'||(filter==='active')===(m.active!==false))&&(!query||[m.name,m.email,m.loginEmail,m.phone].join(' ').toLowerCase().includes(query)));
 $('ns-directory-count').textContent=filtered.length+' '+tr('of','de')+' '+all.length+' '+tr('members and contacts','miembros y contactos');
 $('ns-member-search').placeholder=tr('Name, email or phone','Nombre, correo o teléfono');
 const list=$('ns-directory-list');list.replaceChildren();if(!filtered.length){list.append(el('p',tr('No matching members or contacts. Add a contact or wait for a verified member to sign in.','No hay coincidencias. Agrega un contacto o espera que un miembro verificado inicie sesión.')));return;}
 for(const m of filtered){
  const c=el('div',undefined,'ns-directory-card'),head=el('div',undefined,'ns-appt-head'),kind=el('div',m.kind==='member'?tr('Verified account','Cuenta verificada'):tr('Contact only','Solo contacto'),'ns-member-kind');
  head.append(el('strong',m.name),el('span',m.active===false?tr('Deactivated','Desactivado'):tr('Active','Activo'),'ns-tag '+(m.active===false?'cancelled':'approved')));c.append(kind,head);
  if(m.email)c.append(el('small',m.email));if(m.phone)c.append(el('small',m.phone));if(m.kind==='member'&&m.loginEmail!==m.email)c.append(el('small',tr('Sign-in email: ','Correo de acceso: ')+m.loginEmail));
  const actions=el('div',undefined,'ns-actions'),edit=btn(tr('Edit','Editar'),'ns-secondary',()=>openMemberForm(m.id)),book=btn(tr('Book for customer','Crear cita'),'ns-secondary',()=>{switchOwnerTab('calendar');openManual(currentOwnerDate(),null,null,m.id);}),toggle=btn(m.active===false?tr('Reactivate','Reactivar'):tr('Deactivate','Desactivar'),'ns-secondary',()=>toggleMember(m.id));
  edit.disabled=busy;toggle.disabled=busy;book.disabled=busy||m.active===false;actions.append(edit,book,toggle);c.append(actions);list.append(c);
 }
}
function openMemberForm(id=null){
 if(!owner||directoryReady!==true)return;memberEditId=id;const m=id?memberById(id):null;
 $('ns-member-form-title').textContent=m?tr('Edit member','Editar miembro'):tr('Add contact','Agregar contacto');
 $('ns-member-login').textContent=m?.kind==='member'?tr('Verified sign-in email: ','Correo de acceso verificado: ')+m.loginEmail:tr('A contact does not create a sign-in account. The customer can register and verify their own email.','Un contacto no crea una cuenta de acceso. El cliente puede registrarse y verificar su correo.');
 $('ns-member-name').value=m?.name||'';$('ns-member-email').value=m?.email||'';$('ns-member-phone').value=m?.phone||'';
 hide('ns-member-form',false);$('ns-member-form').scrollIntoView({behavior:'smooth',block:'nearest'});$('ns-member-name').focus({preventScroll:true});
}
function buildMember(m,changes){
 const stamp=B.serverTimestamp();return {kind:m?.kind||'contact',name:m?.name||'',email:m?.email||'',loginEmail:m?.loginEmail||'',phone:m?.phone||'',active:m?.active!==false,createdAt:m?.createdAt||stamp,updatedAt:stamp,...changes};
}
function toggleMember(id){
 const m=memberById(id);if(!owner||directoryReady!==true||!m||busy)return;const active=m.active===false;
 if(!active&&!window.confirm(tr('Deactivate booking access for '+m.name+'? Existing appointments and history will be kept.','¿Desactivar el acceso de '+m.name+'? Sus citas e historial se conservarán.')))return;
 act(async()=>{const existing=(await B.get(path('members/'+id))).val();await B.set(path('members/'+id),buildMember(existing||m,{active}));},active?'Booking access restored.':'Booking access deactivated; existing appointments were kept.',active?'Acceso restaurado.':'Acceso desactivado; se conservaron las citas existentes.');
}
function renderManualServices(){
 const old=field('ns-manual-service');const s=$('ns-manual-service');s.replaceChildren();
 for(const item of services){const o=el('option',item[lang()]);o.value=item.id;s.append(o);}
 if(services.some(x=>x.id===old))s.value=old;
}
function renderManualContacts(){
 const sel=$('ns-manual-contact'),old=sel.value;sel.replaceChildren();const opt=el('option',tr('Unlisted / walk-in customer','Cliente sin registro'));opt.value='';sel.append(opt);
 for(const m of directoryEntries().filter(x=>x.active!==false)){const o=el('option',m.name+(m.email?' · '+m.email:''));o.value=m.id;sel.append(o);}
 if([...sel.options].some(x=>x.value===old))sel.value=old;
}
function durationOK(n){return Number.isInteger(n)&&n>=5&&n<=240&&n%5===0;}
function canFit(day,start,duration,code,id,dayData=slots[day]||{}){
 const a=id?requests[id]:null,same=a?.date===day&&a?.start===start;
 if(!durationOK(duration)||(!same&&(start<=now()||day>addDays(laDate(),HORIZON-1)||closed[day])))return false;
 for(let t=start;t<start+duration*60000;t+=D){const s=dayData[t];if(!s||s.hold&&s.hold!==id||!(s.allow==='all'||service(code)?.restricted))return false;}
 return true;
}
function renderManualTimes(preferred=null){
 if($('ns-manual-form').hidden)return;const day=field('ns-manual-date'),duration=Number(field('ns-manual-duration')),code=field('ns-manual-service'),select=$('ns-manual-time'),old=preferred??select.value;
 select.replaceChildren();const placeholder=el('option',tr('Choose an available start time','Elige una hora disponible'));placeholder.value='';select.append(placeholder);
 const choices=daySlots(day).filter(s=>canFit(day,s.start,duration,code,manualEditId));for(const s of choices){const o=el('option',timeLabel(s.start));o.value=String(s.start);select.append(o);}
 if(choices.some(s=>String(s.start)===String(old)))select.value=String(old);
 $('ns-manual-note').textContent=!choices.length?tr('No fitting slots. Publish availability, choose another date or shorten the duration.','No hay bloques adecuados. Publica disponibilidad, elige otra fecha o reduce la duración.'):tr('The full appointment length will be reserved in the calendar.','La duración completa quedará reservada en el calendario.');
 $('ns-manual-save').disabled=busy||!select.value||!directoryReady;
}
function openManual(day,start=null,id=null,contact=null){
 if(!owner||directoryReady!==true)return;if(!id&&!requireVenue())return;manualEditId=id;const a=id?requests[id]:null;
 $('ns-manual-title').textContent=id?tr('Edit appointment','Editar cita'):tr('Add confirmed appointment','Agregar cita confirmada');
 hide('ns-manual-contact-label',!!id);renderManualServices();renderManualContacts();$('ns-manual-contact').value=contact||'';
 $('ns-manual-name').value=a?.name||'';$('ns-manual-email').value=a?.email||'';
 $('ns-manual-email').disabled=!!id&&!(a?.source==='manual'&&(a.uid.startsWith('walkin_')||a.uid.startsWith('contact_')));
 $('ns-manual-date').value=a?.date||day||laDate();$('ns-manual-duration').value=a?.duration||15;$('ns-manual-service').value=a?.service||(sameMonday(day)?services.find(s=>s.restricted)?.id:services[0]?.id)||'';
 if(contact){const m=memberById(contact);if(m){$('ns-manual-name').value=m.name;$('ns-manual-email').value=m.email||m.loginEmail||'';}}
 hide('ns-manual-form',false);renderManualTimes(a?.start??start);$('ns-manual-form').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function closeManual(){manualEditId=null;hide('ns-manual-form');}
async function saveManual(){
 if(!owner||!directoryReady||busy)return;
 if(!manualEditId&&!requireVenue())return;
 const id=manualEditId||uuid(),editing=!!manualEditId,day=field('ns-manual-date'),start=Number(field('ns-manual-time')),duration=Number(field('ns-manual-duration')),code=field('ns-manual-service'),name=field('ns-manual-name').trim().replace(/\s+/g,' '),email=field('ns-manual-email').trim(),contact=memberById(field('ns-manual-contact'));
 if(name.length<2||!start||!canFit(day,start,duration,code,manualEditId)){msg('Select a fitting time and valid customer name.','Elige una hora disponible y un nombre válido.','error');return;}
 act(async()=>{
  const old=editing?(await B.get(path('requests/'+id))).val():null;if(editing&&(!old||!isActive(old)))throw Error('No active request');
  const target=(await B.get(path('slots/'+day))).val()||{},previous=old&&old.date!==day?(await B.get(path('slots/'+old.date))).val()||{}:target,updates={};
  if(!canFit(day,start,duration,code,manualEditId,target))throw Error('Conflict');
  // Claim every new slot; release only this appointment's own old slots.
  for(let t=start;t<start+duration*60000;t+=D){if(target[t]?.hold!==id)updates['slots/'+day+'/'+t+'/hold']=id;}
  if(old)for(let t=old.start;t<old.start+old.duration*60000;t+=D){if((old.date!==day||t<start||t>=start+duration*60000)&&previous[t]?.hold===id)updates['slots/'+old.date+'/'+t+'/hold']=null;}
  const stamp=B.serverTimestamp();
  if(old){
   const changes={name,date:day,start,duration,service:code,updatedAt:stamp};if(old.status==='approved'&&inboxReady===true){if(!old.location&&hasVenue()){changes.location=venueSnapshot();if(!old.approvedAt)changes.approvedAt=stamp;}if(old.approvedAt||!changes.approvedAt)changes.detailsUpdatedAt=stamp;}if(old.source==='manual'&&(old.uid.startsWith('walkin_')||old.uid.startsWith('contact_')))changes.email=email;
   for(const [k,v] of Object.entries(changes))updates['requests/'+id+'/'+k]=v;
  }else{
   updates['requests/'+id]={uid:contact?.id||'walkin_'+uuid(),email:contact?.kind==='member'?contact.loginEmail:email,name,service:code,date:day,start,duration,status:'approved',source:'manual',createdAt:stamp,updatedAt:stamp,approvedAt:stamp,location:venueSnapshot()};
  }
  await B.update(path(),updates);closeManual();$('ns-owner-date').value=day;adminView='day';
 },editing?'Appointment updated and calendar slots moved.':'Confirmed appointment added to the calendar.',editing?'Cita actualizada y horario reservado.':'Cita confirmada agregada al calendario.');
}
function renderOwner(){
 if(!owner)return;renderVenueStatus();
 const date=currentOwnerDate();$('ns-toggle').textContent=open?tr('Pause new requests','Pausar nuevas solicitudes'):tr('Open requests','Abrir solicitudes');$('ns-close-day').textContent=closed[date]?tr('Reopen selected day','Reabrir día seleccionado'):tr('Close selected day','Cerrar día seleccionado');
 $('ns-close-day').disabled=busy;$('ns-manual-open').disabled=busy||directoryReady!==true||!hasVenue();hide('ns-admin-activation',directoryReady!==false);
 if(adminTab==='members'){renderDirectory();return;}
 renderAdminCalendar(date);if(!$('ns-manual-form').hidden){renderManualContacts();renderManualTimes();}
 const day=allRequests().filter(a=>a.date===date),s=dayStats(date);
 $('ns-owner-summary').textContent=dayLabel(date)+' · '+s.approved+' '+tr('confirmed','confirmadas')+' · '+s.pending+' '+tr('pending','pendientes')+' · '+s.free+' '+tr('available slots','bloques libres')+(closed[date]?' · '+tr('Closed','Cerrado'):'');
 const list=$('ns-owner-list');list.replaceChildren();if(!day.length)list.append(el('p',tr('No appointments on this date.','No hay citas en esta fecha.')));else day.forEach(a=>list.append(appointmentCard(a,true)));
 const pending=$('ns-pending-list');pending.replaceChildren();const listP=allRequests().filter(a=>a.status==='pending');
 if(!listP.length)pending.append(el('p',tr('No pending requests.','No hay solicitudes pendientes.')));
 else listP.forEach(a=>{const c=el('div',undefined,'ns-appt');c.append(el('strong',dayLabel(a.date)+' · '+timeLabel(a.start)+' · '+serviceLabel(a.service)),el('small',a.name));appendNotes(c,a);c.append(btn(tr('Review on calendar','Revisar en el calendario'),'ns-secondary',()=>highlightBooking(a.date,a.id)));pending.append(c);});
}
$('ns-tab-calendar').addEventListener('click',()=>switchOwnerTab('calendar'));$('ns-tab-members').addEventListener('click',()=>switchOwnerTab('members'));
document.querySelectorAll('.ns-view-switch [data-view]').forEach(b=>b.addEventListener('click',()=>{adminView=b.dataset.view;renderOwner();}));
$('ns-owner-prev').addEventListener('click',()=>ownerPeriodShift(-1));$('ns-owner-next').addEventListener('click',()=>ownerPeriodShift(1));$('ns-owner-today').addEventListener('click',()=>selectOwnerDate(laDate()));
$('ns-member-search').addEventListener('input',renderDirectory);$('ns-member-filter').addEventListener('change',renderDirectory);
$('ns-member-add').addEventListener('click',()=>openMemberForm());$('ns-member-form-close').addEventListener('click',()=>{hide('ns-member-form');memberEditId=null;});
$('ns-member-form').addEventListener('submit',e=>{e.preventDefault();if(!owner||directoryReady!==true||busy)return;
 const id=memberEditId||'contact_'+uuid(),m=memberEditId?memberById(memberEditId):null,name=field('ns-member-name').trim().replace(/\s+/g,' '),email=field('ns-member-email').trim(),phone=field('ns-member-phone').trim();if(name.length<2)return;
 act(async()=>{const existing=(await B.get(path('members/'+id))).val();await B.set(path('members/'+id),buildMember(existing||m,{name,email,phone}));hide('ns-member-form');memberEditId=null;},'Member record saved.','Registro guardado.');
});
$('ns-manual-open').addEventListener('click',()=>openManual(currentOwnerDate()));$('ns-manual-close').addEventListener('click',closeManual);
$('ns-manual-contact').addEventListener('change',()=>{const m=memberById(field('ns-manual-contact'));$('ns-manual-name').value=m?.name||'';$('ns-manual-email').value=m?.email||m?.loginEmail||'';});
['ns-manual-date','ns-manual-service','ns-manual-duration'].forEach(id=>$(id).addEventListener('change',()=>renderManualTimes()));
$('ns-manual-time').addEventListener('change',()=>{$('ns-manual-save').disabled=busy||!field('ns-manual-time');});
$('ns-manual-form').addEventListener('submit',e=>{e.preventDefault();saveManual();});
// Private notifications are generated from authoritative appointment records and durable
// milestones; the only member-writable inbox data is their own read-receipt set.
let accountView='appointments',inboxRead={},inboxReady=null,couponAwards={},couponReady=null,venue=null,venueReady=null,venueLoaded=false;
const hasVenue=()=>!!(venue&&venue.address&&venue.directions&&venue.phone);
const venueSnapshot=()=>hasVenue()?{address:venue.address,directions:venue.directions,phone:venue.phone}:null;
function displayArrival(where){
 const box=el('div',undefined,'ns-arrival');box.append(el('strong',tr('Appointment location','Ubicación de la cita')));
 const address=el('address',where.address);box.append(address,el('div',where.directions,'ns-directions'));
 const line=el('div'),phone=el('a',where.phone);const digits=String(where.phone).replace(/\D/g,'');
 if(digits.length>=7&&digits.length<=15)phone.href='tel:+'+(digits.length===10?'1':'')+digits;
 line.append(el('span',tr('Telephone: ','Teléfono: ')),phone);box.append(line);return box;
}
function notificationEvents(){
 const events=[];
 const add=(a,type,ts)=>{if(Number.isFinite(ts)&&ts>0)events.push({a,type,ts,key:a.id+'_'+type+'_'+Math.trunc(ts)});};
 for(const a of allRequests()){
  if(owner){
   if(a.source!=='manual')add(a,'requested',a.createdAt);
   if(a.cancelledAt||a.status==='cancelled')add(a,'cancelled',a.cancelledAt||a.updatedAt);
  }else{
   if(a.approvedAt||a.status==='approved')add(a,'approved',a.approvedAt||a.updatedAt||a.createdAt);
   if(a.detailsUpdatedAt&&a.detailsUpdatedAt>(a.approvedAt||0))add(a,'updated',a.detailsUpdatedAt);
   if(a.cancelledAt||a.status==='cancelled')add(a,'cancelled',a.cancelledAt||a.updatedAt);
   if(a.declinedAt||a.status==='rejected')add(a,'declined',a.declinedAt||a.updatedAt);
  }
 }
 const addCoupon=(uid,month,r)=>{if(r&&typeof r.rewardId==='string'&&Number.isFinite(r.awardedAt))events.push({coupon:{...r,uid,month},type:'coupon',ts:r.awardedAt,key:r.rewardId+'_coupon_'+Math.trunc(r.awardedAt)});};
 if(owner){for(const [uid,months] of Object.entries(couponAwards))for(const [month,r] of Object.entries(months||{}))addCoupon(uid,month,r);}
 else if(user){for(const [month,r] of Object.entries(couponAwards))addCoupon(user.uid,month,r);}
 return events.sort((a,b)=>b.ts-a.ts||a.key.localeCompare(b.key));
}
function notificationText(e){
 if(e.type==='coupon')return [owner?tr('Customer earned a coupon','Un cliente ganó un cupón'):tr('Your threading reward','Tu premio de depilación con hilo'),owner?([couponMemberName(e.coupon),e.coupon.email].filter(Boolean).join(' · ')+' · '+tr('Solved the 3×3 logo puzzle.','Resolvió el rompecabezas 3×3.')):tr('You earned an eyebrow threading coupon: $10 cash or $12 card!','¡Ganaste un cupón para depilación de cejas con hilo: $10 en efectivo o $12 con tarjeta!'),'approved'];
 const a=e.a;
 if(e.type==='requested')return [tr('New appointment request','Nueva solicitud de cita'),a.name+' · '+tr('Requested a service.','Solicitó un servicio.'), 'pending'];
 if(e.type==='approved')return [tr('Appointment confirmed','Cita confirmada'),tr('Nisha approved your appointment.','Nisha aprobó tu cita.'),'approved'];
 if(e.type==='updated')return [tr('Appointment updated','Cita actualizada'),tr('Nisha changed your appointment. Please review the latest details.','Nisha cambió tu cita. Revisa los datos actualizados.'),'approved'];
 if(e.type==='declined')return [tr('Appointment request declined','Solicitud rechazada'),tr('The requested time is no longer reserved. You can request another appointment.','La hora solicitada ya no está reservada. Puedes solicitar otra cita.'),'rejected'];
 return [tr('Appointment cancelled','Cita cancelada'),owner?(a.name+' · '+(a.cancelledBy==='member'?tr('Customer cancelled. The slot has been released.','El cliente canceló. Se liberó el horario.'):tr('The appointment was cancelled. The slot has been released.','Se canceló la cita. Se liberó el horario.'))):tr('This appointment is cancelled. Please do not attend at this time.','Esta cita fue cancelada. No acudas a esta hora.'),'cancelled'];
}
function switchAccount(view){
 if(view==='history'&&owner)return;
 accountView=view;render();
 if(view==='inbox'||view==='history')$(view==='inbox'?'ns-inbox':'ns-history').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
}
function showAppointment(a){
 accountView='appointments';render();
 if(owner){switchOwnerTab('calendar');highlightBooking(a.date,a.id);}
 else{if(mostRecentRequest()?.id!==a.id){resetHistoryFilters();switchAccount('history');}const card=$('ns-appt-'+a.id);if(card){card.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});card.focus({preventScroll:true});}}
}
function couponCode(r){return 'NT-'+r.month.replace('-','')+'-'+r.rewardId.replace(/-/g,'').slice(0,10).toUpperCase();}
const couponExpiry=r=>r.awardedAt+30*86400000;
function couponState(r){return r.redeemedAt?'redeemed':now()>=couponExpiry(r)?'expired':'active';}
function couponStateLabel(r){const k=couponState(r);return k==='redeemed'?tr('Redeemed','Canjeado'):k==='expired'?tr('Expired','Vencido'):tr('Available','Disponible');}
function showCoupon(r){window.dispatchEvent(new CustomEvent('nisha:coupon-view',{detail:r}));}
function redeemCoupon(r){
 if(!owner||busy||couponReady!==true||couponState(r)!=='active')return;
 if(!window.confirm(tr('Mark coupon '+couponCode(r)+' redeemed? Confirm the customer has presented it and paid $10 cash or $12 by card for eyebrow threading. This cannot be undone.','¿Marcar el cupón '+couponCode(r)+' como canjeado? Confirma que el cliente presentó el cupón y pagó $10 en efectivo o $12 con tarjeta por depilación de cejas con hilo. No se puede deshacer.')))return;
 act(async()=>{await B.set(path('couponAwards/'+r.uid+'/'+r.month+'/redeemedAt'),B.serverTimestamp());},'Coupon redeemed. It cannot be used again.','Cupón canjeado. No se puede usar nuevamente.');
}
function renderCouponDetail(card,r){
 const detail=el('div',undefined,'ns-coupon-detail');
 detail.append(el('strong',tr('Eyebrow threading · $10 cash / $12 card','Depilación de cejas con hilo · $10 efectivo / $12 tarjeta')),el('span',couponCode(r),'ns-coupon-code'),el('span',tr('Score: '+r.score+' moves (3×3)','Puntuación: '+r.score+' movimientos (3×3)')),el('span',tr('Valid until ','Válido hasta ')+dayLabel(laDate(couponExpiry(r)))+' · '+timeLabel(couponExpiry(r))),el('span',couponStateLabel(r)));
 if(r.redeemedAt)detail.append(el('span',tr('Redeemed: ','Canjeado: ')+dayLabel(laDate(r.redeemedAt))+' · '+timeLabel(r.redeemedAt)));card.append(detail);
}
// Filters operate only on the already authorized owner's private inbox records.
const inboxNorm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function couponNames(r){const m=memberById(r.uid);return [...new Set([m?.name,...allRequests().filter(a=>a.uid===r.uid).map(a=>a.name)].filter(Boolean))];}
function couponMemberName(r){return couponNames(r)[0]||'';}
function inboxDateTerms(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return [];
 const d=new Date(date+'T00:00:00Z'),[y,m,day]=date.split('-');if(!Number.isFinite(+d))return [];
 const out=[date,m+'/'+day+'/'+y,Number(m)+'/'+Number(day)+'/'+y,Number(m)+'/'+Number(day)+'/'+y.slice(-2),m+'/'+day,Number(m)+'/'+Number(day),day+'/'+m+'/'+y];
 for(const locale of ['en-US','es-US'])for(const month of ['long','short'])out.push(new Intl.DateTimeFormat(locale,{timeZone:'UTC',year:'numeric',month,day:'numeric'}).format(d));
 return out;
}
function inboxEventDates(e){
 const dates=[laDate(e.ts)];if(e.a?.date)dates.push(e.a.date);if(e.coupon){dates.push(laDate(couponExpiry(e.coupon)));if(e.coupon.redeemedAt)dates.push(laDate(e.coupon.redeemedAt));}return [...new Set(dates)];
}
function inboxEventMatches(e,query,date,type){
 if(type==='appointments'&&e.type==='coupon'||type==='coupon'&&e.type!=='coupon'||type==='unread'&&inboxRead[e.key]===true)return false;
 const dates=inboxEventDates(e);if(date&&!dates.includes(date))return false;
 const words=inboxNorm(query).split(' ').filter(Boolean);if(!words.length)return true;
 const fields=[...dates.flatMap(inboxDateTerms),e.type,...notificationText(e)];
 if(e.a){const a=e.a,m=memberById(a.uid),svc=service(a.service);fields.push(a.name,a.email,a.notes,a.status,statusLabel(a.status),svc?.en,svc?.es,m?.name,m?.email,m?.loginEmail);}
 if(e.coupon){const r=e.coupon,m=memberById(r.uid);fields.push('eyebrow threading cejas con hilo',r.email,...couponNames(r),m?.email,m?.loginEmail,couponCode(r),couponCode(r).replace(/-/g,''),couponState(r),couponStateLabel(r),'coupon cupón cash card efectivo tarjeta');}
 const haystack=inboxNorm(fields.filter(v=>v!=null).join(' '));return words.every(w=>haystack.includes(w));
}
function resetInboxFilters(){$('ns-inbox-search').value='';$('ns-inbox-date').value='';$('ns-inbox-type').value='all';}
for(const id of ['ns-inbox-search','ns-inbox-date','ns-inbox-type'])$(id).addEventListener(id==='ns-inbox-search'?'input':'change',()=>{if(owner)renderInbox()});
$('ns-inbox-clear').addEventListener('click',()=>{resetInboxFilters();renderInbox();$('ns-inbox-search').focus()});
function renderInbox(){
 const events=notificationEvents(),unread=events.filter(e=>inboxRead[e.key]!==true),count=$('ns-inbox-count');
 count.textContent=String(unread.length);count.hidden=!unread.length;
 $('ns-account-inbox').setAttribute('aria-label',tr('Inbox','Bandeja')+(unread.length?', '+unread.length+' '+tr('unread','sin leer'):''));
 $('ns-account-bookings').setAttribute('aria-pressed',String(accountView==='appointments'));$('ns-account-inbox').setAttribute('aria-pressed',String(accountView==='inbox'));
 hide('ns-account-search',!owner);hide('ns-account-history',owner);$('ns-account-history').setAttribute('aria-pressed',String(accountView==='history'));
 if(accountView!=='inbox')return;
 hide('ns-inbox-filters',!owner);
 const query=owner?field('ns-inbox-search'):'',date=owner?field('ns-inbox-date'):'',type=owner?field('ns-inbox-type'):'all';
 $('ns-inbox-search').placeholder=tr('Name, service, date, coupon code','Nombre, servicio, fecha, código de cupón');
 const filtered=owner?events.filter(e=>inboxEventMatches(e,query,date,type)):events;
 $('ns-inbox-results').textContent=tr('Showing '+filtered.length+' of '+events.length+' messages','Mostrando '+filtered.length+' de '+events.length+' mensajes');
 $('ns-inbox-clear').disabled=!query&&!date&&type==='all';
 $('ns-inbox-summary').textContent=unread.length+' '+tr('unread','sin leer')+' · '+events.length+' '+tr('notifications','notificaciones');
 hide('ns-inbox-notice',inboxReady!==false);$('ns-inbox-read-all').disabled=inboxReady!==true||!unread.length||busy;
 const list=$('ns-inbox-list');list.replaceChildren();
 if(!events.length){list.append(el('p',tr('No notifications yet. Appointment updates and rewards will appear here.','Todavía no hay notificaciones. Las actualizaciones y premios aparecerán aquí.')));return;}
 if(!filtered.length){list.append(el('p',tr('No matching messages. Try a different search or clear your filters.','No hay mensajes que coincidan. Prueba otra búsqueda o borra los filtros.')));return;}
 for(const e of filtered){
  const a=e.a,unread=inboxRead[e.key]!==true,[title,description,style]=notificationText(e),card=el('article',undefined,'ns-message-card'+(unread?' is-unread':'')),head=el('div',undefined,'ns-message-head'),titleBox=el('div',undefined,'ns-message-title');
  titleBox.append(el('strong',title),el('span',unread?tr('New','Nueva'):tr('Read','Leída'),'ns-tag '+(unread?'pending':'')));head.append(titleBox,el('span',dayLabel(laDate(e.ts))+' · '+timeLabel(e.ts),'ns-message-meta'));card.append(head,el('p',description));
  if(e.type==='coupon'){
   const r=e.coupon;renderCouponDetail(card,r);const actions=el('div',undefined,'ns-message-actions');
   if(owner&&couponState(r)==='active'){const redeem=btn(tr('Mark redeemed','Marcar canjeado'),'ns-primary',()=>redeemCoupon(r));redeem.disabled=busy||couponReady!==true;actions.append(redeem);}
   if(!owner)actions.append(btn(tr('View coupon','Ver cupón'),'ns-secondary',()=>showCoupon(r)));
   if(unread){const mark=btn(tr('Mark as read','Marcar como leída'),'ns-secondary',()=>markInboxRead([e.key]));mark.disabled=busy||inboxReady!==true;actions.append(mark);}
   card.append(actions);list.append(card);continue;
  }
  const detail=el('div',undefined,'ns-message-detail');detail.append(el('strong',serviceLabel(a.service)),el('span',dayLabel(a.date)+' · '+timeLabel(a.start)+' – '+timeLabel(a.start+a.duration*60000)),el('span',a.duration+' '+tr('minutes','minutos')+' · '+statusLabel(a.status)));card.append(detail);appendNotes(card,a);
  if(!owner&&(e.type==='approved'||e.type==='updated')){
   if(a.status==='approved'&&a.location)card.append(displayArrival(a.location));
   else if(a.status==='approved')card.append(el('p',tr('Private arrival details are not available yet. Please check back after Nisha saves them.','Las indicaciones privadas aún no están disponibles. Consulta cuando Nisha las guarde.')));
   else card.append(el('p',tr('This is a previous confirmation. The current appointment is not confirmed.','Esta es una confirmación anterior. La cita actual no está confirmada.')));
  }
  const actions=el('div',undefined,'ns-message-actions'),view=btn(tr('View appointment','Ver cita'),'ns-secondary',()=>showAppointment(a));actions.append(view);
  if(owner&&e.type==='requested'&&a.status==='pending'&&a.start>now()){const approve=btn(tr('Accept','Aceptar'),'ns-primary',()=>openLocalReview(a.id,'approved')),decline=btn(tr('Decline','Rechazar'),'ns-secondary',()=>openLocalReview(a.id,'rejected'));approve.disabled=decline.disabled=busy||inboxReady!==true;actions.append(approve,decline);}
  if(unread){const mark=btn(tr('Mark as read','Marcar como leída'),'ns-secondary',()=>markInboxRead([e.key]));mark.disabled=busy||inboxReady!==true;actions.append(mark);}
  card.append(actions);list.append(card);
 }
}
function watchInbox(u){
 const rewardRef=owner?path('couponAwards'):path('couponAwards/'+u.uid);
 unsubs.push(B.onValue(rewardRef,s=>{couponReady=true;couponAwards=s.val()||{};render();},()=>{couponReady=false;couponAwards={};render();}));
 unsubs.push(B.onValue(path('inboxRead/'+u.uid),s=>{inboxReady=true;inboxRead=s.val()||{};render();},()=>{inboxReady=false;render();}));
 if(owner)unsubs.push(B.onValue(path('venue'),s=>{
  venueReady=true;venue=s.val()||null;
  if(!venueLoaded){$('ns-venue-address').value=venue?.address||'';$('ns-venue-directions').value=venue?.directions||'';$('ns-venue-phone').value=venue?.phone||'';venueLoaded=true;if(!venue)$('ns-venue-panel').open=true;}
  render();
 },()=>{venueReady=false;$('ns-venue-panel').open=true;render();}));
}
function markInboxRead(keys){
 if(!user?.emailVerified||inboxReady!==true||busy||!keys.length)return;
 const changes={};for(const key of keys)changes[key]=true;
 act(()=>B.update(path('inboxRead/'+user.uid),changes));
}
function renderVenueStatus(){
 const status=$('ns-venue-status');status.textContent=venueReady===false?tr('Publish the updated Firebase rules to enable private location settings.','Publica las reglas actualizadas para habilitar la ubicación privada.'):venueReady===null?tr('Loading private location…','Cargando ubicación privada…'):hasVenue()?tr('Location saved. New approved appointments will include your arrival details.','Ubicación guardada. Las citas aprobadas incluirán tus indicaciones.'):tr('Please save your full address, arrival instructions and phone before approving appointments.','Guarda tu dirección, indicaciones y teléfono antes de aprobar citas.');
 ['ns-venue-address','ns-venue-directions','ns-venue-phone','ns-venue-save'].forEach(id=>$(id).disabled=busy||venueReady!==true);
}
function requireVenue(){
 if(venueReady===true&&hasVenue())return true;
 msg('Save the private appointment location in Owner Control Center before confirming appointments.','Guarda la ubicación privada en el panel antes de confirmar citas.','error');
 $('ns-venue-panel').open=true;$('ns-venue-panel').scrollIntoView({behavior:'smooth',block:'nearest'});return false;
}
async function saveVenue(){
 if(!owner||venueReady!==true||busy)return;
 const next={address:field('ns-venue-address').trim(),directions:field('ns-venue-directions').trim(),phone:field('ns-venue-phone').trim()};if(!next.address||!next.directions||!next.phone)return;
 act(async()=>{
  await B.set(path('venue'),next);
  const ss=(await B.get(path('requests'))).val()||{};let n=0,failed=0;
  // Fill missing arrival instructions on existing future confirmed appointments.
  for(const [id,a] of Object.entries(ss))if(a.status==='approved'&&a.start>now()&&!a.location){
   const stamp=B.serverTimestamp(),patch={location:next,updatedAt:stamp};if(!a.approvedAt)patch.approvedAt=stamp;else patch.detailsUpdatedAt=stamp;
   try{await B.update(path('requests/'+id),patch);n++;}catch(e){failed++;}
  }
  msg('Private location saved. '+n+' existing confirmed appointment(s) updated.'+(failed?' '+failed+' could not be updated; reopen and review them.':''),'Ubicación privada guardada. '+n+' cita(s) confirmada(s) actualizada(s).'+(failed?' '+failed+' no pudieron actualizarse. Revísalas.':''),failed?'':'success');
 });
}
function ownCancellation(a){
 if(owner||!user?.emailVerified||inboxReady!==true||busy||!isActive(a)||a.start<=now())return;
 const repeat=cancellationCountToday()>=1;
 const warning=repeat?tr('This is your second or later cancellation today. A $5 cancellation fee may apply at Nisha’s discretion.','Esta es tu segunda cancelación de hoy o una posterior. Se podría aplicar un cargo de $5 por cancelación, a discreción de Nisha.'):tr(...FEE_NOTICE);
 if(!window.confirm(tr('Cancel this appointment? Nisha will be notified and the reserved time will be released.','¿Cancelar esta cita? Se notificará a Nisha y se liberará la hora.')+'\n\n'+warning))return;
 act(async()=>{
  const id=a.id,old=(await B.get(path('requests/'+id))).val();if(!old||old.uid!==user.uid||!isActive(old)||old.start<=now())throw Error('Appointment is not cancellable');
  const day=(await B.get(path('slots/'+old.date))).val()||{},patch={},stamp=B.serverTimestamp();
  for(let t=old.start;t<old.start+old.duration*60000;t+=D){if(day[t]?.hold!==id)throw Error('Slot has changed');patch['slots/'+old.date+'/'+t+'/hold']=null;}
  patch['requests/'+id+'/status']='cancelled';patch['requests/'+id+'/cancelledBy']='member';patch['requests/'+id+'/cancelledAt']=stamp;patch['requests/'+id+'/updatedAt']=stamp;patch['requests/'+id+'/location']=null;
  await B.update(path(),patch);
 },'Appointment cancelled. Nisha has been notified in her inbox.'+(repeat?' '+FEE_NOTICE[0]:''),'Cita cancelada. Nisha recibió una notificación en su bandeja.'+(repeat?' '+FEE_NOTICE[1]:''));
}
$('ns-account-bookings').addEventListener('click',()=>switchAccount('appointments'));
$('ns-account-history').addEventListener('click',()=>switchAccount('history'));
$('ns-view-history').addEventListener('click',()=>switchAccount('history'));
$('ns-history-back').addEventListener('click',()=>{switchAccount('appointments');$('ns-account-bookings').focus({preventScroll:true});});
$('ns-history-month').addEventListener('change',()=>{historyMonth=field('ns-history-month');renderHistory();});
$('ns-history-service').addEventListener('change',()=>{historyService=field('ns-history-service');renderHistory();});
$('ns-history-clear').addEventListener('click',()=>{resetHistoryFilters();renderHistory();$('ns-history-month').focus();});
$('ns-account-inbox').addEventListener('click',()=>switchAccount('inbox'));
$('ns-account-search').addEventListener('click',()=>{if(!owner)return;switchAccount('inbox');$('ns-inbox-search').focus({preventScroll:true});});
$('ns-inbox-read-all').addEventListener('click',()=>markInboxRead(notificationEvents().filter(e=>inboxRead[e.key]!==true).map(e=>e.key)));
$('ns-venue-form').addEventListener('submit',e=>{e.preventDefault();saveVenue();});
function render(){
 renderEmailReview();if(!visible||!user?.emailVerified)return;
 hide('ns-account-nav',false);hide('ns-inbox',accountView!=='inbox');hide('ns-owner',!owner||accountView!=='appointments');hide('ns-member',owner||accountView!=='appointments');hide('ns-history',owner||accountView!=='history');
 renderInbox();if(accountView==='appointments'){owner?renderOwner():renderMember();}else if(accountView==='history'&&!owner)renderHistory();
}
function uuid(){if(crypto.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const s=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20);}
async function claimCoupon(proof){
 if(!proof||!Number.isInteger(proof.score)||proof.score<1||proof.score>100||!proof.steps)return {kind:'invalid'};
 try{
  await setup();if(!ready||!auth)return {kind:'unavailable'};
  if(typeof auth.authStateReady==='function')await auth.authStateReady();
  const u=auth.currentUser;if(!u)return {kind:'signin'};
  if(!u.emailVerified){try{await A.reload(u);if(u.emailVerified)await u.getIdToken(true);}catch(e){}}
  if(!u.emailVerified)return {kind:'verify'};
  if(u.email===OWNER)return {kind:'owner'};
  const profile=(await B.get(path('members/'+u.uid))).val();
  if(profile?.active===false)return {kind:'inactive'};
  // Realtime Database server clock determines the calendar month; the rules
  // independently validate the Pacific month window using server `now`.
  try{const clock=await B.get(B.ref(db,'.info/serverTimeOffset'));offset=Number(clock.val())||0;}catch(e){}
  const month=monthOf(laDate()),rp=path('couponAwards/'+u.uid+'/'+month),cooldown=183*86400000;
  const display=(r,kind,awardMonth=month)=>({kind,reward:{...r,uid:u.uid,month:awardMonth},nextAt:r.awardedAt+cooldown});
  const recentAward=async()=>{const all=(await B.get(path('couponAwards/'+u.uid))).val()||{};
   const latest=Object.entries(all).filter(([m,r])=>r&&Number.isFinite(r.awardedAt)&&now()-r.awardedAt<cooldown).sort((a,b)=>b[1].awardedAt-a[1].awardedAt)[0];
   return latest?display(latest[1],'already',latest[0]):null;};
  const existing=await recentAward();if(existing)return existing;
  if(auth.currentUser?.uid!==u.uid)return {kind:'signin'};
  const record={rewardId:uuid(),email:u.email,score:proof.score,awardedAt:B.serverTimestamp()};
  const patch={};patch['couponAwards/'+u.uid+'/'+month]=record;patch['couponProofs/'+u.uid+'/'+month]={score:proof.score,steps:proof.steps};
  try{await B.update(path(),patch);}catch(error){const found=await recentAward();if(found)return found;throw error;}
  const saved=(await B.get(rp)).val();return saved?display(saved,'awarded'):{kind:'unavailable'};
 }catch(e){return {kind:'unavailable'};}
}
window.NishaRewards={claim:claimCoupon,openAccount:()=>openPanel(true)};

let lastOpener=$('ns-open');
const bookingLaunchers=[...document.querySelectorAll('[data-booking-open]')];
function bookingExpanded(expanded){$('ns-open').setAttribute('aria-expanded',String(expanded));for(const launcher of bookingLaunchers)launcher.setAttribute('aria-expanded',String(expanded));}
function openPanel(fromHeader=false,opener=null){
 lastOpener=opener||(fromHeader?$('header-signin'):$('ns-open'));
 const alreadyVisible=visible;visible=true;shell.hidden=false;bookingExpanded(true);
 if(!started)setup();else if(ready&&!alreadyVisible)handleUser(auth.currentUser);
 // Reopening a visible panel keeps existing form input and account navigation.
 if(alreadyVisible)render();
 shell.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:fromHeader?'start':'nearest'});
}
$('ns-open').addEventListener('click',()=>openPanel(false));
$('header-signin')?.addEventListener('click',e=>{e.preventDefault();openPanel(true);});
for(const launcher of bookingLaunchers)launcher.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;e.preventDefault();openPanel(true,launcher);});
$('ns-close').addEventListener('click',()=>{visible=false;shell.hidden=true;stopWatch();bookingExpanded(false);lastOpener?.focus({preventScroll:true});});
const verifyPopup=$('ns-verify-popup'),verifyDone=$('ns-verify-popup-done');
let verificationSending=false;
function verificationNotice(state){
 if(!verifyPopup||!verifyDone)return;
 verificationSending=state==='sending';$('ns-verify-spam').hidden=state!=='sent';verifyDone.disabled=verificationSending;
 const title=$('ns-verify-popup-title'),text=$('ns-verify-popup-text');
 if(state==='sending'){title.textContent=tr('Sending verification email…','Enviando correo de verificación…');text.textContent=tr('Please wait while Firebase accepts your verification email request.','Espera mientras Firebase acepta la solicitud de correo de verificación.');}
 else if(state==='sent'){title.textContent=tr('Verification email requested','Correo de verificación solicitado');text.textContent=tr('Your request was accepted. Please check your inbox, and especially your Spam or Junk folder.','Tu solicitud fue aceptada. Revisa tu bandeja, especialmente Spam o correo no deseado.');}
 else {title.textContent=tr('Could not send verification','No se pudo enviar la verificación');text.textContent=tr('Please close this message and try again. If you already requested a link, check Spam or Junk.','Cierra este mensaje e inténtalo de nuevo. Si ya solicitaste un enlace, revisa Spam o correo no deseado.');}
 if(!verifyPopup.open&&typeof verifyPopup.showModal==='function')verifyPopup.showModal();
 if(!verificationSending)verifyDone.focus({preventScroll:true});
}
async function sendVerificationWithNotice(u){
 verificationNotice('sending');
 try{await A.sendEmailVerification(u);verificationNotice('sent');}catch(e){verificationNotice('failed');throw e;}
}
verifyDone?.addEventListener('click',()=>{if(!verificationSending&&verifyPopup.open)verifyPopup.close()});
verifyPopup?.addEventListener('cancel',e=>{if(verificationSending)e.preventDefault()});

$('ns-auth-form').addEventListener('submit',e=>{e.preventDefault();act(async()=>{await A.signInWithEmailAndPassword(auth,field('ns-email').trim(),field('ns-password'));$('ns-password').value='';});});
$('ns-create').addEventListener('click',()=>{const form=$('ns-auth-form');if(!form.reportValidity())return;if(field('ns-password').length<8){msg('Use at least eight characters for your new password.','Usa al menos ocho caracteres en tu contraseña.','error');return;}act(async()=>{const c=await A.createUserWithEmailAndPassword(auth,field('ns-email').trim(),field('ns-password'));$('ns-password').value='';await sendVerificationWithNotice(c.user);},'Verification email requested successfully. Check your inbox and Spam. If no message arrives, use Send / resend verification email.','Se solicitó correctamente el correo de verificación. Revisa tu bandeja y el correo no deseado. Si no llega, usa Enviar / reenviar correo de verificación.');});
$('ns-reset').addEventListener('click',()=>{if(!$('ns-email').reportValidity())return;act(async()=>{try{await A.sendPasswordResetEmail(auth,field('ns-email').trim());}catch(e){if(e.code!=='auth/user-not-found')throw e;}},'If the email is registered, you will receive a reset link.','Si el correo está registrado, recibirás un enlace.');});
$('ns-send-verify').addEventListener('click',()=>act(()=>sendVerificationWithNotice(auth.currentUser),'Firebase accepted the verification email request. Look in your inbox and Spam for the link.','Firebase aceptó la solicitud. Busca el enlace en tu bandeja y en el correo no deseado.'));
$('ns-refresh-verify').addEventListener('click',()=>act(async()=>{await A.reload(auth.currentUser);await auth.currentUser.getIdToken(true);handleUser(auth.currentUser);}));
$('ns-logout').addEventListener('click',()=>act(()=>A.signOut(auth)));
$('ns-service').addEventListener('change',()=>{selectedSlot=null;renderMember();});
$('ns-prev').addEventListener('click',()=>{month=monthAdd(month,-1);dayGrid();});$('ns-next').addEventListener('click',()=>{month=monthAdd(month,1);dayGrid();});
// Review keeps all typed data in memory only. Save and clear only after Firebase
// acknowledges the atomic request + slot hold + per-member rate-limit write.
const bookingDialog=$('ns-booking-dialog');
function resetBookingDialog(){
 bookingDraft=null;bookingSending=false;bookingPhase='review';
 if(bookingDialog.open)bookingDialog.close();
 $('ns-booking-summary').replaceChildren();$('ns-booking-dialog-status').textContent='';
 $('ns-booking-dialog-title').textContent='';$('ns-booking-dialog-copy').textContent='';
}
function bookingStatus(en='',es=''){$('ns-booking-dialog-status').textContent=tr(en,es);}
function showBookingDialog(){
 if(!bookingDraft)return;
 const a=bookingDraft,done=bookingPhase==='done';
 $('ns-booking-dialog-title').textContent=done?tr('Thank you for your request!','¡Gracias por tu solicitud!'):tr('Review your appointment','Revisa tu cita');
 $('ns-booking-dialog-art').textContent=done?'✓':'✦';
 $('ns-booking-dialog-copy').textContent=done?tr('Your request has been received and is pending Nisha’s approval. Look for an email at the address below within a few minutes; check Spam or Junk too. Your appointment is not confirmed until approved.','Recibimos tu solicitud y está pendiente de aprobación de Nisha. Busca un correo en la dirección indicada en unos minutos; revisa también Spam o correo no deseado. Tu cita no está confirmada hasta que se apruebe.'):tr('Check the details below. Your time is reserved only when you submit your request. Nisha will review it before confirming.','Revisa los datos. Tu hora se reserva solo al enviar la solicitud. Nisha la revisará antes de confirmarla.');
 const summary=$('ns-booking-summary');summary.replaceChildren();
 const rows=[[tr('Service','Servicio'),serviceLabel(a.code)],[tr('Date','Fecha'),dayLabel(a.date)],[tr('Time','Hora'),timeLabel(a.start)+' · '+tr('Pacific time','Hora del Pacífico')],[tr('Name','Nombre'),a.name],[tr('Email','Correo'),a.email]];
 if(!done&&a.notes)rows.push([tr('Notes','Notas'),a.notes]);
 if(done)rows.push([tr('Status','Estado'),tr('Pending approval','Pendiente de aprobación')]);
 for(const [key,value] of rows){const row=el('div',undefined,'ns-booking-summary-row');row.append(el('dt',key),el('dd',value));summary.append(row);}
 hide('ns-booking-edit',done);hide('ns-booking-confirm',done);hide('ns-booking-done',!done);hide('ns-booking-dialog-policy',done);
 $('ns-booking-edit').disabled=bookingSending;$('ns-booking-confirm').disabled=bookingSending||(!done&&dailyUsage().blocked);
 $('ns-booking-confirm').textContent=bookingSending?tr('Submitting…','Enviando…'):tr('Submit request','Enviar solicitud');
 if(!bookingDialog.open){bookingDialog.showModal();$('ns-booking-dialog-title').focus({preventScroll:true});}
}
function sameBookingAccount(a){return !!(a&&user?.uid===a.uid&&auth?.currentUser?.uid===a.uid&&user?.email===a.email&&user?.emailVerified&&!owner);}
function editBookingDraft(){
 if(bookingSending)return;
 resetBookingDialog();
 const target=selectedSlot?$('ns-submit'):$('ns-slots').querySelector('button:not(:disabled)')||$('ns-service');
 target.focus({preventScroll:true});
}
$('ns-booking-edit').addEventListener('click',editBookingDraft);
$('ns-booking-done').addEventListener('click',()=>{resetBookingDialog();$('ns-view-history').focus({preventScroll:true});});
bookingDialog.addEventListener('cancel',e=>{e.preventDefault();if(bookingSending)return;if(bookingPhase==='done'){resetBookingDialog();$('ns-view-history').focus({preventScroll:true});}else editBookingDraft();});
$('ns-request').addEventListener('submit',e=>{
 e.preventDefault();
 if(busy||bookingSending||owner||!user?.emailVerified)return;
 const quota=dailyUsage();if(quota.blocked){msg(...limitMessage(quota),'error');return;}
 if(requestsReady!==true||rateReady!==true||!selectedSlot||!available(selectedDate,field('ns-service')).some(s=>s.start===selectedSlot))return;
 const name=field('ns-name').trim().replace(/\s+/g,' '),notes=field('ns-notes').trim();
 if(name.length<2){$('ns-name').focus();msg('Please enter your name.','Escribe tu nombre.','error');return;}
 if(notes.length>500){$('ns-notes').focus();return;}
 bookingDraft={uid:user.uid,email:user.email,date:selectedDate,start:selectedSlot,code:field('ns-service'),name,notes,id:uuid()};
 bookingPhase='review';bookingStatus();showBookingDialog();
});
$('ns-booking-confirm').addEventListener('click',async()=>{
 const a=bookingDraft;if(bookingPhase!=='review'||bookingSending||busy||!sameBookingAccount(a))return;
 const quota=dailyUsage();if(quota.blocked){bookingStatus(...limitMessage(quota));return;}
 if(!available(a.date,a.code).some(s=>s.start===a.start)){
  bookingStatus('This time is no longer available. Choose Edit details to select another time.','Esta hora ya no está disponible. Elige Editar datos para seleccionar otra hora.');return;
 }
 bookingSending=true;withBusy(true);clearMsg();bookingStatus('Saving your appointment request…','Guardando tu solicitud…');showBookingDialog();
 try{
  const fresh=await refreshDailyQuota(a);
  if(bookingDraft!==a||!sameBookingAccount(a))return;
  if(fresh.quota.blocked){bookingStatus(...limitMessage(fresh.quota));return;}
  if(!available(a.date,a.code).some(s=>s.start===a.start)){bookingStatus('This time is no longer available. Choose Edit details to select another time.','Esta hora ya no está disponible. Elige Editar datos para seleccionar otra hora.');return;}
  const stamp=B.serverTimestamp(),u={};u['requests/'+a.id]={uid:a.uid,email:a.email,name:a.name,service:a.code,date:a.date,start:a.start,duration:15,status:'pending',createdAt:stamp,updatedAt:stamp,...(a.notes?{notes:a.notes}:{})};
  u['slots/'+a.date+'/'+a.start+'/hold']=a.id;
  const ratePatch={id:a.id,at:stamp};
  if(fresh.mode){ratePatch.dayKey=fresh.quota.day;ratePatch.count=fresh.rate?.dayKey===fresh.quota.day?fresh.rate.count+1:1;}
  u['memberRate/'+a.uid]=ratePatch;
  await B.update(path(),u);
  if(!sameBookingAccount(a)||bookingDraft!==a)return;
  suppressNamePrefill=true;selectedSlot=null;$('ns-name').value='';$('ns-notes').value='';updateNotesCount();
  bookingPhase='done';bookingStatus();bookingSending=false;showBookingDialog();$('ns-booking-done').focus({preventScroll:true});
  msg('Request received. Your time is held, pending Nisha’s approval.','Solicitud recibida. Tu hora queda reservada, pendiente de aprobación de Nisha.','success');
 }catch(error){
  if(sameBookingAccount(a)&&bookingDraft===a){
   // Another tab/device may have used the last daily allowance. Confirm
   // the current count after a rejected atomic write and explain the limit.
   let latest=dailyUsage();
   try{const fresh=await refreshDailyQuota(a);latest=fresh.quota;}catch(e){}
   if(!sameBookingAccount(a)||bookingDraft!==a)return;
   bookingSending=false;
   if(latest.blocked)bookingStatus(...limitMessage(latest));
   else bookingStatus('Your request could not be saved. Your details have been kept. Please try again or choose another time.','No se pudo guardar tu solicitud. Conservamos tus datos. Inténtalo de nuevo o elige otra hora.');
   showBookingDialog();
  }
 }finally{
  if(bookingDraft===a){bookingSending=false;withBusy(false);if(bookingDialog.open)showBookingDialog();}
 }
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
async function editAppointment(id,action,duration,expected=null){
 if(!owner||busy)return;if(expected&&(inboxReady!==true||!['approved','rejected'].includes(action)))return;if(action==='approved'&&!requireVenue())return;
 act(async()=>{
 const snap=await B.get(path('requests/'+id)),a=snap.val();if(!a||!isActive(a))throw Error('No active request');if(expected&&(!sameReviewAppointment(expected,a)||a.start<=now()))throw Error('Request changed since review');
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
 const stamp=B.serverTimestamp(),prefix='requests/'+id+'/';
 updates[prefix+'duration']=newDuration;updates[prefix+'status']=status;updates[prefix+'updatedAt']=stamp;
 if(action==='approved'){updates[prefix+'approvedAt']=stamp;updates[prefix+'location']=venueSnapshot();}
 else if(inboxReady===true){if(action==='cancelled'){updates[prefix+'cancelledAt']=stamp;updates[prefix+'cancelledBy']='owner';updates[prefix+'location']=null;}else if(action==='rejected'){updates[prefix+'declinedAt']=stamp;}else if(action==='duration'&&a.status==='approved'){if(!a.location&&hasVenue()){updates[prefix+'location']=venueSnapshot();if(!a.approvedAt)updates[prefix+'approvedAt']=stamp;}if(a.approvedAt||!updates[prefix+'approvedAt'])updates[prefix+'detailsUpdatedAt']=stamp;}}
 await B.update(path(),updates);
 if(expected&&emailReview?.id===id&&emailReview.action===action){emailReviewResult={id,action};$('ns-owner-date').value=a.date;adminView='day';renderEmailReview();}
 },'Calendar updated. Availability changed immediately.','Calendario actualizado. La disponibilidad cambió de inmediato.');
}
renderServices();renderManualServices();
// A page left open overnight should reflect the new Pacific calendar day.
let quotaDay=bookingDayKey();
setInterval(()=>{const today=bookingDayKey();if(today!==quotaDay){quotaDay=today;if(visible&&user?.emailVerified&&!owner){render();if(bookingDialog.open)showBookingDialog();}}},30000);
window.addEventListener('hashchange',syncEmailReview);syncEmailReview();
new MutationObserver(()=>{renderServices();renderManualServices();if(auth)auth.languageCode=lang();render();if(bookingDialog.open)showBookingDialog();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
