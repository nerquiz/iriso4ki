/* IATE Iris • browser UI. All selections and personal appearance stay on device. */
(function () {
  'use strict';
  var $=function(id){return document.getElementById(id);};
  var q=function(selector,root){return (root||document).querySelector(selector);};
  var qa=function(selector,root){return Array.prototype.slice.call((root||document).querySelectorAll(selector));};
  // GitHub Pages shares nerquiz.github.io with other repositories. Keep this
  // app's profile, settings, and cached data independent of other projects.
  var storagePrefix='iriso4ki.pages.v1.';
  var API_ORIGIN='https://iriso4ki.nerquiz.chatgpt.site';
  function get(k){try{return localStorage.getItem(storagePrefix+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem(storagePrefix+k,v);return true;}catch(e){return false;}}
  function remove(k){try{localStorage.removeItem(storagePrefix+k);}catch(e){}}
  function decode(raw,fallback){try{return JSON.parse(raw)||fallback;}catch(e){return fallback;}}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
  function number(n,d){n=Number(n);return isFinite(n)?n:d;}
  function hex(n){return '#'+('000000'+((Number(n)||0)&0xffffff).toString(16)).slice(-6).toUpperCase();}
  function parseHex(s){s=String(s).replace(/^#/,'').trim();return /^[0-9a-f]{6}$/i.test(s)?parseInt(s,16):null;}
  function tripKey(p){return p.groupId+'|'+p.subgroup+'|'+p.routeId+'|'+p.fromId+'|'+p.toId;}
  function fetchText(url,opt){return fetch(url,opt||{}).then(function(r){if(!r.ok||r.redirected&&String(r.url).indexOf('/auth')>=0)throw new Error('HTTP '+r.status);return r.text();});}
  function fetchSource(path){
    var controller=typeof AbortController==='function'?new AbortController():null;
    var opt={cache:'no-store',credentials:'omit',mode:'cors'},deadline=path.indexOf('/api/bus/')===0?15000:50000;
    if(controller)opt.signal=controller.signal;
    var timeout=null;
    var expired=new Promise(function(_,reject){timeout=setTimeout(function(){if(controller)controller.abort();reject(new Error('Источник не ответил вовремя'));},deadline);});
    function finish(){clearTimeout(timeout);}
    return Promise.race([fetchText(API_ORIGIN+path,opt),expired]).then(function(value){finish();return value;},function(error){finish();throw error;});
  }
  var palette=[
    ['Монохром',[0x080808,0x1a1a1a,0xf5f5f5,0xbdbdbd,0xa5f1c1,0xffd39e,0xffffff]],
    ['Мята',[0x0e1d25,0x162d36,0xf0f7f2,0xb5c9c4,0xa5f1c1,0xffd39e,0xa5f1c1]],
    ['Светлая',[0xf4f4ef,0xffffff,0x18231f,0x48544e,0x00633f,0x8a3700,0x203b32]],
    ['Океан',[0x091b31,0x15304b,0xedf6ff,0xb3cde2,0x78eedb,0xffd1a3,0x9edbff]],
    ['Сирень',[0x20182f,0x352743,0xfaf2ff,0xd3bfde,0xd7b4ff,0xffc5ae,0xefb8e3]]
  ];
  var colorNames=['Фон','Карточки','Основной текст','Подписи','Время автобуса','Время и даты пар','Кнопки'];
  var styles=[['round','Скруглённый',20],['square','Строгий',0],['glass','Стекло',24],['compact','Компакт',10]];
  var backdrops=[['solid','Однотонный'],['aurora','Сияние'],['geometry','Геометрия'],['night','Ночь'],['photo','Из галереи']];
  var iconNames=[['moon','Луна'],['cat','Кот'],['sunflower','Подсолнух'],['duo','Совмещение']];
  var quick=[0x080808,0xffffff,0xbfc8cf,0xa5f1c1,0xffd39e,0x7bddf4,0xb9a5ff,0xf49fbd];
  var tabs=['Сейчас','Автобусы','Занятия'];
  var weekdays=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
  var engine=null, C=null, current={tab:0,back:get('returning')==='1'}, now=Date.now(), out=null, back=null;
  var syncNote='', requestRevision=0, deferred=false, timer=null, transition=null,touch=null,screenMode='',screenY=0,lastFocus=null;
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var scope='app',draftProfile=null,dialog=null, toastTimer=null;
  function themeDefault(){return {values:palette[0][1].slice(),style:'round',backdrop:'solid',dim:.38,radius:20,swipeMode:'slide'};}
  function cleanTheme(obj){
    var t=themeDefault();obj=obj||{};
    if(Array.isArray(obj.values)&&obj.values.length===7)t.values=obj.values.map(function(n){return (number(n,0)&0xffffff);});
    if(styles.some(function(s){return s[0]===obj.style;}))t.style=obj.style;
    if(backdrops.some(function(s){return s[0]===obj.backdrop;}))t.backdrop=obj.backdrop;
    t.dim=clamp(number(obj.dim,t.dim),0,1);t.radius=clamp(number(obj.radius,t.radius),0,32);
    t.swipeMode=obj.swipeMode==='overlay'?'overlay':'slide';
    return t;
  }
  var themes={app:cleanTheme(decode(get('theme.app'),{})),widget:cleanTheme(decode(get('theme.widget'),{}))};
  var photos={app:get('photo.app'),widget:get('photo.widget')};
  function cloneTheme(t){return cleanTheme(JSON.parse(JSON.stringify(t)));}
  function rgba(c,a){return 'rgba('+((c>>16)&255)+','+((c>>8)&255)+','+(c&255)+','+a+')';}
  function rgbList(c){return ((c>>16)&255)+','+((c>>8)&255)+','+(c&255);}
  function luminance(c){var s=[(c>>16)&255,(c>>8)&255,c&255].map(function(v){v=v/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*s[0]+.7152*s[1]+.0722*s[2];}
  function wall(t,photo){
    var tint='linear-gradient('+rgba(t.values[0],t.dim)+','+rgba(t.values[0],t.dim)+')';
    var pic=null;
    if(t.backdrop==='aurora')pic='radial-gradient(ellipse at 82% 10%,#73d6b1 0%,transparent 55%),linear-gradient(145deg,#142e44,#183c45,#302748)';
    if(t.backdrop==='geometry')pic='linear-gradient(140deg,transparent 0%,transparent 42%,rgba(180,160,211,.28) 42%,rgba(180,160,211,.28) 64%,transparent 64%),linear-gradient(24deg,#7c554c,#59436d,#24354b)';
    if(t.backdrop==='night')pic='radial-gradient(circle at 82% 20%,#ead8b8 0%,#ead8b8 4%,transparent 6%),radial-gradient(circle at 23% 12%,#fff 0%,transparent 1%),radial-gradient(circle at 47% 47%,#fff 0%,transparent 1%),radial-gradient(circle at 14% 64%,#fff 0%,transparent 1%),linear-gradient(135deg,#10162f,#464465)';
    if(t.backdrop==='photo'&&photo&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo))pic='url("'+photo+'")';
    if(!pic)return 'none';
    return tint+','+pic;
  }
  function applyTheme(){
    var t=themes.app,r=document.documentElement,s=r.style,keys=['bg','card','ink','muted','bus','lesson','control'];
    keys.forEach(function(k,i){s.setProperty('--'+k,hex(t.values[i]));});
    s.setProperty('--card-rgb',rgbList(t.values[1]));
    s.setProperty('--card-alpha',t.style==='glass'?'.85':t.backdrop==='solid'?'1':'.94');
    s.setProperty('--radius',t.radius+'px');s.setProperty('--space',t.style==='compact'?'11px':'16px');s.setProperty('--pad',t.style==='compact'?'11px':'15px');
    s.setProperty('--lesson-border',rgba(t.values[5],.38));s.setProperty('--lesson-divider',rgba(t.values[5],.24));
    s.setProperty('--bus-border',rgba(t.values[4],.38));s.setProperty('--bus-divider',rgba(t.values[4],.24));
    var light=luminance(t.values[0])>.55;s.setProperty('--segment-selected',light?'#dce2e0':'#58585c');
    s.colorScheme=light?'light':'dark';
    $('wallpaper').style.backgroundImage=wall(t,photos.app);$('wallpaper').style.backgroundColor=hex(t.values[0]);
    var meta=q('meta[name=theme-color]');if(meta)meta.content=hex(t.values[0]);
  }
  function saveTheme(target,t,redraw){themes[target]=cleanTheme(t);if(!set('theme.'+target,JSON.stringify(themes[target])))showToast('Не удалось сохранить: хранилище браузера заполнено.');if(target==='app')applyTheme();if(redraw&&screenMode==='appearance')drawAppearance(true);}
  function showToast(message){var t=$('toast');t.textContent=message;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.hidden=true;},4200);}
  function dateGroup(ms,date){
    var key=C.dayKey(ms),today=C.dayKey(date),tomorrow=C.dayKey(date+86400000);
    var d=new Date(ms+3*3600000);
    return (key===today?'Сегодня · ':key===tomorrow?'Завтра · ':'')+weekdays[d.getUTCDay()]+' · '+C.day(ms);
  }
  function duration(delta){var total=Math.max(0,Math.ceil(delta/60000)),d=Math.floor(total/1440),h=Math.floor(total/60)%24,m=total%60;return (d?d+' д ':'')+(h?h+' ч ':'')+((m||!total)?m+' мин':'').trim();}
  function exactDuration(delta,accusative){
    var n=Math.max(0,Math.ceil(delta/60000)),d=Math.floor(n/1440),h=Math.floor(n/60)%24,m=n%60,parts=[];
    function word(v,one,few,many){var rem=v%100,last=v%10;return v+' '+(rem>=11&&rem<=14?many:last===1?one:last>=2&&last<=4?few:many);}
    if(d)parts.push(word(d,'день','дня','дней'));if(h)parts.push(word(h,'час','часа','часов'));
    if(m||!parts.length)parts.push(word(m,accusative?'минуту':'минута','минуты','минут'));return parts.join(' ');
  }
  function grouped(list,keyFn){var result=[];list.forEach(function(x){var k=C.dayKey(keyFn(x)),last=result[result.length-1];if(!last||last.key!==k){last={key:k,ms:keyFn(x),rows:[]};result.push(last);}last.rows.push(x);});return result;}
  function routeLine(returning){return '<div class="route-line"><span class="badge">'+esc(engine.routeNumber(engine.profile))+'</span><span>'+esc(engine.direction(engine.profile,returning))+'</span></div>';}
  function departure(ms){return '<div class="depart"><time class="bus-time">'+esc(C.time(ms))+'</time><span class="muted">'+(ms<=now?'отправление сейчас':'через '+esc(duration(ms-now)))+'</span></div>';}
  function busPreview(s,returning){
    var html='<section class="card">'+routeLine(returning);
    if(!s.buses.length)html+='<p class="muted">Нет рейсов в опубликованном расписании.</p>';
    else{
      var first=s.buses[0],groups=grouped(s.buses.slice(0,3),function(x){return x;});
      groups.forEach(function(g){html+='<p class="bus-date">'+esc(dateGroup(g.ms,now))+'</p>';if(g.rows.indexOf(first)>=0)html+=departure(first);
        var more=g.rows.filter(function(x){return x!==first;});if(more.length)html+='<p class="next-list">Далее: '+more.map(function(x){return esc(C.time(x));}).join(' · ')+'</p>';
      });
      html+='<button type="button" class="text-button" data-action="all-buses" data-back="'+(returning?'1':'0')+'">›&nbsp; Все отправления</button>';
    }
    return html+'</section>';
  }
  function dateCard(g,kind,html){return '<section class="card date-card '+(kind==='bus'?'bus-card':'')+'" data-date="'+esc(g.key)+'"><h3 class="date-label"><span class="cal" aria-hidden="true">▦</span>'+esc(dateGroup(g.ms,now))+'</h3>'+html+'</section>';}
  function busExpanded(s,returning,rev){
    var html='<div class="segments direction" role="group" aria-label="Направление"><button type="button" data-action="direction" data-back="0" aria-pressed="'+(!returning)+'">Туда</button>';
    if(rev)html+='<button type="button" data-action="direction" data-back="1" aria-pressed="'+returning+'">Обратно</button>';
    html+='</div>'+routeLine(returning);
    if(!s.buses.length)return html+'<section class="card muted">Нет рейсов в опубликованном расписании.</section>';
    var first=s.buses[0];
    grouped(s.buses.slice(0,36),function(x){return x;}).forEach(function(g){
      var inner=g.rows.indexOf(first)>=0?departure(first):'';
      var other=g.rows.filter(function(x){return x!==first;});
      if(other.length)inner+='<div class="time-grid">'+other.map(function(x){return '<time>'+esc(C.time(x))+'</time>';}).join('')+'</div>';
      html+=dateCard(g,'bus',inner);
    });
    return html;
  }
  function lessonCards(rows,detailed){
    var list=rows.slice(0,detailed?72:2),first=list[0],next=list.find(function(l){return l.start>now;});
    var html='<h2 class="section-title">▤&nbsp; '+(detailed?'Расписание занятий':'Ближайшие занятия')+'</h2>';
    if(!list.length)html+='<section class="card muted">На ближайшие даты пар не опубликовано.</section>';
    grouped(list,function(l){return l.start;}).forEach(function(g){
      var inner=g.rows.map(function(l){
        var running=l.start<=now&&now<l.end;
        var eta=l===first||l===next?'<p class="lesson-eta">'+(running?'До конца: '+esc(exactDuration(l.end-now,false)):'через '+esc(exactDuration(l.start-now,true)))+'</p>':'';
        return '<article class="lesson"><p class="lesson-time">'+(running?'Сейчас&nbsp; ':'')+esc(C.time(l.start))+'–'+esc(C.time(l.end))+'</p>'+eta+'<p class="lesson-name">'+esc(l.title)+'</p><p class="lesson-detail">'+esc([l.type,l.room].filter(Boolean).join(' · '))+'</p></article>';
      }).join('');
      html+=dateCard(g,'lesson',inner);
    });
    html+='<a class="text-button" href="https://timetable.iate.obninsk.ru/group/'+encodeURIComponent(engine.profile.groupId)+'" target="_blank" rel="noopener noreferrer">↗ Официальное расписание ИАТЭ</a>';
    return html;
  }
  function pageHTML(target){
    if(!engine||!out||!back)return '<section class="card">Загружаем расписание…</section>';
    var rev=engine.reverseAvailable(engine.profile),returning=target.back&&rev,s=returning?back:out;
    if(target.tab===0)return busPreview(s,returning)+(rev?busPreview(returning?out:back,!returning):'')+lessonCards(out.lessons,false);
    if(target.tab===1)return busExpanded(s,returning,rev);
    return lessonCards(out.lessons,true);
  }
  function yPos(){return window.pageYOffset||document.documentElement.scrollTop||0;}
  function clampY(y){var max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);window.scrollTo(0,clamp(y,0,max));}
  function renderHeader(){
    if(!engine||!C)return;
    $('clock').textContent=C.time(now)+' МСК';
    $('profileTitle').textContent=engine.profile.groupName+' · '+engine.profile.subgroup+' п/г';
    $('routeTitle').textContent=engine.routeNumber(engine.profile)+' · '+engine.direction(engine.profile,false);
    qa('#tabSelector button').forEach(function(b){var active=Number(b.getAttribute('data-tab'))===current.tab;b.setAttribute('aria-selected',String(active));});
    $('page').setAttribute('aria-label',tabs[current.tab]);
    var s=current.back?back:out;
    $('status').textContent=(s&&s.status||'Загрузка…')+(syncNote?' · '+syncNote:'');
    var pending=engine.refreshing();
    $('refreshButton').disabled=pending.academic&&pending.bus;$('refreshButton').textContent=pending.academic&&pending.bus?'↻ Сверяю…':'↻ Обновить';
  }
  function render(){
    if(transition){deferred=true;return;}
    var y=screenMode?screenY:yPos();renderHeader();$('page').innerHTML=pageHTML(current);
    if(!screenMode)clampY(y);
  }
  async function loadSnapshots(){
    if(!engine)return;var seq=++requestRevision,p=engine.profile,t=Date.now(),key=tripKey(p);
    try{
      var result=await Promise.all([engine.snapshot(t,false,72,p),engine.reverseAvailable(p)?engine.snapshot(t,true,72,p):engine.snapshot(t,false,72,p)]);
      if(seq!==requestRevision||key!==tripKey(engine.profile))return;
      now=t;out=result[0];back=result[1];current.back=current.back&&engine.reverseAvailable(p);
      if(transition){deferred=true;return;}render();
    }catch(e){if(!out){$('page').innerHTML='<section class="card">Данные пока недоступны. Подключись к интернету и попробуй обновить.</section>';}$('status').textContent='Не удалось прочитать сохранённое расписание.';}
  }
  async function refresh(force){
    if(!engine)return;
    var startKey=tripKey(engine.profile);
    syncNote=navigator.onLine===false?'Нет сети.':'';
    try{
      var note=await engine.refresh(!!force,false,function(){loadSnapshots();});
      if(force&&startKey===tripKey(engine.profile))showToast(note);
    }catch(e){if(startKey===tripKey(engine.profile)){if(force)showToast('Не удалось обновить. Доступны сохранённые данные.');syncNote='Источник недоступен.';}}
    finally{await loadSnapshots();renderHeader();}
  }
  function setupClock(){
    clearTimeout(timer);
    if(document.visibilityState==='hidden')return;
    timer=setTimeout(function(){
      // Re-arm the clock now, regardless of how long either network request takes.
      setupClock();loadSnapshots();refresh(false);
    },Math.max(30,60000-(Date.now()%60000)));
  }

  /* Horizontal swipe: only pager content moves; one document scroller owns y. */
  var pager=$('pager'),page=$('page');
  function shade(node,amount){var overlay=q('.page-shade',node);if(!overlay){overlay=document.createElement('span');overlay.className='page-shade';overlay.setAttribute('aria-hidden','true');node.appendChild(overlay);}overlay.style.opacity=String(amount);}
  function startTransition(target,dir,overlay){
    if(transition)return;
    var width=pager.clientWidth||1,y=yPos(),height=page.offsetHeight;
    var shell=document.createElement('div');shell.className='reveal-shell';shell.setAttribute('aria-hidden','true');var preview=document.createElement('div');preview.className='page page-preview';preview.setAttribute('aria-hidden','true');preview.innerHTML=pageHTML(target);shell.appendChild(preview);
    pager.style.height=height+'px';pager.classList.add('moving');page.style.pointerEvents='none';pager.appendChild(shell);
    transition={target:target,dir:dir,overlay:overlay,width:width,travel:width,preview:preview,shell:shell,x:0,y:y,animating:false};
    position(0,false);
  }
  function position(x,anim){
    var t=transition;if(!t)return;
    t.x=clamp(x,-t.travel,t.travel);var progress=Math.min(1,Math.abs(t.x)/t.travel);
    var durationMs=anim&&!reduced?250:0,style=durationMs?'transform '+durationMs+'ms cubic-bezier(.22,.75,.22,1)':'none';
    page.style.transition=style;t.preview.style.transition=style;
    if(t.overlay){
      // Front page always follows the finger. Adjacent page is revealed behind
      // it, parallax + scale + shade progressively resolve as it is exposed.
      var rear=t.dir*t.width*.24*(1-progress),scale=.90+.10*progress;
      page.style.zIndex='3';t.shell.style.zIndex='1';
      page.style.transform='translate3d('+t.x+'px,0,0)';
      t.preview.style.transformOrigin='center '+Math.max(0,Math.min(t.preview.offsetHeight,window.innerHeight/2-pager.getBoundingClientRect().top))+'px';
      t.preview.style.transform='translate3d('+rear+'px,0,0) scale('+scale+')';
      var clipped=t.dir>0?'inset(0 0 0 '+(100*(1-progress))+'%)':'inset(0 '+(100*(1-progress))+'% 0 0)';
      t.shell.style.transition=durationMs?'clip-path '+durationMs+'ms ease-out':'none';
      t.shell.style.webkitTransition=durationMs?'-webkit-clip-path '+durationMs+'ms ease-out':'none';
      t.shell.style.clipPath=clipped;t.shell.style.webkitClipPath=clipped;
      shade(t.preview,.5*(1-progress));
    }else{
      var gap=progress<=0||progress>=1?0:12*Math.sin(Math.PI*progress);
      page.style.transform='translate3d('+t.x+'px,0,0)';
      t.preview.style.transform='translate3d('+(t.dir*(t.width*(1-progress)+gap))+'px,0,0)';
    }
    qa('.page-shade',pager).forEach(function(s){s.style.transition=durationMs?'opacity '+durationMs+'ms ease-out':'none';});
  }
  function settle(commit){
    var t=transition;if(!t||t.animating)return;t.animating=true;
    position(commit?-t.dir*t.travel:0,true);
    setTimeout(function(){
      if(transition!==t)return;
      if(commit){current=t.target;set('returning',current.back?'1':'0');}
      if(t.shell.parentNode)t.shell.parentNode.removeChild(t.shell);
      qa('.page-shade',page).forEach(function(s){s.parentNode.removeChild(s);});
      page.removeAttribute('style');pager.style.height='';pager.classList.remove('moving');transition=null;
      renderHeader();page.innerHTML=pageHTML(current);clampY(t.y);
      if(deferred){deferred=false;render();clampY(t.y);}
    },reduced?1:265);
  }
  function select(target,fromDirection){
    if(!engine||transition)return;
    target.back=!!target.back&&engine.reverseAvailable(engine.profile);
    if(target.tab===current.tab&&target.back===current.back)return;
    var dir=target.tab===current.tab?(target.back?1:-1):(target.tab>current.tab?1:-1);
    if(reduced){var y=yPos();current=target;set('returning',current.back?'1':'0');render();clampY(y);return;}
    startTransition(target,dir,!fromDirection&&themeSwipe()==='overlay');
    requestAnimationFrame(function(){requestAnimationFrame(function(){settle(true);});});
  }
  function themeSwipe(){return themes.app.swipeMode;}
  function onTouchStart(e){if(!engine||transition||e.touches.length!==1)return;var t=e.touches[0];touch={x:t.clientX,y:t.clientY,start:Date.now(),axis:null,last:0};}
  function onTouchMove(e){
    if(!touch||e.touches.length!==1||transition&&transition.animating)return;
    var t=e.touches[0],x=t.clientX-touch.x,y=t.clientY-touch.y;
    if(touch.axis===null){
      if(Math.abs(x)<10&&Math.abs(y)<10)return;
      touch.axis=Math.abs(x)>Math.abs(y)*1.2?'x':'y';
    }
    if(touch.axis!=='x')return;
    var dir=x<0?1:-1,targetTab=current.tab+dir;
    if(targetTab<0||targetTab>2){if(transition&&!transition.animating)settle(false);return;}
    if(e.cancelable)e.preventDefault();
    if(!transition)startTransition({tab:targetTab,back:current.back},dir,themeSwipe()==='overlay');
    if(transition.dir!==dir){settle(false);return;}
    var distance=clamp(x,-transition.travel,transition.travel);
    touch.last=distance;position(distance,false);
  }
  function onTouchEnd(e,cancel){
    if(!touch)return;var t=touch;touch=null;
    if(!transition||transition.animating)return;
    var x=t.last,elapsed=Math.max(1,Date.now()-t.start);
    var fast=Math.abs(x)>30&&Math.abs(x)/elapsed>.45;
    settle(!cancel&&(Math.abs(x)>transition.width*.24||fast));
  }
  pager.addEventListener('touchstart',onTouchStart,{passive:true});
  pager.addEventListener('touchmove',onTouchMove,{passive:false});
  pager.addEventListener('touchend',function(e){onTouchEnd(e,false);},{passive:true});
  pager.addEventListener('touchcancel',function(e){onTouchEnd(e,true);},{passive:true});

  /* Profile, appearance, widget instructions. */
  function showScreen(mode,title,html,keep){
    var screen=$('screen'),scroll=keep?screen.scrollTop:0;
    if(!screenMode){lastFocus=document.activeElement;screenY=yPos();document.body.style.top='-'+screenY+'px';document.body.classList.add('modal-open');}
    screenMode=mode;screen.hidden=false;$('app').setAttribute('aria-hidden','true');
    screen.innerHTML='<div class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="sheet-head"><h2>'+esc(title)+'</h2><button class="btn" type="button" data-action="close-screen">Готово</button></div>'+html+'</div>';
    screen.scrollTop=scroll;if(!keep){var done=q('.sheet-head button',screen);if(done)done.focus();}
  }
  function closeScreen(){
    $('screen').hidden=true;$('screen').innerHTML='';screenMode='';$('app').removeAttribute('aria-hidden');
    document.body.classList.remove('modal-open');document.body.style.top='';clampY(screenY);
    if(lastFocus&&lastFocus.focus){try{lastFocus.focus({preventScroll:true});}catch(e){lastFocus.focus();}clampY(screenY);}lastFocus=null;
  }
  function options(rows,value,label,empty){
    var result=empty?'<option value="">Выбрать</option>':'';
    return result+rows.map(function(r){return '<option value="'+esc(r.id)+'" '+(String(r.id)===String(value)?'selected':'')+'>'+esc(label(r))+'</option>';}).join('');
  }
  function fieldSelect(id,title,rows,value,label,empty,disabled){
    return '<label class="field">'+title+'<select id="'+id+'" '+(disabled?'disabled':'')+'>'+options(rows,value,label,empty)+'</select></label>';
  }
  function openProfile(){
    if(!engine)return;draftProfile=Object.assign({},engine.profile);drawProfile(false);
  }
  function drawProfile(keep){
    var p=draftProfile,g=engine.groups.find(function(x){return x.id===p.groupId;}),r=engine.routes.find(function(x){return x.id===p.routeId;});
    var sg=g?engine.subgroups(g):[],orig=r?engine.origins(r.id):[],dest=r&&p.fromId?engine.destinations(r.id,p.fromId):[];
    var valid=!!g&&!!r&&sg.indexOf(Number(p.subgroup))>=0&&orig.some(function(x){return x.id===p.fromId;})&&dest.some(function(x){return x.id===p.toId;});
    var html='<p class="sub">Один выбор для расписания и маршрута. Общие занятия видны в каждой подгруппе.</p><div class="section"><h3>01 / ИАТЭ · Мои пары</h3><label class="field">Найти учебную группу<input type="search" id="groupSearch" placeholder="Например, ИС2-Б26" autocomplete="off"></label>'+
      fieldSelect('groupSelect','Учебная группа',engine.groups,p.groupId,function(x){return x.name;},true,false)+
      fieldSelect('subSelect','Подгруппа',sg.map(function(x){return {id:String(x),name:x+' п/г'};}),String(p.subgroup),function(x){return x.name;},true,!g)+(g&&engine.subgroupExplanation?'<p class="hint">'+esc(engine.subgroupExplanation(g))+'</p>':'')+
      '<button class="btn block" type="button" data-action="refresh-groups">Обновить список групп</button></div><div class="section"><h3>02 / ОБНИНСК · Мой автобус</h3>'+
      fieldSelect('routeSelect','Маршрут',engine.routes,p.routeId,function(x){return x.label;},true,false)+
      fieldSelect('fromSelect','Откуда',orig,p.fromId,function(x){return x.label;},true,!r)+
      fieldSelect('toSelect','Куда',dest,p.toId,function(x){return x.label;},true,!p.fromId)+
      '<p class="hint">В списке «Куда» только остановки, до которых идёт выбранный автобус от точки отправления.</p>'+
      (valid?'<p class="notice">'+(engine.reverseAvailable(p)?'Обратный маршрут доступен.':'Обратный маршрут не подтверждён.')+'</p>':'')+'</div><button class="btn primary block" type="button" data-action="save-profile" '+(valid?'':'disabled')+'>Сохранить выбор</button>';
    showScreen('profile','Группа и поездка',html,keep);
  }
  function previewHTML(t,target,photo,id){
    var c=t.values,vars='--preview-bg:'+hex(c[0])+';--preview-card:'+rgba(c[1],t.style==='glass'?.85:1)+';--preview-ink:'+hex(c[2])+';--preview-muted:'+hex(c[3])+';--preview-bus:'+hex(c[4])+';--preview-lesson:'+hex(c[5])+';--preview-radius:'+t.radius+'px;background-image:'+wall(t,photo);
    var route=engine?engine.routeNumber(engine.profile)+' '+engine.direction(engine.profile,false):'№2 Универмаг → ИАТЭ';
    var group=engine?engine.profile.groupName+' · '+engine.profile.subgroup+' п/г':'ИС2-Б26 · 1 п/г';
    return '<div class="preview '+(target==='app'?'app-preview':'')+'" id="'+esc(id||'themePreview')+'" aria-label="Предпросмотр оформления" style="'+esc(vars)+'">'+
      (target==='app'?'<div class="mini-row"><strong>Пары и маршрут</strong><span>⚙</span></div><small class="mini-muted">Сейчас · Автобусы · Занятия</small>':'')+
      '<div class="mini-card"><div class="mini-row"><strong style="font-size:12px">'+esc(route)+'</strong><span>⚙</span></div><p class="preview-bus">12:22</p><p class="preview-lesson">Сегодня · 15:00–16:35</p><strong style="font-size:14px">Физическая культура</strong><div class="mini-row"><small class="mini-muted">'+esc(group)+'</small><span>↻</span></div></div></div>';
  }
  function openAppearance(target){scope=target==='widget'?'widget':'app';drawAppearance(false);}
  function drawAppearance(keep){
    var t=themes[scope],photo=photos[scope];
    var html='<p class="sub">Оформление приложения и виджета независимое. Настройки хранятся на устройстве.</p><div class="segments" role="tablist" aria-label="Оформление"><button type="button" data-action="scope" data-scope="app" aria-selected="'+(scope==='app')+'">Приложение</button><button type="button" data-action="scope" data-scope="widget" aria-selected="'+(scope==='widget')+'">Виджет</button></div>'+previewHTML(t,scope,photo,scope+'-theme-preview');
    if(scope==='app'){
      html+='<div class="section"><h3>Иконка на главном экране</h3><div class="options icons">'+iconNames.map(function(x){return '<button class="option icon-choice" type="button" data-action="icon" data-icon="'+x[0]+'"><img loading="lazy" src="./icons/'+x[0]+'-180.png" alt="">'+x[1]+'</button>';}).join('')+'</div><p class="hint">Установленная иконка PWA автоматически не меняется. Открой выбранную версию в Safari и добавь её на экран Домой заново.</p></div><div class="section"><h3>Анимация вкладок</h3><div class="options">'+[['slide','Свайп','Страницы рядом с промежутком.'],['overlay','Свайп с накладыванием','Передняя страница накрывает заднюю.']].map(function(m){return '<button type="button" class="option '+(t.swipeMode===m[0]?'selected':'')+'" data-action="swipe-style" data-value="'+m[0]+'">'+(t.swipeMode===m[0]?'✓ ':'')+m[1]+'<small class="hint" style="display:block;margin-top:5px">'+m[2]+'</small></button>';}).join('')+'</div></div>';
    }else{html+='<div class="section"><h3>Виджет iPhone</h3><p class="hint">На iOS виджет работает через бесплатное приложение Scriptable. Это локальный предпросмотр. Чтобы перенести внешний вид, вручную скопируй параметры и вставь их в Scriptable. Фон-фото выбирается отдельно в самом Scriptable.</p><button class="btn block" data-action="widget-guide" type="button">Настроить виджет</button></div>';}
    html+='<div class="section"><h3>Цветовая гамма</h3><div class="options">'+palette.map(function(p,i){var selected=String(p[1])===String(t.values);return '<button class="option '+(selected?'selected':'')+'" type="button" data-action="palette" data-index="'+i+'">'+(selected?'✓ ':'')+p[0]+'<span class="dots">'+[0,2,4,5].map(function(k){return '<span class="dot" style="background:'+hex(p[1][k])+'"></span>';}).join('')+'</span></button>';}).join('')+'</div></div>';
    html+='<div class="section"><h3>Свои цвета</h3>'+colorNames.map(function(n,i){return '<button class="choice-line" type="button" data-action="color" data-index="'+i+'"><span class="swatch" style="background:'+hex(t.values[i])+'"></span><span class="name">'+n+'</span><span class="value">'+hex(t.values[i])+' ›</span></button>';}).join('')+'</div>';
    html+='<div class="section"><h3>Стиль '+(scope==='app'?'приложения':'виджета')+'</h3><div class="options">'+styles.map(function(s){return '<button class="option '+(t.style===s[0]?'selected':'')+'" type="button" data-action="style" data-value="'+s[0]+'">'+'<span class="style-thumb" style="border-radius:'+s[2]+'px;background:'+hex(t.values[1])+';'+(s[0]==='glass'?'background-image:linear-gradient(145deg,rgba(255,255,255,.25),transparent 75%);':'')+'"><span style="color:'+hex(t.values[4])+'">12:22</span><small style="color:'+hex(t.values[5])+'">'+(s[0]==='compact'?'Пара':'15:00–16:35')+'</small></span>'+(t.style===s[0]?'✓ ':'')+s[1]+'</button>';}).join('')+'</div><button type="button" class="choice-line" data-action="radius"><span class="name">Закругление</span><span class="value">'+t.radius+' ›</span></button></div>';
    html+='<div class="section"><h3>Фон</h3><div class="options">'+backdrops.filter(function(b){return b[0]!=='photo'||photo;}).map(function(b){var a=cloneTheme(t);a.backdrop=b[0];return '<button type="button" class="option '+(t.backdrop===b[0]?'selected':'')+'" data-action="background" data-value="'+b[0]+'"><span class="mini-background" style="background-color:'+hex(t.values[0])+';background-image:'+esc(wall(a,photo))+'"></span>'+(t.backdrop===b[0]?'✓ ':'')+b[1]+'</button>';}).join('')+'</div><label class="field">Фото из галереи<input type="file" id="wallpaperInput" accept="image/*"></label>';
    if(photo)html+='<button class="btn danger block" type="button" data-action="clear-photo">Удалить сохранённую фотографию</button>';
    if(t.backdrop!=='solid')html+='<button type="button" class="choice-line" data-action="tint"><span class="name">Оттенок фона и затемнение</span><span class="value">'+Math.round(t.dim*100)+'% ›</span></button>';
    html+='</div><button type="button" class="btn danger block" data-action="reset-theme">Сбросить оформление</button>';
    showScreen('appearance','Оформление',html,keep);
  }
  function editModal(kind,index){
    if(dialog)return;
    dialog={kind:kind,index:index,target:scope,draft:cloneTheme(themes[scope])};
    drawDialog();
  }
  function drawDialog(){
    var d=dialog,t=d.draft,isRadius=d.kind==='radius',isTint=d.kind==='tint',title=isRadius?'Закругление':isTint?'Оттенок фона':colorNames[d.index];
    var html='<div class="dialog" role="dialog" aria-modal="true" aria-label="'+title+'"><h2>'+title+'</h2><div id="modalPreview">'+previewHTML(t,d.target,photos[d.target],'modal-preview')+'</div>';
    if(isRadius)html+='<label>Закругление · <span id="rangeValue">'+t.radius+'</span><input id="modalRange" type="range" min="0" max="32" step="1" value="'+t.radius+'"></label>';
    else{
      if(isTint)html+='<p class="small">Цвет фона накладывается поверх изображения. Настрой оттенок и затемнение.</p><label>Наложение · <span id="rangeValue">'+Math.round(t.dim*100)+'</span>%<input id="modalRange" type="range" min="0" max="100" step="1" value="'+Math.round(t.dim*100)+'"></label>';
      html+='<div class="color-pair"><input type="color" id="modalColor" aria-label="Выбрать цвет" value="'+hex(t.values[d.index])+'"><input class="input" type="text" id="modalHex" aria-label="HEX" value="'+hex(t.values[d.index])+'" maxlength="7" autocapitalize="characters" autocorrect="off" spellcheck="false"></div><div class="quick-grid">'+quick.map(function(n){return '<button type="button" aria-label="'+hex(n)+'" style="background:'+hex(n)+'" data-action="quick-color" data-color="'+n+'"></button>';}).join('')+'</div>';
    }
    html+='<div class="footer-actions"><button type="button" class="btn" data-action="cancel-dialog">Отмена</button><button type="button" id="applyDialog" class="btn primary" data-action="apply-dialog">Применить</button></div></div>';
    $('dialogLayer').innerHTML=html;$('dialogLayer').hidden=false;var focus=q('button',$('dialogLayer'));if(focus)focus.focus();
  }
  function updateDialogPreview(){
    var d=dialog;if(!d)return;$('modalPreview').innerHTML=previewHTML(d.draft,d.target,photos[d.target],'modal-preview');
    if(d.kind==='radius')$('rangeValue').textContent=d.draft.radius;
    if(d.kind==='tint')$('rangeValue').textContent=Math.round(d.draft.dim*100);
  }
  function closeDialog(apply){var d=dialog;if(!d)return;dialog=null;$('dialogLayer').hidden=true;$('dialogLayer').innerHTML='';if(apply)saveTheme(d.target,d.draft,true);}
  function importPhoto(file,target){
    if(!file)return;if(file.size>40*1024*1024){showToast('Выбери фото до 40 МБ');return;}
    var reader=new FileReader();reader.onerror=function(){showToast('Не удалось открыть фото.');};reader.onload=function(){
      var img=new Image();img.onload=function(){
        try{
          var max=target==='widget'?720:1280,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          var ctx=canvas.getContext('2d');ctx.fillStyle='#080808';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
          var url=canvas.toDataURL('image/jpeg',.78);
          if(!set('photo.'+target,url)){showToast('Не хватило памяти браузера: выбери фото меньшего размера.');return;}
          photos[target]=url;var t=cloneTheme(themes[target]);t.backdrop='photo';saveTheme(target,t,true);
        }catch(e){showToast('Не удалось обработать фото.');}
      };img.onerror=function(){showToast('Этот формат изображения не удалось открыть.');};img.src=String(reader.result);
    };reader.readAsDataURL(file);
  }
  function baseURL(){return new URL('./',window.location.href).href;}
  function iconPage(icon){return icon==='moon'?'index.html':icon+'.html';}
  function iconInstall(icon){
    var name=iconNames.find(function(i){return i[0]===icon;});if(!name)return;
    showScreen('install','Установка иконки', '<div class="section"><img alt="" src="./icons/'+icon+'-180.png" style="width:76px;border-radius:16px;display:block;margin:auto"><h3>'+esc(name[1])+'</h3><p class="hint">Открой эту версию в Safari, нажми «Поделиться» → «На экран Домой». Уже установленная иконка не изменится сама. При необходимости убери старый ярлык; перед этим сохрани параметры группы. На iOS отдельные установленные веб-приложения могут иметь отдельное хранилище.</p><a class="btn block btn-link" href="./'+iconPage(icon)+'" target="_blank" rel="noopener">Открыть версию с иконкой</a><button type="button" class="btn block" data-action="copy-install-link" data-icon="'+icon+'">Скопировать ссылку для Safari</button></div>');
  }
  function openInstall(){
    var standalone=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;
    showScreen('install','На главный экран',
      '<p class="sub">Бесплатное веб-приложение. Не нужен Xcode, TestFlight или подписка Apple.</p><div class="section"><h3>iPhone</h3><ol class="steps"><li>Открой эту страницу именно в Safari.</li><li>Нажми «Поделиться» (квадрат со стрелкой вверх).</li><li>Выбери «На экран Домой», затем «Добавить».</li><li>Дождись сообщения об офлайн-копии, если нужна работа без сети.</li></ol><p class="hint">В старых версиях iOS используй меню Safari. Системные виджеты доступны с iOS 14; приложение Scriptable должно поддерживать твою версию iOS.</p></div><div class="section"><h3>Android</h3><p class="hint">В браузере Chrome открой меню → «Установить приложение» или «Добавить на главный экран».</p></div><div class="section"><h3>Выбрать аватарку</h3><div class="options icons">'+iconNames.map(function(x){return '<button class="option icon-choice" type="button" data-action="icon" data-icon="'+x[0]+'"><img alt="" src="./icons/'+x[0]+'-180.png">'+x[1]+'</button>';}).join('')+'</div></div>'+(standalone?'<p class="notice">Сейчас открыта установленная версия.</p>':'')+'<button class="btn block" data-action="widget-guide" type="button">Отдельный виджет для iPhone</button>');
  }
  function widgetConfig(){
    var p=engine?engine.profile:{groupId:'671',groupName:'ИС2-Б26',subgroup:1,routeId:'2',fromId:'s9',toId:'s20'};
    return JSON.stringify({groupId:p.groupId,groupName:p.groupName,subgroup:Number(p.subgroup),routeId:p.routeId,fromId:p.fromId,toId:p.toId,returning:!!current.back,appearance:themes.widget,pwaURL:baseURL()});
  }
  function widgetGuide(){
    showScreen('widget-guide','Виджет для iPhone',
      '<p class="sub">PWA не может самостоятельно добавить обычный виджет iOS. Используй бесплатное приложение Scriptable.</p><div class="section"><h3>1 / Установи Scriptable</h3><a class="btn block btn-link" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener noreferrer">Открыть App Store</a><p class="hint">Нужен iOS 14 или новее для системного виджета. Совместимость конкретной модели зависит от версии Scriptable, доступной для твоего Apple ID.</p></div><div class="section"><h3>2 / Добавь программу</h3><a class="btn primary block" href="./widget.js" download="ИАТЭ.js">Скачать скрипт ИАТЭ.js</a><ol class="steps"><li>Сохрани файл в «Файлы» → iCloud Drive → Scriptable, если включена синхронизация.</li><li>Или открой загруженный файл в «Файлах», скопируй его текст, в Scriptable нажми «+» и вставь его в новый скрипт с названием «ИАТЭ».</li><li>Запусти его один раз и выбери настройки, если приложение спросит.</li></ol></div><div class="section"><h3>3 / Скопируй настройки виджета</h3><textarea class="code" id="widgetParameter" readonly spellcheck="false">'+esc(widgetConfig())+'</textarea><button class="btn primary block" type="button" data-action="copy-widget">Скопировать параметры</button><button class="btn block" type="button" data-action="download-widget-config">Скачать файл настроек JSON</button><p class="hint">Группа, подгруппа, направление и тема уже включены. Можно скачать JSON, затем в запущенном скрипте выбрать «Импорт настроек из файла». Изображение фона отдельно выбирается в Scriptable. Параметры не содержат фотографии.</p></div><div class="section"><h3>4 / На экран Домой</h3><ol class="steps"><li>Удерживай свободное место на рабочем экране, нажми «+» и найди Scriptable.</li><li>Выбери размер виджета и добавь его.</li><li>Удержи новый виджет → «Изменить виджет» → Script: ИАТЭ.</li><li>В поле Parameter вставь скопированный JSON. Если поля нет, запусти скрипт и настрой вручную.</li></ol><p class="hint">iOS сам решает, когда обновить виджет. Отправления плановые; точность отображения каждую минуту в фоновом режиме не гарантируется.</p></div>');
  }
  function downloadConfig(){
    var data=widgetConfig(),blob=new Blob([data],{type:'application/json'}),href=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=href;a.download='IATE-widget-config.json';document.body.appendChild(a);a.click();document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(href);},60000);
  }
  function copy(text){
    if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(text).then(function(){showToast('Скопировано');},function(){fallback();});
    function fallback(){
      var el=document.createElement('textarea');el.value=text;el.setAttribute('readonly','');el.style.position='fixed';el.style.top='0';el.style.opacity='0';document.body.appendChild(el);
      el.focus();el.select();el.setSelectionRange(0,el.value.length);
      try{if(document.execCommand('copy'))showToast('Скопировано');else throw new Error('copy');}
      catch(e){showToast('Не удалось скопировать автоматически. Удержи текст и выбери «Копировать».');}
      document.body.removeChild(el);
    }
    fallback();
  }
  function handleClick(e){
    if(e.target===$('dialogLayer')){closeDialog(false);return;}
    var button=e.target.closest&&e.target.closest('[data-action]');if(!button||button.disabled)return;
    var action=button.getAttribute('data-action'),a=button.dataset;
    if(action==='tab')select({tab:Number(a.tab),back:current.back},false);
    else if(action==='all-buses'||action==='direction')select({tab:1,back:a.back==='1'},true);
    else if(action==='appearance')openAppearance('app');
    else if(action==='profile')openProfile();
    else if(action==='close-screen')closeScreen();
    else if(action==='refresh')refresh(true);
    else if(action==='install')openInstall();
    else if(action==='widget-guide')widgetGuide();
    else if(action==='icon')iconInstall(a.icon);
    else if(action==='copy-install-link')copy(baseURL()+iconPage(a.icon));
    else if(action==='copy-widget')copy(widgetConfig());
    else if(action==='download-widget-config')downloadConfig();
    else if(action==='scope'){scope=a.scope==='widget'?'widget':'app';drawAppearance(true);}
    else if(action==='save-profile'){
      if(!engine||!draftProfile)return;
      var group=engine.groups.find(function(g){return g.id===draftProfile.groupId;});
      if(group)draftProfile.groupName=group.name;
      draftProfile.configured=true;
      if(engine.saveProfile(draftProfile)){current.back=false;set('returning','0');syncNote='';closeScreen();loadSnapshots();refresh(true);}
      else showToast('Проверь группу, подгруппу, маршрут и остановки.');
    }
    else if(action==='refresh-groups'){button.disabled=true;engine.refreshGroups().then(function(note){showToast(note);drawProfile(true);},function(){showToast('Источник недоступен.');button.disabled=false;});}
    else if(action==='palette'){var t=cloneTheme(themes[scope]);t.values=palette[Number(a.index)][1].slice();saveTheme(scope,t,true);}
    else if(action==='swipe-style'){var st=cloneTheme(themes.app);st.swipeMode=a.value;saveTheme('app',st,true);}
    else if(action==='style'){var ts=cloneTheme(themes[scope]),style=styles.find(function(x){return x[0]===a.value;});if(style){ts.style=style[0];ts.radius=style[2];saveTheme(scope,ts,true);}}
    else if(action==='background'){var tb=cloneTheme(themes[scope]);tb.backdrop=a.value;saveTheme(scope,tb,true);}
    else if(action==='color')editModal('color',Number(a.index));
    else if(action==='radius')editModal('radius',-1);
    else if(action==='tint')editModal('tint',0);
    else if(action==='apply-dialog'){if(!$('applyDialog').disabled)closeDialog(true);}
    else if(action==='cancel-dialog')closeDialog(false);
    else if(action==='quick-color'&&dialog){dialog.draft.values[dialog.index]=Number(a.color);$('modalHex').value=hex(Number(a.color));$('modalColor').value=hex(Number(a.color));$('applyDialog').disabled=false;updateDialogPreview();}
    else if(action==='clear-photo'){remove('photo.'+scope);photos[scope]=null;var tp=cloneTheme(themes[scope]);if(tp.backdrop==='photo')tp.backdrop='solid';saveTheme(scope,tp,true);}
    else if(action==='reset-theme')saveTheme(scope,themeDefault(),true);
  }
  document.addEventListener('click',handleClick);
  document.addEventListener('change',function(e){
    var el=e.target,id=el.id;
    if(screenMode==='profile'&&draftProfile){
      if(id==='groupSelect'){var g=engine.groups.find(function(x){return x.id===el.value;});draftProfile.groupId=el.value;draftProfile.groupName=g?g.name:'';draftProfile.subgroup=0;drawProfile(true);}
      else if(id==='subSelect'){draftProfile.subgroup=Number(el.value);drawProfile(true);}
      else if(id==='routeSelect'){draftProfile.routeId=el.value;draftProfile.fromId='';draftProfile.toId='';drawProfile(true);}
      else if(id==='fromSelect'){draftProfile.fromId=el.value;draftProfile.toId='';drawProfile(true);}
      else if(id==='toSelect'){draftProfile.toId=el.value;drawProfile(true);}
    }
    if(id==='wallpaperInput')importPhoto(el.files&&el.files[0],scope);
  });
  document.addEventListener('input',function(e){
    var el=e.target,id=el.id;
    if(id==='groupSearch'&&draftProfile){
      var needle=el.value.toLowerCase().replace(/[^a-zа-яё0-9]/gi,''),rows=engine.groups.filter(function(x){return x.name.toLowerCase().replace(/[^a-zа-яё0-9]/gi,'').indexOf(needle)>=0;});
      var currentGroup=engine.groups.find(function(x){return x.id===draftProfile.groupId;});
      if(currentGroup&&!rows.some(function(x){return x.id===currentGroup.id;}))rows.unshift(currentGroup);
      $('groupSelect').innerHTML=options(rows,draftProfile.groupId,function(x){return x.name;},true);return;
    }
    if(!dialog)return;
    if(id==='modalRange'){if(dialog.kind==='radius')dialog.draft.radius=Number(el.value);else dialog.draft.dim=Number(el.value)/100;updateDialogPreview();}
    else if(id==='modalColor'){var c=parseHex(el.value);if(c!==null){dialog.draft.values[dialog.index]=c;$('modalHex').value=hex(c);$('applyDialog').disabled=false;updateDialogPreview();}}
    else if(id==='modalHex'){var h=parseHex(el.value);$('applyDialog').disabled=h===null;if(h!==null){dialog.draft.values[dialog.index]=h;$('modalColor').value=hex(h);updateDialogPreview();}}
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(dialog)closeDialog(false);else if(screenMode)closeScreen();}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){if(document.activeElement&&document.activeElement.getAttribute('role')==='tab'){e.preventDefault();select({tab:clamp(current.tab+(e.key==='ArrowRight'?1:-1),0,2),back:current.back},false);}}});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'){loadSnapshots();refresh(false);setupClock();}else clearTimeout(timer);});
  window.addEventListener('online',function(){refresh(false);});
  window.addEventListener('offline',function(){syncNote='Нет сети. Используется сохранённая копия.';renderHeader();});

  async function init(){
    applyTheme();
    if('serviceWorker' in navigator&&window.isSecureContext){
      try{
        navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.type==='IATE_CACHE'){$('cacheStatus').textContent=e.data.ok?'Офлайн-копия готова.':'Не все данные сохранены для офлайн-режима.';}});
        var sw=await navigator.serviceWorker.register('./sw.js',{scope:'./'});navigator.serviceWorker.ready.then(function(reg){if(reg.active)reg.active.postMessage({type:'IATE_CACHE_STATUS'});});
      }catch(e){$('cacheStatus').textContent='Офлайн-кеш недоступен в этом браузере.';}
    }else{$('cacheStatus').textContent='Для офлайн-установки нужен HTTPS и поддержка Service Worker.';}
    try{
      if(!window.IATEEngine)throw new Error('engine');
      C=window.IATEEngine.clock;
      engine=window.IATEEngine.create({
        read:function(path){return fetchText('./data/'+path);},
        fetch:function(url){var path=window.IATEEngine.proxyPath(url);if(!path||path.indexOf('/api/')!==0)throw new Error('unsupported');return fetchSource(path);},
        get:function(k){return get('data.'+k);},set:function(k,v){if(!set('data.'+k,v))throw new Error('storage');}
      });
      await engine.init();
      await loadSnapshots();
      if(!engine.profile.configured)openProfile();
      refresh(false);setupClock();
    }catch(e){$('page').innerHTML='<section class="card">Не удалось загрузить расписание. Проверь интернет, затем обнови страницу.</section>';$('status').textContent='Ошибка загрузки данных.';console.error(e);}
  }
  init();
}());
