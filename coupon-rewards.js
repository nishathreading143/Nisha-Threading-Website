/* Golden Slide reward: only show a usable coupon after Firebase confirms it. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id),dialog=$('nt-coupon-dialog');
 if(!dialog)return;
 const tr=(en,es)=>document.documentElement.lang.startsWith('es')?es:en;
 const key='nisha-coupon-pending-v1', lifetime=30*86400000;
 let pending=null,busy=false;
 try{const p=JSON.parse(sessionStorage.getItem(key)||'null');if(p?.proof&&Date.now()-p.createdAt<86400000)pending=p;}catch(e){}
 const save=()=>{try{if(pending)sessionStorage.setItem(key,JSON.stringify(pending));else sessionStorage.removeItem(key);}catch(e){}};
 function display(title,message,{record=null,signin=false,retry=false}={}){
  $('nt-coupon-title').textContent=title;$('nt-coupon-status').textContent=message;
  $('nt-coupon-art').hidden=!record;$('nt-coupon-signin').hidden=!signin;$('nt-coupon-retry').hidden=!retry;
  if(record){
   $('nt-coupon-code').textContent='NT-'+record.month.replace('-','')+'-'+record.rewardId.replace(/-/g,'').slice(0,10).toUpperCase();
   $('nt-coupon-recipient').textContent=record.email||'';
   const expiry=record.awardedAt+lifetime;
   const formatted=new Intl.DateTimeFormat(tr('en-US','es-US'),{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'}).format(expiry);
   $('nt-coupon-valid').textContent=record.redeemedAt?tr('REDEEMED · No longer valid','CANJEADO · No es válido'):Date.now()>=expiry?tr('EXPIRED · No longer valid','VENCIDO · No es válido'):tr('Valid until ','Válido hasta ')+formatted+tr(' Pacific time',' hora del Pacífico');
   $('nt-coupon-art').classList.toggle('is-inactive',!!record.redeemedAt||Date.now()>=expiry);
  }
  if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
 }
 function close(){if(dialog.open&&typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
 function showReward(record,kind,nextAt=record.awardedAt+183*86400000){
  const eligible=new Intl.DateTimeFormat(tr('en-US','es-US'),{dateStyle:'long',timeStyle:'short',timeZone:'America/Los_Angeles'}).format(nextAt);
  const title=kind==='awarded'?tr('Congratulations, you earned a reward!','¡Felicidades, ganaste un premio!'):kind==='already'?tr('You’ve already earned a reward','Ya ganaste un premio'):tr('Your Golden Slide reward','Tu premio del rompecabezas dorado');
  const message=kind==='awarded'?tr('Your eyebrow threading coupon ($10 cash or $12 card) is saved to your inbox. Nisha has been notified.','Tu cupón para depilación de cejas ($10 efectivo o $12 tarjeta) está guardado en tu buzón. Nisha ha sido notificada.'):kind==='already'?tr('Here is your most recent coupon. You can win again on '+eligible+' Pacific time.','Aquí está tu cupón más reciente. Puedes ganar de nuevo el '+eligible+' hora del Pacífico.'):tr('Show this coupon at the salon. Nisha will verify its status before redemption.','Muestra este cupón en el salón. Nisha verificará su estado antes de canjearlo.');
  display(title,message,{record});
 }
 async function attempt(){
  if(!pending||busy)return;
  busy=true;
  display(tr('Beautifully solved!','¡Bien hecho!'),tr('Checking your eligibility and saving your reward…','Comprobando tu elegibilidad y guardando tu premio…'));
  let result;try{result=await window.NishaRewards?.claim(pending.proof);}catch(e){}
  busy=false;
  switch(result?.kind){
   case 'awarded':case 'already':pending=null;save();showReward(result.reward,result.kind,result.nextAt);break;
   case 'signin':case 'verify':
    display(tr('You solved the puzzle!','¡Resolviste el rompecabezas!'),tr('Sign in with a verified email to claim your $10 cash / $12 card coupon. Your winning puzzle is saved in this tab.','Inicia sesión con un correo verificado para obtener tu cupón de $10 en efectivo o $12 con tarjeta. Tu partida ganadora está guardada en esta pestaña.'),{signin:true});break;
   case 'owner':case 'inactive':
    pending=null;save();display(tr('Puzzle complete!','¡Rompecabezas completo!'),tr('This reward is available to active, verified customer accounts.','Este premio está disponible para cuentas de clientes activas y verificadas.'));break;
   default:
    display(tr('Puzzle complete!','¡Rompecabezas completo!'),tr('We could not confirm your coupon yet. Your puzzle is saved in this tab. Try again later; no coupon has been issued.','No pudimos confirmar tu cupón. Tu partida está guardada en esta pestaña. Intenta de nuevo más tarde; aún no se emitió un cupón.'),{retry:true});
  }
 }
 window.addEventListener('nisha:coupon-win',e=>{if(busy)return;pending={proof:e.detail,createdAt:Date.now(),resume:false};save();attempt();});
 window.addEventListener('nisha:reward-auth',()=>{if(pending?.resume&&!busy)attempt();});
 window.addEventListener('nisha:coupon-view',e=>showReward(e.detail,'view'));
 $('nt-coupon-signin').addEventListener('click',()=>{if(pending){pending.resume=true;save();}close();const game=$('nt-game-dialog');if(game?.open)game.close();window.NishaRewards?.openAccount();});
 $('nt-coupon-retry').addEventListener('click',attempt);
 $('nt-coupon-done').addEventListener('click',close);
 $('nt-coupon-close').addEventListener('click',close);
})();
