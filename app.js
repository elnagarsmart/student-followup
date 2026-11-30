const {createClient} = supabase;
const db = createClient(window.APP_CONFIG.SUPABASE_URL, window.APP_CONFIG.SUPABASE_ANON_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'academia-auth-session',experimental:{passkey:true}}});
let studentListLimit=20,studentQuery='',studentGroupFilter='';
function visibleStudents(){const q=studentQuery.trim().toLowerCase();return students.filter(x=>(!studentGroupFilter||x.group_id===studentGroupFilter)&&(!q||[x.name,x.code,x.student_phone,x.guardian_phone].some(v=>String(v||'').toLowerCase().includes(q))))}
function closeStudentSheet(){document.querySelectorAll('.student-mobile-card.sheet-open').forEach(c=>{c.classList.remove('sheet-open');const ph=c.__ph;if(ph&&ph.parentNode){ph.parentNode.replaceChild(c,ph)}else{c.remove()}c.__ph=null});document.body.classList.remove('student-sheet-lock')}
function openStudentSheet(card){closeStudentSheet();const ph=document.createComment('sheet');card.parentNode.insertBefore(ph,card);card.__ph=ph;document.body.appendChild(card);card.classList.add('sheet-open');document.body.classList.add('student-sheet-lock')}
let session=null, role='unknown', isOwner=false, ownerId=null, supervisor=null, permissions={}, students=[], groups=[], studentSupervisorAssignments=[], attendance=[], studentPhotoUrls={}, attendanceSelectedStudentId='', attendanceMode='camera', payments=[], links=[], supervisors=[], tab='overview', authMode='login', authChannel='email', pendingPhone='', pendingEmail='', otpPurpose='';
const GLOBAL_SUPPORT_WHATSAPP='201011960156'; // Unified support line for every account and academy.
let loadedUserId=null, loadingUserId=null, loadVersion=0, messageTimer=null, authCallbackMessage='', academySettings=null, supportWhatsappPhone=GLOBAL_SUPPORT_WHATSAPP;
let deferredInstallPrompt=null,academyRealtimeChannel=null,academyRealtimeUserId=null,academyRealtimeOwnerId=null,realtimeReloadTimer=null,realtimeReloadRunning=false;
let messageContacts=[], activeMessagePeerId='', messageRefreshTimer=null, messageViewVersion=0, unreadRefreshTimer=null, unreadBySender={}, unreadTotal=0, unreadPlatformNotices=0;
const $=id=>document.getElementById(id), money=n=>new Intl.NumberFormat('ar-EG').format(Number(n||0))+' ج.م', dateText=d=>d?new Date(d+'T00:00:00').toLocaleDateString('ar-EG'):'—';
const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const normalizePhone=raw=>{let p=String(raw||'').trim().replace(/[\s()-]/g,'');if(/^01[0125]\d{8}$/.test(p))p='+20'+p.slice(1);return p};
const msg=t=>{clearTimeout(messageTimer);$('message').textContent=t;$('message').hidden=false;messageTimer=setTimeout(()=>$('message').hidden=true,6000)};
function installStatus(message){if(session)msg(message);else if($('auth-message'))$('auth-message').textContent=message}
function updateInstallButtons(label,hidden=false){['auth-install-app','install-app'].forEach(id=>{const button=$(id);if(button){button.hidden=hidden;if(label)button.textContent=label}})}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstallPrompt=event;updateInstallButtons('＋ تثبيت أكاديميا')});
window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;updateInstallButtons('',true);installStatus('تم تثبيت أكاديميا على هذا الجهاز.')});
async function requestAcademiaInstall(){
 if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone){installStatus('أكاديميا مثبتة بالفعل على هذا الجهاز.');return}
 if(deferredInstallPrompt){
  const prompt=deferredInstallPrompt;deferredInstallPrompt=null;
  try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==='accepted')installStatus('تم قبول تثبيت أكاديميا.');else installStatus('لم يتم التثبيت. يمكنك المحاولة مرة أخرى من زر التثبيت.')}catch{installStatus('تعذر فتح نافذة التثبيت. استخدم قائمة المتصفح ثم اختر تثبيت التطبيق.')}
  return;
 }
 const ua=navigator.userAgent||'';
 if(/iPhone|iPad|iPod/i.test(ua))installStatus('على iPhone أو iPad: افتح الرابط في Safari، اضغط مشاركة، ثم «إضافة إلى الشاشة الرئيسية» وفعّل «فتح كتطبيق».');
 else if(/Android/i.test(ua))installStatus('للتثبيت على Android: افتح الموقع في Chrome، ثم قائمة ⋮ واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');
 else installStatus('للتثبيت على الكمبيوتر: في Chrome أو Edge افتح قائمة المتصفح واختر «تثبيت أكاديميا» أو «Apps → Install this site as an app».');
}
$('auth-install-app')?.addEventListener('click',requestAcademiaInstall);
$('install-app')?.addEventListener('click',requestAcademiaInstall);
async function finishPasswordChange(message){
 try{await db.auth.signOut({scope:'local'})}catch{}
 session=null;authReady=true;renderShell();
 $('auth-message').textContent=message;
}

function normalizeSupportWhatsAppNumber(raw){
 let digits=String(raw||'').replace(/\D/g,'');
 if(digits.startsWith('00'))digits=digits.slice(2);
 if(/^01[0125]\d{8}$/.test(digits))digits='20'+digits.slice(1);
 return digits;
}
function mountWhatsAppSupportWidget(){
 if($('whatsapp-support-widget'))return;
 document.body.insertAdjacentHTML('beforeend',`
  <div id="whatsapp-support-widget" class="whatsapp-support-widget" hidden>
   <section id="whatsapp-support-panel" class="whatsapp-support-panel" role="dialog" aria-label="التواصل مع دعم أكاديميا" hidden>
    <header class="whatsapp-support-header"><div><b>مركز مساعدة أكاديميا</b><small>تواصل مع فريق الدعم عبر واتساب</small></div><button id="whatsapp-support-close" type="button" aria-label="إغلاق">×</button></header>
    <p class="whatsapp-support-intro">اكتب المشكلة التي تواجهك، وسنجهز رسالة تحتوي على بيانات البرنامج وحسابك لتسهيل المساعدة.</p>
    <label for="whatsapp-support-name">اسمك (للحسابات التي لا تسجل الدخول)</label>
    <input id="whatsapp-support-name" type="text" maxlength="80" placeholder="اكتب اسمك" autocomplete="name">
    <label for="whatsapp-support-description">وصف المشكلة</label>
    <textarea id="whatsapp-support-description" rows="4" maxlength="1500" placeholder="اشرح ما الذي حدث، وما الخطوة التي كنت تحاول تنفيذها…"></textarea>
    <small class="whatsapp-support-privacy">لن نطلب منك كلمة المرور أو رمز التحقق. لا تكتب أي بيانات سرية في الرسالة.</small>
    <button id="whatsapp-support-send" type="button" class="whatsapp-support-send">متابعة إلى واتساب <span>↗</span></button>
   </section>
   <button id="whatsapp-support-launcher" class="whatsapp-support-launcher" type="button" aria-expanded="false" aria-controls="whatsapp-support-panel">
    <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3.2A12.7 12.7 0 0 0 5.1 22.4L3.5 28l5.8-1.5A12.8 12.8 0 1 0 16 3.2Zm0 23.1c-2 0-3.9-.5-5.5-1.5l-.4-.2-3.4.9.9-3.3-.3-.5A10.3 10.3 0 1 1 16 26.3Zm5.7-7.7c-.3-.2-1.8-.9-2.1-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.4 8.4 0 0 1-2.5-1.5 9.4 9.4 0 0 1-1.7-2.1c-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.3c-.3-.6-.6-.5-.8-.5h-.6c-.2 0-.6.1-.9.4s-1.2 1.2-1.2 2.9 1.2 3.3 1.4 3.5 2.4 3.7 5.8 5.1c.8.3 1.4.5 1.9.6.8.2 1.5.2 2.1.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.7-.4Z"/></svg>
    <span>تواصل معنا</span>
   </button>
  </div>`);
 const launcher=$('whatsapp-support-launcher'),panel=$('whatsapp-support-panel');
 launcher.onclick=()=>{panel.hidden=!panel.hidden;launcher.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)$('whatsapp-support-description').focus()};
 $('whatsapp-support-close').onclick=()=>{panel.hidden=true;launcher.setAttribute('aria-expanded','false')};
 $('whatsapp-support-send').onclick=()=>{
  const description=$('whatsapp-support-description').value.trim();
  if(!description){msg('اكتب وصف المشكلة أولًا.');$('whatsapp-support-description').focus();return}
  const phone=GLOBAL_SUPPORT_WHATSAPP;
  if(!/^\d{8,15}$/.test(phone)){msg('رقم واتساب الدعم غير مُضاف بعد. اطلب من مسؤول الأكاديمية إضافته من الإعدادات ← عام وهوية.');return}
  const user=session?.user||{},metadata=user.user_metadata||{};
  const linkedNames=(students||[]).map(student=>student.name).filter(Boolean).join('، ');
  const typedName=$('whatsapp-support-name').value.trim();
  const personName=String(metadata.full_name||metadata.name||supervisor?.supervisor_name||academySettings?.profile?.displayName||(role==='student'&&linkedNames?linkedNames:role==='guardian'&&linkedNames?'ولي أمر '+linkedNames:typedName||'غير محدد')).trim();
  const account=String(user.email||user.phone||'زائر غير مسجل');
  const roleNames={owner:'مدير الأكاديمية',supervisor:'مشرف',student:'طالب',guardian:'ولي أمر',visitor:'حساب عام'};
  const currentPage=$('page-title')?.textContent||'المنصة';
  const message=[
   'مرحبًا، أحتاج إلى المساعدة بخصوص برنامج '+(academySettings?.profile?.academyName||'أكاديميا')+' – نظام متابعة الطلاب.',
   'اسم الشخص: '+personName,
   'الحساب: '+account,
   'نوع الحساب: '+(roleNames[role]||'مستخدم'),
   'القسم الحالي: '+currentPage,
   '',
   'وصف المشكلة:',
   description
  ].join('\n');
  const link=document.createElement('a');
  link.href='https://wa.me/'+phone+'?text='+encodeURIComponent(message);
  link.target='_blank';link.rel='noopener noreferrer';
  document.body.appendChild(link);link.click();link.remove();
  panel.hidden=true;launcher.setAttribute('aria-expanded','false');
 };
}
mountWhatsAppSupportWidget();

const run=async q=>{const {data,error}=await q;if(error)throw error;return data};
async function nextStudentCode(prefix,reservedCodes=[]){
 const academyOwner=ownerId||session?.user?.id;
 if(!academyOwner)throw new Error('تعذر تحديد الأكاديمية لإنشاء كود الطالب.');
 const cleanPrefix=String(prefix||'ST-').trim();
 if(!/^[A-Za-z0-9_-]{1,12}$/.test(cleanPrefix))throw new Error('راجع بادئة كود الطالب من الإعدادات.');
 const rows=await run(db.from('students').select('code').eq('owner_id',academyOwner));
 const allCodes=[...rows.map(row=>String(row.code||'')),...reservedCodes.map(code=>String(code||''))];
 const used=new Set(allCodes.map(code=>code.toUpperCase()));
 let highest=0;
 for(const code of allCodes){
  if(code.slice(0,cleanPrefix.length).toUpperCase()!==cleanPrefix.toUpperCase())continue;
  const suffix=code.slice(cleanPrefix.length);
  if(/^\d+$/.test(suffix))highest=Math.max(highest,Number(suffix));
 }
 let next=highest+1;
 let candidate=cleanPrefix+String(next).padStart(8,'0');
 while(used.has(candidate.toUpperCase())){next++;candidate=cleanPrefix+String(next).padStart(8,'0')}
 return candidate;
}
const edgeFunctionErrorText=async error=>{try{const ctx=error?.context;if(ctx&&typeof ctx.clone==='function'){const body=await ctx.clone().json();if(body?.error)return String(body.error)}}catch{}return String(error?.message||'تعذر الاتصال بالخدمة.')};
function lockForm(handler){return async e=>{e.preventDefault();const form=e.currentTarget;if(form.dataset.busy==='true')return;form.dataset.busy='true';const button=form.querySelector('button[type="submit"],button:not([type])');const originalLabel=button?.textContent;if(button){button.disabled=true;button.textContent='جارٍ الحفظ…'}try{await handler(e)}finally{form.dataset.busy='false';if(button?.isConnected){button.disabled=false;button.textContent=originalLabel}}}}
$('today').textContent=new Date().toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'});
const themeToggle=$('theme-toggle');
const authThemeToggle=$('auth-theme-toggle');
const mobileNavToggle=$('mobile-nav-toggle');
const mobileNavBackdrop=$('mobile-nav-backdrop');
const mobileNavClose=$('mobile-nav-close');
function closeMobileNav(){
 $('dashboard')?.classList.remove('mobile-nav-open');
 mobileNavToggle?.setAttribute('aria-expanded','false');
 mobileNavToggle?.setAttribute('aria-label','فتح القائمة');
 if(mobileNavBackdrop)mobileNavBackdrop.hidden=true;
}
function toggleMobileNav(){
 if(!mobileNavToggle)return;
 const opening=!$('dashboard').classList.contains('mobile-nav-open');
 $('dashboard').classList.toggle('mobile-nav-open',opening);
 mobileNavToggle.setAttribute('aria-expanded',String(opening));
 mobileNavToggle.setAttribute('aria-label',opening?'القائمة مفتوحة':'فتح القائمة');
 if(mobileNavBackdrop)mobileNavBackdrop.hidden=!opening;
}
if(mobileNavToggle)mobileNavToggle.onclick=toggleMobileNav;
if(mobileNavClose)mobileNavClose.onclick=closeMobileNav;
if(mobileNavBackdrop)mobileNavBackdrop.onclick=closeMobileNav;
// Capture outside taps before the underlying page action, so the drawer always closes
// even when a browser or installed PWA does not deliver the backdrop click as expected.
document.addEventListener('click',e=>{
 const dashboard=$('dashboard'),sidebar=document.querySelector('.app-shell .sidebar');
 if(!dashboard?.classList.contains('mobile-nav-open'))return;
 if(sidebar?.contains(e.target)||mobileNavToggle?.contains(e.target))return;
 closeMobileNav();
},true);
$('nav')?.addEventListener('click',e=>{if(e.target.closest('button'))closeMobileNav()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMobileNav()});
window.addEventListener('resize',()=>{if(window.innerWidth>760)closeMobileNav()});
const DEFAULT_ACADEMY_SETTINGS={
 profile:{academyName:'أكاديميا',displayName:'',contactPhone:'',whatsappSupportPhone:'+201011960156',address:'',logoUrl:''},
 appearance:{theme:'light',skin:'blue',accent:'blue',fontSize:'normal',density:'comfortable',sidebar:'expanded',glassIntensity:34},
 messages:{signature:'',soundNotifications:false,templates:{
  attendance:'السلام عليكم، نتابع معكم من {{academy}} بخصوص الطالب {{student}}. تم تسجيل حالة {{status}} بتاريخ {{date}}. شكرًا لكم.',
  absence:'السلام عليكم، نود إبلاغكم بغياب الطالب {{student}} عن جلسة {{session}} بتاريخ {{date}}. برجاء المتابعة. {{academy}}',
  payment:'السلام عليكم، نذكّركم بمتابعة رسوم الطالب {{student}} بمبلغ {{amount}}. {{academy}}',
  welcome:'أهلًا بكم في {{academy}}. يسعدنا انضمام الطالب {{student}}، ونتمنى له التوفيق.'
 }},
 notifications:{messageBadges:true,browserAlerts:false,vibration:false},
 defaults:{monthlyFee:0,groupId:'',codePrefix:'ST-',autoGenerateCode:true,attendanceSession:'الجلسة الأولى'}
};
function mergeAcademySettings(value){
 const v=value&&typeof value==='object'?value:{};
 return {
  profile:{...DEFAULT_ACADEMY_SETTINGS.profile,...(v.profile||{})},
  appearance:{...DEFAULT_ACADEMY_SETTINGS.appearance,...(v.appearance||{}),glassIntensity:Number.isFinite(Number(v.appearance?.glassIntensity))?Math.max(0,Math.min(100,Number(v.appearance.glassIntensity)===72?34:Number(v.appearance.glassIntensity))):DEFAULT_ACADEMY_SETTINGS.appearance.glassIntensity,skin:v.appearance?.skin||(v.appearance?.theme==='dark'?'midnight':'blue')},
  messages:{...DEFAULT_ACADEMY_SETTINGS.messages,...(v.messages||{}),templates:{...DEFAULT_ACADEMY_SETTINGS.messages.templates,...(v.messages?.templates||{})}},
  notifications:{...DEFAULT_ACADEMY_SETTINGS.notifications,...(v.notifications||{})},
  defaults:{...DEFAULT_ACADEMY_SETTINGS.defaults,...(v.defaults||{})}
 };
}
function applyTheme(theme){
 const mode=theme==='light'?'light':'dark';
 document.documentElement.dataset.theme=mode;
 localStorage.setItem('academia-theme',mode);
 if(themeToggle)themeToggle.textContent=mode==='dark'?'☀️ الوضع الفاتح':'🌙 الوضع الداكن';
 if(authThemeToggle)authThemeToggle.textContent=mode==='dark'?'☀️ الوضع الفاتح':'🌙 الوضع الداكن';
 const themeMeta=document.querySelector('meta[name="theme-color"]');if(themeMeta)themeMeta.setAttribute('content',mode==='dark'?'#0a1221':'#f3f6fc');
}
function applyAcademiaIdentity(){
 const profile=academySettings?.profile||DEFAULT_ACADEMY_SETTINGS.profile;
 const name=String(profile.academyName||'أكاديميا').trim()||'أكاديميا';
 const brand=document.querySelector('.sidebar .brand b');if(brand)brand.textContent=name;
 const brandCaption=document.querySelector('.sidebar .brand small');if(brandCaption)brandCaption.textContent='إدارة ومتابعة الطلاب';
 const logo=String(profile.logoUrl||'').trim();let logoSrc='/icons/icon.svg';
 if(logo){try{const parsed=new URL(logo,window.location.origin);if(parsed.protocol==='https:')logoSrc=parsed.href}catch{}}
 document.querySelectorAll('.brand-mark img').forEach(img=>{img.src=logoSrc;img.alt='شعار '+name;img.loading='lazy';});
 const footer=document.querySelector('.main footer');if(footer){const first=footer.childNodes[0];if(first&&first.nodeType===3)first.textContent=name+' · نظام متابعة الطلاب ';}
 const userLabel=$('user-email');
 if(userLabel&&session?.user){userLabel.textContent=profile.displayName||session.user.email||session.user.phone||'حساب أكاديميا';userLabel.title=session.user.email||'';}
 document.title=name+' | إدارة ومتابعة الطلاب';
 const main=document.querySelector('.main'),topbar=document.querySelector('.topbar');
 let identityStrip=$('academy-identity-strip');
 if(main&&topbar&&!identityStrip){identityStrip=document.createElement('div');identityStrip.id='academy-identity-strip';identityStrip.className='academy-identity-strip';identityStrip.setAttribute('aria-label','بيانات التواصل مع الأكاديمية');topbar.insertAdjacentElement('afterend',identityStrip);}
 if(identityStrip){
  identityStrip.replaceChildren();
  const phone=String(profile.contactPhone||'').trim(),address=String(profile.address||'').trim();
  if(phone){const phoneLink=document.createElement('a');phoneLink.href='tel:'+phone.replace(/[^0-9+]/g,'');phoneLink.textContent='هاتف الأكاديمية: '+phone;phoneLink.dir='auto';identityStrip.append(phoneLink);}
  if(address){const addressText=document.createElement('span');addressText.textContent='العنوان: '+address;identityStrip.append(addressText);}
  identityStrip.hidden=!(phone||address);
 }
}
async function saveAcademyPublicProfile(value,profileOwnerId=session?.user?.id){
 if(!profileOwnerId||!session?.user?.id)throw new Error('تعذر تحديد مالك الأكاديمية لحفظ الهوية.');
 const p=value?.profile||DEFAULT_ACADEMY_SETTINGS.profile;
 const logo=String(p.logoUrl||'').trim();
 if(logo){let parsed;try{parsed=new URL(logo,window.location.origin)}catch{throw new Error('رابط الشعار غير صالح. استخدم رابط HTTPS صحيحًا.')};if(parsed.protocol!=='https:')throw new Error('رابط الشعار يجب أن يبدأ بـ HTTPS.')}
 await run(db.from('academy_public_profiles').upsert({
  owner_id:profileOwnerId,
  academy_name:String(p.academyName||'أكاديميا').trim()||'أكاديميا',
  display_name:String(p.displayName||'').trim(),
  contact_phone:String(p.contactPhone||'').trim(),
  address:String(p.address||'').trim(),
  logo_url:logo,
  updated_at:new Date().toISOString()
 },{onConflict:'owner_id'}));
}
function applyGlassIntensity(raw){
 const strength=Math.max(0,Math.min(100,Number.isFinite(Number(raw))?Number(raw):34));
 const t=strength/100,root=document.documentElement;
 root.style.setProperty('--glass-strength',String(strength));
 root.style.setProperty('--glass-alpha',(0.70-t*0.14).toFixed(3));
 root.style.setProperty('--glass-blur',(18+t*20).toFixed(1)+'px');
 root.style.setProperty('--glass-saturation',(150+t*70).toFixed(0)+'%');
 root.style.setProperty('--glass-sheen',(0.10+t*0.16).toFixed(3));
 root.dataset.glass=strength===0?'off':'on';
}
async function renderMyAcademiaProfilePhoto(){
 const avatar=$('profile-avatar-button');if(!avatar||!session?.user)return;
 const shape=['circle','square','rectangle'].includes(session.user.user_metadata?.academia_photo_shape)?session.user.user_metadata.academia_photo_shape:'circle';
 avatar.dataset.photoShape=shape;
 const path=session.user.user_metadata?.academia_photo_path||'';
 if(!path){avatar.textContent=String(session.user.user_metadata?.full_name||session.user.user_metadata?.name||session.user.email||'أ').trim().charAt(0)||'أ';return}
 try{const {data,error}=await db.storage.from('student-photos').createSignedUrl(path,3600);if(error)throw error;avatar.innerHTML='<img src="'+esc(data.signedUrl)+'" alt="الصورة الشخصية">'}
 catch(error){console.warn('Profile photo unavailable:',error.message);avatar.textContent='أ'}
}
async function saveProfilePhotoShape(shape){
 if(!session?.user?.id||!['circle','square','rectangle'].includes(shape))return;
 const {data,error}=await db.auth.updateUser({data:{academia_photo_shape:shape}});if(error)throw error;
 session={...session,user:data.user};await renderMyAcademiaProfilePhoto();
 const menu=$('profile-photo-shape-menu');if(menu)menu.hidden=true;
 $('profile-photo-shape-toggle')?.setAttribute('aria-expanded','false');msg('تم حفظ شكل الصورة الشخصية.');
}
async function removeMyAcademiaProfilePhoto(){
 if(!session?.user?.id)return;
 const uid=session.user.id,path=session.user.user_metadata?.academia_photo_path||'';
 const {data,error}=await db.auth.updateUser({data:{academia_photo_path:null}});if(error)throw error;
 session={...session,user:data.user};
 try{await run(db.from('account_profile_photos').delete().eq('user_id',uid))}catch(dbError){console.warn('Profile photo index cleanup:',dbError.message)}
 if(path&&path.startsWith(uid+'/profile/')){const {error:removeError}=await db.storage.from('student-photos').remove([path]);if(removeError)console.warn('Profile photo storage cleanup:',removeError.message)}
 await renderMyAcademiaProfilePhoto();
 const menu=$('profile-photo-shape-menu');if(menu)menu.hidden=true;
 $('profile-photo-shape-toggle')?.setAttribute('aria-expanded','false');msg('تمت إزالة الصورة الشخصية.');
}
async function uploadMyAcademiaProfilePhoto(file){
 if(!file||!session?.user?.id)return;
 const allowed={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
 if(!allowed[file.type])throw new Error('اختَر صورة بصيغة JPG أو PNG أو WEBP أو GIF أو AVIF.');
 if(file.size>5*1024*1024)throw new Error('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
 const uid=session.user.id,oldPath=session.user.user_metadata?.academia_photo_path||'';
 const path=uid+'/profile/'+crypto.randomUUID()+'.'+allowed[file.type];
 const {error:uploadError}=await db.storage.from('student-photos').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
 if(uploadError)throw uploadError;
 try{
  const {data,error}=await db.auth.updateUser({data:{academia_photo_path:path}});
  if(error)throw error;
  session={...session,user:data.user};
  await run(db.from('account_profile_photos').upsert({user_id:uid,owner_id:ownerId||links?.[0]?.owner_id||uid,photo_path:path,updated_at:new Date().toISOString()},{onConflict:'user_id'}));
  await renderMyAcademiaProfilePhoto();
  if(oldPath&&oldPath.startsWith(uid+'/profile/')){try{await db.storage.from('student-photos').remove([oldPath])}catch(cleanupError){console.warn('Previous profile photo cleanup:',cleanupError.message)}}
  msg('تم تحديث صورتك الشخصية بنجاح.');
 }catch(error){
  try{await db.storage.from('student-photos').remove([path])}catch{}
  throw error;
 }
}
$('profile-avatar-button')?.addEventListener('click',()=>$('profile-photo-input')?.click());
$('profile-photo-shape-toggle')?.addEventListener('click',()=>{
 const menu=$('profile-photo-shape-menu');if(!menu)return;menu.hidden=!menu.hidden;
 $('profile-photo-shape-toggle').setAttribute('aria-expanded',String(!menu.hidden));
});
$('profile-photo-shape-menu')?.querySelectorAll('[data-profile-photo-shape]').forEach(button=>{
 button.onclick=async()=>{try{await saveProfilePhotoShape(button.dataset.profilePhotoShape)}catch(error){msg('تعذر حفظ شكل الصورة: '+error.message)}};
});
$('profile-photo-remove')?.addEventListener('click',async()=>{
 if(!session?.user?.user_metadata?.academia_photo_path){msg('لا توجد صورة شخصية لإزالتها.');return}
 if(!await uiConfirm('هل تريد إزالة صورتك الشخصية؟'))return;
 try{await removeMyAcademiaProfilePhoto()}catch(error){msg('تعذر إزالة الصورة: '+error.message)}
});
document.addEventListener('click',event=>{
 const menu=$('profile-photo-shape-menu'),toggle=$('profile-photo-shape-toggle'),avatar=$('profile-avatar-button');
 if(menu&&!menu.hidden&&!menu.contains(event.target)&&!toggle?.contains(event.target)&&!avatar?.contains(event.target)){
  menu.hidden=true;toggle?.setAttribute('aria-expanded','false');
 }
});
$('profile-photo-input')?.addEventListener('change',async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file)return;
 const button=$('profile-avatar-button');if(button)button.disabled=true;
 try{await uploadMyAcademiaProfilePhoto(file)}catch(error){msg('تعذر حفظ الصورة: '+(error.message||'حدث خطأ غير متوقع'))}
 finally{if(button)button.disabled=false}
});
function applyAcademyAppearance(){
 const appearance=academySettings?.appearance||DEFAULT_ACADEMY_SETTINGS.appearance;
 applyTheme(appearance.theme);
 document.documentElement.dataset.skin=appearance.skin||'blue';
 document.documentElement.dataset.accent=appearance.accent||'violet';
 document.documentElement.dataset.fontSize=appearance.fontSize||'normal';
 document.documentElement.dataset.density=appearance.density||'comfortable';
 document.documentElement.dataset.sidebar=appearance.sidebar||'expanded';
 applyGlassIntensity(appearance.glassIntensity);
 applyAcademiaIdentity();
}
function applyPortalThemePreference(){
 const skin=localStorage.getItem('academia-portal-skin');
 if(!['blue','green','violet','midnight','gold'].includes(skin))return;
 document.documentElement.dataset.skin=skin;
 document.documentElement.dataset.accent=({blue:'blue',green:'teal',violet:'violet',midnight:'blue',gold:'amber'})[skin]||'blue';
 applyTheme(skin==='midnight'?'dark':'light');
}
async function saveAcademySettings(next){
 const value=mergeAcademySettings(next),id=ownerId||session.user.id;
 await run(db.from('academy_settings').upsert({owner_id:id,settings:value,updated_at:new Date().toISOString()},{onConflict:'owner_id'}));
 await saveAcademyPublicProfile(value,id);
 academySettings=value;applyAcademyAppearance();
 return value;
}
academySettings=mergeAcademySettings(null);
applyTheme(localStorage.getItem('academia-theme')||'dark');
const toggleAcademiaTheme=async()=>{
 const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
 academySettings=mergeAcademySettings(academySettings);
 academySettings.appearance.theme=next;
 applyAcademyAppearance();
 if(isOwner&&ownerId){try{await saveAcademySettings(academySettings)}catch(e){msg('تم تغيير المظهر محليًا لكن تعذر حفظه في الحساب: '+e.message)}}
};
if(themeToggle)themeToggle.onclick=toggleAcademiaTheme;
if(authThemeToggle)authThemeToggle.onclick=toggleAcademiaTheme;
function updateAuthView(){const signup=authMode==='signup'&&authChannel!=='code';$('name-field').hidden=!signup;$('account-type-field').hidden=!signup;$('full-name').required=signup;$('email-field').hidden=authChannel!=='email';$('email').required=authChannel==='email';$('phone-field').hidden=authChannel!=='phone';$('phone-help').hidden=authChannel!=='phone'||authMode!=='signup';$('phone').required=authChannel==='phone';$('code-field').hidden=authChannel!=='code';$('student-code').required=authChannel==='code';$('password').autocomplete=signup?'new-password':'current-password';$('auth-submit').textContent=signup?'إنشاء حساب':'تسجيل الدخول';$('toggle-auth').hidden=authChannel==='code';$('toggle-auth').textContent=signup?'لديك حساب؟ تسجيل الدخول':'ليس لديك حساب؟ إنشاء حساب';$('forgot-password').hidden=signup||authChannel!=='email';document.querySelectorAll('.channel-btn').forEach(b=>b.classList.toggle('active',b.dataset.channel===authChannel));$('auth-form').hidden=false;$('otp-form').hidden=true}
document.querySelectorAll('.channel-btn').forEach(b=>b.onclick=()=>{authChannel=b.dataset.channel;if(authChannel==='code')authMode='login';updateAuthView()});
$('toggle-auth').onclick=()=>{authMode=authMode==='login'?'signup':'login';updateAuthView();$('auth-card').classList.remove('auth-switch');void $('auth-card').offsetWidth;$('auth-card').classList.add('auth-switch')};
$('google-login').onclick=async()=>{try{$('auth-message').textContent='جارٍ تحويلك إلى Google…';const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname,queryParams:{prompt:'select_account'}}});if(error)throw error}catch(e){$('auth-message').textContent=e.message.includes('provider is not enabled')?'تسجيل Google لم يُفعّل بعد في إعدادات Supabase.':e.message}};
$('passkey-login').onclick=async()=>{const button=$('passkey-login');if(!window.PublicKeyCredential){$('auth-message').textContent='المتصفح أو الجهاز لا يدعم مفاتيح المرور. استخدم البريد الإلكتروني أو Google.';return}button.disabled=true;button.textContent='جارٍ التحقق بالبصمة أو مفتاح المرور…';try{const {error}=await db.auth.signInWithPasskey();if(error)throw error;$('auth-message').textContent='تم تسجيل الدخول بمفتاح المرور.'}catch(e){$('auth-message').textContent=/not supported|passkey_disabled|webauthn/i.test(String(e.message))?'تعذر استخدام مفتاح المرور على هذا الجهاز. جرّب جهازًا أو متصفحًا يدعم WebAuthn.':e.message}finally{button.disabled=false;button.textContent='◈ الدخول بالبصمة أو مفتاح المرور'}};

updateAuthView();
$('forgot-password').onclick=async()=>{const email=$('email').value.trim();if(!email){$('auth-message').textContent='اكتب بريدك الإلكتروني أولاً.';$('email').focus();return}try{$('auth-message').textContent='جارٍ إرسال رمز الاستعادة…';const {error}=await db.auth.resetPasswordForEmail(email);if(error)throw error;pendingEmail=email;otpPurpose='recovery';$('otp-description').textContent='أدخل رمز استعادة كلمة المرور المرسل إلى بريدك الإلكتروني.';$('otp-label').textContent='رمز البريد الإلكتروني';$('otp-token').value='';$('auth-form').hidden=true;$('otp-form').hidden=false;$('auth-message').textContent='تم إرسال رمز استعادة كلمة المرور إلى بريدك الإلكتروني.'}catch(e){$('auth-message').textContent=authErrorText(e)}};
$('reset-form').onsubmit=lockForm(async e=>{
 e.preventDefault();
 const password=$('new-password').value,confirmPassword=$('confirm-new-password').value;
 try{
  if(password.length<6||password.length>72)throw new Error('كلمة المرور يجب أن تكون من 6 إلى 72 حرفًا.');
  if(password!==confirmPassword)throw new Error('تأكيد كلمة المرور غير مطابق.');
  const {error}=await db.auth.updateUser({password});
  if(error)throw error;
  recoveryMode=false;$('reset-form').reset();$('reset-form').hidden=true;$('auth-form').hidden=false;$('toggle-auth').hidden=false;$('forgot-password').hidden=false;
  await finishPasswordChange('تم تغيير كلمة المرور بنجاح. انتهت جلسة الدخول الحالية لأمان الحساب؛ سجّل الدخول الآن بكلمة المرور الجديدة.');
 }catch(x){$('auth-message').textContent=x.message}
});
function authErrorText(e){const m=String(e?.message||e||'حدث خطأ غير متوقع');if(/invalid login credentials/i.test(m))return'بيانات الدخول غير صحيحة.';if(/email not confirmed/i.test(m))return'أكد بريدك الإلكتروني باستخدام رمز التحقق أولاً.';if(/phone signups are disabled/i.test(m))return'تسجيل حساب جديد برقم الهاتف غير مفعّل حاليًا في Supabase. استخدم البريد الإلكتروني مؤقتًا؛ وتفعيل الهاتف يحتاج إلى إعداد مزوّد رسائل SMS.';if(/phone.*not enabled|phone provider is not enabled/i.test(m))return'تسجيل الهاتف غير مفعّل بعد في إعدادات Supabase Auth.';if(/sms|provider|twilio|messagebird|vonage/i.test(m))return'تعذر إرسال رسالة SMS. راجع مزوّد الرسائل وإعداداته في Supabase.';if(/rate limit|too many requests/i.test(m))return'تم إرسال طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.';return m}
$('auth-form').onsubmit=lockForm(async e=>{e.preventDefault();if(authChannel==='phone'&&authMode==='signup'){$('auth-message').textContent='إنشاء حساب برقم الهاتف غير متاح حاليًا. استخدم البريد الإلكتروني، أو سجّل الدخول بالهاتف إذا كان لديك حساب موجود.';return}$('auth-message').textContent='جارٍ التنفيذ…';try{const password=$('password').value;let result;if(authChannel==='code'){const code=$('student-code').value.trim();const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'resolve',code}});if(error||!data?.email)throw new Error(data?.error||'كود الطالب أو كلمة المرور غير صحيحة');result=await db.auth.signInWithPassword({email:data.email,password});if(result.error)throw new Error('كود الطالب أو كلمة المرور غير صحيحة');$('auth-message').textContent='تم تسجيل الدخول بنجاح'}else if(authChannel==='email'){const email=$('email').value.trim();if(authMode==='login'){result=await db.auth.signInWithPassword({email,password});if(result.error)throw result.error;$('auth-message').textContent='تم تسجيل الدخول'}else{result=await db.auth.signUp({email,password,options:{data:{full_name:$('full-name').value.trim(),account_type:'teacher'}}});if(result.error)throw result.error;if(result.data?.session){$('auth-message').textContent='تم إنشاء الحساب وتسجيل الدخول.'}else{pendingEmail=email;otpPurpose='email';$('otp-description').textContent='أدخل رمز تأكيد الحساب المرسل إلى بريدك الإلكتروني.';$('otp-label').textContent='رمز البريد الإلكتروني';$('otp-token').value='';$('auth-form').hidden=true;$('otp-form').hidden=false;$('auth-message').textContent='تم إرسال رمز تأكيد إلى بريدك الإلكتروني.'}}}else{const phone=normalizePhone($('phone').value);if(!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error('اكتب رقمًا مصريًا مثل 01012345678 أو بالصيغة الدولية مثل +201012345678');if(authMode==='login'){result=await db.auth.signInWithPassword({phone,password});if(result.error)throw result.error;$('auth-message').textContent='تم تسجيل الدخول'}else{result=await db.auth.signUp({phone,password,options:{data:{full_name:$('full-name').value.trim(),account_type:'teacher'}}});if(result.error)throw result.error;pendingPhone=phone;otpPurpose='sms';$('otp-description').textContent='أدخل رمز التأكيد المرسل إلى هاتفك.';$('otp-label').textContent='رمز SMS';$('otp-token').value='';$('auth-form').hidden=true;$('otp-form').hidden=false;$('auth-message').textContent='تم إرسال طلب رمز SMS. لو لم تصلك رسالة، راجع مزوّد SMS في إعدادات Supabase.'}}}catch(e){$('auth-message').textContent=authErrorText(e)}});
$('otp-form').onsubmit=lockForm(async e=>{e.preventDefault();const token=$('otp-token').value.trim();try{if(otpPurpose==='recovery')recoveryMode=true;const options=otpPurpose==='sms'?{phone:pendingPhone,token,type:'sms'}:{email:pendingEmail,token,type:otpPurpose==='recovery'?'recovery':'email'};const {error}=await db.auth.verifyOtp(options);if(error)throw error;if(otpPurpose==='recovery'){$('auth-message').textContent='تم التحقق. اختر كلمة المرور الجديدة.';$('otp-form').hidden=true;$('reset-form').hidden=false;$('auth-form').hidden=true}else{$('auth-message').textContent=otpPurpose==='sms'?'تم تأكيد رقم الهاتف.':'تم تأكيد البريد الإلكتروني.';$('otp-form').hidden=true;$('auth-form').hidden=false}}catch(x){if(otpPurpose==='recovery')recoveryMode=false;$('auth-message').textContent=authErrorText(x)}});
$('otp-resend').onclick=async()=>{try{$('otp-resend').disabled=true;$('auth-message').textContent='جارٍ إرسال رمز جديد…';let response;if(otpPurpose==='sms')response=await db.auth.resend({type:'signup',phone:pendingPhone});else if(otpPurpose==='recovery')response=await db.auth.resetPasswordForEmail(pendingEmail);else response=await db.auth.resend({type:'signup',email:pendingEmail});if(response.error)throw response.error;$('auth-message').textContent='تم طلب إرسال رمز جديد.'}catch(e){$('auth-message').textContent=authErrorText(e)}finally{$('otp-resend').disabled=false}};
$('otp-back').onclick=()=>{$('otp-form').hidden=true;$('auth-form').hidden=false;$('auth-message').textContent='يمكنك المحاولة مرة أخرى.'};
$('logout').onclick=async()=>{const {error}=await db.auth.signOut({scope:'local'});if(error)msg(error.message)};$('backup').onclick=backup;
$('passkey-register').onclick=async()=>{const button=$('passkey-register');if(!session?.user){msg('سجّل الدخول أولاً لتفعيل مفتاح المرور.');return}if(!window.PublicKeyCredential){msg('هذا المتصفح أو الجهاز لا يدعم مفاتيح المرور.');return}button.disabled=true;button.textContent='جارٍ تفعيل مفتاح المرور…';try{const {data,error}=await db.auth.registerPasskey();if(error)throw error;msg('تم تسجيل مفتاح المرور لهذا الحساب على هذا الجهاز. جرّب تسجيل الخروج ثم الدخول به.')}catch(e){msg(/email_not_confirmed/i.test(String(e.message))?'أكد بريدك الإلكتروني أولاً، ثم فعّل مفتاح المرور.':e.message)}finally{button.disabled=false;button.textContent='◈ تفعيل الدخول بالبصمة'}};
let authReady=false, recoveryMode=false;
async function processAuthCallback(){
 const url=new URL(window.location.href),params=url.searchParams,hash=new URLSearchParams(url.hash.slice(1));
 const tokenHash=params.get('token_hash'),type=params.get('type')||'email',code=params.get('code');
 const accessToken=hash.get('access_token'),refreshToken=hash.get('refresh_token');
 const errorText=params.get('error_description')||hash.get('error_description');
 if(errorText){const expired=/token.*(expired|invalid)|invalid.*token|otp_expired/i.test(errorText);authCallbackMessage=expired?'انتهت صلاحية رابط التأكيد أو تم استخدامه من قبل. اطلب رسالة جديدة وافتح أحدث رسالة مرة واحدة فقط.':'تعذر إكمال الدخول: '+errorText;history.replaceState({},document.title,url.pathname);return}
 try{
  if(tokenHash){
   $('auth').hidden=false;$('dashboard').hidden=true;$('auth-message').textContent='جارٍ تأكيد بريدك الإلكتروني…';
   const {error}=await db.auth.verifyOtp({token_hash:tokenHash,type});if(error)throw error;
   authCallbackMessage='تم تأكيد بريدك الإلكتروني بنجاح. أهلاً بك في أكاديميا.';
   params.delete('token_hash');params.delete('type');history.replaceState({},document.title,url.pathname+(params.toString()?'?'+params.toString():''));
  }else if(code){
   $('auth').hidden=false;$('dashboard').hidden=true;$('auth-message').textContent='جارٍ إكمال تسجيل الدخول…';
   const {error}=await db.auth.exchangeCodeForSession(code);if(error)throw error;
   if(type==='recovery')recoveryMode=true;
   authCallbackMessage='تم تأكيد بريدك الإلكتروني وتسجيل دخولك بنجاح.';
   params.delete('code');params.delete('type');history.replaceState({},document.title,url.pathname+(params.toString()?'?'+params.toString():''));
  }else if(accessToken&&refreshToken){
   const {error}=await db.auth.setSession({access_token:accessToken,refresh_token:refreshToken});if(error)throw error;
   authCallbackMessage=hash.get('type')==='recovery'?'تم التحقق من الرابط. يمكنك تعيين كلمة مرور جديدة.':'تم تأكيد بريدك الإلكتروني بنجاح.';
   if(hash.get('type')==='recovery')recoveryMode=true;
   history.replaceState({},document.title,url.pathname+url.search);
  }
 }catch(e){
  const reason=String(e?.message||'').toLowerCase();
  authCallbackMessage=/token.*(expired|invalid)|invalid.*token|otp_expired/.test(reason)?'انتهت صلاحية رابط التأكيد أو تم استخدامه من قبل. اطلب رسالة جديدة وافتح أحدث رسالة مرة واحدة فقط.':'لم نتمكن من إكمال تسجيل الدخول أو تأكيد البريد. '+(e?.message||'تحقق من الرابط وحاول مرة أخرى.');
  history.replaceState({},document.title,url.pathname);
 }
}
const authCallbackPromise=processAuthCallback();
// Restore the saved Supabase session before deciding whether to show login.
$('auth').hidden=true;$('dashboard').hidden=true;
db.auth.onAuthStateChange((event,s)=>{
  session=s;
  if(event==='SIGNED_OUT'||!s)stopAcademiaRealtimeSync();
  if(event==='INITIAL_SESSION'&&!authReady){authReady=true;renderShell();return}
  if(!authReady)return;
  renderShell();
});
db.auth.getSession().then(async ({error})=>{
  if(error)throw error;
  await authCallbackPromise;
  const {data,error:sessionError}=await db.auth.getSession();
  if(sessionError)throw sessionError;
  session=data.session;authReady=true;renderShell();
}).catch(e=>{
  authReady=true;$('auth').hidden=false;$('dashboard').hidden=true;
  $('auth-message').textContent='تعذر استعادة تسجيل الدخول. تحقق من اتصال الإنترنت ثم حدّث الصفحة. '+e.message;
});
function renderShell(){if(session?.user?.id)renderMyAcademiaProfilePhoto();if(recoveryMode){$('auth').hidden=false;$('dashboard').hidden=true;$('reset-form').hidden=false;$('auth-form').hidden=true;$('toggle-auth').hidden=true;$('forgot-password').hidden=true;$('auth-message').textContent=authCallbackMessage||'اكتب كلمة المرور الجديدة.';return}const authenticated=!!session?.user?.id;const supportWidget=$('whatsapp-support-widget');if(supportWidget)supportWidget.hidden=false;const authView=$('auth'),dashboardView=$('dashboard');authView.hidden=authenticated;dashboardView.hidden=!authenticated;authView.setAttribute('aria-hidden',String(authenticated));dashboardView.setAttribute('aria-hidden',String(!authenticated));if(!authenticated){if(unreadRefreshTimer){clearInterval(unreadRefreshTimer);unreadRefreshTimer=null}unreadTotal=0;unreadBySender={};unreadPlatformNotices=0;loadedUserId=null;loadingUserId=null;loadVersion++;role='unknown';isOwner=false;ownerId=null;supervisor=null;permissions={};students=[];groups=[];studentSupervisorAssignments=[];attendance=[];studentPhotoUrls={};payments=[];links=[];supervisors=[];academySettings=mergeAcademySettings(null);applyAcademyAppearance();tab='overview';if(authCallbackMessage)$('auth-message').textContent=authCallbackMessage;return}if(authCallbackMessage){msg(authCallbackMessage);authCallbackMessage=''}$('user-email').textContent=session.user.email||session.user.phone||'حساب أكاديميا';if(loadedUserId!==session.user.id&&loadingUserId!==session.user.id)load()}
const can=key=>isOwner||permissions[key]===true;
function ageLabel(dob){
 if(!dob)return 'غير مسجل';
 const birth=new Date(dob+'T00:00:00'),now=new Date();
 if(Number.isNaN(birth.getTime())||birth>now)return '—';
 let years=now.getFullYear()-birth.getFullYear(),months=now.getMonth()-birth.getMonth();
 if(now.getDate()<birth.getDate())months--;
 if(months<0){years--;months+=12;}
 return years>0?years+' سنة'+(months?' و '+months+' شهر':''):Math.max(0,months)+' شهر';
}
async function uploadStudentPhotoFile(studentId,file,oldPath=''){
 if(!file||!file.size)return oldPath||'';
 const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
 if(!extensions[file.type])throw new Error('اختر صورة JPG أو PNG أو WEBP أو GIF أو AVIF.');
 if(file.size>5*1024*1024)throw new Error('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
 if(!isOwner)throw new Error('رفع صور الطلاب متاح لصاحب الأكاديمية فقط.');
 const path=(ownerId||session.user.id)+'/'+studentId+'/'+crypto.randomUUID()+'.'+extensions[file.type];
 const {error}=await db.storage.from('student-photos').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
 if(error)throw error;
 if(oldPath){try{await db.storage.from('student-photos').remove([oldPath])}catch(removeError){console.warn('Old photo cleanup:',removeError.message)}}
 return path;
}
function getStudentPhotoUrl(student){return studentPhotoUrls[student?.photo_path]||studentPhotoUrls[student?.id]||'';}
function openStudentCard(student){
 const win=window.open('','_blank','width=850,height=700');
 if(!win){msg('اسمح بفتح النوافذ المنبثقة لطباعة بطاقة الطالب.');return}
 const qr=JSON.stringify('ACADEMIA:'+student.id),barcode=JSON.stringify(String(student.code||student.id)),photoUrl=getStudentPhotoUrl(student)||'/icons/icon.svg';
 const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>بطاقة طالب - أكاديميا</title><style>*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;background:#f2f4f8;color:#17233e;margin:0;padding:28px}.card{max-width:720px;margin:0 auto;background:white;border:2px solid #5965d9;border-radius:22px;padding:28px;box-shadow:0 12px 35px #17233e18}.brand{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e5e9f2;padding-bottom:14px}.card-photo{display:flex;justify-content:center;margin:18px auto 8px}.card-photo img{width:112px;height:112px;object-fit:cover;border-radius:50%;border:4px solid #e9eaff;background:#eef1fa}.brand strong{font-size:26px;color:#5965d9}.brand small{color:#68738c}.name{font-size:24px;margin:24px 0 8px}.meta{display:flex;gap:24px;flex-wrap:wrap;color:#52617d}.codes{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px}.codebox{border:1px solid #e5e9f2;border-radius:16px;padding:16px;text-align:center;min-width:0}.codebox b{display:block;margin-bottom:10px}.qr{display:flex;justify-content:center;min-height:190px;align-items:center}.barcode{width:100%;max-width:280px;height:90px}.code-text{font-family:monospace;letter-spacing:1px;font-size:15px}.foot{margin-top:20px;text-align:center;font-size:11px;color:#8a94a8}@media(max-width:560px){body{padding:10px}.card{padding:16px}.codes{grid-template-columns:1fr}.name{font-size:20px}}@media print{body{background:white;padding:0}.card{box-shadow:none;max-width:none;border:2px solid #394bb7;break-inside:avoid}@page{size:A5 portrait;margin:10mm}}</style></head><body><main class="card"><header class="brand"><strong>أكاديميا</strong><small>بطاقة تعريف الطالب</small></header><div class="card-photo"><img src="'+esc(photoUrl)+'" alt="صورة الطالب"></div><h1 class="name">'+esc(student.name)+'</h1><div class="meta"><span>كود الطالب: <b class="code-text">'+esc(student.code||'—')+'</b></span><span>العمر: <b>'+esc(ageLabel(student.date_of_birth))+'</b></span></div><section class="codes"><div class="codebox"><b>امسح QR</b><div id="qr" class="qr"></div></div><div class="codebox"><b>الباركود</b><svg id="barcode" class="barcode"></svg><div class="code-text">'+esc(student.code||'')+'</div></div></section><p class="foot">لا يحتوي الرمز على بيانات التواصل أو تاريخ الميلاد</p></main><script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"><\/script><script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script><script>window.addEventListener("load",function(){try{new QRCode(document.getElementById("qr"),{text:'+qr+',width:176,height:176,correctLevel:QRCode.CorrectLevel.M});JsBarcode("#barcode",'+barcode+',{format:"CODE128",displayValue:false,margin:4,height:72,lineColor:"#17233e"});}catch(e){document.getElementById("qr").textContent="تعذر تحميل مكتبة الرموز؛ تحقق من اتصال الإنترنت";}setTimeout(function(){window.print()},900)});<\/script></body></html>';
 win.document.open();win.document.write(html);win.document.close();
}
const scriptLoads={};
function ensureExternalScript(src,globalName){
 if(window[globalName])return Promise.resolve();
 if(!scriptLoads[src])scriptLoads[src]=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.async=true;script.onload=()=>window[globalName]?resolve():reject(new Error('تعذر تحميل أداة المسح'));script.onerror=()=>reject(new Error('تعذر تحميل أداة المسح؛ تحقق من الاتصال بالإنترنت'));document.head.appendChild(script)});
 return scriptLoads[src];
}
let activeAttendanceScanner=null,attendanceScanLocked=false;
async function stopAttendanceCamera(){
 const scanner=activeAttendanceScanner;activeAttendanceScanner=null;
 if(scanner){try{if(scanner.isScanning)await scanner.stop()}catch{}try{scanner.clear()}catch{}}
 const box=$('camera-reader');if(box)box.hidden=true;
 const button=$('camera-scan-start');if(button)button.textContent='▣ فتح الكاميرا';const placeholder=$('attendance-camera-placeholder');if(placeholder)placeholder.hidden=false;
 attendanceScanLocked=false;
}
function selectAttendanceStudent(studentId){
 const student=students.find(s=>s.id===studentId),box=$('attendance-selected');if(!student||!box)return;
 attendanceSelectedStudentId=student.id;
 $('attendance-selected-name').textContent=student.name||'—';
 $('attendance-selected-code').textContent=student.code||'—';
 $('attendance-selected-group').textContent=groups.find(g=>g.id===student.group_id)?.name||'بدون مجموعة';
 $('attendance-selected-phone').textContent=student.student_phone||'—';box.hidden=false;
 const feedback=$('attendance-feedback');if(feedback)feedback.textContent='تم اختيار الطالب. راجع بياناته ثم أكد التسجيل.';
 const manual=$('attendance-manual-student');if(manual)manual.value=student.id;
}
function bindAttendanceSearch(inputId,targetId){
 const input=$(inputId),target=$(targetId);if(!input||!target)return;
 input.oninput=()=>{
  const q=input.value.trim().toLowerCase();
  const rows=students.filter(s=>!q||[s.name,s.code,s.student_phone,s.guardian_phone].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,10);
  target.hidden=false;
  target.innerHTML=rows.map(s=>'<button type="button" class="attendance-search-result" data-attendance-pick="'+esc(s.id)+'"><b>'+esc(s.name)+'</b><small>'+esc(s.code||'—')+' · '+esc(groups.find(g=>g.id===s.group_id)?.name||'بدون مجموعة')+'</small><span>اختيار ←</span></button>').join('')||'<p class="attendance-no-results">لا يوجد طالب مطابق.</p>';
  target.querySelectorAll('[data-attendance-pick]').forEach(b=>b.onclick=()=>selectAttendanceStudent(b.dataset.attendancePick));
 };
}
async function markAttendanceFromCode(raw){
 const value=String(raw||'').trim().replace(/^ACADEMIA:/i,'').trim();
 const student=students.find(x=>x.id===value||String(x.code||'').toLowerCase()===value.toLowerCase()||String(x.student_phone||'').replace(/\D/g,'')===value.replace(/\D/g,''));
 const feedback=$('attendance-feedback');
 if(!student){if(feedback)feedback.textContent='لم يتم العثور على طالب بهذا الكود. جرّب البحث بالاسم أو الهاتف.';return false}
 selectAttendanceStudent(student.id);
 if(feedback)feedback.textContent='تم التعرف على '+student.name+'. راجع البيانات ثم أكد تسجيل الحضور.';
 return true;
}
async function registerSelectedAttendance(status){
 const student=students.find(s=>s.id===attendanceSelectedStudentId),feedback=$('attendance-feedback');
 if(!student){if(feedback)feedback.textContent='اختر الطالب أولًا بالكاميرا أو الباركود أو البحث.';return}
 const date=$('attendance-session-date')?.value||localDate(),sessionName=$('attendance-session-name')?.value||'الجلسة الأولى';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){if(feedback)feedback.textContent='اختر تاريخ جلسة صحيحًا.';return}
 const existing=attendance.find(x=>x.student_id===student.id&&x.session_date===date&&(x.session_name||'الجلسة الأولى')===sessionName);
 if(existing){if(feedback)feedback.textContent='تم تسجيل الطالب في '+sessionName+' بتاريخ '+date+' بالفعل.';return}
 const button=$('attendance-confirm');if(button){button.disabled=true;button.textContent='جارٍ التسجيل…'}
 try{
  await run(db.from('attendance').insert({student_id:student.id,owner_id:ownerId||session.user.id,session_date:date,session_name:sessionName,status:status||'حاضر'}));
  attendanceSelectedStudentId='';if($('attendance-selected'))$('attendance-selected').hidden=true;
  if(feedback)feedback.textContent='✓ تم تسجيل '+(status||'حاضر')+' للطالب '+student.name;
  await load(true);msg('تم تسجيل الحضور بنجاح.');
 }catch(e){if(feedback)feedback.textContent=e.code==='23505'?'تم تسجيل الحضور مسبقًا.':e.message;else msg(e.message)}
 finally{if(button?.isConnected){button.disabled=false;button.textContent='✓ تسجيل حضور'}}
}
async function startAttendanceCamera(){
 const box=$('camera-reader'),button=$('camera-scan-start');
 if(!box||!button)return;
 if(activeAttendanceScanner){await stopAttendanceCamera();return}
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){msg('المسح بالكاميرا يحتاج فتح المنصة عبر HTTPS والسماح للمتصفح باستخدام الكاميرا.');return}
 button.disabled=true;button.textContent='جارٍ فتح الكاميرا…';box.hidden=false;const placeholder=$('attendance-camera-placeholder');if(placeholder)placeholder.hidden=true;
 try{
  await ensureExternalScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js','Html5Qrcode');
  const formats=['QR_CODE','CODE_128','CODE_39','CODE_93','EAN_13','EAN_8','UPC_A','UPC_E','ITF','CODABAR'].map(k=>window.Html5QrcodeSupportedFormats?.[k]).filter(Number.isInteger);
  const scanner=new Html5Qrcode('camera-reader',formats.length?{formatsToSupport:formats,verbose:false}:{verbose:false});
  activeAttendanceScanner=scanner;attendanceScanLocked=false;
  await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:250,height:190}},async decoded=>{
   if(attendanceScanLocked)return;attendanceScanLocked=true;
   await stopAttendanceCamera();await markAttendanceFromCode(decoded);
  },()=>{});
  button.textContent='إيقاف الكاميرا';
 }catch(e){await stopAttendanceCamera();msg('تعذر تشغيل الكاميرا: '+(e.message||'راجع إذن الكاميرا أو استخدم قارئ الباركود'))}
 finally{button.disabled=false;if(!activeAttendanceScanner)button.textContent='▣ فتح الكاميرا'}
}

function stopAcademiaRealtimeSync(){
 if(realtimeReloadTimer){clearTimeout(realtimeReloadTimer);realtimeReloadTimer=null}
 const channel=academyRealtimeChannel;
 academyRealtimeChannel=null;academyRealtimeUserId=null;academyRealtimeOwnerId=null;
 if(channel)void db.removeChannel(channel).catch(error=>console.warn('Realtime channel cleanup:',error?.message||error));
}
function scheduleAcademiaRealtimeReload(){
 if(realtimeReloadTimer)clearTimeout(realtimeReloadTimer);
 realtimeReloadTimer=setTimeout(async()=>{
  realtimeReloadTimer=null;
  if(document.hidden||!session?.user?.id||realtimeReloadRunning||loadingUserId===session.user.id)return;
  realtimeReloadRunning=true;
  try{await load(true)}catch(error){console.warn('Cross-device refresh failed:',error?.message||error)}
  finally{realtimeReloadRunning=false}
 },650);
}
function startAcademiaRealtimeSync(){
 if(!session?.user?.id)return;
 const syncOwner=ownerId||links.find(link=>link?.owner_id)?.owner_id||(role==='owner'?session.user.id:null);
 if(!syncOwner){stopAcademiaRealtimeSync();return}
 if(academyRealtimeChannel&&academyRealtimeUserId===session.user.id&&academyRealtimeOwnerId===syncOwner)return;
 stopAcademiaRealtimeSync();
 academyRealtimeUserId=session.user.id;academyRealtimeOwnerId=syncOwner;
 const filter='owner_id=eq.'+syncOwner;
 const channel=db.channel('academia-live:'+session.user.id+':'+syncOwner);
 ['students','attendance','payments'].forEach(table=>{
  channel.on('postgres_changes',{event:'*',schema:'public',table,filter},scheduleAcademiaRealtimeReload);
 });
 academyRealtimeChannel=channel;
 channel.subscribe(status=>{
  if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Academia realtime status:',status);
 });
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&session?.user?.id)scheduleAcademiaRealtimeReload();
});
window.addEventListener('focus',()=>{
 if(session?.user?.id)scheduleAcademiaRealtimeReload();
});
async function load(force=false){if(!session?.user?.id)return;const userId=session.user.id;if(!force&&(loadedUserId===userId||loadingUserId===userId))return;loadingUserId=userId;const currentLoad=++loadVersion;$('message').textContent='جار تحميل البيانات…';$('message').hidden=false;{const c=$('content');if(c&&!c.children.length)c.innerHTML='<div class="skeleton-block" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';}try{
 const uid=session.user.id,email=(session.user.email||'').toLowerCase();
 const assigned=email?await run(db.from('supervisor_access').select('*').ilike('supervisor_email',email).eq('active',true).limit(1)):[];
 supervisor=assigned[0]||null;permissions=supervisor?.permissions||{};
 const owners=await run(db.from('app_owners').select('owner_id').eq('owner_id',uid).limit(1));
 isOwner=!supervisor&&owners.length>0;ownerId=supervisor?supervisor.owner_id:(isOwner?uid:null);supervisors=[];
 if(supervisor)role='supervisor';
 let mine=[];
 if(!isOwner&&!supervisor){mine=email?await run(db.from('student_portal_links').select('*').ilike('portal_email',email)):[];}
 // Every authenticated account that is not already a linked student/guardian or assigned supervisor
 // gets its own independent teacher workspace. The database RLS policy only permits owner_id = auth.uid().
 if(!isOwner&&!supervisor&&!mine.length){
   await run(db.from('app_owners').upsert({owner_id:uid},{onConflict:'owner_id',ignoreDuplicates:true}));
   isOwner=true;ownerId=uid;permissions={};
 }
 if(isOwner){
   role='owner';
   const row=await run(db.from('academy_settings').select('settings').eq('owner_id',uid).maybeSingle());
   academySettings=mergeAcademySettings(row?.settings);
   applyAcademyAppearance();
   // Publish only the public-facing identity to accounts linked to this academy.
   await saveAcademyPublicProfile(academySettings,uid);
  }else{
   const profileOwnerId=supervisor?.owner_id||mine[0]?.owner_id||null;
   let publicProfile=null;
   if(profileOwnerId){
    publicProfile=await run(db.from('academy_public_profiles').select('academy_name,display_name,contact_phone,address,logo_url').eq('owner_id',profileOwnerId).maybeSingle());
   }
   academySettings=mergeAcademySettings({profile:publicProfile?{
    academyName:publicProfile.academy_name,displayName:publicProfile.display_name,
    contactPhone:publicProfile.contact_phone,address:publicProfile.address,logoUrl:publicProfile.logo_url
   }:{}});
   applyAcademyAppearance();
   
  }
  supportWhatsappPhone=GLOBAL_SUPPORT_WHATSAPP;
 if(!isOwner&&!supervisor){if(!mine.length){role='visitor';links=[];students=[];attendance=[];payments=[];}else{role=mine.some(x=>x.portal_role==='guardian')?'guardian':'student';applyPortalThemePreference();links=mine;const ids=mine.map(x=>x.student_id);attendance=await run(db.from('attendance').select('*').in('student_id',ids).order('session_date',{ascending:false}));if(role==='guardian'){[payments,students]=await Promise.all([run(db.from('payments').select('*').in('student_id',ids).order('paid_at',{ascending:false})),run(db.from('students').select('id,name,code,monthly_fee,date_of_birth,photo_path,group_id,owner_id').in('id',ids))])}else{payments=[];students=await run(db.from('students').select('id,name,code,date_of_birth,photo_path,group_id,owner_id').in('id',ids))}const portalOwner=mine[0]?.owner_id;if(portalOwner){const groupIds=[...new Set(students.map(st=>st.group_id).filter(Boolean))];groups=groupIds.length?await run(db.from('student_groups').select('id,name').eq('owner_id',portalOwner).in('id',groupIds)):[]}else groups=[]}
 }else{
 if(isOwner)supervisors=await run(db.from('supervisor_access').select('*').eq('owner_id',ownerId).order('created_at',{ascending:false}));
 const needsStudents=['view_students','manage_students','view_attendance','manage_attendance','view_payments','manage_payments','manage_portals'].some(can);
 students=needsStudents?await run(db.from('students').select('*').eq('owner_id',ownerId).order('created_at',{ascending:false})):[];groups=needsStudents?await run(db.from('student_groups').select('*').eq('owner_id',ownerId).order('name',{ascending:true})):[];studentSupervisorAssignments=[];if(isOwner){try{studentSupervisorAssignments=await run(db.from('student_supervisor_assignments').select('*').eq('owner_id',ownerId))}catch(assignmentError){console.warn('Supervisor assignments unavailable; continuing with the rest of the academy:',assignmentError?.message||assignmentError);studentSupervisorAssignments=[]}}const ids=students.map(x=>x.id);
 studentPhotoUrls={};
 const photoPaths=students.map(x=>x.photo_path).filter(Boolean);
 if(photoPaths.length){try{const {data:photoRows,error:photoError}=await db.storage.from('student-photos').createSignedUrls(photoPaths,3600);if(!photoError)studentPhotoUrls=Object.fromEntries((photoRows||[]).filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]));}catch(photoError){console.warn('Student photo links unavailable:',photoError.message)}}
 if(isOwner&&ids.length){try{
  const profiles=await run(db.from('account_profile_photos').select('user_id,photo_path').eq('owner_id',ownerId));
  const profileUserIds=profiles.map(p=>p.user_id);
  if(profileUserIds.length){
   const accounts=await run(db.from('student_login_accounts').select('student_id,auth_user_id').eq('owner_id',ownerId).in('auth_user_id',profileUserIds));
   const accountByUser=new Map(accounts.map(x=>[x.auth_user_id,x.student_id]));
   const linked=profiles.filter(p=>accountByUser.has(p.user_id));
   if(linked.length){
    const {data:signed,error}=await db.storage.from('student-photos').createSignedUrls(linked.map(x=>x.photo_path),3600);
    if(!error)for(let i=0;i<linked.length;i++){const sid=accountByUser.get(linked[i].user_id);if(signed?.[i]?.signedUrl)studentPhotoUrls[sid]=signed[i].signedUrl;}
   }
  }
 }catch(profileError){console.warn('Linked student account photos unavailable:',profileError.message)}}

 const jobs=[];if(ids.length&&(can('view_attendance')||can('manage_attendance')))jobs.push(run(db.from('attendance').select('*').eq('owner_id',ownerId).in('student_id',ids).order('session_date',{ascending:false}).limit(500)).then(v=>attendance=v));else attendance=[];
 if(ids.length&&(can('view_payments')||can('manage_payments')))jobs.push(run(db.from('payments').select('*').eq('owner_id',ownerId).in('student_id',ids).order('paid_at',{ascending:false}).limit(500)).then(v=>payments=v));else payments=[];
 if(isOwner||can('manage_portals'))links=await run(db.from('student_portal_links').select('*').eq('owner_id',ownerId).order('created_at',{ascending:false}));else links=[];await Promise.all(jobs);
 }
 if(!isOwner&&!supervisor&&(role==='student'||role==='guardian')&&students.some(st=>st.photo_path)){try{const {data:portalPhotos,error:portalPhotoError}=await db.functions.invoke('student-code-auth',{body:{action:'portal_photo_urls'}});if(!portalPhotoError&&portalPhotos?.photo_urls)studentPhotoUrls=portalPhotos.photo_urls;else if(portalPhotoError)console.warn('Portal student photos unavailable:',portalPhotoError.message)}catch(photoError){console.warn('Portal student photos unavailable:',photoError.message)}}
 if(currentLoad!==loadVersion||session?.user?.id!==userId)return;loadedUserId=userId;$('role-label').textContent=role==='owner'?'مدرس مستقل':role==='supervisor'?'مشرف':role==='guardian'?'بوابة ولي الأمر':role==='student'?'بوابة الطالب':'حساب عام';await refreshPlatformNoticeCount();drawNav();render();startUnreadRefresh();startAcademiaRealtimeSync();
 }catch(e){if(currentLoad===loadVersion){role='unknown';$('dashboard').hidden=true;$('auth').hidden=false;$('auth-message').textContent=e.message;}}finally{if(currentLoad===loadVersion){loadingUserId=null;if($('message').textContent==='جار تحميل البيانات…')$('message').hidden=true}}}
async function refreshPlatformNoticeCount(){
 if(!session?.user?.id){unreadPlatformNotices=0;return}
 try{
  const rows=await run(db.from('platform_user_notices').select('id').eq('user_id',session.user.id).is('read_at',null).limit(100));
  unreadPlatformNotices=rows.length;
 }catch(error){console.warn('Platform notices count unavailable:',error.message)}
}
function drawNav(){
 const items=role==='visitor'?[['overview','الرئيسية','⌂']]:
 role==='owner'?[['overview','نظرة عامة','▦'],['students','الطلاب','♙'],['groups','المجموعات','▤'],['attendance','الحضور','✓'],['payments','المدفوعات','ج.م'],['portals','حسابات البوابة','◎'],['supervisors','المشرفون','♧'],['messages','الرسائل','<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5.8A2.8 2.8 0 0 1 6.8 3h10.4A2.8 2.8 0 0 1 20 5.8v7.4a2.8 2.8 0 0 1-2.8 2.8H10l-4.5 3.1v-3.1h-.7A2.8 2.8 0 0 1 2 13.2V5.8Z"/><path d="M7 8h10M7 11.5h6"/></svg>'],['alerts','الإنذارات','♢'],['ai-import','المساعد الذكي','✦'],['settings','الإعدادات','⚙']]:
 role==='supervisor'?[['overview','ملخص','▦'],...(can('view_students')||can('manage_students')?[['students','الطلاب','♙']]:[]),...(can('view_attendance')||can('manage_attendance')?[['attendance','الحضور','✓']]:[]),...(can('view_payments')||can('manage_payments')?[['payments','المدفوعات','ج.م']]:[]),...(can('manage_portals')?[['portals','حسابات البوابة','◎']]:[]),['appearance','المظهر والتصاميم','🎨'],['settings','إعدادات حسابي','⚙'],['messages','الرسائل','<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5.8A2.8 2.8 0 0 1 6.8 3h10.4A2.8 2.8 0 0 1 20 5.8v7.4a2.8 2.8 0 0 1-2.8 2.8H10l-4.5 3.1v-3.1h-.7A2.8 2.8 0 0 1 2 13.2V5.8Z"/><path d="M7 8h10M7 11.5h6"/></svg>'],['alerts','الإنذارات','♢']]:
 [['overview','ملخصي','▦'],['attendance','سجل الحضور','✓'],...(role==='guardian'?[['payments','المدفوعات','ج.م']]:[]),['messages','الرسائل','<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5.8A2.8 2.8 0 0 1 6.8 3h10.4A2.8 2.8 0 0 1 20 5.8v7.4a2.8 2.8 0 0 1-2.8 2.8H10l-4.5 3.1v-3.1h-.7A2.8 2.8 0 0 1 2 13.2V5.8Z"/><path d="M7 8h10M7 11.5h6"/></svg>'],['appearance','المظهر والثيمات','🎨']];
 // Keep utility actions out of the phone tab bar; expose them from a compact More menu instead.
 items.push(['mobile-more','المزيد','⋯']);
 $('nav').innerHTML=items.map(([id,n,i])=>{
  const count=id==='messages'&&academySettings?.notifications?.messageBadges!==false?unreadTotal:id==='alerts'?unreadPlatformNotices:0;
  const label=id==='alerts'?'تنبيهات غير مقروءة':'رسائل غير مقروءة';
  return '<button class="nav-item '+(tab===id?'active':'')+'" data-tab="'+id+'" title="'+esc(n)+'" aria-label="'+esc(n)+'"><span>'+i+'</span>'+n+(count?'<b class="nav-count" aria-label="'+count+' '+label+'">'+(count>99?'99+':count)+'</b>':'')+'</button>';
 }).join('');
 $('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  if(b.dataset.tab==='mobile-more'){
   const opened=$('dashboard').classList.toggle('mobile-actions-open');
   b.classList.toggle('active',opened);b.setAttribute('aria-expanded',String(opened));return;
  }
  $('dashboard').classList.remove('mobile-actions-open');
  tab=b.dataset.tab;closeMobileNav();drawNav();render();
 });
 document.querySelector('.sidebar-bottom')?.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>$('dashboard').classList.remove('mobile-actions-open')));

 const messageBadge=$('topbar-message-count');
 if(messageBadge){messageBadge.textContent=unreadTotal>99?'99+':String(unreadTotal);messageBadge.hidden=!unreadTotal}
 const alertButton=$('topbar-alerts'),alertBadge=$('topbar-alert-count');
 if(alertButton){alertButton.hidden=!(role==='owner'||role==='supervisor');alertButton.onclick=()=>{tab='alerts';closeMobileNav();drawNav();render()}}
 if(alertBadge){alertBadge.textContent=unreadPlatformNotices>99?'99+':String(unreadPlatformNotices);alertBadge.hidden=!unreadPlatformNotices}
 const messageButton=$('topbar-messages');
 if(messageButton)messageButton.onclick=()=>{tab='messages';closeMobileNav();drawNav();render()};
}
async function refreshUnreadCounts(){
 if(!session?.user?.id)return;
 try{
  const {data,error}=await db.functions.invoke('academia-messages',{body:{action:'unread'}});
  if(error||data?.error)throw error||new Error(data?.error);
  const next=Number(data?.unread_total||0),previous=unreadTotal;
  unreadBySender=data?.unread_by_sender||{};
  if(next>previous){
   const prefs=academySettings?.notifications||DEFAULT_ACADEMY_SETTINGS.notifications;
   if(prefs.vibration&&navigator.vibrate)navigator.vibrate(60);
   if(academySettings?.messages?.soundNotifications){try{const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(AudioContextClass){const audio=new AudioContextClass(),osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=740;gain.gain.setValueAtTime(0.0001,audio.currentTime);gain.gain.exponentialRampToValueAtTime(0.08,audio.currentTime+0.02);gain.gain.exponentialRampToValueAtTime(0.0001,audio.currentTime+0.18);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+0.2);osc.onended=()=>audio.close()}}catch{}}
   if(prefs.browserAlerts&&document.hidden&&'Notification' in window&&Notification.permission==='granted'){
    try{new Notification(academySettings?.profile?.academyName||'أكاديميا',{body:'لديك '+(next-previous)+' رسالة جديدة.',icon:'/icons/icon.svg',tag:'academia-message-'+Date.now()})}catch{}
   }
  }
  if(next!==previous){unreadTotal=next;drawNav()}
 }catch(e){console.warn('Unread message refresh failed:',e.message)}
}
function startUnreadRefresh(){if(unreadRefreshTimer)clearInterval(unreadRefreshTimer);void refreshUnreadCounts();unreadRefreshTimer=setInterval(()=>{if(!document.hidden&&session?.user?.id)void refreshUnreadCounts()},15000)}
function table(rows,kind){if(!rows.length)return '<p class="empty-row">لا توجد سجلات حتى الآن</p>';const manage=kind==='attendance'?can('manage_attendance'):can('manage_payments');let heads=kind==='attendance'?'<th>الطالب</th><th>التاريخ</th><th>الحالة</th>':'<th>الطالب</th><th>التاريخ</th><th>المبلغ</th><th>ملاحظة</th>';if(manage)heads+='<th>إجراءات</th>';let body=rows.map(r=>{let student=students.find(s=>s.id===r.student_id),name=student?.name||'طالب';const actions=manage?'<td><button class="text-button" data-record-edit="'+kind+'" data-record-id="'+r.id+'">تعديل</button> <button class="text-button danger-action" data-record-delete="'+kind+'" data-record-id="'+r.id+'">حذف</button>'+(kind==='attendance'?(student?.guardian_phone?'<br><a class="text-button whatsapp-action" target="_blank" rel="noopener noreferrer" href="'+whatsAppFollowupUrl(student,r)+'">واتساب ولي الأمر</a>':'<br><small class="muted">لا يوجد رقم ولي أمر</small>'):'')+'</td>':'';return kind==='attendance'?'<tr><td>'+esc(name)+'</td><td>'+dateText(r.session_date)+'</td><td><span class="status '+(r.status==='حاضر'?'good':r.status==='غائب'?'bad':'warn')+'">'+esc(r.status)+'</span></td>'+actions+'</tr>':'<tr><td>'+esc(name)+'</td><td>'+dateText(r.paid_at)+'</td><td><b>'+money(r.amount)+'</b></td><td>'+esc(r.note||'—')+'</td>'+actions+'</tr>'}).join('');return '<div class="table-wrap"><table><thead><tr>'+heads+'</tr></thead><tbody>'+body+'</tbody></table></div>'}
async function recordQuickPayment(studentId,button){
 if(!can('manage_payments')){msg('ليست لديك صلاحية تسجيل المدفوعات.');return}
 const student=students.find(item=>item.id===studentId);
 if(!student)return;
 const suggested=Number(student.monthly_fee||0);
 const entered=await uiPrompt('اكتب المبلغ الذي دفعه '+student.name+' بالجنيه. يمكنك تعديل الرسوم الافتراضية:',suggested>0?String(suggested):'');
 if(entered===null)return;
 const amount=Number(String(entered).trim().replace(',','.'));
 if(!Number.isFinite(amount)||amount<=0){msg('اكتب مبلغًا صحيحًا أكبر من صفر.');return}
 if(button){button.disabled=true;button.textContent='جارٍ التسجيل…'}
 try{
  await run(db.from('payments').insert({student_id:student.id,owner_id:ownerId||session.user.id,amount,paid_at:localDate(),note:'تسجيل سريع من قائمة الطلاب'}));
  await load(true);
  msg('تم تسجيل دفعة '+money(amount)+' للطالب '+student.name+'.');
 }catch(error){msg('تعذر تسجيل الدفعة: '+error.message)}
 finally{if(button?.isConnected){button.disabled=false;button.textContent='＋ تسجيل دفع'}}
}
function fillAcademyTemplate(template,values={}){let text=String(template||'');for(const [key,value] of Object.entries(values))text=text.replace(new RegExp('{{'+key+'}}','g'),String(value??''));return text.replace(/\s{2,}/g,' ').trim()}
function whatsAppFollowupUrl(student,record){let phone=String(student?.guardian_phone||'').replace(/[^0-9+]/g,'');if(/^01[0125]\d{8}$/.test(phone))phone='20'+phone.slice(1);phone=phone.replace(/\D/g,'');if(!phone)return '#';const status=record.status||'الحضور';const template=academySettings?.messages?.templates?.attendance||DEFAULT_ACADEMY_SETTINGS.messages.templates.attendance;let text=fillAcademyTemplate(template,{academy:academySettings?.profile?.academyName||'أكاديميا',student:student.name,status,date:record.session_date,session:record.session_name||'الجلسة الأولى',amount:record.amount||''});const signature=academySettings?.messages?.signature;if(signature)text+='\n'+signature;return 'https://wa.me/'+phone+'?text='+encodeURIComponent(text)}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderSharedRoleOverview(total,present,paidStudentsThisMonth){
 const today=localDate();
 const todayRows=attendance.filter(x=>String(x.session_date||'').slice(0,10)===today);
 const presentToday=todayRows.filter(x=>x.status==='حاضر').length;
 const absentToday=todayRows.filter(x=>x.status==='غائب').length;
 const presentTotal=attendance.filter(x=>x.status==='حاضر').length;
 const showPayments=role==='guardian'||can('view_payments')||can('manage_payments');
 const showAttendance=role==='student'||role==='guardian'||can('view_attendance')||can('manage_attendance');
 const displayName=role==='supervisor'?(supervisor?.supervisor_name||session?.user?.user_metadata?.full_name||session?.user?.email||'المشرف'):(session?.user?.user_metadata?.full_name||session?.user?.user_metadata?.name||session?.user?.email||'حساب أكاديميا');
 const roleNames={supervisor:'المشرف',student:'الطالب',guardian:'ولي الأمر',visitor:'حساب جديد'};
 $('user-email').textContent=displayName;$('role-label').textContent=roleNames[role]||'حساب أكاديميا';
 const icons={
  fee:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18M7 15h3M16 14h.01M7 3h10"/></svg>',
  attendance:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2.8 20c.4-3.7 2.6-5.5 6.2-5.5 2 0 3.4.5 4.5 1.6M16 17l2 2 4-4"/></svg>',
  students:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2 20c.4-3.8 2.7-5.7 7-5.7 2.5 0 4.4.7 5.5 2.2M16 5h5M18.5 2.5v5M16 13.5l2 2 4-4"/></svg>',
  records:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>'
 };
 const canOpen=target=>target==='attendance'?(role==='student'||role==='guardian'||can('view_attendance')||can('manage_attendance')):target==='payments'?(role==='guardian'||can('view_payments')||can('manage_payments')):target==='students'?(role==='owner'||can('view_students')||can('manage_students')):target==='messages'?role!=='visitor':false;
 const metric=(tone,icon,label,value,note,target)=>{
  const action=target&&canOpen(target)?'<button type="button" class="owner-metric-link" data-shared-tab="'+target+'"><span>عرض التفاصيل</span><b aria-hidden="true">←</b></button>':'<div class="owner-metric-link owner-metric-link-static"><span>ملخص الحساب</span><b aria-hidden="true">✓</b></div>';
  return '<article class="owner-metric-card tone-'+tone+'"><div class="owner-metric-main"><div class="owner-metric-copy"><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div><div class="owner-metric-icon">'+icon+'</div></div>'+action+'</article>';
 };
 let title='تابع تقدمك أولًا بأول',subtitle='كل بيانات حسابك ومتابعتك في لوحة واحدة',welcome='مرحبًا بك، '+displayName;
 let cards=[];
 if(role==='supervisor'){
  title='لوحة متابعة المشرف';subtitle='ملخص الطلاب والحضور والمهام المسندة إليك';
  cards=[['students',icons.students,'الطلاب المتاحون',students.length,'طالب ضمن صلاحياتك','students'],['attendance',icons.attendance,'الحضور اليوم',presentToday,'سجل حضور اليوم','attendance'],['paid',icons.records,'غياب اليوم',absentToday,'طالب يحتاج للمتابعة','attendance'],['fees',icons.fee,'سجلات الحضور',showAttendance?attendance.length:0,'سجل متاح لك','attendance']];
 }else if(role==='guardian'){
  title='متابعة الأبناء في مكان واحد';subtitle='الحضور والملفات والمدفوعات المرتبطة بحسابك';
  cards=[['students',icons.students,'الأبناء المرتبطون',students.length,'ملف طالب مرتبط',null],['attendance',icons.attendance,'مرات الحضور',presentTotal,'سجل حضور','attendance'],['fees',icons.fee,'إجمالي المدفوعات',esc(money(total)),'جنيه مصري','payments'],['paid',icons.records,'المدفوعات المسجلة',payments.length,'عملية دفع','payments']];
 }else if(role==='student'){
  const groupName=groups.find(x=>x.id===students[0]?.group_id)?.name||'غير محددة';
  title='ملفك الدراسي ومتابعتك';subtitle='راجع حضورك وبيانات ملفك الدراسي من مكان واحد';
  cards=[['students',icons.students,'ملفاتك المرتبطة',students.length,'ملف طالب',null],['attendance',icons.attendance,'مرات الحضور',presentTotal,'سجل حضور','attendance'],['paid',icons.records,'سجلات الحضور',attendance.length,'سجل متاح لك','attendance'],['fees',icons.fee,'المجموعة',esc(groupName),'المجموعة الدراسية',null]];
 }else{
  title='حسابك جاهز للبدء';subtitle='سيظهر محتوى الأكاديمية هنا بعد ربط حسابك بملف الطالب';welcome='مرحبًا بك في أكاديميا';
  cards=[['students',icons.students,'الملفات المرتبطة','0','لا يوجد ملف مرتبط بعد',null],['attendance',icons.attendance,'سجلات الحضور','0','تظهر بعد ربط الملف',null],['fees',icons.fee,'حالة الحساب','جاهز','تم إنشاء الحساب',null],['paid',icons.records,'الخطوة التالية','ربط الملف','تواصل مع إدارة الأكاديمية',null]];
 }
 const base=Math.max(1,students.length||attendance.length);
 const presentAngle=Math.min(360,(role==='visitor'?0:presentTotal)/base*360);
 const absentAngle=Math.min(360,presentAngle+Math.min(360-presentAngle,(role==='visitor'?0:absentToday)/base*360));
 const profileRows=students.slice(0,4).map(st=>{
  const photo=getStudentPhotoUrl(st),letter=String(st.name||'؟').trim().charAt(0)||'؟';
  return '<div class="owner-overview-message-row"><span class="owner-message-avatar">'+(photo?'<img src="'+esc(photo)+'" alt="">':esc(letter))+'</span><div class="owner-message-copy"><div><b>'+esc(st.name||'طالب')+'</b></div><small>الكود: '+esc(st.code||'—')+'</small><p>المجموعة: '+esc(groups.find(g=>g.id===st.group_id)?.name||'غير محددة')+'</p></div></div>';
 }).join('');
 const attendanceRows=showAttendance?attendance.slice(0,4).map(row=>{
  const st=students.find(x=>x.id===row.student_id);
  return '<div class="owner-overview-message-row"><span class="owner-message-avatar">'+(row.status==='حاضر'?'✓':'•')+'</span><div class="owner-message-copy"><div><b>'+esc(st?.name||'سجل حضور')+'</b><time>'+esc(dateText(row.session_date))+'</time></div><small>'+esc(row.status||'غير محدد')+'</small><p>'+esc(row.session_name||'متابعة الحضور')+'</p></div></div>';
 }).join(''):'';
 const paymentRows=showPayments?payments.slice(0,4).map(p=>{
  const st=students.find(x=>x.id===p.student_id);
  return '<div class="owner-payment-row"><div class="owner-payment-date">'+esc(dateText(p.paid_at))+'</div><div class="owner-payment-person"><b>'+esc(st?.name||'الطالب')+'</b><small>'+esc(p.note||'رسوم دراسية')+'</small></div><strong>'+esc(money(p.amount))+'</strong><span class="owner-payment-check">✓</span></div>';
 }).join(''):'';
 const detailTitle=showPayments?'المدفوعات الأخيرة':role==='visitor'?'حالة الحساب':'الملفات المرتبطة';
 const detailSubtitle=showPayments?'أحدث عمليات الدفع المسجلة':role==='visitor'?'خطوتك التالية للبدء':'الطلاب المرتبطون بحسابك';
 const detailRows=showPayments?(paymentRows||'<p class="owner-empty">لا توجد مدفوعات مسجلة.</p>'):(role==='visitor'?'<div class="owner-account-ready"><b>حسابك جاهز</b><p>اطلب من إدارة الأكاديمية ربط حسابك بملف الطالب حتى تظهر بياناتك.</p></div>':(profileRows||'<p class="owner-empty">لا توجد ملفات مرتبطة بهذا الحساب.</p>'));
 const attendanceTitle=role==='supervisor'?'سجلات الحضور للمتابعة':role==='student'?'سجل حضورك':'آخر سجلات الحضور';
 $('content').innerHTML=
  '<section class="owner-dashboard-layout">'+
   '<div class="owner-welcome"><div class="owner-welcome-copy"><p>'+esc(roleNames[role]||'أكاديميا')+'</p><h2>'+esc(title)+'</h2><span>'+esc(subtitle)+'</span></div><div class="owner-welcome-mark" aria-hidden="true"><span>ACADEMIA</span></div></div>'+
   '<div class="owner-metrics">'+cards.map(c=>metric(c[0],c[1],c[2],c[3],c[4],c[5])).join('')+'</div>'+
   '<div class="owner-lower-grid">'+
    '<section class="owner-widget owner-quick-widget"><div class="owner-widget-heading"><div><h3>إحصائيات سريعة</h3><p>ملخص المتابعة</p></div><span class="owner-widget-icon">'+icons.records+'</span></div><div class="owner-donut-wrap"><div class="owner-donut" style="--present-angle:'+presentAngle+'deg;--absent-angle:'+absentAngle+'deg"><div><strong>'+(role==='visitor'?'—':students.length||attendance.length)+'</strong><span>'+(role==='visitor'?'بانتظار الربط':role==='student'?'ملفاتك':role==='guardian'?'الأبناء':'الطلاب')+'</span></div></div></div><div class="owner-legend"><div><span><i class="legend-present"></i>مرات الحضور</span><b>'+(role==='visitor'?0:presentTotal)+'</b></div><div><span><i class="legend-absent"></i>غياب اليوم</span><b>'+(role==='visitor'?0:absentToday)+'</b></div><div><span><i class="legend-total"></i>سجلات الحضور</span><b>'+(role==='visitor'?0:attendance.length)+'</b></div></div><div class="owner-widget-link owner-widget-link-static">تحديث حسب صلاحيات حسابك</div></section>'+
    '<section class="owner-widget owner-payments-widget"><div class="owner-widget-heading"><div><h3>'+detailTitle+'</h3><p>'+detailSubtitle+'</p></div><span class="owner-widget-icon">'+icons.fee+'</span></div><div class="owner-payment-list owner-shared-detail-list">'+detailRows+'</div><button type="button" class="owner-widget-link" data-shared-tab="'+(showPayments?'payments':canOpen('students')?'students':'overview')+'">'+(showPayments?'عرض المدفوعات':canOpen('students')?'عرض الطلاب':'العودة للرئيسية')+' <b aria-hidden="true">←</b></button></section>'+
    '<section class="owner-widget owner-messages-widget"><div class="owner-widget-heading"><div><h3>'+attendanceTitle+'</h3><p>آخر التحديثات المسجلة في حسابك</p></div><span class="owner-widget-icon">'+icons.attendance+'</span></div><div class="owner-overview-message-list">'+(attendanceRows||'<p class="owner-empty">'+(role==='visitor'?'ستظهر سجلاتك بعد ربط حسابك.':'لا توجد سجلات حديثة حتى الآن.')+'</p>')+'</div><button type="button" class="owner-widget-link" data-shared-tab="'+(showAttendance?'attendance':'overview')+'">'+(showAttendance?'عرض سجل الحضور':'ملخص الحساب')+' <b aria-hidden="true">←</b></button></section>'+
   '</div>'+
   (role==='visitor'?'<section class="owner-visitor-actions"><button type="button" id="visitor-signout" class="owner-widget-link">تسجيل الخروج</button></section>':'')+
  '</section>';
 $('content').querySelectorAll('[data-shared-tab]').forEach(button=>button.onclick=()=>{
  const target=button.dataset.sharedTab;if(target==='overview')return;
  tab=target;closeMobileNav();drawNav();render();
 });
 const signout=$('visitor-signout');if(signout)signout.onclick=async()=>{await db.auth.signOut({scope:'local'})};
}
function renderOwnerOverview(total,present,paidStudentsThisMonth){
 const month=localDate().slice(0,7);
 const monthPayments=payments.filter(p=>String(p.paid_at||'').slice(0,7)===month);
 const monthCollected=monthPayments.reduce((sum,p)=>sum+Number(p.amount||0),0);
 const todayRows=attendance.filter(a=>String(a.session_date||'').slice(0,10)===localDate());
 const presentToday=todayRows.filter(a=>a.status==='حاضر').length;
 const absentToday=todayRows.filter(a=>a.status==='غائب').length;
 const baseCount=Math.max(1,students.length);
 const presentAngle=Math.min(360,presentToday/baseCount*360);
 const absentAngle=Math.min(360,presentAngle+Math.min(360-presentAngle,absentToday/baseCount*360));
 const displayName=academySettings?.profile?.displayName||'مدير الأكاديمية';
 $('user-email').textContent=displayName;$('role-label').textContent='المالك';
 const metric=(tone,icon,label,value,note,target)=>'<article class="owner-metric-card tone-'+tone+'"><div class="owner-metric-main"><div class="owner-metric-copy"><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div><div class="owner-metric-icon">'+icon+'</div></div><button type="button" class="owner-metric-link" data-owner-tab="'+target+'"><span>عرض التفاصيل</span><b aria-hidden="true">←</b></button></article>';
 const feeIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18M7 15h3M16 14h.01M7 3h10"/></svg>';
 const attendanceIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2.8 20c.4-3.7 2.6-5.5 6.2-5.5 2 0 3.4.5 4.5 1.6M16 17l2 2 4-4"/></svg>';
 const studentIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2 20c.4-3.8 2.7-5.7 7-5.7 2.5 0 4.4.7 5.5 2.2M16 5h5M18.5 2.5v5M16 13.5l2 2 4-4"/></svg>';
 const paidIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5h15a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3v-9a2 2 0 0 1 3-3h13"/><path d="M2 10h19v3.5h-4a2 2 0 0 0 0 4h4M7 14h3"/></svg>';
 const paymentRows=payments.slice(0,4).map(p=>{
  const student=students.find(s=>s.id===p.student_id);
  return '<div class="owner-payment-row"><div class="owner-payment-date">'+esc(dateText(p.paid_at))+'</div><div class="owner-payment-person"><b>'+esc(student?.name||'طالب')+'</b><small>'+esc(p.note||'رسوم دراسية')+'</small></div><strong>'+esc(money(p.amount))+'</strong><span class="owner-payment-check" aria-label="مسجل">✓</span></div>';
 }).join('');
 $('content').innerHTML=
  '<section class="owner-dashboard-layout">'+
   '<div class="owner-welcome"><div class="owner-welcome-copy"><p>مرحبًا بك، '+esc(displayName)+'</p><h2>كل تفاصيل السنتر في نظرة واحدة</h2><span>إدارة منظمة للحضور والرسوم وبيانات الطلاب</span></div><div class="owner-welcome-mark" aria-hidden="true"><span>ACADEMIA</span></div></div>'+
   '<div class="owner-metrics">'+
    metric('fees',feeIcon,'تحصيل هذا الشهر',esc(money(monthCollected)),'جنيه مصري','payments')+
    metric('attendance',attendanceIcon,'الحضور اليوم',String(presentToday),'سجل حضور اليوم','attendance')+
    metric('students',studentIcon,'إجمالي الطلاب',String(students.length),'طالب مسجل','students')+
    metric('paid',paidIcon,'طلاب دفعوا هذا الشهر',String(paidStudentsThisMonth),'طالب دفع مرة أو أكثر','payments')+
   '</div>'+
   '<div class="owner-lower-grid">'+
    '<section class="owner-widget owner-quick-widget"><div class="owner-widget-heading"><div><h3>إحصائيات سريعة</h3><p>ملخص الحضور اليوم</p></div><span class="owner-widget-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9h4v10M10 19V4h4v15M16 19v-7h4v7"/></svg></span></div><div class="owner-donut-wrap"><div class="owner-donut" style="--present-angle:'+presentAngle+'deg;--absent-angle:'+absentAngle+'deg"><div><strong>'+students.length+'</strong><span>إجمالي الطلاب</span></div></div></div><div class="owner-legend"><div><span><i class="legend-present"></i>حضور اليوم</span><b>'+presentToday+'</b></div><div><span><i class="legend-absent"></i>غياب اليوم</span><b>'+absentToday+'</b></div><div><span><i class="legend-total"></i>إجمالي الطلاب</span><b>'+students.length+'</b></div></div><button type="button" class="owner-widget-link" data-owner-tab="attendance">عرض تقرير الحضور الكامل <b aria-hidden="true">←</b></button></section>'+
    '<section class="owner-widget owner-payments-widget"><div class="owner-widget-heading"><div><h3>المدفوعات الأخيرة</h3><p>أحدث عمليات التحصيل المسجلة</p></div><span class="owner-widget-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M3 9h18M7 15h4"/></svg></span></div><div class="owner-payment-list">'+(paymentRows||'<p class="owner-empty">لا توجد مدفوعات مسجلة حتى الآن.</p>')+'</div><button type="button" class="owner-widget-link" data-owner-tab="payments">عرض كل المدفوعات <b aria-hidden="true">←</b></button></section>'+
    '<section class="owner-widget owner-messages-widget"><div class="owner-widget-heading"><div><h3>آخر الرسائل</h3><p>أحدث المحادثات داخل الأكاديمية</p></div><span class="owner-widget-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-5.2A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01"/></svg></span></div><div id="owner-overview-message-list" class="owner-overview-message-list"><p class="owner-empty">جار تحميل أحدث الرسائل…</p></div><button type="button" class="owner-widget-link" data-owner-tab="messages">عرض كل الرسائل <b aria-hidden="true">←</b></button></section>'+
   '</div>'+
  '</section>';
 $('content').querySelectorAll('[data-owner-tab]').forEach(button=>button.onclick=()=>{tab=button.dataset.ownerTab;closeMobileNav();drawNav();render()});
 void loadOwnerOverviewMessages();
}
async function loadOwnerOverviewMessages(){
 if(role!=='owner'||tab!=='overview')return;
 const root=$('owner-overview-message-list');
 if(!root)return;
 try{
  const {data,error}=await db.functions.invoke('academia-messages',{body:{action:'owner_inbox',offset:0}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  const rows=Array.isArray(data?.messages)?data.messages.slice(0,4):[];
  root.innerHTML=rows.length?rows.map(item=>{
   const stamp=item.created_at?new Date(item.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}):'';
   const person=item.sender_name||'حساب أكاديميا';
   const roleLabel=({owner:'الإدارة',supervisor:'المشرف',student:'الطالب',guardian:'ولي الأمر'}[item.sender_role]||'حساب');
   return '<article class="owner-overview-message-row"><span class="owner-message-avatar">'+esc(String(person).trim().charAt(0)||'؟')+'</span><div class="owner-message-copy"><div><b>'+esc(person)+'</b><time>'+esc(stamp)+'</time></div><small>'+esc(roleLabel)+(item.student_name?' · '+esc(item.student_name):'')+'</small><p>'+esc(item.body||'')+'</p></div></article>';
  }).join(''):'<p class="owner-empty">لا توجد رسائل حديثة حتى الآن.</p>';
 }catch(error){
  root.innerHTML='<p class="owner-empty owner-message-error">تعذر تحميل الرسائل الآن. افتح قسم الرسائل للمحاولة مرة أخرى.</p>';
  console.warn('Owner dashboard messages unavailable:',error.message);
 }
}

async function render(){$('dashboard').classList.toggle('owner-overview-active',tab==='overview');if(role==='visitor'){$('page-title').textContent='نظرة عامة';renderSharedRoleOverview(0,0,0);return;}$('dashboard').classList.toggle('owner-overview-active',tab==='overview');const title={overview:role==='owner'?'نظرة عامة':'ملخص الحساب',supervisors:'إدارة المشرفين',students:'إدارة الطلاب',groups:'مجموعات الطلاب',attendance:'الحضور والغياب',payments:'المدفوعات',portals:'حسابات البوابة',messages:'الرسائل والمحادثات',alerts:'الإنذارات والتنبيهات','ai-import':'المساعد الذكي',settings:'إعدادات أكاديميا'};$('page-title').textContent=title[tab]||'لوحة التحكم';if(tab!=='attendance'&&activeAttendanceScanner)void stopAttendanceCamera();if(tab!=='messages'&&messageRefreshTimer){clearInterval(messageRefreshTimer);messageRefreshTimer=null;}const total=payments.reduce((a,p)=>a+Number(p.amount||0),0),present=attendance.filter(a=>a.status==='حاضر').length,paidStudentsThisMonth=new Set(payments.filter(p=>String(p.paid_at||'').slice(0,7)===localDate().slice(0,7)&&p.student_id).map(p=>p.student_id)).size;
if(tab==='appearance'&&(role==='student'||role==='guardian'||role==='supervisor')){
 const presets=[['blue','أزرق عصري','light'],['green','أخضر هادئ','light'],['violet','بنفسجي أنيق','light'],['midnight','داكن احترافي','dark'],['gold','أبيض وذهبي','light']];
 const current=localStorage.getItem('academia-portal-skin')||'blue';
 $('content').innerHTML='<section class="panel"><div class="panel-heading"><div><h2>المظهر والثيمات</h2><p>اختَر الشكل المناسب لحسابك. التغيير يظهر على جهازك فقط ولا يؤثر على حسابات الآخرين.</p></div></div><div class="theme-preset-grid">'+presets.map(([id,label])=>'<button type="button" class="theme-preset '+(id===current?'active':'')+'" data-portal-skin="'+id+'"><span class="theme-preset-preview preset-'+id+'"><i></i><i></i><i></i></span><b>'+label+'</b></button>').join('')+'</div></section>';
 $('content').querySelectorAll('[data-portal-skin]').forEach(button=>button.onclick=()=>{
  const skin=button.dataset.portalSkin,mode=skin==='midnight'?'dark':'light';
  localStorage.setItem('academia-portal-skin',skin);
  document.documentElement.dataset.skin=skin;
  document.documentElement.dataset.accent=({blue:'blue',green:'teal',violet:'violet',midnight:'blue',gold:'amber'})[skin]||'blue';
  document.documentElement.dataset.skin=skin;
  document.documentElement.dataset.accent=({blue:'blue',green:'teal',violet:'violet',midnight:'blue',gold:'amber'})[skin]||'blue';
  applyTheme(mode);
  $('content').querySelectorAll('[data-portal-skin]').forEach(x=>x.classList.toggle('active',x===button));
 });
}
if(tab==='settings'&&role==='supervisor'){
 const skin=localStorage.getItem('academia-portal-skin')||'blue';
 const labels={blue:'أزرق عصري',green:'أخضر هادئ',violet:'بنفسجي أنيق',midnight:'داكن احترافي',gold:'أبيض وذهبي'};
 $('content').innerHTML='<section class="panel"><div class="panel-heading"><div><h2>إعدادات حساب المشرف</h2><p>إعدادات شخصية على هذا الجهاز، ولا تغيّر إعدادات الأكاديمية أو صلاحياتك.</p></div></div><div class="settings-actions"><button class="btn secondary" id="supervisor-theme-btn">🌗 تبديل الوضع الفاتح والداكن</button><button class="btn secondary" id="supervisor-design-btn">🎨 تخصيص المظهر — '+esc(labels[skin]||labels.blue)+'</button></div><p class="muted">إعدادات الأكاديمية الرئيسية وإدارة الصلاحيات تظل متاحة للمالك فقط.</p></section>';
 $('supervisor-theme-btn').onclick=()=>{const mode=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(mode);localStorage.setItem('academia-theme',mode)};
 $('supervisor-design-btn').onclick=()=>{tab='appearance';drawNav();render()};
}
if(tab==='settings'&&role==='owner'){
 const s=mergeAcademySettings(academySettings),p=s.profile,a=s.appearance,m=s.messages,d=s.defaults;
 $('content').innerHTML=`<div class="settings-page">
  <div class="settings-intro"><div><p class="eyebrow">مركز التحكم</p><h2>إعدادات أكاديميا</h2><p>تحكم في هوية الأكاديمية والمظهر والرسائل والتنبيهات والأمان من مكان واحد.</p></div><span class="settings-saved-mark">⚙ إعدادات الحساب</span></div>
  <nav id="settings-tabs" class="settings-tabs" aria-label="أقسام الإعدادات"><button type="button" data-settings-jump="settings-identity">⚙️ عام وهوية</button><button type="button" data-settings-jump="settings-appearance">🎨 المظهر</button><button type="button" data-settings-jump="settings-messages">✉️ الرسائل</button><button type="button" data-settings-jump="settings-notifications">🔔 التنبيهات</button><button type="button" data-settings-jump="settings-defaults">🎓 الطلاب والحضور</button><button type="button" data-settings-jump="settings-security">🔐 الأمان</button><button type="button" data-settings-jump="settings-data">💾 البيانات والنسخ الاحتياطي</button></nav>
  <form id="academy-settings-form" class="settings-form">
   <section id="settings-identity" class="settings-card">
    <div class="settings-section-head"><span class="settings-section-icon">▣</span><div><h3>هوية الأكاديمية والحساب</h3><p>الاسم الذي يظهر في القائمة والتذييل وملفات التواصل.</p></div></div>
    <div class="settings-fields">
     <label>اسم الأكاديمية<input name="academyName" maxlength="80" required value="${esc(p.academyName)}" placeholder="أكاديميا"></label>
     <label>اسم صاحب الحساب<input name="displayName" maxlength="80" value="${esc(p.displayName)}" placeholder="الاسم الظاهر في الحساب"></label>
     <label>هاتف التواصل<input name="contactPhone" type="tel" maxlength="25" value="${esc(p.contactPhone)}" placeholder="01xxxxxxxxx"></label>
     <label>رقم واتساب الدعم الموحد<input name="whatsappSupportPhone" type="tel" value="+201011960156" dir="ltr" readonly><small>هذا الرقم موحّد لجميع المعلمين والمعلمات والطلاب والطالبات وأولياء الأمور، ولا يتغير حسب الأكاديمية.</small></label>
     <label>عنوان الأكاديمية<input name="address" maxlength="180" value="${esc(p.address)}" placeholder="المدينة أو العنوان المختصر"></label>
     <label class="settings-span-2">رابط شعار الأكاديمية<input name="logoUrl" type="url" maxlength="500" value="${esc(p.logoUrl||'')}" placeholder="https://example.com/logo.png"><small>اتركه فارغًا لاستخدام الشعار الافتراضي. استخدم رابط صورة HTTPS.</small></label>
     <label class="settings-readonly">بريد تسجيل الدخول<input value="${esc(session?.user?.email||'')}" readonly><small>تغيير البريد يحتاج خطوة تحقق منفصلة من الحساب.</small></label>
    </div>
   </section>
   <section id="settings-appearance" class="settings-card">
    <div class="settings-section-head"><span class="settings-section-icon">◐</span><div><h3>المظهر والتصميم</h3><p>اختَر شكل الواجهة وحجم الخط وكثافة العناصر.</p></div></div>
    <div class="settings-fields">
      <input type="hidden" name="skin" value="${esc(a.skin||'blue')}">
      <div class="settings-span-2"><div class="theme-presets-heading"><b>ثيمات أكاديميا</b><small>اختر تصميمًا جاهزًا، وسيتم تطبيقه على الواجهة بالكامل.</small></div><div class="theme-preset-grid" role="group" aria-label="اختيار ثيم الواجهة">
       <button type="button" class="theme-preset ${a.skin==='blue'?'active':''}" data-theme-preset="blue"><span class="theme-preset-preview preset-blue"><i></i><i></i><i></i></span><b>1. أزرق عصري</b><small>واضح وعملي</small></button>
       <button type="button" class="theme-preset ${a.skin==='green'?'active':''}" data-theme-preset="green"><span class="theme-preset-preview preset-green"><i></i><i></i><i></i></span><b>2. أخضر هادئ</b><small>مريح للعين</small></button>
       <button type="button" class="theme-preset ${a.skin==='violet'?'active':''}" data-theme-preset="violet"><span class="theme-preset-preview preset-violet"><i></i><i></i><i></i></span><b>3. بنفسجي أنيق</b><small>عصري وناعم</small></button>
       <button type="button" class="theme-preset ${a.skin==='midnight'?'active':''}" data-theme-preset="midnight"><span class="theme-preset-preview preset-midnight"><i></i><i></i><i></i></span><b>4. داكن احترافي</b><small>كحلي مريح</small></button>
       <button type="button" class="theme-preset ${a.skin==='gold'?'active':''}" data-theme-preset="gold"><span class="theme-preset-preview preset-gold"><i></i><i></i><i></i></span><b>5. أبيض وذهبي</b><small>هادئ وفخم</small></button>
      </div></div>
      <label>الوضع<select name="theme"><option value="light" ${a.theme==='light'?'selected':''}>فاتح</option><option value="dark" ${a.theme==='dark'?'selected':''}>داكن</option></select></label>
     <label>اللون الأساسي<select name="accent"><option value="violet" ${a.accent==='violet'?'selected':''}>بنفسجي</option><option value="blue" ${a.accent==='blue'?'selected':''}>أزرق</option><option value="teal" ${a.accent==='teal'?'selected':''}>تركواز</option><option value="rose" ${a.accent==='rose'?'selected':''}>وردي</option><option value="amber" ${a.accent==='amber'?'selected':''}>ذهبي</option></select></label>
     <label>حجم الخط<select name="fontSize"><option value="small" ${a.fontSize==='small'?'selected':''}>صغير</option><option value="normal" ${a.fontSize==='normal'?'selected':''}>متوسط</option><option value="large" ${a.fontSize==='large'?'selected':''}>كبير</option></select></label>
     <label>كثافة العرض<select name="density"><option value="comfortable" ${a.density==='comfortable'?'selected':''}>مريح</option><option value="compact" ${a.density==='compact'?'selected':''}>مضغوط — صفوف أقل ارتفاعًا</option></select></label>
     <label>القائمة الجانبية<select name="sidebar"><option value="expanded" ${a.sidebar==='expanded'?'selected':''}>كاملة</option><option value="compact" ${a.sidebar==='compact'?'selected':''}>أيقونات فقط على الكمبيوتر</option></select></label>
      <label class="settings-span-2 glass-strength-field"><span>قوة الزجاج والشفافية <output id="glass-intensity-value">${Number(a.glassIntensity??34)}%</output></span><input name="glassIntensity" type="range" min="0" max="100" step="1" value="${Number(a.glassIntensity??34)}"><small>0 = مظهر هادئ شبه صلب · 100 = ضبابية زجاجية أوضح. يتغير الشكل فورًا قبل الحفظ.</small></label>
    </div>
    <div class="settings-preview"><span class="preview-dot"></span><span>معاينة اللون والمظهر</span><button type="button" id="settings-preview-theme" class="settings-preview-button">تبديل سريع</button></div>
   </section>
   <section id="settings-messages" class="settings-card">
    <div class="settings-section-head"><span class="settings-section-icon">✉</span><div><h3>إعدادات الرسائل وقوالب التواصل</h3><p>عدّل النصوص الجاهزة التي تستخدمها مع أولياء الأمور والطلاب. لا يتم إرسال شيء تلقائيًا.</p></div></div>
    <div class="settings-fields">
     <label class="settings-span-2">توقيع الرسائل<input name="messageSignature" maxlength="180" value="${esc(m.signature)}" placeholder="مع تحيات إدارة أكاديميا"></label>
     <label class="settings-span-2">رسالة متابعة الحضور<textarea name="attendanceTemplate" rows="3" maxlength="1000">${esc(m.templates.attendance)}</textarea><small>متغيرات متاحة: {{academy}}، {{student}}، {{status}}، {{date}}</small></label>
     <label class="settings-span-2">رسالة الغياب<textarea name="absenceTemplate" rows="3" maxlength="1000">${esc(m.templates.absence)}</textarea><small>متغيرات متاحة: {{academy}}، {{student}}، {{session}}، {{date}}</small></label>
     <label class="settings-span-2">تذكير الرسوم<textarea name="paymentTemplate" rows="3" maxlength="1000">${esc(m.templates.payment)}</textarea><small>متغيرات متاحة: {{academy}}، {{student}}، {{amount}}</small></label>
     <label class="settings-span-2">رسالة ترحيب<textarea name="welcomeTemplate" rows="3" maxlength="1000">${esc(m.templates.welcome)}</textarea><small>متغيرات متاحة: {{academy}}، {{student}}</small></label>
    </div>
   </section>
   <section id="settings-notifications" class="settings-card">
    <div class="settings-section-head"><span class="settings-section-icon">♧</span><div><h3>التنبيهات والإشعارات</h3><p>تحكم في مؤشرات الرسائل والتنبيهات أثناء استخدام أكاديميا.</p></div></div>
    <div class="settings-fields settings-notification-grid">
     <label class="settings-check"><span><b>عداد الرسائل غير المقروءة</b><small>إظهار عدد الرسائل الجديدة بجوار الرسائل في القائمة.</small></span><input type="checkbox" name="messageBadges" ${s.notifications.messageBadges?'checked':''}></label>
     <label class="settings-check"><span><b>اهتزاز عند وصول رسالة</b><small>يعمل إذا كان الجهاز والمتصفح يدعمان الاهتزاز.</small></span><input type="checkbox" name="vibration" ${s.notifications.vibration?'checked':''}></label>
    <label class="settings-check"><span><b>صوت الرسائل</b><small>تنبيه صوتي عند وصول رسالة جديدة.</small></span><input type="checkbox" name="soundNotifications" ${m.soundNotifications?'checked':''}></label>
     <label class="settings-check settings-span-2"><span><b>إشعارات المتصفح</b><small>إظهار تنبيه على الجهاز عند وصول رسالة جديدة والصفحة في الخلفية.</small></span><input type="checkbox" name="browserAlerts" ${s.notifications.browserAlerts?'checked':''}></label>
     <div class="settings-span-2 settings-permission-row"><span id="settings-notification-permission">${'Notification' in window?('حالة إذن المتصفح: '+Notification.permission):'هذا المتصفح لا يدعم إشعارات النظام.'}</span><button type="button" id="settings-enable-notifications" class="settings-reset-button">السماح بإشعارات المتصفح</button></div>
    </div>
   </section>
   <section id="settings-defaults" class="settings-card">
    <div class="settings-section-head"><span class="settings-section-icon">♙</span><div><h3>الإعدادات الافتراضية للطلاب والحضور</h3><p>تستخدم تلقائيًا عند إضافة طالب أو بدء تسجيل جلسة.</p></div></div>
    <div class="settings-fields">
     <label>الرسوم الشهرية الافتراضية<input name="monthlyFee" type="number" min="0" step="0.01" value="${Number(d.monthlyFee||0)}"></label>
     <label>المجموعة الافتراضية<select name="defaultGroup"><option value="">بدون مجموعة</option>${groups.map(g=>'<option value="'+esc(g.id)+'" '+(d.groupId===g.id?'selected':'')+'>'+esc(g.name)+'</option>').join('')}</select></label>
     <label>بادئة كود الطالب<input name="codePrefix" maxlength="12" pattern="[A-Za-z0-9_-]*" value="${esc(d.codePrefix)}" placeholder="J"><small>مثال: لو البادئة J، الأكواد هتكون J1 ثم J2 ثم J3 تلقائيًا.</small></label>
     <label>جلسة الحضور الافتراضية<input name="attendanceSession" maxlength="60" value="${esc(d.attendanceSession)}" placeholder="الجلسة الأولى"></label>
     <label class="settings-check"><input type="checkbox" name="autoGenerateCode" ${d.autoGenerateCode?'checked':''}> توليد كود تلقائي عند ترك خانة الكود فارغة</label>
    </div>
   </section>
   <section id="settings-data" class="settings-card"><div class="settings-section-head"><span class="settings-section-icon">💾</span><div><h3>البيانات والنسخ الاحتياطي</h3><p>احتفظ بنسخة من سجلات الأكاديمية المهمة.</p></div></div><div class="settings-fields"><div class="settings-span-2"><b>نسخة احتياطية من بيانات الأكاديمية</b><p class="muted">تنزيل نسخة من بيانات الطلاب والمجموعات والحضور والمدفوعات وفق صلاحيات حسابك.</p><button type="button" id="settings-backup-now" class="settings-save-button">تنزيل نسخة احتياطية الآن</button></div><div class="settings-span-2"><b>نصائح لحماية بياناتك</b><ul><li>لا تشارك كلمة المرور أو رموز التحقق.</li><li>استخدم كلمة مرور قوية ومختلفة.</li><li>احتفظ بالنسخة الاحتياطية في مكان آمن.</li></ul></div></div></section><div class="settings-actions"><button type="submit" class="settings-save-button">حفظ إعدادات هذا القسم</button><button type="button" id="settings-reset-defaults" class="settings-reset-button">استعادة الإعدادات الافتراضية</button></div>
   <p id="settings-status" class="settings-status" aria-live="polite">إعداداتك محفوظة في حساب الأكاديمية وتظهر على أجهزتك بعد تسجيل الدخول.</p>
  </form>
  <section id="settings-security" class="settings-card settings-security-card">
   <div class="settings-section-head"><span class="settings-section-icon">⌑</span><div><h3>أمان الحساب وتأكيد الهوية</h3><p>تغييرات البريد وكلمة المرور لا تتم بمجرد تعديل الحقول؛ يلزم تحقق من الحساب.</p></div></div>
   <div class="settings-security-block">
    <div class="settings-security-title"><b>تغيير البريد الإلكتروني</b><small>سنرسل روابط تأكيد إلى البريد الحالي والبريد الجديد. يظل بريد الدخول الحالي فعالًا حتى إتمام التأكيد.</small></div>
    <form id="settings-email-form" class="settings-fields">
     <label>البريد الحالي<input value="${esc(session?.user?.email||'')}" readonly></label>
     <label>البريد الجديد<input name="newEmail" type="email" autocomplete="email" required placeholder="name@example.com"></label>
     <label class="settings-span-2">كلمة المرور الحالية<input name="currentPassword" type="password" maxlength="72" autocomplete="current-password" required placeholder="أكد هويتك قبل طلب تغيير البريد"></label>
     <div class="settings-span-2"><button type="submit" class="settings-save-button">إرسال طلب تغيير البريد والتحقق</button></div>
     <p id="settings-email-status" class="settings-status settings-span-2" aria-live="polite">لن يتغير بريد الحساب حتى تؤكد روابط التحقق المطلوبة عبر البريد.</p>
    </form>
   </div>
   <div class="settings-security-block">
    <div class="settings-security-title"><b>تغيير كلمة المرور</b><small>أدخل كلمة المرور الحالية أولًا. لن يتم حفظ الجديدة إلا بعد قبول التحقق.</small></div>
    <form id="settings-password-form" class="settings-fields">
     <label>كلمة المرور الحالية<input name="currentPassword" type="password" maxlength="72" autocomplete="current-password" required></label>
     <label>كلمة المرور الجديدة<input name="newPassword" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
     <label>تأكيد كلمة المرور<input name="confirmPassword" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
     <div class="settings-span-2"><button type="submit" class="settings-save-button">تحقق ثم تحديث كلمة المرور</button></div>
     <p class="settings-status settings-span-2">تغيير كلمة المرور يستخدم التحقق من كلمة المرور الحالية على خادم المصادقة.</p>
    </form>
   </div>
   <div class="settings-security-block"><div class="settings-security-title"><b>الدخول بالبصمة أو مفتاح المرور</b><small>فعّل مفتاح مرور على جهازك إذا كان المتصفح يدعمه.</small></div><div class="settings-fields"><div class="settings-span-2"><button type="button" id="settings-passkey-enable" class="settings-save-button">تفعيل مفتاح المرور لهذا الجهاز</button></div></div></div>
  </section>
 </div>`;
 const form=$('academy-settings-form');
 const preview=()=>{const v=new FormData(form);const next=mergeAcademySettings({...s,profile:{academyName:v.get('academyName'),displayName:v.get('displayName'),contactPhone:v.get('contactPhone'),whatsappSupportPhone:v.get('whatsappSupportPhone'),address:v.get('address')},appearance:{theme:v.get('theme'),skin:v.get('skin'),accent:v.get('accent'),fontSize:v.get('fontSize'),density:v.get('density'),sidebar:v.get('sidebar'),glassIntensity:v.get('glassIntensity')}});document.documentElement.dataset.theme=next.appearance.theme;document.documentElement.dataset.skin=next.appearance.skin;document.documentElement.dataset.accent=next.appearance.accent;document.documentElement.dataset.fontSize=next.appearance.fontSize;document.documentElement.dataset.density=next.appearance.density;document.documentElement.dataset.sidebar=next.appearance.sidebar;applyGlassIntensity(next.appearance.glassIntensity);const out=$('glass-intensity-value');if(out)out.textContent=next.appearance.glassIntensity+'%';};
 form.querySelectorAll('select[name="theme"],select[name="accent"],select[name="fontSize"],select[name="density"],select[name="sidebar"]').forEach(el=>el.onchange=preview);
 form.elements.glassIntensity.oninput=preview;
  form.querySelectorAll('[data-theme-preset]').forEach(button=>button.onclick=()=>{const skin=button.dataset.themePreset;form.elements.skin.value=skin;form.elements.theme.value=skin==='midnight'?'dark':'light';form.elements.accent.value=({blue:'blue',green:'teal',violet:'violet',midnight:'blue',gold:'amber'})[skin]||'blue';form.querySelectorAll('[data-theme-preset]').forEach(item=>item.classList.toggle('active',item===button));preview();});
 const settingsSections=[...document.querySelectorAll('.settings-page .settings-card')];
 const showSettingsSection=id=>{settingsSections.forEach(section=>{section.hidden=section.id!==id;});$('settings-tabs').querySelectorAll('[data-settings-jump]').forEach(button=>{const active=button.dataset.settingsJump===id;button.classList.toggle('active',active);button.setAttribute('aria-current',active?'page':'false');});const actions=document.querySelector('.settings-actions');if(actions)actions.hidden=id==='settings-security'||id==='settings-data';const status=$('settings-status');if(status)status.hidden=id==='settings-security'||id==='settings-data';};
 $('settings-tabs').querySelectorAll('[data-settings-jump]').forEach(button=>button.onclick=()=>showSettingsSection(button.dataset.settingsJump));
 showSettingsSection('settings-identity');
 $('settings-backup-now').onclick=backup;
  $('settings-passkey-enable').onclick=async()=>{const button=$('settings-passkey-enable');if(!window.PublicKeyCredential){msg('هذا المتصفح أو الجهاز لا يدعم مفاتيح المرور.');return}button.disabled=true;button.textContent='جارٍ التفعيل…';try{const {error}=await db.auth.registerPasskey();if(error)throw error;msg('تم تفعيل مفتاح المرور لهذا الجهاز.')}catch(e){msg(/email_not_confirmed/i.test(String(e.message))?'أكد بريدك الإلكتروني أولًا، ثم فعّل مفتاح المرور.':e.message)}finally{button.disabled=false;button.textContent='تفعيل مفتاح المرور لهذا الجهاز'}};
 $('settings-enable-notifications').onclick=async()=>{if(!('Notification' in window)){msg('متصفحك لا يدعم إشعارات النظام.');return}try{const permission=await Notification.requestPermission();$('settings-notification-permission').textContent='حالة إذن المتصفح: '+permission;if(permission==='granted'){form.elements.browserAlerts.checked=true;msg('تم السماح بإشعارات المتصفح. اضغط حفظ كل الإعدادات لتطبيق التفضيل.')}else msg('لم يتم السماح بإشعارات المتصفح. يمكنك تفعيلها لاحقًا من إعدادات المتصفح.')}catch(e){msg('تعذر طلب إذن الإشعارات: '+e.message)}};
 $('settings-preview-theme').onclick=()=>{const el=form.elements.theme;el.value=el.value==='dark'?'light':'dark';preview()};
 form.onsubmit=lockForm(async e=>{
  e.preventDefault();const v=new FormData(form),monthlyFee=Number(v.get('monthlyFee'));
  if(!Number.isFinite(monthlyFee)||monthlyFee<0){msg('راجع قيمة الرسوم الافتراضية.');return}
  const next=mergeAcademySettings({
   profile:{academyName:String(v.get('academyName')||'').trim(),displayName:String(v.get('displayName')||'').trim(),contactPhone:String(v.get('contactPhone')||'').trim(),whatsappSupportPhone:String(v.get('whatsappSupportPhone')||'').trim(),address:String(v.get('address')||'').trim(),logoUrl:String(v.get('logoUrl')||'').trim()},
   appearance:{theme:v.get('theme'),skin:v.get('skin'),accent:v.get('accent'),fontSize:v.get('fontSize'),density:v.get('density'),sidebar:v.get('sidebar'),glassIntensity:Number(v.get('glassIntensity')||0)},
   messages:{signature:String(v.get('messageSignature')||'').trim(),soundNotifications:v.get('soundNotifications')==='on',templates:{attendance:String(v.get('attendanceTemplate')||''),absence:String(v.get('absenceTemplate')||''),payment:String(v.get('paymentTemplate')||''),welcome:String(v.get('welcomeTemplate')||'')}},
   notifications:{messageBadges:v.get('messageBadges')==='on',vibration:v.get('vibration')==='on',browserAlerts:v.get('browserAlerts')==='on'},
   defaults:{monthlyFee,groupId:String(v.get('defaultGroup')||''),codePrefix:String(v.get('codePrefix')||'ST-').trim(),attendanceSession:String(v.get('attendanceSession')||'الجلسة الأولى').trim()||'الجلسة الأولى',autoGenerateCode:v.get('autoGenerateCode')==='on'}
  });
  if(!next.profile.academyName){msg('اسم الأكاديمية مطلوب.');return}
  if(next.defaults.codePrefix&&!/^[A-Za-z0-9_-]{1,12}$/.test(next.defaults.codePrefix)){msg('بادئة الكود يجب أن تحتوي حروفًا إنجليزية أو أرقامًا أو شرطة فقط.');return}
  try{next.profile.whatsappSupportPhone='+201011960156';await saveAcademySettings(next);supportWhatsappPhone=GLOBAL_SUPPORT_WHATSAPP;$('settings-status').textContent='✓ تم حفظ الإعدادات بنجاح.';msg('تم حفظ إعدادات أكاديميا. رقم الدعم موحّد لجميع المستخدمين.')}catch(x){$('settings-status').textContent='تعذر الحفظ: '+x.message;msg(x.message)}
 });
 $('settings-reset-defaults').onclick=async()=>{if(!await uiConfirm('استعادة إعدادات المظهر والرسائل والتنبيهات والطلاب إلى الوضع الافتراضي؟ ستظل هوية الأكاديمية وبيانات التواصل كما هي.'))return;try{const defaults=mergeAcademySettings({profile:academySettings?.profile||DEFAULT_ACADEMY_SETTINGS.profile});await saveAcademySettings(defaults);msg('تمت استعادة الإعدادات الافتراضية مع الاحتفاظ بهوية الأكاديمية.');render()}catch(x){msg(x.message)}};
 $('settings-email-form').onsubmit=lockForm(async e=>{
  e.preventDefault();
  const v=new FormData(e.currentTarget),newEmail=String(v.get('newEmail')||'').trim().toLowerCase(),currentPassword=String(v.get('currentPassword')||'');
  const currentEmail=String(session?.user?.email||'').trim().toLowerCase();
  const status=$('settings-email-status');
  if(!/^\\S+@\\S+\\.\\S+$/.test(newEmail)){msg('اكتب بريدًا إلكترونيًا صحيحًا.');return}
  if(newEmail===currentEmail){msg('البريد الجديد هو نفسه البريد الحالي.');return}
  if(!currentEmail){msg('هذا الحساب لا يحتوي على بريد إلكتروني لتغييره من هذه الصفحة.');return}
  if(!currentPassword){msg('أدخل كلمة المرور الحالية لتأكيد هويتك.');return}
  try{
   const identity=session?.user;
   const credentials=identity?.email?{email:identity.email,password:currentPassword}:identity?.phone?{phone:identity.phone,password:currentPassword}:null;
   if(!credentials)throw new Error('تعذر تحديد وسيلة تسجيل الدخول لهذا الحساب.');
   const {data:verified,error:verifyError}=await db.auth.signInWithPassword(credentials);
   if(verifyError||verified?.user?.id!==identity.id)throw new Error('كلمة المرور الحالية غير صحيحة؛ لم يتم إرسال طلب تغيير البريد.');
   const {error}=await db.auth.updateUser({email:newEmail},{emailRedirectTo:window.location.origin+window.location.pathname});
   if(error)throw error;
   e.currentTarget.reset();
   status.textContent='تم إرسال طلب تغيير البريد. افتح رسائل البريد الحالي والجديد وأكمل روابط التأكيد؛ سيظل البريد القديم مستخدمًا حتى اكتمال التحقق.';
   msg('أرسلنا روابط تأكيد تغيير البريد. لم يتغير بريد الدخول بعد.');
  }catch(x){status.textContent=x.message||'تعذر إرسال طلب تغيير البريد.';msg(status.textContent)}
 });
 $('settings-password-form').onsubmit=lockForm(async e=>{
  e.preventDefault();
  const v=new FormData(e.currentTarget),currentPassword=String(v.get('currentPassword')||''),password=String(v.get('newPassword')||''),confirmPassword=String(v.get('confirmPassword')||'');
  if(currentPassword.length<1){msg('أدخل كلمة المرور الحالية.');return}
  if(password.length<6){msg('كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف. لا يوجد شرط لنوع الحروف أو الأرقام.');return}
  if(password!==confirmPassword){msg('تأكيد كلمة المرور غير مطابق.');return}
  if(password===currentPassword){msg('كلمة المرور الجديدة مطابقة للحالية. اكتب كلمة مرور مختلفة.');return}
  try{
   if(password.length>72)throw new Error('كلمة المرور يجب ألا تتجاوز 72 حرفًا.');
   const {error}=await db.auth.updateUser({password,currentPassword});
   if(error){
    if(/current password|invalid.*password|password.*incorrect/i.test(String(error.message||'')))throw new Error('كلمة المرور الحالية غير صحيحة؛ لم يتم تغيير كلمة المرور.');
    throw error;
   }
   e.currentTarget.reset();await finishPasswordChange('تم تحديث كلمة المرور بنجاح. انتهت جلسة الدخول الحالية لأمان الحساب؛ سجّل الدخول الآن بكلمة المرور الجديدة.');
  }catch(x){msg(x.message||'تعذر تحديث كلمة المرور.')}
 });
 return;
}

if(tab==='ai-import'&&role==='owner'){
 $('content').innerHTML=`<section class="panel"><div class="panel-heading"><div><h3>المساعد الذكي لاستيراد الطلاب</h3><p>حلّل صورة أو PDF أو نصًا، ثم راجع كل سجل قبل حفظه.</p></div></div>
 <form id="ai-import-form" class="form-grid ai-import-form"><label>ملف صورة أو PDF<input id="ai-import-file" type="file" accept="image/*,application/pdf"></label><label>أو الصق قائمة الطلاب<textarea id="ai-import-text" rows="5" placeholder="مثال: أحمد محمد، هاتف 010...، رسوم 300"></textarea></label><button type="submit" class="ai-primary-btn">✦ تحليل واستخراج البيانات</button></form>
 <p id="ai-import-status" class="muted" aria-live="polite">لن يتم حفظ أي طالب قبل مراجعتك والضغط على زر الحفظ.</p><div id="ai-import-results"></div></section>`;
 $('ai-import-form').onsubmit=async e=>{e.preventDefault();const status=$('ai-import-status'),file=$('ai-import-file').files[0],text=$('ai-import-text').value.trim();status.classList.remove('ai-import-error');if(!file&&!text){status.textContent='اختر ملفًا أو اكتب بيانات الطلاب أولاً.';return}if(file&&file.size>12*1024*1024){status.textContent='حجم الملف أكبر من 12 ميجابايت.';return}const btn=e.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;status.textContent='جارٍ تحليل البيانات…';try{let payload={text};if(file){const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=reject;reader.readAsDataURL(file)});payload.file={name:file.name,type:file.type,data}}const {data,error}=await db.functions.invoke('academia-ai-import',{body:payload});if(error)throw new Error(await edgeFunctionErrorText(error));if(data?.error)throw new Error(data.error);const rows=Array.isArray(data?.students)?data.students:[];if(!rows.length){status.textContent='لم يتم العثور على سجلات طلاب واضحة. جرّب ملفًا أوضح.';return}renderAIImportPreview(rows);status.textContent='تم استخراج '+rows.length+' سجلًا. راجع وعدّل البيانات قبل الحفظ.'}catch(x){status.textContent=x.message||'تعذر تحليل الملف.';status.classList.add('ai-import-error')}finally{btn.disabled=false}};
 return;
}

if(tab==='alerts'){
 $('content').innerHTML='<section class="panel platform-alerts-panel"><div class="panel-heading"><div><p class="eyebrow">مركز التنبيهات</p><h2>الإنذارات والتنبيهات</h2><p class="muted">التنبيهات المرسلة من إدارة أكاديميا إلى حسابك.</p></div><button type="button" id="refresh-platform-alerts" class="button ghost">↻ تحديث</button></div><div id="platform-alert-list"><p class="empty-row">جار تحميل التنبيهات…</p></div></section>';
 const root=$('platform-alert-list');
 try{
  const alerts=await run(db.from('platform_user_notices').select('id,title,message,severity,created_at,read_at').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(100));
  if(!alerts.length){root.innerHTML='<div class="empty-row platform-alert-empty">لا توجد تنبيهات جديدة حتى الآن.</div>'}
  else{
   const severityLabel={info:'معلومة',warning:'تحذير',critical:'إنذار مهم'};
   root.innerHTML=alerts.map(item=>{
    const className=item.severity==='critical'?'critical':item.severity==='info'?'info':'warning';
    const stamp=item.created_at?new Date(item.created_at).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}):'';
    const readStatus=item.read_at?'<span class="platform-alert-read">✓ تمت القراءة</span>':'<button type="button" class="button ghost" data-alert-read="'+esc(item.id)+'">تحديد كمقروء</button>';
    return '<article class="platform-alert-card '+className+' '+(item.read_at?'is-read':'is-unread')+'"><div class="platform-alert-card-top"><span class="platform-alert-severity">'+(severityLabel[item.severity]||'تنبيه')+'</span><time>'+esc(stamp)+'</time></div><h3>'+esc(item.title)+'</h3><p>'+esc(item.message)+'</p><div class="platform-alert-card-bottom">'+readStatus+'<button type="button" class="button danger" data-alert-delete="'+esc(item.id)+'">حذف</button></div></article>';
   }).join('');
   root.querySelectorAll('[data-alert-read]').forEach(button=>button.onclick=async()=>{
    button.disabled=true;
    try{
     await run(db.from('platform_user_notices').update({read_at:new Date().toISOString()}).eq('id',button.dataset.alertRead).eq('user_id',session.user.id));
     await refreshPlatformNoticeCount();drawNav();await render();
    }catch(error){button.disabled=false;msg('تعذر تحديث التنبيه: '+error.message)}
   });
   root.querySelectorAll('[data-alert-delete]').forEach(button=>button.onclick=async()=>{
    const id=button.dataset.alertDelete;
    if(!id||!await uiConfirm('هل تريد حذف هذا التنبيه نهائيًا؟'))return;
    button.disabled=true;button.textContent='جار الحذف…';
    try{
     await run(db.from('platform_user_notices').delete().eq('id',id).eq('user_id',session.user.id));
     await refreshPlatformNoticeCount();drawNav();await render();
     msg('تم حذف التنبيه.');
    }catch(error){
     button.disabled=false;button.textContent='حذف';
     msg('تعذر حذف التنبيه: '+error.message);
     console.error('Platform alert deletion failed:',error);
    }
   });
  }
 }catch(error){root.innerHTML='<p class="error-message">تعذر تحميل التنبيهات. حدّث الصفحة وحاول مرة أخرى.</p>';console.error('Platform alerts unavailable:',error)}
 const refresh=$('refresh-platform-alerts');if(refresh)refresh.onclick=()=>render();
 return;
}
if(tab==='overview'){if(role==='owner')renderOwnerOverview(total,present,paidStudentsThisMonth);else renderSharedRoleOverview(total,present,paidStudentsThisMonth);}if(tab==='students'&&(can('view_students')||can('manage_students'))){$('content').innerHTML=`<section class="panel"><div class="panel-heading"><div><h3>إدارة الطلاب</h3><p>إضافة ومتابعة بيانات الطلاب</p></div></div>${can('manage_students')?`<form id="student-form" class="form-grid"><label>اسم الطالب<input name="name" required></label><label>رقم الطالب<input name="student_phone" type="tel" placeholder="01xxxxxxxxx"></label><label>كود الطالب<input name="code" ${academySettings.defaults.autoGenerateCode?"":"required"} pattern="[A-Za-z0-9_-]{1,40}" placeholder="${esc((academySettings.defaults.codePrefix||"ST-")+"1")}" title="اتركه فارغًا ليُنشأ الكود التالي تلقائيًا بالتسلسل"></label><label>تاريخ الميلاد<input name="date_of_birth" type="date" max="${localDate()}"></label><label>المجموعة<select name="group_id"><option value="">بدون مجموعة</option>${groups.map(g=>`<option value="${g.id}" ${academySettings.defaults.groupId===g.id?"selected":""}>${esc(g.name)}</option>`).join('')}</select></label>${can('manage_portals')?`<label>كلمة مرور الطالب<input name="student_password" type="password" minlength="6" required autocomplete="new-password"></label>`:""}<label>اسم الأب<input name="father_name" maxlength="120"></label><label>هاتف ولي الأمر<input name="guardian_phone"></label><label>الرسوم الشهرية<input name="monthly_fee" type="number" min="0" step="0.01" value="${Number(academySettings.defaults.monthlyFee||0)}"></label>${isOwner?`<label class="student-photo-upload-label">صورة الطالب<input name="student_photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif"><small>JPG أو PNG أو WEBP أو GIF أو AVIF — حتى 5 ميجابايت</small></label>`:""}<button>＋ إضافة طالب</button></form>`:''}<div class="student-filter-bar"><input type="search" id="student-search" placeholder="🔍 ابحث بالاسم أو الكود أو الهاتف" value="${esc(studentQuery)}" autocomplete="off"><div class="student-group-chips"><button type="button" class="${studentGroupFilter===''?'on':''}" data-student-group="">الكل</button>${groups.map(g=>`<button type="button" class="${studentGroupFilter===g.id?'on':''}" data-student-group="${g.id}">${esc(g.name)}</button>`).join('')}</div></div><div class="table-wrap student-table-wrap"><table><thead><tr><th>الطالب</th><th>رقم الطالب</th><th>الكود</th><th>العمر</th><th>المجموعة</th>${isOwner?"<th>المشرف المسؤول</th>":""}<th>هاتف ولي الأمر</th><th>الرسوم الشهرية</th>${can('manage_payments')?'<th>دفع سريع</th>':''}<th>البطاقة</th>${can('manage_portals')?'<th>حساب الدخول</th>':''}${can('manage_students')?'<th>إجراءات</th>':''}</tr></thead><tbody>${visibleStudents().slice(0,studentListLimit).map(s=>`<tr><td><span class="student-table-identity">${getStudentPhotoUrl(s)?`<img src="${esc(getStudentPhotoUrl(s))}" alt="" loading="lazy">`:`<span class="student-table-avatar">${esc(String(s.name||'؟').trim().charAt(0)||'؟')}</span>`}<b>${esc(s.name)}</b></span></td><td>${esc(s.student_phone||'—')}</td><td>${esc(s.code||'—')}</td><td>${esc(ageLabel(s.date_of_birth))}</td><td>${esc(groups.find(g=>g.id===s.group_id)?.name||'—')}</td>${isOwner?`<td><select class="student-supervisor-select" data-student-supervisor="${s.id}" aria-label="المشرف المسؤول عن ${esc(s.name)}"><option value="">غير مُسند</option>${supervisors.filter(sp=>sp.active).map(sp=>`<option value="${sp.id}" ${studentSupervisorAssignments.find(a=>a.student_id===s.id)?.supervisor_id===sp.id?"selected":""}>${esc(sp.supervisor_name)}</option>`).join('')}</select></td>`:''}<td>${esc(s.guardian_phone||'—')}</td><td>${money(s.monthly_fee)}</td>${can('manage_payments')?`<td><button type="button" class="text-button quick-payment-button" data-student-quick-payment="${s.id}">＋ تسجيل دفع</button></td>`:''}<td><button class="text-button" data-student-card="${s.id}">طباعة البطاقة</button></td>${can('manage_portals')?`<td><button class="text-button" data-student-login="${s.id}">إنشاء / تغيير كلمة المرور</button></td>`:''}${can('manage_students')?`<td><button class="text-button" data-student-edit="${s.id}">تعديل</button> <button class="text-button danger-action" data-student-delete="${s.id}">حذف</button></td>`:''}</tr>`).join('')}</tbody></table></div><div class="student-mobile-cards">${visibleStudents().slice(0,studentListLimit).map(s=>`<article class="student-mobile-card"><div class="student-mobile-heading"><span class="student-mobile-person">${studentPhotoUrls[s.photo_path]?`<img src="${esc(studentPhotoUrls[s.photo_path])}" alt="" loading="lazy">`:`<span class="student-table-avatar">${esc(String(s.name||'؟').trim().charAt(0)||'؟')}</span>`}<span class="smr-text"><b>${esc(s.name)}</b><small>${esc(s.code||'—')} · ${esc(groups.find(g=>g.id===s.group_id)?.name||'بدون مجموعة')}</small></span></span><span class="smr-age">${esc(ageLabel(s.date_of_birth))}</span><i class="smr-chev" aria-hidden="true">‹</i><button type="button" class="smr-close" data-sheet-close aria-label="إغلاق">✕</button></div><div class="student-mobile-meta"><span>الكود: <b>${esc(s.code||'—')}</b></span><span>المجموعة: <b>${esc(groups.find(g=>g.id===s.group_id)?.name||'—')}</b></span>${isOwner?`<label class="student-supervisor-mobile">المشرف المسؤول<select class="student-supervisor-select" data-student-supervisor="${s.id}" aria-label="المشرف المسؤول عن ${esc(s.name)}"><option value="">غير مُسند</option>${supervisors.filter(sp=>sp.active).map(sp=>`<option value="${sp.id}" ${studentSupervisorAssignments.find(a=>a.student_id===s.id)?.supervisor_id===sp.id?"selected":""}>${esc(sp.supervisor_name)}</option>`).join('')}</select></label>`:''}<span>الهاتف: <b>${esc(s.student_phone||'—')}</b></span><span>ولي الأمر: <b>${esc(s.guardian_phone||'—')}</b></span><span>الرسوم: <b>${money(s.monthly_fee)}</b></span></div><div class="student-mobile-actions"><button class="text-button" data-student-card="${s.id}">▦ البطاقة</button>${can('manage_payments')?`<button type="button" class="text-button quick-payment-button" data-student-quick-payment="${s.id}">＋ تسجيل دفع</button>`:''}${can('manage_students')?`<button class="text-button" data-student-edit="${s.id}">تعديل</button><button class="text-button danger-action" data-student-delete="${s.id}">حذف</button>`:''}${can('manage_portals')?`<button class="text-button" data-student-login="${s.id}">حساب الدخول</button>`:''}</div></article>`).join('')}</div>${visibleStudents().length>studentListLimit?`<div class="list-more"><button type="button" class="text-button" data-students-more>عرض المزيد (${visibleStudents().length-studentListLimit})</button></div>`:''}${visibleStudents().length?'':'<p class="empty-row">لا توجد نتائج</p>'}</section>`;if(can('manage_students'))$('student-form').onsubmit=lockForm(async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const studentPassword=f.student_password,studentPhoto=f.student_photo;delete f.student_password;delete f.student_photo;f.code=String(f.code||'').trim()||(academySettings.defaults.autoGenerateCode?await nextStudentCode(academySettings.defaults.codePrefix):'');if(!/^[A-Za-z0-9_-]{1,40}$/.test(f.code)||(f.code.match(/\d/g)||[]).length<8){msg('كود الطالب الجديد لازم يحتوي على 8 أرقام على الأقل. اترك الخانة فارغة للتوليد التلقائي.');return}try{const existingCodes=await run(db.from('students').select('code').eq('owner_id',ownerId||session.user.id));if(existingCodes.some(row=>String(row.code||'').toUpperCase()===f.code.toUpperCase())){msg('كود الطالب مستخدم بالفعل. اترك الخانة فارغة لإنشاء الكود التالي أو اكتب كودًا آخر.');return}const created=await run(db.from('students').insert({...f,date_of_birth:f.date_of_birth||null,group_id:f.group_id||null,monthly_fee:Number(f.monthly_fee),owner_id:ownerId||session.user.id}).select('id').single());let photoNotice='';if(studentPhoto instanceof File&&studentPhoto.size){try{const photoPath=await uploadStudentPhotoFile(created.id,studentPhoto);await run(db.from('students').update({photo_path:photoPath}).eq('id',created.id).eq('owner_id',ownerId))}catch(photoError){photoNotice=' لكن تعذر حفظ الصورة: '+photoError.message}}if(studentPassword){const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'provision',student_id:created.id,password:studentPassword}});if(error||data?.error)throw new Error(data?.error||error.message);msg('تمت إضافة الطالب وإنشاء حسابه. أعطه الكود وكلمة المرور.'+photoNotice)}else msg('تمت إضافة الطالب.'+photoNotice);await load(true)}catch(x){msg(x.message)}});if(can('manage_students')){const editor=document.createElement('form');editor.id='student-edit-form';editor.className='form-grid editor-form';editor.hidden=true;editor.innerHTML='<div class="editor-heading"><h3>تعديل بيانات الطالب</h3><p>عدّل الاسم والكود ورقم ولي الأمر والرسوم، ويمكنك تغيير كلمة المرور أيضًا.</p></div><label>اسم الطالب<input name="name" required minlength="2"></label><label>رقم الطالب<input name="student_phone" type="tel" placeholder="01xxxxxxxxx"></label><label>كود الطالب<input name="code" required pattern="[A-Za-z0-9_-]{1,40}"></label><label>تاريخ الميلاد<input name="date_of_birth" type="date" max="${localDate()}"></label><label>المجموعة<select name="group_id"><option value="">بدون مجموعة</option>'+groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select></label><label>اسم الأب<input name="father_name" maxlength="120"></label><label>هاتف ولي الأمر<input name="guardian_phone" type="tel"></label><label>الرسوم الشهرية<input name="monthly_fee" type="number" min="0" required></label>'+(isOwner?'<label class="student-photo-upload-label">صورة جديدة للطالب<input name="student_photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif"><small>JPG أو PNG أو WEBP أو GIF أو AVIF — اتركها فارغة للاحتفاظ بالصورة الحالية.</small></label>':'')+(can('manage_portals')?'<label>كلمة مرور جديدة للطالب (اتركها فارغة دون تغيير)<input name="new_password" type="password" minlength="6" autocomplete="new-password"></label>':'')+'<div class="editor-actions"><button type="submit">حفظ التعديلات</button><button type="button" id="student-edit-cancel" class="text-button">إلغاء</button></div>';$('content').querySelector('section.panel').appendChild(editor);$('content').querySelectorAll('[data-student-edit]').forEach(b=>b.onclick=()=>{const st=students.find(x=>x.id===b.dataset.studentEdit);if(!st)return;editor.dataset.studentId=st.id;editor.elements.name.value=st.name||'';editor.elements.student_phone.value=st.student_phone||'';editor.elements.code.value=st.code||'';editor.elements.date_of_birth.value=st.date_of_birth||'';editor.elements.group_id.value=st.group_id||'';editor.elements.father_name.value=st.father_name||'';editor.elements.guardian_phone.value=st.guardian_phone||'';editor.elements.monthly_fee.value=String(st.monthly_fee??0);if(editor.elements.student_photo)editor.elements.student_photo.value='';if(editor.elements.new_password)editor.elements.new_password.value='';editor.hidden=false;editor.scrollIntoView({behavior:'smooth',block:'center'})});$('student-edit-cancel').onclick=()=>{editor.hidden=true;editor.reset()};editor.onsubmit=lockForm(async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(editor)),id=editor.dataset.studentId,password=String(f.new_password||'').trim(),studentPhoto=f.student_photo;delete f.student_photo;if(!id||String(f.name).trim().length<2||!/^[A-Za-z0-9_-]{1,40}$/.test(String(f.code).trim())||(String(f.code).trim()!==String(students.find(x=>x.id===id)?.code||'').trim()&&(String(f.code).match(/\d/g)||[]).length<8)||!Number.isFinite(Number(f.monthly_fee))||Number(f.monthly_fee)<0||(password&&password.length<6)){msg('راجع الاسم والكود والرسوم. كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.');return}try{await run(db.from('students').update({name:String(f.name).trim(),student_phone:String(f.student_phone||'').trim(),code:String(f.code).trim(),date_of_birth:f.date_of_birth||null,group_id:f.group_id||null,father_name:String(f.father_name||'').trim(),guardian_phone:String(f.guardian_phone||'').trim(),monthly_fee:Number(f.monthly_fee)}).eq('id',id).eq('owner_id',ownerId));let photoNotice='';if(studentPhoto instanceof File&&studentPhoto.size){try{const oldPath=students.find(x=>x.id===id)?.photo_path||'';const photoPath=await uploadStudentPhotoFile(id,studentPhoto,oldPath);await run(db.from('students').update({photo_path:photoPath}).eq('id',id).eq('owner_id',ownerId))}catch(photoError){photoNotice=' لكن تعذر تحديث الصورة: '+photoError.message}}if(password){const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'set_password',student_id:id,password}});if(error||data?.error)throw new Error(data?.error||error.message)}editor.hidden=true;await load(true);msg((password?'تم تعديل بيانات الطالب وكلمة مروره.':'تم تعديل بيانات الطالب بنجاح.')+photoNotice)}catch(x){await load(true);msg(x.message)}})};$('content').querySelectorAll('[data-student-card]').forEach(b=>b.onclick=()=>{const st=students.find(x=>x.id===b.dataset.studentCard);if(st)openStudentCard(st)});if(can('manage_students'))$('content').querySelectorAll('[data-student-delete]').forEach(b=>b.onclick=async()=>{const st=students.find(x=>x.id===b.dataset.studentDelete);if(!st)return;if(!await uiConfirm('تأكيد حذف الطالب '+st.name+'؟ سيتم حذف سجلات حضوره ومدفوعاته وروابط حساباته المرتبطة به نهائيًا.'))return;try{if(st.photo_path){const {error:photoDeleteError}=await db.storage.from('student-photos').remove([st.photo_path]);if(photoDeleteError)console.warn('Student photo cleanup failed:',photoDeleteError.message)}await run(db.from('students').delete().eq('id',st.id).eq('owner_id',ownerId));await load(true);msg('تم حذف الطالب والسجلات المرتبطة به')}catch(x){msg(x.message)}});if(can('manage_portals'))$('content').querySelectorAll('[data-student-login]').forEach(b=>b.onclick=async()=>{const password=await uiPrompt('اكتب كلمة المرور الجديدة للطالب (6 أحرف على الأقل):');if(password===null)return;if(password.length<6){msg('كلمة المرور يجب أن تكون 6 أحرف على الأقل');return}try{const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'set_password',student_id:b.dataset.studentLogin,password}});if(error||data?.error)throw new Error(data?.error||error.message);msg('تم حفظ كلمة مرور الطالب')}catch(x){msg(x.message)}});}
if(isOwner&&tab==='students')$('content').querySelectorAll('[data-student-supervisor]').forEach(select=>select.onchange=async()=>{
 const studentId=select.dataset.studentSupervisor,supervisorId=select.value;
 select.disabled=true;
 try{
  if(supervisorId)await run(db.from('student_supervisor_assignments').upsert({owner_id:ownerId,student_id:studentId,supervisor_id:supervisorId,assigned_at:new Date().toISOString()},{onConflict:'student_id'}));
  else await run(db.from('student_supervisor_assignments').delete().eq('student_id',studentId).eq('owner_id',ownerId));
  studentSupervisorAssignments=supervisorId?[...studentSupervisorAssignments.filter(x=>x.student_id!==studentId),{owner_id:ownerId,student_id:studentId,supervisor_id:supervisorId}]:studentSupervisorAssignments.filter(x=>x.student_id!==studentId);
  msg('تم تحديث المشرف المسؤول عن الطالب.');
 }catch(error){msg('تعذر تحديث الإسناد: '+error.message);await load(true);tab='students';drawNav();render();}
 finally{if(select.isConnected)select.disabled=false}
});
if(tab==='groups'&&role==='owner'){
 const root=$('content');
 root.innerHTML=`<section class="panel">
  <div class="panel-heading"><div><h3>إدارة مجموعات الطلاب</h3><p>أنشئ مجموعاتك، ثم اختر المجموعة عند إضافة الطالب أو تعديل بياناته.</p></div></div>
  <form id="group-form" class="form-grid group-form"><label>اسم المجموعة<input name="name" required minlength="2" maxlength="80" placeholder="مثال: مجموعة السبت أو الصف الأول"></label><button type="submit">＋ إنشاء مجموعة</button></form>
  <div class="table-wrap"><table><thead><tr><th>اسم المجموعة</th><th>عدد الطلاب</th><th>إجراءات</th></tr></thead><tbody>${groups.length?groups.map(g=>`<tr><td><b>${esc(g.name)}</b></td><td>${students.filter(s=>s.group_id===g.id).length}</td><td><button type="button" class="text-button" data-group-edit="${g.id}">تعديل الاسم</button> <button type="button" class="text-button danger-action" data-group-delete="${g.id}">حذف المجموعة</button></td></tr>`).join(''):'<tr><td colspan="3" class="empty-row">لم تنشئ مجموعات بعد.</td></tr>'}</tbody></table></div>
  <p class="muted">حذف المجموعة لا يحذف الطلاب؛ سيصبحون فقط «بدون مجموعة» ويمكنك إسنادهم لمجموعة أخرى لاحقًا.</p>
 </section>`;
 $('group-form').onsubmit=lockForm(async e=>{
  e.preventDefault();const name=String(new FormData(e.currentTarget).get('name')||'').trim();
  if(name.length<2){msg('اكتب اسم مجموعة من حرفين على الأقل.');return}
  try{await run(db.from('student_groups').insert({owner_id:ownerId,name}));await load(true);msg('تم إنشاء المجموعة.')}
  catch(x){msg(/duplicate|unique/i.test(x.message)?'يوجد مجموعة بنفس الاسم بالفعل.':x.message)}
 });
 root.querySelectorAll('[data-group-edit]').forEach(button=>button.onclick=async()=>{
  const group=groups.find(g=>g.id===button.dataset.groupEdit);if(!group)return;
  const name=await uiPrompt('اسم المجموعة الجديد:',group.name);if(name===null)return;
  const clean=name.trim();if(clean.length<2||clean.length>80){msg('اسم المجموعة يجب أن يكون من حرفين إلى 80 حرفًا.');return}
  try{await run(db.from('student_groups').update({name:clean}).eq('id',group.id).eq('owner_id',ownerId));await load(true);msg('تم تعديل اسم المجموعة.')}
  catch(x){msg(/duplicate|unique/i.test(x.message)?'يوجد مجموعة بنفس الاسم بالفعل.':x.message)}
 });
 root.querySelectorAll('[data-group-delete]').forEach(button=>button.onclick=async()=>{
  const group=groups.find(g=>g.id===button.dataset.groupDelete);if(!group)return;
  const count=students.filter(s=>s.group_id===group.id).length;
  if(!await uiConfirm('حذف مجموعة «'+group.name+'»؟'+(count?' سيتم فك ربط '+count+' طالبًا بها دون حذف ملفاتهم.':'')))return;
  try{await run(db.from('student_groups').delete().eq('id',group.id).eq('owner_id',ownerId));await load(true);msg('تم حذف المجموعة مع الاحتفاظ بملفات الطلاب.')}
  catch(x){msg(x.message)}
 });
 return;
}
if(tab==='attendance'){
 const mayManage=can('manage_attendance'),recent=attendance.slice(0,30);attendanceSelectedStudentId='';
 $('content').innerHTML=
 '<div class=\'attendance-page\'> '+
 '<div class=\'attendance-page-heading\'><div><p class=\'eyebrow\'>لوحة التحكم</p><h2>الحضور والغياب</h2><p class=\'muted\'>تسجيل حضور وغياب الطلاب بسهولة</p></div><div class=\'attendance-heading-actions\'><button type=\'button\' class=\'attendance-outline-button\' id=\'attendance-focus-search\'>⌕ البحث عن طالب</button><button type=\'button\' class=\'attendance-primary-button\' id=\'attendance-top-camera\'>▣ فتح الكاميرا</button></div></div> '+
 '<section class=\'attendance-panel\'><div class=\'attendance-panel-heading\'><div><h3>سجل الحضور</h3><p>سجّل الحضور بالباركود أو ابحث عن الطالب</p></div></div> '+
 (mayManage?'<div class=\'attendance-session-grid\'><label>تاريخ الجلسة<input id=\'attendance-session-date\' type=\'date\' value=\''+localDate()+'\' required></label><label>اختر الجلسة<select id=\'attendance-session-name\'><option ${academySettings.defaults.attendanceSession==="الجلسة الأولى"?"selected":""}>الجلسة الأولى</option><option ${academySettings.defaults.attendanceSession==="الجلسة الثانية"?"selected":""}>الجلسة الثانية</option><option ${academySettings.defaults.attendanceSession==="الجلسة الثالثة"?"selected":""}>الجلسة الثالثة</option><option ${academySettings.defaults.attendanceSession==="المراجعة"?"selected":""}>المراجعة</option><option ${academySettings.defaults.attendanceSession==="الامتحان"?"selected":""}>الامتحان</option></select></label></div> '+
 '<label class=\'attendance-search-label\'>بحث عن الطالب<input id=\'attendance-search\' type=\'search\' placeholder=\'اكتب اسم الطالب أو الهاتف أو كود الطالب\'></label><div id=\'attendance-search-results\' class=\'attendance-search-results\' hidden></div> '+
 '<div class=\'attendance-mode-heading\'><h3>تسجيل الحضور</h3><p>اختر طريقة التسجيل</p></div><div class=\'attendance-mode-grid\'><button type=\'button\' class=\'attendance-mode-button active\' data-attendance-mode=\'camera\'><span>▣</span><b>الكاميرا</b></button><button type=\'button\' class=\'attendance-mode-button\' data-attendance-mode=\'barcode\'><span>▥</span><b>الباركود</b></button><button type=\'button\' class=\'attendance-mode-button\' data-attendance-mode=\'search\'><span>⌕</span><b>البحث</b></button><button type=\'button\' class=\'attendance-mode-button\' data-attendance-mode=\'manual\'><span>✎</span><b>تسجيل يدوي</b></button></div> '+
 '<div class=\'attendance-tools\'><div id=\'attendance-camera-panel\' class=\'attendance-tool-panel\'><div class=\'attendance-camera-frame\'><div id=\'camera-reader\' hidden></div><div id=\'attendance-camera-placeholder\' class=\'attendance-camera-placeholder\'><span>▣</span><b>الكاميرا غير مفعّلة</b><small>اضغط على فتح الكاميرا لبدء المسح</small></div></div><button type=\'button\' id=\'camera-scan-start\' class=\'attendance-primary-button attendance-wide-button\'>▣ فتح الكاميرا</button></div> '+
 '<div id=\'attendance-barcode-panel\' class=\'attendance-tool-panel\' hidden><div class=\'attendance-tool-help\'><b>استخدام قارئ الباركود</b><p>ضع المؤشر في الخانة ثم امسح كود الطالب.</p></div><form id=\'attendance-scan-form\' class=\'attendance-barcode-form\'><input id=\'attendance-scan-code\' type=\'text\' autocomplete=\'off\' placeholder=\'امسح الباركود أو اكتب الكود\' required><button type=\'submit\' class=\'attendance-primary-button\'>قراءة الكود</button></form></div> '+
 '<div id=\'attendance-search-panel\' class=\'attendance-tool-panel\' hidden><div class=\'attendance-tool-help\'><b>البحث عن طالب</b><p>ابحث بالاسم أو الهاتف أو الكود ثم اختره.</p></div><input id=\'attendance-search-secondary\' type=\'search\' placeholder=\'ابحث عن الطالب…\'><div id=\'attendance-search-secondary-results\' class=\'attendance-search-results\'></div></div> '+
 '<div id=\'attendance-manual-panel\' class=\'attendance-tool-panel\' hidden><div class=\'attendance-tool-help\'><b>التسجيل اليدوي</b><p>اختر الطالب والحالة ثم أكد التسجيل.</p></div><div class=\'attendance-manual-grid\'><label>الطالب<select id=\'attendance-manual-student\'><option value=\'\'>اختر الطالب</option>'+students.map(s=>'<option value=\''+esc(s.id)+'\'>'+esc(s.name)+' — '+esc(s.code||'بدون كود')+'</option>').join('')+'</select></label><label>الحالة<select id=\'attendance-manual-status\'><option value=\'حاضر\'>حاضر</option><option value=\'غائب\'>غائب</option><option value=\'متأخر\'>متأخر</option><option value=\'بعذر\'>بعذر</option></select></label></div></div></div> '+
 '<div id=\'attendance-selected\' class=\'attendance-selected-card\' hidden><div class=\'attendance-selected-heading\'><b>الطالب المحدد</b><span>جاهز للتسجيل</span></div><div class=\'attendance-selected-details\'><div><small>الطالب</small><b id=\'attendance-selected-name\'>—</b></div><div><small>الكود</small><b id=\'attendance-selected-code\'>—</b></div><div><small>المجموعة</small><b id=\'attendance-selected-group\'>—</b></div><div><small>الهاتف</small><b id=\'attendance-selected-phone\'>—</b></div></div><div class=\'attendance-selected-actions\'><button type=\'button\' id=\'attendance-confirm\' class=\'attendance-primary-button\'>✓ تسجيل حضور</button><button type=\'button\' id=\'attendance-cancel\' class=\'attendance-outline-button\'>إلغاء</button></div></div><p id=\'attendance-feedback\' class=\'attendance-feedback\' aria-live=\'polite\'>اختر طريقة التسجيل لبدء تحديد الطالب.</p></section> '+
 '<section class=\'attendance-history-panel\'><div class=\'attendance-panel-heading\'><div><h3>آخر سجلات الحضور</h3><p>أحدث العمليات المسجلة في أكاديميا</p></div><span class=\'attendance-history-count\'>'+recent.length+' سجل</span></div><div class=\'table-wrap\'><table class=\'attendance-history-table\'><thead><tr><th>الوقت</th><th>الطالب</th><th>المجموعة</th><th>الجلسة</th><th>التاريخ</th><th>الحالة</th>'+(mayManage?'<th>إجراءات</th>':'')+'</tr></thead><tbody>'+(recent.length?recent.map(r=>{const s=students.find(x=>x.id===r.student_id),tm=r.created_at?new Date(r.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}):'—',cl=r.status==='حاضر'?'good':r.status==='غائب'?'bad':'warn';return '<tr><td>'+tm+'</td><td>'+esc(s?.name||'طالب')+'</td><td>'+esc(groups.find(g=>g.id===s?.group_id)?.name||'—')+'</td><td>'+esc(r.session_name||'الجلسة الأولى')+'</td><td>'+dateText(r.session_date)+'</td><td><span class=\'status '+cl+'\'>'+esc(r.status)+'</span></td>'+(mayManage?'<td><button type=\'button\' class=\'text-button\' data-record-edit=\'attendance\' data-record-id=\''+r.id+'\'>تعديل</button> <button type=\'button\' class=\'text-button danger-action\' data-record-delete=\'attendance\' data-record-id=\''+r.id+'\'>حذف</button></td>':'')+'</tr>'}).join(''):'<tr><td colspan=\'7\' class=\'empty-row\'>لا توجد سجلات حضور حتى الآن.</td></tr>')+'</tbody></table></div></section></div>' : '<section class=\'attendance-panel\'><p class=\'empty-row\'>لا توجد صلاحية لتسجيل الحضور.</p></section>') + '</div>';
 if(mayManage){
  const setMode=mode=>{attendanceMode=mode;document.querySelectorAll('[data-attendance-mode]').forEach(b=>b.classList.toggle('active',b.dataset.attendanceMode===mode));['camera','barcode','search','manual'].forEach(k=>{const p=$('attendance-'+k+'-panel');if(p)p.hidden=k!==mode});if(mode==='search')$('attendance-search-secondary')?.focus();if(mode==='barcode')$('attendance-scan-code')?.focus()};
  document.querySelectorAll('[data-attendance-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.attendanceMode));
  const bindSearch=(inputId,targetId)=>{const input=$(inputId),target=$(targetId);input.oninput=()=>{const q=input.value.trim().toLowerCase(),rows=students.filter(s=>!q||[s.name,s.code,s.student_phone,s.guardian_phone].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,8);target.hidden=false;target.innerHTML=rows.map(s=>'<button type=\'button\' class=\'attendance-search-result\' data-attendance-pick=\''+esc(s.id)+'\'><b>'+esc(s.name)+'</b><small>'+esc(s.code||'—')+' · '+esc(groups.find(g=>g.id===s.group_id)?.name||'بدون مجموعة')+'</small><span>اختيار ←</span></button>').join('')||'<p class=\'attendance-no-results\'>لا يوجد طالب مطابق.</p>';target.querySelectorAll('[data-attendance-pick]').forEach(b=>b.onclick=()=>selectAttendanceStudent(b.dataset.attendancePick))}};
  bindSearch('attendance-search','attendance-search-results');bindSearch('attendance-search-secondary','attendance-search-secondary-results');
  $('attendance-focus-search').onclick=()=>{setMode('search');$('attendance-search').focus()};
  $('attendance-top-camera').onclick=()=>{setMode('camera');void startAttendanceCamera()};
  $('attendance-manual-student').onchange=()=>{if($('attendance-manual-student').value)selectAttendanceStudent($('attendance-manual-student').value)};
  $('attendance-scan-form').onsubmit=async e=>{e.preventDefault();const input=$('attendance-scan-code'),value=input.value.trim();if(!value)return;input.value='';await markAttendanceFromCode(value);input.focus()};
  $('camera-scan-start').onclick=async()=>{await startAttendanceCamera();$('attendance-camera-placeholder').hidden=!!activeAttendanceScanner};
  $('attendance-confirm').onclick=()=>registerSelectedAttendance(attendanceMode==='manual'?$('attendance-manual-status').value:'حاضر');
  $('attendance-cancel').onclick=()=>{attendanceSelectedStudentId='';$('attendance-selected').hidden=true;$('attendance-feedback').textContent='تم إلغاء تحديد الطالب.'};
  setMode('camera');
 }
}
if(tab==='payments'&&(can('view_payments')||can('manage_payments')||role==='guardian')){const pmM=paymentsMonth||localDate().slice(0,7),pmShown=pmM==='all'?payments:payments.filter(p=>String(p.paid_at||'').slice(0,7)===pmM),pmTotal=pmShown.reduce((a,p)=>a+Number(p.amount||0),0);$('content').innerHTML=`<section class="panel"><div class="panel-heading"><h3>المدفوعات</h3><b class="amount-total">${money(pmTotal)}</b></div><div class="payments-month-bar"><label>الشهر<input type="month" id="payments-month" value="${pmM==='all'?'':pmM}"></label><button type="button" class="text-button ${pmM==='all'?'on':''}" id="payments-month-all">كل الشهور (${money(total)})</button><small>${pmShown.length} دفعة</small></div>${can('manage_payments')?`<form id="payment-form" class="form-grid"><label>الطالب<select name="student_id" required>${students.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label><label>المبلغ<input name="amount" type="number" min="1" required></label><label>تاريخ الدفع<input name="paid_at" type="date" value="${localDate()}"></label><label>ملاحظة<input name="note"></label><button>＋ تسجيل دفعة</button></form>`:''}${table(pmShown,'payments')}</section>`;{const pmIn=$('payments-month');if(pmIn)pmIn.onchange=()=>{paymentsMonth=pmIn.value||'all';render()};const pmAll=$('payments-month-all');if(pmAll)pmAll.onclick=()=>{paymentsMonth='all';render()};}if(can('manage_payments'))$('payment-form').onsubmit=lockForm(async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await run(db.from('payments').insert({...f,amount:Number(f.amount),owner_id:ownerId||session.user.id}));await load(true);msg('تم تسجيل الدفعة')}catch(x){msg(x.message)}});}
if(tab==='portals'&&(role==='owner'||can('manage_portals'))){$('content').innerHTML=`<section class="panel"><div class="panel-heading"><div><h3>ربط حسابات ولي الأمر والطالب</h3><p>يمكن ربط ولي الأمر بأكثر من طالب باستخدام البريد الإلكتروني نفسه</p></div></div>${can('manage_portals')?`<form id="link-form" class="form-grid"><label>الطلاب<select name="student_ids" multiple size="5" required>${students.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select><small>لولي الأمر: اختر كل الأبناء معًا. على الكمبيوتر استخدم Ctrl، وعلى الهاتف اضغط لاختيار أكثر من اسم.</small></label><label>البريد الإلكتروني لولي الأمر<input name="portal_email" type="email" required></label><label>نوع الحساب<select name="portal_role"><option value="guardian">ولي أمر (أكثر من طالب)</option><option value="student">طالب (طالب واحد فقط)</option></select></label><button>＋ ربط الحساب بالطلاب المحددين</button></form>`:''}<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>البريد</th><th>نوع الحساب</th><th>إجراءات</th></tr></thead><tbody>${links.map(l=>`<tr><td>${esc(students.find(s=>s.id===l.student_id)?.name||'—')}</td><td>${esc(l.portal_email)}</td><td>${l.portal_role==='guardian'?'ولي أمر':'طالب'}</td><td><button class="text-button" data-edit-link="${l.id}">تعديل</button> <button class="text-button danger-action" data-delete-link="${l.id}">حذف</button></td></tr>`).join('')}</tbody></table></div></section>`;if(can('manage_portals'))$('link-form').onsubmit=lockForm(async e=>{e.preventDefault();const fd=new FormData(e.target),studentIds=[...new Set(fd.getAll('student_ids').map(String).filter(Boolean))],email=String(fd.get('portal_email')||'').trim().toLowerCase(),portalRole=String(fd.get('portal_role')||'guardian');if(!studentIds.length){msg('اختر طالبًا واحدًا على الأقل.');return}if(portalRole==='student'&&studentIds.length!==1){msg('حساب الطالب يرتبط بطالب واحد فقط. اختر طالبًا واحدًا.');return}try{const existing=links.filter(l=>String(l.portal_email||'').toLowerCase()===email&&l.portal_role===portalRole).map(l=>l.student_id);const rows=studentIds.filter(id=>!existing.includes(id)).map(student_id=>({student_id,portal_email:email,portal_role:portalRole,owner_id:ownerId||session.user.id}));if(!rows.length){msg('البريد ده مربوط بالفعل بكل الطلاب اللي اخترتهم.');return}await run(db.from('student_portal_links').insert(rows));await load(true);msg('تم ربط '+rows.length+' طالب بحساب ولي الأمر. يسجل ولي الأمر بالبريد نفسه ليظهر له الأبناء المرتبطون.')}catch(x){msg(x.message)}});}

if(tab==='portals'&&(role==='owner'||can('manage_portals'))&&can('manage_portals')){
 const norm=v=>String(v||'').toLocaleLowerCase('ar').replace(/[\s()-]/g,'').trim();
 const groupsMap=new Map();
 students.forEach(st=>{const phone=norm(st.guardian_phone),father=norm(st.father_name);if(!phone&&!father)return;const key=phone?'phone:'+phone:'father:'+father;if(!groupsMap.has(key))groupsMap.set(key,[]);groupsMap.get(key).push(st)});
 const matches=[...groupsMap.entries()].filter(([,rows])=>rows.length>1);
 const section=document.createElement('section');section.className='panel';section.innerHTML='<div class="panel-heading"><div><h3>اقتراح الإخوة والأخوات</h3><p>اقتراح حسب تطابق رقم ولي الأمر أو اسم الأب. راجع الأسماء وحدد الأبناء الصحيحين قبل الربط.</p></div></div>';
 if(!matches.length)section.insertAdjacentHTML('beforeend','<p class="muted">لا توجد اقتراحات بعد. أضف اسم الأب أو رقم ولي الأمر في ملفات الطلاب.</p>');
 matches.forEach(([key,rows],i)=>{const box=document.createElement('div');box.className='sibling-suggestion';box.innerHTML='<h4>'+(key.startsWith('phone:')?'تشابه رقم ولي الأمر':'تشابه اسم الأب')+'</h4>'+rows.map(st=>'<label class="sibling-choice"><input type="checkbox" value="'+esc(st.id)+'"> '+esc(st.name)+'</label>').join('')+'<label>بريد ولي الأمر<input type="email" class="sibling-email" placeholder="parent@example.com"></label><button type="button" class="sibling-link-confirm">تأكيد ربط المحددين</button>';
 box.querySelector('.sibling-link-confirm').onclick=async()=>{const email=box.querySelector('.sibling-email').value.trim().toLowerCase(),ids=[...box.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);if(!email||!ids.length){msg('اكتب بريد ولي الأمر وحدد الأبناء الصحيحين.');return}try{const already=links.filter(l=>l.portal_role==='guardian'&&String(l.portal_email||'').toLowerCase()===email).map(l=>l.student_id);const rowsToAdd=ids.filter(id=>!already.includes(id)).map(student_id=>({owner_id:ownerId||session.user.id,student_id,portal_email:email,portal_role:'guardian'}));if(!rowsToAdd.length){msg('الأبناء المحددون مربوطون بالفعل.');return}await run(db.from('student_portal_links').insert(rowsToAdd));await load(true);msg('تم ربط '+rowsToAdd.length+' طالب بولي الأمر.')}catch(e){msg(e.message)}};
 section.appendChild(box)});
 const credentialsBox=document.createElement('div');credentialsBox.className='sibling-suggestion';credentialsBox.innerHTML='<h4>إنشاء حساب ولي أمر بدون بريد إلكتروني</h4><p class="muted">حدد الأبناء من الاقتراحات أعلاه، ثم أنشئ لهم كودًا وكلمة مرور.</p><label>كود الدخول<input id="guardian-new-code" type="text" maxlength="16" placeholder="اتركه فارغًا للتوليد التلقائي"></label><label>كلمة المرور<input id="guardian-new-password" type="text" minlength="6" maxlength="72" placeholder="اتركها فارغة للتوليد التلقائي"></label><button type="button" id="guardian-generate">🎲 توليد كود وكلمة مرور</button><button type="button" id="guardian-create-account">إنشاء الحساب للأبناء المحددين</button>';
 credentialsBox.querySelector('#guardian-generate').onclick=()=>{const digits=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>String(b%10)).join('');const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>alphabet[b%alphabet.length]).join('');credentialsBox.querySelector('#guardian-new-code').value='WL'+digits(8);credentialsBox.querySelector('#guardian-new-password').value=random(10)};
 credentialsBox.querySelector('#guardian-create-account').onclick=async()=>{const ids=[...section.querySelectorAll('.sibling-choice input[type=checkbox]:checked')].map(x=>x.value);if(!ids.length){msg('حدد الأبناء الذين تريد ربطهم بولي الأمر أولًا.');return}let code=credentialsBox.querySelector('#guardian-new-code').value.trim().toUpperCase(),password=credentialsBox.querySelector('#guardian-new-password').value;if(!code||!password){credentialsBox.querySelector('#guardian-generate').click();code=credentialsBox.querySelector('#guardian-new-code').value;password=credentialsBox.querySelector('#guardian-new-password').value}try{const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'create_guardian_credentials',student_ids:ids,code,password}});if(error||data?.error)throw new Error(data?.error||await edgeFunctionErrorText(error));uiAlert('تم إنشاء حساب ولي الأمر.\\nالكود: '+data.code+'\\nكلمة المرور: '+password+'\\nعدد الأبناء المرتبطين: '+data.linked_students+'\\nاحتفظ ببيانات الدخول وشاركها مع ولي الأمر بطريقة آمنة.');await load(true)}catch(e){msg(e.message)}};
 section.appendChild(credentialsBox);
 const accountsBox=document.createElement('div');accountsBox.className='panel';accountsBox.innerHTML='<h3>حسابات أولياء الأمور</h3><p class="muted">يمكنك إيقاف الحساب مؤقتًا أو إعادة تفعيله.</p>';
 try{const guardianAccounts=await run(db.from('guardian_access_codes').select('id,guardian_code,active,created_at').eq('owner_id',ownerId||session.user.id).order('created_at',{ascending:false}));if(!guardianAccounts.length)accountsBox.insertAdjacentHTML('beforeend','<p class="muted">لم يتم إنشاء حسابات بعد.</p>');guardianAccounts.forEach(account=>{const row=document.createElement('div');row.className='sibling-suggestion';row.innerHTML='<b>الكود: '+esc(account.guardian_code)+'</b><p>'+(account.active?'الحالة: مفعّل':'الحالة: موقوف')+'</p><button type="button" class="text-button">'+(account.active?'إيقاف الحساب':'إعادة تفعيل الحساب')+'</button>';row.querySelector('button').onclick=async()=>{try{const {data,error}=await db.functions.invoke('student-code-auth',{body:{action:'toggle_guardian_access',id:account.id,active:!account.active}});if(error||data?.error)throw new Error(data?.error||'تعذر تغيير حالة الحساب');msg(data.active?'تم تفعيل حساب ولي الأمر.':'تم إيقاف حساب ولي الأمر.');await load(true)}catch(e){msg(e.message)}};accountsBox.appendChild(row)})}catch(e){accountsBox.insertAdjacentHTML('beforeend','<p class="muted">تعذر تحميل حسابات أولياء الأمور: '+esc(e.message)+'</p>')}
 section.appendChild(accountsBox);$('content').appendChild(section);
}
if(tab==='supervisors'&&role==='owner'){$('content').innerHTML=`<section class="panel"><div class="panel-heading"><div><h3>إضافة مشرف وتحديد صلاحياته</h3><p>المشرف ينشئ حسابًا بالبريد نفسه الذي تضيفه هنا</p></div></div><form id="supervisor-form" class="form-grid supervisor-form"><label>اسم المشرف<input name="supervisor_name" required minlength="2"></label><label>رقم الهاتف<input name="supervisor_phone" type="tel" placeholder="01xxxxxxxxx"></label><label>البريد الإلكتروني<input name="supervisor_email" type="email" required></label><fieldset class="permission-list"><legend>الصلاحيات</legend>${[['view_students','عرض الطلاب'],['manage_students','إضافة وإدارة الطلاب'],['view_attendance','عرض الحضور'],['manage_attendance','تسجيل وإدارة الحضور'],['view_payments','عرض المدفوعات'],['manage_payments','تسجيل وإدارة المدفوعات'],['manage_portals','إدارة حسابات الطلاب وأولياء الأمور']].map(([k,n])=>`<label><input type="checkbox" name="perm_${k}" value="1"> ${n}</label>`).join('')}</fieldset><button>＋ إضافة المشرف</button></form><div class="table-wrap"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>البريد</th><th>الحالة</th><th>الصلاحيات</th><th>إجراءات</th></tr></thead><tbody>${supervisors.map(x=>`<tr><td>${esc(x.supervisor_name)}</td><td>${esc(x.supervisor_phone||'—')}</td><td>${esc(x.supervisor_email)}</td><td>${x.active?'نشط':'موقوف'}</td><td>${Object.entries(x.permissions||{}).filter(([,v])=>v).length} صلاحية</td><td><button class="text-button" data-edit-supervisor="${x.id}">تعديل</button> <button class="text-button" data-supervisor-reset="${x.id}">إرسال رابط تغيير كلمة المرور</button> <button class="text-button" data-toggle-supervisor="${x.id}">${x.active?'إيقاف':'تفعيل'}</button> <button class="text-button danger-action" data-delete-supervisor="${x.id}">حذف</button></td></tr>`).join('')}</tbody></table></div><form id="supervisor-edit-form" class="form-grid supervisor-form editor-form" hidden><div class="editor-heading"><h3>تعديل بيانات المشرف</h3><p>لو غيرت البريد، لازم يكون مطابقًا لبريد حساب تسجيل الدخول الخاص بالمشرف.</p></div><label>اسم المشرف<input name="supervisor_name" required minlength="2"></label><label>رقم الهاتف<input name="supervisor_phone" type="tel" placeholder="01xxxxxxxxx"></label><label>البريد الإلكتروني<input name="supervisor_email" type="email" required></label><fieldset class="permission-list"><legend>الصلاحيات</legend><label><input type="checkbox" name="perm_view_students" value="1"> عرض الطلاب</label><label><input type="checkbox" name="perm_manage_students" value="1"> إضافة وإدارة الطلاب</label><label><input type="checkbox" name="perm_view_attendance" value="1"> عرض الحضور</label><label><input type="checkbox" name="perm_manage_attendance" value="1"> تسجيل وإدارة الحضور</label><label><input type="checkbox" name="perm_view_payments" value="1"> عرض المدفوعات</label><label><input type="checkbox" name="perm_manage_payments" value="1"> تسجيل وإدارة المدفوعات</label><label><input type="checkbox" name="perm_manage_portals" value="1"> إدارة حسابات الطلاب وأولياء الأمور</label></fieldset><div class="editor-actions"><button type="submit">حفظ بيانات المشرف</button><button type="button" id="supervisor-edit-cancel" class="text-button">إلغاء</button></div></form></section>`;
$('supervisor-form').onsubmit=lockForm(async e=>{e.preventDefault();const fd=new FormData(e.target),perms={};for(const k of ['view_students','manage_students','view_attendance','manage_attendance','view_payments','manage_payments','manage_portals'])perms[k]=fd.get('perm_'+k)==='1';if(perms.manage_students)perms.view_students=true;if(perms.manage_attendance)perms.view_attendance=true;if(perms.manage_payments)perms.view_payments=true;try{await run(db.from('supervisor_access').insert({owner_id:ownerId,supervisor_name:String(fd.get('supervisor_name')).trim(),supervisor_phone:String(fd.get('supervisor_phone')||'').trim(),supervisor_email:String(fd.get('supervisor_email')).trim().toLowerCase(),permissions:perms}));await load(true);tab='supervisors';drawNav();render();msg('تمت إضافة المشرف. عليه إنشاء حساب بالبريد نفسه.')}catch(x){msg(x.message)}});
const supervisorEditor=$('supervisor-edit-form');$('content').querySelectorAll('[data-edit-supervisor]').forEach(b=>b.onclick=()=>{const row=supervisors.find(x=>x.id===b.dataset.editSupervisor);if(!row)return;supervisorEditor.dataset.supervisorId=row.id;supervisorEditor.elements.supervisor_name.value=row.supervisor_name||'';supervisorEditor.elements.supervisor_phone.value=row.supervisor_phone||'';supervisorEditor.elements.supervisor_email.value=row.supervisor_email||'';for(const key of ['view_students','manage_students','view_attendance','manage_attendance','view_payments','manage_payments','manage_portals'])supervisorEditor.elements['perm_'+key].checked=row.permissions?.[key]===true;supervisorEditor.hidden=false;supervisorEditor.scrollIntoView({behavior:'smooth',block:'center'})});$('supervisor-edit-cancel').onclick=()=>{supervisorEditor.hidden=true;supervisorEditor.reset()};supervisorEditor.onsubmit=lockForm(async e=>{e.preventDefault();const fd=new FormData(supervisorEditor),id=supervisorEditor.dataset.supervisorId,name=String(fd.get('supervisor_name')||'').trim(),phone=String(fd.get('supervisor_phone')||'').trim(),email=String(fd.get('supervisor_email')||'').trim().toLowerCase();if(!id||name.length<2||!/^\S+@\S+\.\S+$/.test(email)){msg('راجع اسم المشرف والبريد الإلكتروني');return}const keys=['view_students','manage_students','view_attendance','manage_attendance','view_payments','manage_payments','manage_portals'],perms=Object.fromEntries(keys.map(k=>[k,fd.get('perm_'+k)==='1']));for(const k of ['manage_students','manage_attendance','manage_payments'])if(perms[k])perms[k.replace('manage_','view_')]=true;try{await run(db.from('supervisor_access').update({supervisor_name:name,supervisor_phone:phone,supervisor_email:email,permissions:perms}).eq('id',id).eq('owner_id',ownerId));supervisorEditor.hidden=true;await load(true);tab='supervisors';drawNav();render();msg('تم تحديث بيانات وصلاحيات المشرف. تأكد من تطابق البريد مع حساب دخوله.')}catch(x){msg(x.message)}});$('content').querySelectorAll('[data-supervisor-reset]').forEach(b=>b.onclick=async()=>{const row=supervisors.find(x=>x.id===b.dataset.supervisorReset);if(!row)return;if(!await uiConfirm('إرسال رابط تغيير كلمة المرور إلى '+row.supervisor_email+'؟'))return;try{const {error}=await db.auth.resetPasswordForEmail(row.supervisor_email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;msg('تم طلب إرسال رابط تغيير كلمة المرور إلى بريد المشرف.');}catch(x){msg(authErrorText(x));}});$('content').querySelectorAll('[data-delete-supervisor]').forEach(b=>b.onclick=async()=>{const row=supervisors.find(x=>x.id===b.dataset.deleteSupervisor);if(!row)return;if(!await uiConfirm('حذف المشرف '+row.supervisor_name+' من أكاديميتك؟ لن يتم حذف حساب تسجيل الدخول الشخصي لديه.'))return;try{await run(db.from('supervisor_access').delete().eq('id',row.id).eq('owner_id',ownerId));await load(true);tab='supervisors';drawNav();render();msg('تم حذف المشرف من الأكاديمية')}catch(x){msg(x.message)}});$('content').querySelectorAll('[data-toggle-supervisor]').forEach(b=>b.onclick=async()=>{const row=supervisors.find(x=>x.id===b.dataset.toggleSupervisor);if(!row)return;try{await run(db.from('supervisor_access').update({active:!row.active}).eq('id',row.id).eq('owner_id',ownerId));await load(true);tab='supervisors';drawNav();render()}catch(x){msg(x.message)}});}
if(tab==='messages'){renderMessages();}
}

function renderAIImportPreview(rows){
 const root=$('ai-import-results');root.innerHTML=rows.map((r,i)=>`<article class="panel ai-student-row" data-ai-row="${i}"><label><input type="checkbox" class="ai-include" checked> تضمين هذا الطالب</label><div class="form-grid"><label>اسم الطالب<input data-field="name" value="${esc(r.name||'')}" required></label><label>هاتف الطالب<input data-field="student_phone" value="${esc(r.student_phone||'')}"></label><label>هاتف ولي الأمر<input data-field="guardian_phone" value="${esc(r.guardian_phone||'')}"></label><label>الرسوم الشهرية<input data-field="monthly_fee" type="number" min="0" value="${Number(r.monthly_fee||0)}"></label><label>تاريخ الميلاد<input data-field="date_of_birth" type="date" value="${/^\\d{4}-\\d{2}-\\d{2}$/.test(r.date_of_birth||'')?esc(r.date_of_birth):''}"></label><label>الكود<input data-field="code" value="${esc(r.code||'')}" placeholder="${esc((academySettings.defaults.codePrefix||'ST-')+'1')}"><small>اتركه فارغًا لإنشاء الكود التالي تلقائيًا.</small></label><label>ملاحظات<input data-field="notes" value="${esc(r.notes||'')}"></label></div></article>`).join('')+`<button type="button" id="ai-save-selected" class="ai-primary-btn ai-save-btn">✓ حفظ الطلاب المحددين</button>`;
 $('ai-save-selected').onclick=async()=>{const selected=[...root.querySelectorAll('.ai-student-row')].filter(row=>row.querySelector('.ai-include').checked);if(!selected.length){msg('حدد طالبًا واحدًا على الأقل.');return}if(!await uiConfirm('سيتم حفظ '+selected.length+' طالبًا في حسابك. هل راجعت البيانات وتريد المتابعة؟'))return;const button=$('ai-save-selected');button.disabled=true;try{const existing=await run(db.from('students').select('code').eq('owner_id',ownerId||session.user.id)),used=new Set(existing.map(item=>String(item.code||'').toUpperCase())),records=[];for(const row of selected){const v=Object.fromEntries([...row.querySelectorAll('[data-field]')].map(input=>[input.dataset.field,input.value.trim()]));if(!v.name)throw new Error('اسم الطالب مطلوب.');v.code=String(v.code||'').trim();if(!v.code){if(!academySettings.defaults.autoGenerateCode)throw new Error('اكتب كودًا لكل طالب أو فعّل التوليد التلقائي من الإعدادات.');v.code=await nextStudentCode(academySettings.defaults.codePrefix,records.map(item=>item.code))}if(!/^[A-Za-z0-9_-]{1,40}$/.test(v.code)||(v.code.match(/\d/g)||[]).length<8)throw new Error('كود الطالب الجديد لازم يحتوي على 8 أرقام على الأقل: '+v.code);if(used.has(v.code.toUpperCase()))throw new Error('الكود '+v.code+' مستخدم بالفعل.');used.add(v.code.toUpperCase());records.push({...v,date_of_birth:v.date_of_birth||null,monthly_fee:Number(v.monthly_fee||0),owner_id:ownerId||session.user.id})}await run(db.from('students').insert(records));await load(true);tab='students';drawNav();render();msg('تم حفظ '+records.length+' طالبًا بعد مراجعتك.')}catch(x){msg(x.message||'تعذر حفظ الطلاب.')}finally{if(button.isConnected)button.disabled=false}};
}

async function renderMessages(){
 if(messageRefreshTimer){clearInterval(messageRefreshTimer);messageRefreshTimer=null;}
 const view=++messageViewVersion;
 $('content').innerHTML=`<section class="panel message-panel">
  <div class="message-page-heading">
   <div><p class="eyebrow">صندوق الوارد</p><h2>الرسائل والمحادثات</h2><p class="muted">محادثات خاصة مع أولياء الأمور والطلاب والمشرفين</p></div>
   ${role==='owner'?'<button id="owner-inbox-toggle" class="message-refresh-button" type="button">كل رسائل الأكاديمية</button>':''}<button id="message-refresh" class="message-refresh-button" type="button"><span>↻</span> تحديث</button>
  </div>
  <section id="owner-message-inbox" class="owner-message-inbox" hidden>
   <div class="message-section-heading"><div><h3>كل رسائل الأكاديمية</h3><p class="muted">صندوق شامل للمالك فقط، مع إمكانية الحذف اليدوي.</p></div><span id="owner-inbox-count">—</span></div>
   <div id="owner-inbox-rows"><p class="empty-row">اضغط «كل رسائل الأكاديمية» لعرض الرسائل.</p></div>
   <div class="owner-inbox-pagination"><button type="button" id="owner-inbox-prev" class="button ghost" disabled>الأحدث</button><button type="button" id="owner-inbox-next" class="button ghost" disabled>رسائل أقدم</button></div>
  </section>
  <div class="messages-layout">
   <aside class="message-contacts-panel">
    <div class="message-section-heading"><h3>جهات الاتصال</h3><span id="message-contact-count">—</span></div>
    <div id="message-contact-list" class="message-contact-list"><p class="empty-row">جار تحميل جهات الاتصال…</p></div>
   </aside>
   <section class="message-conversation-panel">
    <header class="message-conversation-header">
     <div class="message-peer-avatar" id="message-peer-avatar">؟</div>
     <div class="message-peer-identity"><h3 id="message-peer-name">اختر محادثة</h3><p id="message-peer-role">ستظهر الرسائل هنا</p></div>
     <span class="message-online-mark" aria-hidden="true"></span>
    </header>
    <div id="message-thread" class="message-thread"><p class="empty-row">اختر جهة اتصال لعرض المحادثة.</p></div>
    <form id="message-send-form" class="message-compose" hidden>
     <label class="message-compose-label" for="message-body">اكتب رسالتك</label>
     <select id="message-template-select" class="message-template-select" ${role==='student'||role==='guardian'?'hidden':''}><option value="">رسالة فارغة</option><option value="welcome">ترحيب</option>${role==='owner'||role==='supervisor'?'<option value="attendance">متابعة الحضور</option><option value="absence">إشعار غياب</option><option value="payment">تذكير الرسوم</option>':''}</select>
     <div class="message-compose-row"><textarea id="message-body" name="message_body" rows="2" maxlength="4000" required placeholder="اكتب رسالتك هنا…"></textarea><button type="submit" aria-label="إرسال الرسالة">إرسال <span>↗</span></button></div>
    </form>
    <p id="message-help" class="message-help">${role==='student'||role==='guardian'?'يمكنك مراسلة إدارة الأكاديمية فقط. الرسالة لا تُسجّل حضورًا ولا تصدر إنذارًا.':'الرسائل تظهر داخل حساب أكاديميا للطرف الآخر. لا يتم إرسال SMS أو واتساب أو بريد تلقائيًا.'}</p>
   </section>
  </div>
 </section>`;
 const ownerInboxToggle=$('owner-inbox-toggle'),ownerInboxPanel=$('owner-message-inbox');
 if(ownerInboxToggle&&ownerInboxPanel)ownerInboxToggle.onclick=async()=>{
  ownerInboxPanel.hidden=!ownerInboxPanel.hidden;
  ownerInboxToggle.textContent=ownerInboxPanel.hidden?'كل رسائل الأكاديمية':'إخفاء كل الرسائل';
  if(!ownerInboxPanel.hidden)await loadOwnerMessageInbox(0);
 };
 try{
  const {data,error}=await db.functions.invoke('academia-messages',{body:{action:'contacts'}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  if(view!==messageViewVersion||tab!=='messages')return;
  messageContacts=Array.isArray(data?.contacts)?data.contacts:[];unreadBySender=data?.unread_by_sender||unreadBySender;unreadTotal=Number(data?.unread_total??unreadTotal);drawNav();
  const roleLabels={owner:'الإدارة',supervisor:'مشرف',student:'طالب',guardian:'ولي أمر'};
  const contactList=$('message-contact-list');
  $('message-contact-count').textContent=String(messageContacts.length);
  if(!messageContacts.length){
   contactList.innerHTML='<p class="message-empty-contacts">لا توجد جهات اتصال متاحة حاليًا.</p>';
   $('message-thread').innerHTML='<div class="message-welcome-empty"><span>✉</span><b>لا توجد محادثات بعد</b><p>أضف مشرفًا بحساب فعّال، أو أنشئ حساب دخول للطالب أو اربط حساب بوابة.</p></div>';
   $('message-send-form').hidden=true;
   $('message-help').textContent='لن تظهر جهة الاتصال إلا بعد إنشاء حساب دخول أو ربط حساب بوابة فعّال.';
   $('message-refresh').onclick=()=>renderMessages();
   return;
  }
  if(!messageContacts.some(c=>c.id===activeMessagePeerId))activeMessagePeerId=messageContacts[0].id;
  const drawContacts=()=>{
   contactList.innerHTML=messageContacts.map(c=>{
    const selected=c.id===activeMessagePeerId,letter=String(c.name||'؟').trim().charAt(0)||'؟';
    return '<button type="button" class="message-contact-item '+(selected?'active':'')+'" data-message-peer="'+esc(c.id)+'"><span class="message-contact-avatar">'+esc(letter)+'</span><span class="message-contact-copy"><b>'+esc(c.name||'حساب أكاديميا')+'</b><small>'+esc(roleLabels[c.role]||'حساب')+'</small></span>'+(Number(c.unread_count)>0?'<span class="message-unread-badge">'+Math.min(99,Number(c.unread_count))+'</span>':'')+'</button>';
   }).join('');
   contactList.querySelectorAll('[data-message-peer]').forEach(button=>button.onclick=()=>{
    activeMessagePeerId=button.dataset.messagePeer;drawContacts();void loadMessageThread(view);
   });
  };
  drawContacts();
  $('message-refresh').onclick=()=>loadMessageThread(view);
  await loadMessageThread(view);
  const templateSelect=$('message-template-select');
  if(templateSelect)templateSelect.onchange=()=>{const key=templateSelect.value;if(!key)return;const peer=messageContacts.find(c=>c.id===activeMessagePeerId);const template=academySettings?.messages?.templates?.[key]||DEFAULT_ACADEMY_SETTINGS.messages.templates[key];const body=fillAcademyTemplate(template,{academy:academySettings?.profile?.academyName||'أكاديميا',student:peer?.name||'الطالب',status:'حاضر',date:localDate(),session:academySettings?.defaults?.attendanceSession||'الجلسة الأولى',amount:''});const signature=academySettings?.messages?.signature;$('message-body').value=body+(signature?'\\n'+signature:'')};
  messageRefreshTimer=setInterval(()=>{if(tab==='messages'&&!document.hidden){void loadMessageThread(view).catch(e=>msg('تعذر تحديث المحادثة: '+e.message));void refreshUnreadCounts();}},5000);
 }catch(e){
  if(view!==messageViewVersion)return;
  $('message-thread').innerHTML='<div class="message-welcome-empty"><span>!</span><b>تعذر تحميل المحادثات</b><p>'+esc(e.message||'حاول تحديث الصفحة.')+'</p></div>';
  $('message-help').textContent='تحقق من الاتصال ثم حاول مرة أخرى.';
 }
}
async function loadOwnerMessageInbox(offset=0){
 if(role!=='owner')return;
 const root=$('owner-inbox-rows'),count=$('owner-inbox-count'),prev=$('owner-inbox-prev'),next=$('owner-inbox-next');
 if(!root)return;
 root.innerHTML='<p class="empty-row">جار تحميل جميع الرسائل…</p>';
 try{
  const {data,error}=await db.functions.invoke('academia-messages',{body:{action:'owner_inbox',offset}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  const rows=Array.isArray(data?.messages)?data.messages:[];
  if(count)count.textContent=Number(data.total||0).toLocaleString('ar-EG')+' رسالة';
  root.innerHTML=rows.length?'<div class="table-wrap"><table><thead><tr><th>المرسل</th><th>المستلم</th><th>الطالب</th><th>الرسالة</th><th>التاريخ</th><th>الإجراء</th></tr></thead><tbody>'+rows.map(item=>{
   const stamp=item.created_at?new Date(item.created_at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}):'—';
   return '<tr><td><b>'+esc(item.sender_name||'حساب')+'</b><small class="owner-inbox-role">'+esc(item.sender_role||'')+'</small></td><td><b>'+esc(item.recipient_name||'حساب')+'</b><small class="owner-inbox-role">'+esc(item.recipient_role||'')+'</small></td><td>'+esc(item.student_name||'—')+'</td><td class="owner-inbox-body">'+esc(item.body)+'</td><td>'+esc(stamp)+'</td><td><button type="button" class="text-button danger-action" data-owner-message-delete="'+esc(item.id)+'">حذف الرسالة</button></td></tr>';
  }).join('')+'</tbody></table></div>':'<p class="empty-row">لا توجد رسائل في هذا الصندوق.</p>';
  if(prev){prev.disabled=offset<=0;prev.onclick=()=>loadOwnerMessageInbox(Math.max(0,offset-100));prev.textContent=offset<=0?'أحدث الرسائل':'رسائل أحدث'}
  if(next){next.disabled=!data.has_more;next.onclick=()=>loadOwnerMessageInbox(Number(data.next_offset||offset+100));next.textContent='رسائل أقدم'}
  root.querySelectorAll('[data-owner-message-delete]').forEach(button=>button.onclick=async()=>{
   const id=button.dataset.ownerMessageDelete;
   if(!await uiConfirm('حذف هذه الرسالة نهائيًا من سجل المحادثة؟'))return;
   button.disabled=true;
   try{
    const {data:deleted,error:deleteError}=await db.functions.invoke('academia-messages',{body:{action:'delete_message',message_id:id}});
    if(deleteError||deleted?.error)throw new Error(deleted?.error||deleteError.message);
    await loadOwnerMessageInbox(offset);
    if(activeMessagePeerId)await loadMessageThread(messageViewVersion).catch(()=>{});
    msg('تم حذف الرسالة.');
   }catch(error){button.disabled=false;msg('تعذر حذف الرسالة: '+error.message)}
  });
 }catch(error){root.innerHTML='<p class="error-message">تعذر تحميل صندوق الرسائل: '+esc(error.message||'حاول مرة أخرى')+'</p>'}
}
async function loadMessageThread(view){
 const peerId=activeMessagePeerId;
 if(!peerId)return;
 const {data,error}=await db.functions.invoke('academia-messages',{body:{action:'list',peer_id:peerId}});
 if(error)throw error;if(data?.error)throw new Error(data.error);
 if(view!==messageViewVersion||tab!=='messages')return;
 const peer=messageContacts.find(c=>c.id===peerId);
 if(peer){
  $('message-peer-name').textContent=peer.name||'حساب أكاديميا';
  $('message-peer-role').textContent=({owner:'الإدارة',supervisor:'مشرف',student:'طالب',guardian:'ولي أمر'}[peer.role]||'حساب');
  $('message-peer-avatar').textContent=String(peer.name||'؟').trim().charAt(0)||'؟';
 }
 const rows=Array.isArray(data?.messages)?data.messages:[];
 $('message-thread').innerHTML=rows.length?rows.map(m=>{
  const mine=m.sender_id===session?.user?.id,canDeleteMessage=role==='owner'||mine;
  const stamp=m.created_at?new Date(m.created_at).toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
  const receipt=mine?(m.read_at?'✓ تمت القراءة':'✓ تم الإرسال'):'';
  const deleteButton=canDeleteMessage?'<button type="button" class="message-delete-button" data-thread-message-delete="'+esc(m.id)+'" aria-label="حذف هذه الرسالة" title="حذف هذه الرسالة">حذف</button>':'';
  return '<article class="message-bubble '+(mine?'mine':'theirs')+'"><div class="message-bubble-meta"><time class="message-time">'+esc(stamp)+'</time>'+deleteButton+'</div><p>'+esc(m.body)+'</p>'+(mine?'<small class="message-receipt">'+receipt+'</small>':'')+'</article>';
 }).join(''):'<div class="message-welcome-empty"><span>✉</span><b>ابدأ المحادثة</b><p>لا توجد رسائل هنا بعد. اكتب أول رسالة في الأسفل.</p></div>';
 $('message-thread').scrollTop=$('message-thread').scrollHeight;
 $('message-thread').querySelectorAll('[data-thread-message-delete]').forEach(button=>button.onclick=async()=>{
  const messageId=button.dataset.threadMessageDelete;
  if(!await uiConfirm('هل تريد حذف هذه الرسالة المحددة فقط؟ لا يمكن التراجع عن الحذف.'))return;
  button.disabled=true;
  try{
   const {data:deleted,error:deleteError}=await db.functions.invoke('academia-messages',{body:{action:'delete_message',message_id:messageId}});
   if(deleteError||deleted?.error)throw new Error(deleted?.error||deleteError.message);
   await loadMessageThread(view);
   const inbox=$('owner-message-inbox');if(role==='owner'&&inbox&&!inbox.hidden)await loadOwnerMessageInbox(0);
   await refreshUnreadCounts();msg('تم حذف الرسالة المحددة.');
  }catch(error){button.disabled=false;msg('تعذر حذف الرسالة: '+(error.message||'حاول مرة أخرى'))}
 });
 const form=$('message-send-form');form.hidden=false;
 form.onsubmit=async e=>{
  e.preventDefault();if(form.dataset.busy==='true')return;
  const input=$('message-body'),body=input.value.trim();if(!body)return;
  form.dataset.busy='true';const btn=form.querySelector('button[type="submit"]');btn.disabled=true;btn.innerHTML='جار الإرسال…';
  try{
   const {data:sent,error:sendError}=await db.functions.invoke('academia-messages',{body:{action:'send',peer_id:peerId,message:body}});
   if(sendError)throw sendError;if(sent?.error)throw new Error(sent.error);
   input.value='';await loadMessageThread(view);await refreshUnreadCounts();
  }catch(x){msg(x.message||'تعذر إرسال الرسالة');}
  finally{form.dataset.busy='false';if(btn.isConnected){btn.disabled=false;btn.innerHTML='إرسال <span>↗</span>';}}
 };
}

$('content').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit-link]'),del=e.target.closest('[data-delete-link]');if(!edit&&!del)return;const id=(edit||del).dataset.editLink||(edit||del).dataset.deleteLink,row=links.find(x=>x.id===id);if(!row)return;if(del){if(!await uiConfirm('تأكيد حذف ربط حساب البوابة؟'))return;try{await run(db.from('student_portal_links').delete().eq('id',id).eq('owner_id',ownerId));await load(true);msg('تم حذف ربط الحساب')}catch(x){msg(x.message)}return}const email=await uiPrompt('البريد الإلكتروني للحساب:',row.portal_email);if(email===null)return;const portal_role=await uiPrompt('نوع الحساب: guardian أو student',row.portal_role);if(portal_role===null)return;if(!/^\S+@\S+\.\S+$/.test(email.trim())||!['guardian','student'].includes(portal_role.trim())){msg('راجع البريد ونوع الحساب');return}try{await run(db.from('student_portal_links').update({portal_email:email.trim().toLowerCase(),portal_role:portal_role.trim()}).eq('id',id).eq('owner_id',ownerId));await load(true);msg('تم تعديل ربط الحساب')}catch(x){msg(x.message)}});
// Delegated handlers remain active when the tables are re-rendered.
$('content').addEventListener('click',e=>{const button=e.target.closest('[data-student-quick-payment]');if(!button)return;const student=students.find(item=>item.id===button.dataset.studentQuickPayment);if(student)void recordQuickPayment(student.id,button)});
$('content').addEventListener('click',async e=>{const b=e.target.closest('[data-record-delete],[data-record-edit]');if(!b)return;const kind=b.dataset.recordDelete||b.dataset.recordEdit,id=b.dataset.recordId;if(b.dataset.recordDelete){if(!await uiConfirm(kind==='attendance'?'تأكيد حذف سجل الحضور؟':'تأكيد حذف سجل الدفعة؟'))return;try{const tableName=kind==='attendance'?'attendance':'payments';await run(db.from(tableName).delete().eq('id',id).eq('owner_id',ownerId));await load(true);msg('تم حذف السجل بنجاح')}catch(x){msg(x.message)}return}const rows=kind==='attendance'?attendance:payments,row=rows.find(x=>x.id===id);if(!row)return;try{let patch;if(kind==='attendance'){const date=await uiPrompt('تاريخ الحضور (YYYY-MM-DD):',row.session_date);if(date===null)return;const status=await uiPrompt('الحالة: حاضر أو غائب أو متأخر أو بعذر',row.status);if(status===null)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!['حاضر','غائب','متأخر','بعذر'].includes(status.trim())){msg('راجع التاريخ والحالة');return}patch={session_date:date,status:status.trim()}}else{const amount=await uiPrompt('المبلغ:',String(row.amount));if(amount===null)return;const date=await uiPrompt('تاريخ الدفع (YYYY-MM-DD):',row.paid_at);if(date===null)return;const note=await uiPrompt('ملاحظة:',row.note||'');if(note===null)return;if(!Number.isFinite(Number(amount))||Number(amount)<=0||!/^\d{4}-\d{2}-\d{2}$/.test(date)){msg('راجع المبلغ والتاريخ');return}patch={amount:Number(amount),paid_at:date,note:note.trim()}}const tableName=kind==='attendance'?'attendance':'payments';await run(db.from(tableName).update(patch).eq('id',id).eq('owner_id',ownerId));await load(true);msg('تم تعديل السجل بنجاح')}catch(x){msg(x.message)}});
async function backup(){try{if(role!=='owner')return;const payload={students,groups,attendance,payments,links,created_at:new Date().toISOString()};await run(db.from('backup_snapshots').insert({owner_id:session.user.id,payload,reason:'manual'}));const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.href=url;a.download='student-followup-backup-'+localDate()+'.json';a.click();URL.revokeObjectURL(url);msg('تم حفظ نسخة احتياطية في قاعدة البيانات وتنزيل نسخة على جهازك')}catch(e){msg(e.message)}}


// Pointer/touch-reactive Liquid Glass. Touch updates reflections without tilting cards.
(function initLiquidGlassInteractions(){
 const surfaces='.topbar,.sidebar,.sidebar-bottom,.nav-item,.theme-toggle,.auth-card,.panel,.stat-card,.settings-card,.welcome,.student-mobile-card,.account-panel,.message-thread,.message-compose,.modal,.table-panel,.metric,.manage-section,.login-art,.login-form-wrap';
 const tiltSurfaces='.auth-card,.panel,.stat-card,.settings-card,.welcome,.student-mobile-card,.account-panel,.metric,.manage-section,.login-art,.login-form-wrap';
 const mark=root=>{
  if(root.nodeType!==1)return;
  if(root.matches?.(surfaces)){root.classList.add('liquid-glass-surface');if(root.matches(tiltSurfaces))root.classList.add('liquid-glass-tilt')}
  root.querySelectorAll?.(surfaces).forEach(el=>{el.classList.add('liquid-glass-surface');if(el.matches(tiltSurfaces))el.classList.add('liquid-glass-tilt')});
 };
 mark(document.documentElement);
 const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(mark)));
 observer.observe(document.documentElement,{childList:true,subtree:true});
 let pending=null,frame=0;
 const hoverFine=window.matchMedia&&window.matchMedia('(hover:hover) and (pointer:fine)').matches;
 if(hoverFine)document.addEventListener('pointermove',event=>{
  pending=event;if(frame)return;
  frame=requestAnimationFrame(()=>{
   frame=0;const e=pending;if(!e)return;
   const surface=e.target?.closest?.('.liquid-glass-surface');if(!surface)return;
   const rect=surface.getBoundingClientRect();if(!rect.width||!rect.height)return;
   const x=Math.max(0,Math.min(100,(e.clientX-rect.left)/rect.width*100));
   const y=Math.max(0,Math.min(100,(e.clientY-rect.top)/rect.height*100));
   surface.style.setProperty('--glass-x',x.toFixed(1)+'%');
   surface.style.setProperty('--glass-y',y.toFixed(1)+'%');
   if(surface.classList.contains('liquid-glass-tilt')&&e.pointerType==='mouse'&&matchMedia('(hover:hover) and (pointer:fine)').matches){
    surface.style.setProperty('--glass-tilt-x',(((x-50)/50)*2.2).toFixed(2)+'deg');
    surface.style.setProperty('--glass-tilt-y',(((50-y)/50)*2.2).toFixed(2)+'deg');
   }else{
    surface.style.setProperty('--glass-tilt-x','0deg');surface.style.setProperty('--glass-tilt-y','0deg');
   }
  });
 },{passive:true});
 document.addEventListener('pointerout',event=>{
  const surface=event.target?.closest?.('.liquid-glass-surface');
  if(!surface||event.relatedTarget&&surface.contains(event.relatedTarget))return;
  surface.style.setProperty('--glass-tilt-x','0deg');surface.style.setProperty('--glass-tilt-y','0deg');
 },{passive:true});
})();

document.addEventListener('click',e=>{if(e.target.closest('[data-students-more]')){studentListLimit+=20;render();}});
var paymentsMonth='';
let searchRenderTimer=0;
document.addEventListener('input',e=>{const el=e.target.closest&&e.target.closest('#student-search');if(!el)return;studentQuery=el.value;studentListLimit=20;const pos=el.selectionStart;clearTimeout(searchRenderTimer);searchRenderTimer=setTimeout(()=>{render();const n=$('student-search');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch{}}},160)});
document.addEventListener('click',e=>{const g=e.target.closest('[data-student-group]');if(g){studentGroupFilter=g.dataset.studentGroup;studentListLimit=20;render();return}
if(e.target.closest('[data-sheet-close]')||(document.body.classList.contains('student-sheet-lock')&&!e.target.closest('.student-mobile-card'))){closeStudentSheet();return}
const card=e.target.closest('.student-mobile-card');if(card&&!card.classList.contains('sheet-open')&&!e.target.closest('button,select,label,a,input'))openStudentSheet(card)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeStudentSheet()});
