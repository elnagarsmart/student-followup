/* In-app dialogs that replace the browser's confirm/prompt/alert. UI only: same return values
   (true/false, string/null), so the calling code keeps its logic. Follows the chosen theme. */
(function(){
  var SURF={ocean:['#f4f9ff','#14233f'],aurora:['#f1fbf6','#12332c'],sunset:['#fff7ef','#3a2316'],rose:['#fff4f7','#3b1b25'],
    sand:['#fbf7ec','#352c1c'],midnight:['#18213a','#eef2fb'],graphite:['#1d1f24','#f3f1ec'],forest:['#13251f','#e9f6ef']};
  var css=document.createElement('style');
  css.textContent='.ud-ov{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(8,14,28,.55);direction:rtl;font-family:inherit}'
  +'.ud-box{width:min(420px,100%);border-radius:22px;padding:20px 18px 16px;box-shadow:0 24px 70px rgba(0,0,0,.35);border:1px solid rgba(128,140,170,.28);animation:ud-in .16s ease-out}'
  +'@keyframes ud-in{from{transform:translateY(10px) scale(.97);opacity:0}to{transform:none;opacity:1}}'
  +'.ud-title{margin:0 0 6px;font-size:17px;font-weight:800}.ud-msg{margin:0 0 14px;font-size:14px;line-height:1.7;white-space:pre-line;opacity:.88}'
  +'.ud-in{width:100%;box-sizing:border-box;margin:0 0 14px;padding:12px 14px;border-radius:14px;font:inherit;font-size:15px;border:1px solid rgba(128,140,170,.4);background:rgba(128,140,170,.12);color:inherit;outline:none}'
  +'.ud-in:focus{border-color:#2f9bff;box-shadow:0 0 0 3px rgba(47,155,255,.25)}'
  +'.ud-row{display:flex;gap:10px;justify-content:flex-start}.ud-row button{flex:1;padding:12px;border-radius:14px;border:0;font:inherit;font-weight:700;font-size:15px;cursor:pointer}'
  +'.ud-ok{background:linear-gradient(135deg,#27a7ff,#00c2d6);color:#fff}.ud-ok.ud-danger{background:linear-gradient(135deg,#ef4b5f,#d6336c)}'
  +'.ud-no{background:rgba(128,140,170,.2);color:inherit}';
  (document.head||document.documentElement).appendChild(css);
  function colors(){var t=document.documentElement.getAttribute('data-ufoq-theme')||'midnight';return SURF[t]||SURF.midnight;}
  function open(o){
    return new Promise(function(res){
      var c=colors(),ov=document.createElement('div');ov.className='ud-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
      var box=document.createElement('div');box.className='ud-box';box.style.background=c[0];box.style.color=c[1];
      if(o.title){var h=document.createElement('h3');h.className='ud-title';h.textContent=o.title;box.appendChild(h);}
      if(o.message){var p=document.createElement('p');p.className='ud-msg';p.textContent=o.message;box.appendChild(p);}
      var inp=null;
      if(o.input){inp=document.createElement('input');inp.className='ud-in';inp.type='text';inp.value=o.value==null?'':String(o.value);inp.autocomplete='off';box.appendChild(inp);}
      var row=document.createElement('div');row.className='ud-row';
      var ok=document.createElement('button');ok.type='button';ok.className='ud-ok'+(o.danger?' ud-danger':'');ok.textContent=o.okText||'تأكيد';
      row.appendChild(ok);
      var no=null;
      if(o.cancel!==false){no=document.createElement('button');no.type='button';no.className='ud-no';no.textContent='إلغاء';row.appendChild(no);}
      box.appendChild(row);ov.appendChild(box);document.body.appendChild(ov);
      var prev=document.activeElement;
      function done(v){document.removeEventListener('keydown',key,true);ov.remove();try{prev&&prev.focus&&prev.focus()}catch(e){}res(v);}
      function key(e){if(e.key==='Escape'){e.preventDefault();done(o.input?null:false);}else if(e.key==='Enter'&&(inp||e.target===ok)){e.preventDefault();done(o.input?inp.value:true);}}
      document.addEventListener('keydown',key,true);
      ok.onclick=function(){done(o.input?inp.value:true)};
      if(no)no.onclick=function(){done(o.input?null:false)};
      ov.addEventListener('mousedown',function(e){if(e.target===ov&&no)done(o.input?null:false)});
      setTimeout(function(){(inp||ok).focus();if(inp)inp.select();},30);
    });
  }
  var DANGER=/حذف|إزالة|نهائي/;
  window.uiConfirm=function(msg){return open({title:'تأكيد',message:String(msg),danger:DANGER.test(msg),okText:DANGER.test(msg)?'نعم، متأكد':'تأكيد'});};
  window.uiPrompt=function(msg,def){return open({title:String(msg),input:true,value:def});};
  window.uiAlert=function(msg){return open({title:'تنبيه',message:String(msg).replace(/\\n/g,'\n'),cancel:false,okText:'حسنًا'});};
})();
