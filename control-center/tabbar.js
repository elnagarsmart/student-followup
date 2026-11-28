/* Phone bottom tab bar for the control center: one glass lens ABOVE the icons.
   UI only. Desktop (min-width 621px) keeps the top nav untouched.
   The lens is a clipped layer inside the fixed bar, translucent and
   pointer-events:none, so the icons stay crisp and taps reach the tabs. */
(function(){
 var nav=document.querySelector('.main-nav');
 if(!nav||!window.requestAnimationFrame)return;
 var mq=window.matchMedia('(max-width:620px)');
 var reduce=window.matchMedia('(prefers-reduced-motion: reduce)');

 var track=document.createElement('i');
 track.className='tab-lens-track';
 track.setAttribute('aria-hidden','true');
 var lens=document.createElement('i');
 lens.className='tab-lens';
 track.appendChild(lens);

 var sx=null,sw=0,vx=0,vw=0,raf=0,lastT=0,busy=false,drag=null,hovered=null,lastDragEnd=0;
 var KX=520,CX=33,KW=700,CW=48;

 function items(){return [].slice.call(nav.querySelectorAll('button'))}
 function current(){return nav.querySelector('button.active')}
 function boxOf(el){
  var n=nav.getBoundingClientRect(),r=el.getBoundingClientRect();
  var cs=window.getComputedStyle(nav);
  var pl=parseFloat(cs.paddingLeft)||0,pt=parseFloat(cs.paddingTop)||0;
  return {x:r.left-n.left-pl+2,w:el.offsetWidth-4};
 }
 function targetBox(){var b=current();return b&&b.offsetWidth?boxOf(b):null}
 function paint(){lens.style.left=sx+'px';lens.style.width=sw+'px'}
 function schedule(){if(raf)return;lastT=0;raf=requestAnimationFrame(frame)}

 function frame(t){
  raf=0;
  var dt=lastT?Math.min(0.04,(t-lastT)/1000):1/60;
  lastT=t;
  if(drag){if(drag.moved){follow();schedule()}return}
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

 function nearest(clientX){
  var its=items(),best=null,bd=1e9;
  for(var i=0;i<its.length;i++){
   var r=its[i].getBoundingClientRect(),d=Math.abs(r.left+r.width/2-clientX);
   if(d<bd){bd=d;best=its[i]}
  }
  return best;
 }

 function follow(){
  var its=items();
  if(!its.length)return;
  var n=nav.getBoundingClientRect(),cs=window.getComputedStyle(nav);
  var pl=parseFloat(cs.paddingLeft)||0;
  var p=drag.px,w=56,i,best=null,bd=1e9;
  for(i=0;i<its.length;i++){
   var r=its[i].getBoundingClientRect(),d=Math.abs(r.left+r.width/2-p);
   if(d<bd){bd=d;best=its[i];w=its[i].offsetWidth-4}
  }
  sw=w*(1+Math.min(0.16,Math.abs(drag.v)*0.55));
  var x=p-n.left-pl-sw/2,max=n.width-sw-2-pl;
  if(x<2)x=2;else if(x>max)x=max;
  sx=x;
  paint();
  if(best!==hovered){
   if(hovered)hovered.classList.remove('tab-hover');
   hovered=best;
   if(hovered)hovered.classList.add('tab-hover');
  }
 }

 function sync(){
  if(track.parentNode!==nav)nav.insertBefore(track,nav.firstChild);
  if(!mq.matches){lens.style.opacity='0';return}
  var box=targetBox();
  if(!box){lens.style.opacity='0';return}
  lens.style.opacity='1';
  if(sx===null){sx=box.x;sw=box.w}
  paint();
  if(!drag)schedule();
 }

 new MutationObserver(function(){sync()}).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']});
 window.addEventListener('resize',function(){sx=null;sync()});
 if(mq.addEventListener)mq.addEventListener('change',function(){sx=null;sync()});

 nav.addEventListener('pointerdown',function(e){
  if(!mq.matches||e.button>0)return;
  var b=e.target.closest&&e.target.closest('button');
  if(!b||!b.classList.contains('active'))return;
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
  }
  schedule();
  if(e.cancelable)e.preventDefault();
 },{passive:false});
 function end(e){
  if(!drag||e.pointerId!==drag.id)return;
  var d=drag;drag=null;
  if(hovered){hovered.classList.remove('tab-hover');hovered=null}
  try{nav.releasePointerCapture(e.pointerId)}catch(_){}
  if(!d.moved)return;
  var t=e.type==='pointercancel'?null:nearest(e.clientX);
  if(t&&t!==current())t.click();
  lastDragEnd=performance.now();
  vx=vw=0;schedule();
 }
 nav.addEventListener('pointerup',end);
 nav.addEventListener('pointercancel',end);
 nav.addEventListener('click',function(e){
  if(performance.now()-lastDragEnd<350){e.stopPropagation();e.preventDefault()}
  setTimeout(sync,0);
 },true);

 sync();
 setTimeout(sync,300);
})();
