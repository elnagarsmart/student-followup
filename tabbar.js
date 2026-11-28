/* Phone tab bar: a glass lens that sits ABOVE the icons and glides on a spring.
   UI only: no data, no app logic. Desktop (min-width 761px) is untouched.

   The lens lives in its own clipped track laid over the bar, outside the
   scrolling <nav>. That keeps it a single, isolated layer: the scroller can
   never leave a stale copy of it behind, and the icons stay crisp under a
   light glass veil because the lens is translucent and pointer-events:none. */
(function(){
 var nav=document.getElementById('nav');
 if(!nav||!window.MutationObserver||!window.requestAnimationFrame)return;
 var host=nav.parentNode;
 var mq=window.matchMedia('(max-width:760px)');
 var reduce=window.matchMedia('(prefers-reduced-motion: reduce)');

 /* One consistent icon set for the phone bar (24px grid, 1.75 stroke). */
 var SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
 var ICONS={
  overview:'<rect x="3.7" y="3.7" width="6.6" height="6.6" rx="2.1"/><rect x="13.7" y="3.7" width="6.6" height="6.6" rx="2.1"/><rect x="3.7" y="13.7" width="6.6" height="6.6" rx="2.1"/><rect x="13.7" y="13.7" width="6.6" height="6.6" rx="2.1"/>',
  students:'<circle cx="9.3" cy="8.3" r="3.2"/><path d="M3.7 19.7c0-3.1 2.6-5.3 5.6-5.3s5.6 2.2 5.6 5.3"/><path d="M16.5 6.5a3.2 3.2 0 0 1 0 6"/><path d="M17.5 15c1.9.6 3 2.3 3 4.7"/>',
  groups:'<path d="M12 3.7 3.9 7.9 12 12.1l8.1-4.2L12 3.7Z"/><path d="m4.7 12.3 7.3 3.8 7.3-3.8"/><path d="m4.7 16.5 7.3 3.8 7.3-3.8"/>',
  attendance:'<circle cx="12" cy="12" r="8.3"/><path d="m8.3 12.2 2.6 2.6 5-5.2"/>',
  payments:'<rect x="2.7" y="6.5" width="18.6" height="11" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M6.3 12h.01M17.7 12h.01"/>',
  portals:'<path d="M9.7 14.3 14.3 9.7"/><path d="M11.3 7.7 12.6 6.4a3.9 3.9 0 0 1 5.5 5.5l-1.3 1.3"/><path d="M12.7 16.3l-1.3 1.3a3.9 3.9 0 0 1-5.5-5.5l1.3-1.3"/>',
  supervisors:'<path d="M12 3.7 5.3 6.4v5c0 4.3 2.8 7.6 6.7 9 3.9-1.4 6.7-4.7 6.7-9v-5L12 3.7Z"/><path d="m9.3 11.9 1.9 1.9 3.7-3.8"/>',
  messages:'<path d="M19.9 11.6a7.3 7.3 0 0 1-7.3 7.3H6.5l-3.1 2.1v-5.2a7.3 7.3 0 1 1 16.5-4.2Z"/><path d="M8.5 11.6h.01M12 11.6h.01M15.5 11.6h.01"/>',
  alerts:'<path d="M18 9.5a6 6 0 0 0-12 0c0 6.5-2.6 6.5-2.6 8.3h17.2c0-1.8-2.6-1.8-2.6-8.3Z"/><path d="M10 20.9h4"/>',
  'ai-import':'<path d="M12 3.9 13.6 8.9 18.6 10.5 13.6 12.1 12 17.1 10.4 12.1 5.4 10.5 10.4 8.9 12 3.9Z"/><path d="M18.4 16.2l.55 1.55 1.55.55-1.55.55-.55 1.55-.55-1.55-1.55-.55 1.55-.55.55-1.55Z"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2.7v2.1M12 19.2v2.1M4.5 12H2.4M21.6 12h-2.1M6.7 6.7 5.2 5.2M18.8 18.8l-1.5-1.5M17.3 6.7l1.5-1.5M5.2 18.8l1.5-1.5"/>',
  appearance:'<path d="M12 3.7a8.3 8.3 0 1 0 0 16.6c1.2 0 1.9-.9 1.9-1.9 0-1.5 1.1-2.3 2.5-2.3h1.3a3.7 3.7 0 0 0 3.7-3.7A8.3 8.3 0 0 0 12 3.7Z"/><circle cx="8.4" cy="10.4" r="1.05" fill="currentColor" stroke="none"/><circle cx="12" cy="7.9" r="1.05" fill="currentColor" stroke="none"/><circle cx="15.6" cy="10.4" r="1.05" fill="currentColor" stroke="none"/>',
  'mobile-more':'<circle cx="6.3" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="17.7" cy="12" r="1.5" fill="currentColor" stroke="none"/>'
 };

 var track=document.createElement('i');
 track.className='tab-lens-track';
 track.setAttribute('aria-hidden','true');
 var pill=document.createElement('i');
 pill.className='tab-lens';
 track.appendChild(pill);

 var sx=null,sw=0,vx=0,vw=0,raf=0,lastT=0,busy=false;
 var drag=null,hovered=null,lastDragEnd=0;

 var KX=520,CX=33,KW=700,CW=48; /* light overshoot, no wobble */

 function items(){return [].slice.call(nav.querySelectorAll('.nav-item'))}
 function current(){return nav.querySelector('.nav-item.active')}
 function boxOf(el){
  var n=nav.getBoundingClientRect(),r=el.getBoundingClientRect();
  return {x:r.left-n.left+2,w:el.offsetWidth-4};
 }
 function targetBox(){var b=current();return b?boxOf(b):null}
 function paint(){
  pill.style.left=sx+'px';
  pill.style.width=sw+'px';
 }
 function schedule(){
  if(raf)return;
  lastT=0;
  raf=requestAnimationFrame(frame);
 }

 function frame(t){
  raf=0;
  var dt=lastT?Math.min(0.04,(t-lastT)/1000):1/60;
  lastT=t;
  if(drag){
   if(drag.moved){edgeScroll();follow();schedule();}
   return;
  }
  var box=targetBox();
  if(!box){busy=false;return}
  var tx=box.x,tw=box.w;
  if(reduce.matches){sx=tx;sw=tw;vx=vw=0;paint();busy=false;return}
  busy=false;
  vx+=(KX*(tx-sx)-CX*vx)*dt;sx+=vx*dt;
  if(Math.abs(tx-sx)>0.06||Math.abs(vx)>0.6)busy=true;else{sx=tx;vx=0}
  vw+=(KW*(tw-sw)-CW*vw)*dt;sw+=vw*dt;
  if(Math.abs(tw-sw)>0.12||Math.abs(vw)>0.8)busy=true;else{sw=tw;vw=0}
  paint();
  if(busy)schedule();
 }

 /* Drag: the lens sits under the finger and stretches with speed. */
 function follow(){
  var its=items();
  if(!its.length)return;
  var n=nav.getBoundingClientRect();
  var p=drag.px,x=0,w=56,i,best=null,bd=1e9;
  for(i=0;i<its.length;i++){
   var r=its[i].getBoundingClientRect();
   var d=Math.abs(r.left+r.width/2-p);
   if(d<bd){bd=d;best=its[i];w=its[i].offsetWidth-4}
  }
  var stretch=1+Math.min(0.16,Math.abs(drag.v)*0.55);
  sw=w*stretch;
  x=p-n.left-sw/2;
  var max=n.width-sw-2;
  if(x<2)x=2;else if(x>max)x=max;
  sx=x;
  paint();
  if(best!==hovered){
   if(hovered)hovered.classList.remove('tab-hover');
   hovered=best;
   if(hovered)hovered.classList.add('tab-hover');
  }
 }

 function nearest(clientX){
  var its=items(),best=null,bd=1e9;
  for(var i=0;i<its.length;i++){
   var r=its[i].getBoundingClientRect(),d=Math.abs(r.left+r.width/2-clientX);
   if(d<bd){bd=d;best=its[i]}
  }
  return best;
 }

 /* Keep the bar scrolling while the finger sits near either edge. */
 function edgeScroll(){
  var r=nav.getBoundingClientRect(),m=54,d=0;
  if(drag.px>r.right-m)d=Math.min(1,(drag.px-(r.right-m))/m);
  else if(drag.px<r.left+m)d=-Math.min(1,((r.left+m)-drag.px)/m);
  if(!d)return;
  var step=Math.max(1.2,9*Math.abs(d))*(d>0?1:-1);
  var before=nav.scrollLeft;
  nav.scrollLeft=before+step;
  if(nav.scrollLeft!==before)drag.moved=true;
 }

 /* Lay the lens track exactly over the bar's visible area. */
 function layout(){
  if(!host)return;
  var hr=host.getBoundingClientRect(),nr=nav.getBoundingClientRect();
  var cs=window.getComputedStyle(host);
  var bl=parseFloat(cs.borderLeftWidth)||0,bt=parseFloat(cs.borderTopWidth)||0;
  track.style.left=(nr.left-hr.left-bl)+'px';
  track.style.top=(nr.top-hr.top-bt)+'px';
  track.style.width=nr.width+'px';
  track.style.height=nr.height+'px';
 }

 function sync(){
  if(track.parentNode!==host)host.appendChild(track);
  icons();
  if(!mq.matches){pill.style.opacity='0';return}
  layout();
  pill.style.opacity='1';
  var box=targetBox();
  if(!box){pill.style.opacity='0';return}
  var b=current();
  if(b)reveal(b);
  box=targetBox();
  if(!box){pill.style.opacity='0';return}
  if(sx===null){sx=box.x;sw=box.w}
  paint();
  if(!drag)schedule();
 }

 /* Bring the active tab into view if the bar is scrolled away from it. */
 function reveal(b){
  var nr=nav.getBoundingClientRect(),br=b.getBoundingClientRect();
  if(br.left<nr.left+8)nav.scrollLeft-=(nr.left+8-br.left);
  else if(br.right>nr.right-8)nav.scrollLeft+=(br.right-(nr.right-8));
 }

 function icons(){
  var phone=mq.matches,its=items();
  for(var i=0;i<its.length;i++){
   var b=its[i],id=b.dataset.tab,sp=b.firstElementChild;
   if(!sp||sp.tagName!=='SPAN')continue;
   if(!phone){
    if(sp.getAttribute('data-icon')){
     sp.textContent=sp.getAttribute('data-glyph')||'';
     sp.removeAttribute('data-icon');
     sp.removeAttribute('data-glyph');
    }
    continue;
   }
   if(!id||!ICONS[id]||sp.getAttribute('data-icon')===id)continue;
   if(!sp.getAttribute('data-glyph'))sp.setAttribute('data-glyph',sp.textContent);
   sp.innerHTML=SVG+ICONS[id]+'</svg>';
   sp.setAttribute('data-icon',id);
  }
 }

 new MutationObserver(function(m){
  for(var i=0;i<m.length;i++){
   var n=m[i];
   if(n.target===nav){
    if(!(n.addedNodes.length===1&&n.addedNodes[0]===track&&!n.removedNodes.length)){sync();return}
   }else if(nav.contains(n.target)&&!drag){schedule();return}
  }
 }).observe(nav,{childList:true,subtree:true});

 /* Scrolling the bar moves the tabs, so keep the lens glued to them. */
 nav.addEventListener('scroll',function(){
  if(drag)return;
  var box=targetBox();
  if(!box)return;
  if(!busy){sx=box.x;sw=box.w;paint()}
  else schedule();
 },{passive:true});

 nav.addEventListener('click',function(){schedule()},true);
 nav.addEventListener('click',function(e){
  if(performance.now()-lastDragEnd<350){e.stopPropagation();e.preventDefault()}
 },true);
 window.addEventListener('resize',function(){sx=null;sync()});
 if(mq.addEventListener)mq.addEventListener('change',function(){sx=null;sync()});

 nav.addEventListener('pointerdown',function(e){
  if(!mq.matches||e.button>0)return;
  var b=e.target.closest&&e.target.closest('.nav-item');
  if(!b||!b.classList.contains('active')||b.dataset.tab==='mobile-more')return;
  drag={id:e.pointerId,px:e.clientX,startX:e.clientX,startY:e.clientY,v:0,lastX:e.clientX,lastT:performance.now(),moved:false};
 });

 nav.addEventListener('pointermove',function(e){
  if(!drag||e.pointerId!==drag.id)return;
  drag.px=e.clientX;
  var now=performance.now(),dt=Math.max(8,now-drag.lastT);
  drag.v=drag.v*0.6+Math.abs(e.clientX-drag.lastX)/dt*0.4;
  drag.lastX=e.clientX;drag.lastT=now;
  if(!drag.moved){
   var dx=Math.abs(e.clientX-drag.startX),dy=Math.abs(e.clientY-drag.startY);
   if(dy>dx&&dy>10){drag=null;return}
   if(dx<4)return;
   drag.moved=true;
   try{nav.setPointerCapture(e.pointerId)}catch(_){}
   nav.classList.add('tab-dragging');
  }
  schedule();
  if(e.cancelable)e.preventDefault();
 },{passive:false});

 function end(e){
  if(!drag||e.pointerId!==drag.id)return;
  var d=drag;
  drag=null;
  nav.classList.remove('tab-dragging');
  if(hovered){hovered.classList.remove('tab-hover');hovered=null}
  try{nav.releasePointerCapture(e.pointerId)}catch(_){}
  if(!d.moved)return;
  var t=(e.type==='pointercancel'?null:nearest(e.clientX));
  var target=t&&t.dataset.tab!=='mobile-more'?t:current();
  if(!target){schedule();return}
  reveal(target);
  if(target!==current()){
   target.click();
  }
  lastDragEnd=performance.now();
  vx=vw=0;
  schedule();
 }
 nav.addEventListener('pointerup',end);
 nav.addEventListener('pointercancel',end);

 sync();
})();
