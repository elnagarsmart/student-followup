/* Ufoq theme picker for Academia — UI only, no data or logic changes.
   Applies one of Ufoq's 8 themes and remembers the choice on this device. */
(function(){
  var THEMES=[
    {id:'ocean',   name:'محيط',        sw:['oklch(.75 .16 230)','oklch(.82 .12 190)','oklch(.78 .13 285)']},
    {id:'aurora',  name:'شفق',         sw:['oklch(.82 .14 160)','oklch(.8 .12 200)','oklch(.88 .12 110)']},
    {id:'sunset',  name:'غروب',        sw:['oklch(.8 .15 50)','oklch(.78 .16 20)','oklch(.88 .13 85)']},
    {id:'rose',    name:'وردي',        sw:['oklch(.82 .12 0)','oklch(.85 .1 40)','oklch(.82 .1 330)']},
    {id:'midnight',name:'منتصف الليل', sw:['oklch(.45 .18 260)','oklch(.45 .13 200)','oklch(.4 .16 300)']},
    {id:'sand',    name:'رملي',        sw:['oklch(.86 .07 85)','oklch(.82 .06 50)','oklch(.88 .06 120)']},
    {id:'graphite',name:'جرافيت',      sw:['oklch(.45 .1 70)','oklch(.35 .02 260)','oklch(.42 .12 40)']},
    {id:'forest',  name:'زمردي',       sw:['oklch(.45 .13 160)','oklch(.4 .1 210)','oklch(.45 .12 120)']}
  ];
  var DEFAULT='midnight';

  function userKey(){
    var el=document.querySelector('.profile b');
    var v=el&&el.textContent?el.textContent.trim():'';
    return v?v:'local';
  }
  function storeKey(){return 'academia-ufoq-theme:'+userKey();}
  function read(){
    try{return localStorage.getItem(storeKey())||localStorage.getItem('academia-ufoq-theme')||DEFAULT}catch(e){return DEFAULT}
  }
  var SURF='.settings-card,.panel,.stat-card,.form-grid,.auth-card,.table-wrap,.settings-tabs,.search,.date-chip,.empty-state,.student-mobile-card,.message-thread,.message-compose,.modal,.topbar,.settings-preview,.glass-strength-field,.table-panel,.manage-section,.metric,.welcome,.account-panel,.owner-metric-card,.owner-widget,.owner-quick-widget,.owner-message-inbox,.login-art,.login-form-wrap';
  var SURFACE={
    ocean:'oklch(.985 .012 230/.97)',aurora:'oklch(.985 .014 165/.97)',sunset:'oklch(.985 .014 60/.97)',
    rose:'oklch(.985 .014 10/.97)',sand:'oklch(.975 .014 85/.97)',midnight:'oklch(.245 .035 265/.97)',
    graphite:'oklch(.235 .004 260/.97)',forest:'oklch(.245 .028 165/.97)'
  };
  var INK={ocean:'oklch(.22 .04 255)',aurora:'oklch(.24 .05 180)',sunset:'oklch(.26 .05 35)',rose:'oklch(.25 .05 10)',
    sand:'oklch(.26 .03 70)',midnight:'oklch(.96 .01 250)',graphite:'oklch(.96 .005 80)',forest:'oklch(.96 .01 165)'};
  var moT=0;
  function paint(id){
    id=id||document.documentElement.getAttribute('data-ufoq-theme')||DEFAULT;
    var bg=SURFACE[id]||SURFACE[DEFAULT], ink=INK[id]||INK[DEFAULT];
    document.querySelectorAll(SURF).forEach(function(el){
      if(el.getAttribute('data-ufoq-bg')!==(id+'|'+bg)){el.setAttribute('data-ufoq-bg',id+'|'+bg);
        el.style.setProperty('background',bg,'important');
        el.style.setProperty('background-image','none','important');
        el.style.setProperty('color',ink,'important');
      }
    });
  }
  window.__ufoqPaint=paint;
  if(window.MutationObserver){
    var mo=new MutationObserver(function(){if(moT)return;moT=setTimeout(function(){moT=0;paint();},80)});
    mo.observe(document.documentElement,{childList:true,subtree:true});
  }
  function apply(id){
    document.documentElement.setAttribute('data-ufoq-theme',id);
    syncLegacy(id);
    try{localStorage.setItem(storeKey(),id);localStorage.setItem('academia-ufoq-theme',id)}catch(e){}
    paint(id);
    var grid=document.querySelector('.ufoq-theme-grid');
    if(grid){[].slice.call(grid.children).forEach(function(b){b.classList.toggle('on',b.getAttribute('data-t')===id)})}
  }
  var DARKS={midnight:1,graphite:1,forest:1};
  function syncLegacy(id){
    var want=DARKS[id]?'dark':'light',r=document.documentElement;
    if(r.getAttribute('data-theme')!==want)r.setAttribute('data-theme',want);
    try{localStorage.setItem('academia-theme',want)}catch(e){}
  }
  if(window.MutationObserver){
    new MutationObserver(function(){
      var id=document.documentElement.getAttribute('data-ufoq-theme');if(!id)return;
      var want=DARKS[id]?'dark':'light',got=document.documentElement.getAttribute('data-theme');
      /* the topbar light/dark button flipped data-theme: follow it by switching to a theme of that mode */
      if(got&&got!==want)apply(got==='dark'?'midnight':'ocean');
    }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  window.__ufoqSetTheme=apply;
  window.__ufoqThemes=THEMES;

  function build(){
    paint();
    var host=document.getElementById('settings-appearance');
    if(!host)return;
    var oldGrid=host.querySelector('.theme-preset-grid');
    if(oldGrid){
      var head=oldGrid.previousElementSibling;
      if(head)head.style.setProperty('display','none','important');
      oldGrid.style.setProperty('display','none','important');
    }
    ['theme','accent','skin'].forEach(function(nm){
      var f=host.querySelector('select[name="'+nm+'"]')||host.querySelector('input[name="'+nm+'"]');
      if(f&&f.closest('label')){var L=f.closest('label');L.classList.add('ufoq-hide');L.style.setProperty('display','none','important');}
    });
    if(host.querySelector('.ufoq-theme-grid'))return;

    var wrap=document.createElement('div');
    wrap.className='settings-span-2';
    wrap.innerHTML='<div class="theme-presets-heading ufoq-new"><b>شكل التطبيق</b><small>اختَر شكل أكاديميا — نفس ثيمات أفق، ويتغيّر على كل الشاشات.</small></div><div class="ufoq-theme-grid" role="group" aria-label="اختيار شكل التطبيق"></div>';
    var grid=wrap.querySelector('.ufoq-theme-grid');
    THEMES.forEach(function(t){
      var b=document.createElement('button');
      b.type='button';b.className='ufoq-theme-card';b.setAttribute('data-t',t.id);
      b.style.setProperty('--sw1',t.sw[0]);b.style.setProperty('--sw2',t.sw[1]);b.style.setProperty('--sw3',t.sw[2]);
      b.innerHTML='<span class="sw"><i></i><i></i></span><b>'+t.name+'</b>';
      b.addEventListener('click',function(){apply(t.id)});
      grid.appendChild(b);
    });
    var fields=host.querySelector('.settings-fields');
    if(fields)fields.insertBefore(wrap,fields.firstChild); else host.appendChild(wrap);
    apply(document.documentElement.getAttribute('data-ufoq-theme')||read());
  }

  apply(read());
  document.addEventListener('DOMContentLoaded',build);
  setInterval(build,700);
})();
