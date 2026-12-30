/* Fresh navigation and version checks for mobile and installed home-screen apps.
 * This does not cache pages or install a service worker. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id),logo=$('nt-home-refresh');
 if(!logo)return;
 const release=document.querySelector('meta[name="nt-site-release"]')?.content||'dev';
 const built=Number(document.querySelector('meta[name="nt-site-built"]')?.content)||0;
 const notice=$('nt-update-notice'),version=$('nt-site-version');
 const base=new URL(logo.href,location.href);base.search='';base.hash='';
 const es=()=>document.documentElement.lang==='es';
 if(version)version.textContent=release.slice(0,10);
 function freshHref(){
  const url=new URL(base.href);
  url.searchParams.set('refresh',String(Date.now()));url.hash='home';
  return url.href;
 }
 function syncLabels(){logo.setAttribute('aria-label',es()?'Nisha’s Threading — ir al inicio y actualizar':'Nisha’s Threading — home and refresh');logo.title=es()?'Inicio y actualizar':'Home and refresh';}
 syncLabels();
 new MutationObserver(syncLabels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 for(const control of document.querySelectorAll('[data-home-refresh]')){
  control.addEventListener('click',e=>{
   // A deliberate refresh should not silently discard a client's typed notes.
   if($('ns-notes')?.value.trim()&&!confirm(es()?'Actualizar descartará las notas de cita sin enviar. ¿Continuar?':'Refreshing will discard unsent appointment notes. Continue?')){e.preventDefault();return;}
   // A new query string causes a real navigation instead of an in-page hash jump.
   // Firebase Auth remains on the same origin and retains its normal persisted login.
   control.href=freshHref();
  });
 }
 let checking=false,last=0,found=false;
 async function check(force=false){
  if(document.visibilityState==='hidden'||checking||found||release==='dev'||(!force&&Date.now()-last<15000))return;
  checking=true;last=Date.now();
  const url=new URL('release.json',base.href);url.searchParams.set('t',String(last));
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!response.ok)return;
   const latest=await response.json();
   if(typeof latest.version==='string'&&latest.version!==release&&Number(latest.builtAt)>built){
    found=true;if(notice)notice.hidden=false;
   }
  }catch(e){/* Offline or temporarily unavailable; leave the current page usable. */}
  finally{clearTimeout(timer);checking=false;}
 }
 // iPhone home-screen apps often resume an existing document instead of navigating.
 // Check for a newer published release when the app returns to the foreground.
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check(true)});
 window.addEventListener('pageshow',()=>check(true));
 window.addEventListener('focus',()=>check());
 setInterval(()=>check(),90000);
 check();
})();
