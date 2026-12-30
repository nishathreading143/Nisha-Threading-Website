(() => {
  'use strict';
  // Highlight whichever service panel is nearest the usable viewport's center.
  const panels = [...document.querySelectorAll('.service-panel')];
  const links = [...document.querySelectorAll('.category-link')];
  const nav=document.querySelector('.category-nav'), header=document.querySelector('.site-header');
  let current='', frame=0;
  function updateCurrent() {
    frame=0;
    const top=Math.max(0,header?.getBoundingClientRect().bottom||0,nav?.getBoundingClientRect().bottom||0);
    const bottom=innerHeight;
    // Ignore category nav while it is located below the visible viewport.
    const upper=Math.min(top,bottom);
    const target=upper+(bottom-upper)*.43;
    let winner=null,best=Infinity;
    for(const panel of panels){
      const r=panel.getBoundingClientRect(),visible=Math.min(bottom,r.bottom)-Math.max(upper,r.top);
      if(visible<Math.min(56,r.height*.22)||upper>=bottom)continue;
      const dist=target<r.top?r.top-target:target>r.bottom?target-r.bottom:0;
      if(dist<best){best=dist;winner=panel;}
    }
    const id=winner?.id||'';
    if(current===id)return;
    current=id;
    panels.forEach(p=>p.classList.toggle('is-current',p.id===id));
    links.forEach(a=>{const active=a.hash==='#'+id&&!!id;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(updateCurrent)}
  if(panels.length){addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});addEventListener('pageshow',schedule);schedule()}

  const $=id=>document.getElementById(id);
  const dialog=$('nt-game-dialog'),board=$('nt-game-board'),moveEl=$('nt-game-moves'),
    status=$('nt-game-feedback'),bestEl=$('nt-game-best'),launch=$('nt-game-launch'),
    hero=$('nt-game-hero-launch'),shuffle=$('nt-game-shuffle'),close=$('nt-game-close'),
    leave=$('nt-game-return');
  if(!dialog||!board||!launch||!hero||typeof dialog.showModal!=='function'){
    if(launch)launch.disabled=true;if(hero)hero.hidden=true;return;
  }
  const sizes=[...dialog.querySelectorAll('[data-size]')];
  const tr=(en,es)=>document.documentElement.lang==='es'?es:en;
  const key='nisha-golden-slide-best-v1';
  let size=3,tiles=[],moves=0,won=false,opener=null,notice='ready',history={};
  const rewardStarts=[[1,2,5,3,0,7,4,8,6],[4,3,0,6,2,1,7,8,5],[4,2,5,1,0,7,3,8,6],[0,3,4,6,1,8,7,5,2],[6,0,2,1,5,7,4,8,3],[0,1,2,8,7,6,4,3,5],[1,2,5,3,0,8,6,7,4],[0,7,1,3,2,8,6,5,4],[3,7,0,8,1,2,6,5,4],[3,0,2,8,5,7,1,6,4],[0,2,5,8,6,7,1,3,4],[3,0,1,8,7,2,4,6,5],[3,0,1,7,2,8,4,6,5],[4,8,0,3,1,2,6,7,5],[4,3,0,8,7,1,6,5,2],[3,8,2,1,4,5,0,6,7],[0,8,1,3,6,2,4,5,7],[3,0,2,8,7,1,6,4,5],[3,8,1,6,0,5,7,2,4],[3,7,0,4,1,8,6,5,2],[3,0,2,8,4,5,1,6,7],[4,0,2,6,3,5,1,8,7],[6,0,1,3,7,2,4,8,5],[4,0,2,1,6,8,3,7,5]];
  function proofStep(i){const step={i,blank:tiles.indexOf(8)};tiles.forEach((v,k)=>step['p'+k]=v);return step;}
  let records={};
  try{const v=JSON.parse(localStorage.getItem(key)||'{}');if(v&&typeof v==='object')for(const n of [3,4])if(Number.isInteger(v[n])&&v[n]>0)records[n]=v[n];}catch(e){}
  const solved=()=>tiles.every((v,i)=>v===i);
  function neighbors(pos,n=size){
    const row=Math.floor(pos/n),col=pos%n,adj=[];
    if(row>0)adj.push(pos-n);if(row<n-1)adj.push(pos+n);if(col>0)adj.push(pos-1);if(col<n-1)adj.push(pos+1);
    return adj;
  }
  function swap(a,b){[tiles[a],tiles[b]]=[tiles[b],tiles[a]]}
  function newGame(n=size){
    size=n;const count=n*n;
    // Scramble with only valid moves from the solved state, avoiding immediate reversals.
    // This makes even the 4x4 puzzles reachable, unlike arbitrary tile shuffles.
    if(n===3){
      tiles=rewardStarts[Math.floor(Math.random()*rewardStarts.length)].slice();
      history={s0:proofStep(0)};
    }else{
      history={};tiles=Array.from({length:count},(_,i)=>i);
      let blank=count-1,previous=-1;
      for(let i=0;i<31;i++){
        const opts=neighbors(blank,n).filter(p=>p!==previous);
        const next=opts[Math.floor(Math.random()*opts.length)];swap(blank,next);previous=blank;blank=next;
      }
      if(solved())swap(blank,neighbors(blank)[0]);
    }
    moves=0;won=false;notice='ready';render();
  }
  function message(){
    if(won)return tr('Beautiful! You completed the logo in '+moves+' moves.'+(size===3&&moves>100?' Try again in 100 or fewer for the coupon.':''),'¡Hermoso! Completaste el logotipo en '+moves+' movimientos.'+(size===3&&moves>100?' Inténtalo de nuevo en 100 o menos para ganar el cupón.':''));
    if(notice==='invalid')return tr('Choose a tile next to the empty square.','Elige una pieza junto al espacio vacío.');
    if(notice==='moved')return tr('Keep going — rebuild the monogram.','Sigue adelante para reconstruir el monograma.');
    return tr('Start with any highlighted tile next to the empty square.','Comienza con una pieza resaltada junto al espacio vacío.');
  }
  function render(focusTile,fromPos,toPos){
    if(!tiles.length)return;
    const count=size*size,empty=count-1,blank=tiles.indexOf(empty);
    const adjacent=neighbors(blank);
    board.style.setProperty('--n',String(size));board.classList.toggle('is-solved',won);
    board.setAttribute('aria-label',tr('Sliding '+size+' by '+size+' logo puzzle','Rompecabezas de '+size+' por '+size+' piezas'));
    sizes.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.size)===size)));
    board.replaceChildren();
    for(let pos=0;pos<count;pos++){
      const tile=tiles[pos];
      if(tile===empty&&!won){
        const gap=document.createElement('div');gap.className='nt-game-blank';
        gap.setAttribute('role','img');gap.setAttribute('aria-label',tr('Empty square','Espacio vacío'));
        const mark=document.createElement('span');mark.setAttribute('aria-hidden','true');mark.textContent='✦';gap.append(mark);board.append(gap);continue;
      }
      const b=document.createElement(won?'div':'button'),movable=!won&&adjacent.includes(pos);
      if(!won){b.type='button';b.dataset.tile=tile;b.dataset.pos=pos;b.setAttribute('aria-disabled',String(!movable));
        b.setAttribute('aria-label',tr('Tile '+(tile+1)+', row '+(Math.floor(pos/size)+1)+', column '+(pos%size+1)+(movable?', can slide':''),
          'Pieza '+(tile+1)+', fila '+(Math.floor(pos/size)+1)+', columna '+(pos%size+1)+(movable?', se puede mover':'')));
        b.addEventListener('click',()=>move(pos,tile));
      }else{b.setAttribute('aria-hidden','true')}
      b.className='nt-game-tile'+(movable?' is-movable':'');
      b.style.backgroundSize=(size*100)+'% '+(size*100)+'%';
      b.style.backgroundPosition=(tile%size/(size-1)*100)+'% '+(Math.floor(tile/size)/(size-1)*100)+'%';
      if(!won&&tile===focusTile&&Number.isInteger(fromPos)&&Number.isInteger(toPos)){
        b.classList.add('is-sliding');
        b.style.setProperty('--slide-x',((fromPos%size-toPos%size)*100)+'%');
        b.style.setProperty('--slide-y',((Math.floor(fromPos/size)-Math.floor(toPos/size))*100)+'%');
      }
      if(!won){const num=document.createElement('span');num.className='nt-game-number';num.setAttribute('aria-hidden','true');num.textContent=String(tile+1);b.append(num)}
      board.append(b);
    }
    moveEl.textContent=String(moves);status.textContent=message();
    status.classList.toggle('is-win',won);bestEl.textContent=records[size]?tr('Your best on this device: '+records[size]+' moves.','Tu récord en este dispositivo: '+records[size]+' movimientos.'):tr('No sign-up needed. Your best stays on this device.','No necesitas registrarte. Tu récord se guarda en este dispositivo.');
    close.setAttribute('aria-label',tr('Close game','Cerrar juego'));
    if(focusTile!==undefined&&!won)board.querySelector('[data-tile="'+focusTile+'"]')?.focus({preventScroll:true});
    if(won&&focusTile!==undefined)shuffle.focus({preventScroll:true});
  }
  function move(pos,tile){
    if(won||!tiles.length)return;
    const blank=tiles.indexOf(size*size-1);
    if(!neighbors(blank).includes(pos)){notice='invalid';status.textContent=message();return}
    swap(blank,pos);moves++;notice='moved';won=solved();
    if(size===3&&moves<=100)history['s'+moves]=proofStep(moves);
    if(won&&(!records[size]||moves<records[size])){records[size]=moves;try{localStorage.setItem(key,JSON.stringify(records))}catch(e){}}
    render(tile,pos,blank);
    if(won&&size===3&&moves>=1&&moves<=100)window.dispatchEvent(new CustomEvent('nisha:coupon-win',{detail:{score:moves,steps:history}}));
  }
  board.addEventListener('keydown',ev=>{
    if(won||!tiles.length)return;
    const directions={ArrowLeft:-1,ArrowRight:1,ArrowUp:-size,ArrowDown:size};
    if(!(ev.key in directions))return;
    const blank=tiles.indexOf(size*size-1),next=blank+directions[ev.key];
    ev.preventDefault();if(neighbors(blank).includes(next))move(next,tiles[next]);
  });
  function open(e){
    if(dialog.open)return;opener=e.currentTarget;
    if(!tiles.length)newGame();
    dialog.showModal();document.body.classList.add('nt-game-open');dialog.scrollTop=0;
    close.focus({preventScroll:true});
  }
  function dismiss(){if(dialog.open)dialog.close()}
  [launch,hero].forEach(b=>b.addEventListener('click',open));
  [close,leave].forEach(b=>b.addEventListener('click',dismiss));
  shuffle.addEventListener('click',()=>newGame());
  sizes.forEach(b=>b.addEventListener('click',()=>{const n=Number(b.dataset.size);if(n!==size)newGame(n)}));
  dialog.addEventListener('close',()=>{document.body.classList.remove('nt-game-open');if(opener?.isConnected)opener.focus({preventScroll:true})});
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()});
  new MutationObserver(()=>{if(tiles.length)render()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
