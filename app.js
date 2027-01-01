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
  var teachers=null,engine=null, C=null, current={tab:0,back:get('returning')==='1'}, now=Date.now(), out=null, back=null;
  var syncNote='', requestRevision=0, deferred=false, timer=null, transition=null,touch=null,screenMode='',screenY=0,lastFocus=null;
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var scope='app',draftProfile=null,dialog=null, toastTimer=null;
  function themeDefault(){return {values:palette[0][1].slice(),style:'round',backdrop:'solid',dim:.38,radius:20,swipeMode:'slide',border:null,snow:false,autoSnow:false};}
  function cleanTheme(obj,target){
    var t=themeDefault();obj=obj||{};
    if(Array.isArray(obj.values)&&obj.values.length===7)t.values=obj.values.map(function(n){return (number(n,0)&0xffffff);});
    if(styles.some(function(s){return s[0]===obj.style;}))t.style=obj.style;
    if(backdrops.some(function(s){return s[0]===obj.backdrop;}))t.backdrop=obj.backdrop;
    t.dim=clamp(number(obj.dim,t.dim),0,1);t.radius=clamp(number(obj.radius,t.radius),0,32);
    t.border=typeof obj.border==='number'&&isFinite(obj.border)?obj.border&0xffffff:null;
    t.autoSnow=(target==='app'&&typeof obj.snow!=='boolean')||obj.autoSnow===true;
    t.snow=t.autoSnow?([11,0,1].indexOf(new Date().getMonth())>=0):obj.snow===true;
    t.swipeMode=obj.swipeMode==='overlay'?'overlay':'slide';
    return t;
  }
  var themes={app:cleanTheme(decode(get('theme.app'),{}),'app'),widget:cleanTheme(decode(get('theme.widget'),{}),'widget')};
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
    s.setProperty('--schedule-border',hex(borderColor(t)));s.setProperty('--app-outline',hex(borderColor(t)));
    s.setProperty('--card-rgb',rgbList(t.values[1]));
    s.setProperty('--card-alpha',t.style==='glass'?'.85':t.backdrop==='solid'?'1':'.94');
    s.setProperty('--radius',t.radius+'px');s.setProperty('--space',t.style==='compact'?'11px':'16px');s.setProperty('--pad',t.style==='compact'?'11px':'15px');
    s.setProperty('--lesson-border',rgba(t.values[5],.38));s.setProperty('--lesson-divider',rgba(t.values[5],.24));
    s.setProperty('--bus-border',rgba(t.values[4],.38));s.setProperty('--bus-divider',rgba(t.values[4],.24));
    var light=luminance(t.values[0])>.55;s.setProperty('--segment-selected',light?'#dce2e0':'#58585c');
    s.colorScheme=light?'light':'dark';
    $('wallpaper').style.backgroundImage=wall(t,photos.app);$('wallpaper').style.backgroundColor=hex(t.values[0]);
    if(window.IATESnow)window.IATESnow.setEnabled(!!t.snow);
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
  // Share the native design's single long-stem arrow across all inline actions.
  function arrowIcon(which){
    var paths={right:'M4 12h16m-7-7 7 7-7 7',left:'M20 12H4m7-7-7 7 7 7',external:'M5 19 19 5M8 5h11v11'};
    return '<svg class="ui-arrow" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[which||'right']+'"/></svg>';
  }
  function textAction(label,attrs,link){var tag=link?'a':'button';return '<'+tag+' class="text-button action-link" '+(link?'target="_blank" rel="noopener noreferrer"':'type="button"')+' '+attrs+'><span>'+esc(label)+'</span>'+arrowIcon()+'</'+tag+'>';}
  function tripHeading(returning){
    var num=engine.routeNumber(engine.profile);
    return '<div class="eyebrow route-eyebrow">МАРШРУТ '+esc(num)+(returning?' · ОБРАТНО':' · ТУДА')+'</div><h2 class="route-heading" aria-label="'+esc(engine.direction(engine.profile,returning).replace(' → ',' до '))+'">'+esc(engine.direction(engine.profile,returning)).replace(' → ',' '+arrowIcon()+' ')+'</h2><p class="route-number">'+esc(num)+'</p>';
  }
  function nextBus(s,upcoming){
    if(!s.buses.length)return '<p class="muted">Нет рейсов в опубликованном расписании.</p>';
    var first=s.buses[0],day=C.dayKey(first)===C.dayKey(now)?'Сегодня':C.dayKey(first)===C.dayKey(now+86400000)?'Завтра':C.day(first);
    var eta=first<=now?'отправление сейчас':'через '+duration(first-now);
    return '<div class="depart"><time class="bus-time">'+esc(C.time(first))+'</time><p class="depart-note">'+esc(day+' · '+eta)+'</p></div>'+
      (upcoming&&s.buses.length>1?'<p class="next-list">Следом: '+s.buses.slice(1,3).map(function(x){return esc(C.time(x));}).join('　·　')+'</p>':'');
  }
  function busInfo(s,returning){
    var r=engine.routes.find(function(row){return row.id===engine.profile.routeId;}),dir=engine.direction(engine.profile,returning);
    var html='<div class="bus-info"><p class="muted small">По расписанию, не GPS. Праздничные рейсы могут меняться.</p>';
    var busStatus=(s.status||'').split(' · автобус: ')[1];if(busStatus)html+='<p class="muted small">Автобус: '+esc(busStatus)+'</p>';
    if(r&&r.url)html+=textAction('Официальный график маршрута','href="'+esc(r.url)+'"',true);
    if(engine.profile.routeId==='2'&&/^(Универмаг → ИАТЭ|ИАТЭ → Универмаг)$/.test(dir)){
      var from=dir.split(' → ')[0],isIate=from==='ИАТЭ';
      html+=textAction(from+' в Яндекс Картах','href="https://yandex.ru/maps/967/obninsk/stops/stop__'+(isIate?'9678125':'10143365')+'/"',true);
    }
    if(!returning&&!engine.reverseAvailable(engine.profile))html+=textAction('Выбрать другой путь обратно','data-action="profile"',false);
    return html+'</div>';
  }
  function busPreview(s,returning){
    return '<section class="card schedule-card bus-summary">'+tripHeading(returning)+nextBus(s,true)+textAction('Все рейсы в этом направлении','data-action="all-buses" data-back="'+(returning?'1':'0')+'"',false)+busInfo(s,returning)+'</section>';
  }
  var dateFormatter=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',weekday:'long',day:'numeric',month:'long'});
  function dateCard(g,kind,html){
    var name=dateFormatter.format(g.ms);name=name.charAt(0).toUpperCase()+name.slice(1);
    var day=C.dayKey(g.ms);if(day===C.dayKey(now))name='Сегодня · '+name;else if(day===C.dayKey(now+86400000))name='Завтра · '+name;
    return '<section class="card date-card '+(kind==='bus'?'bus-card':'')+'" data-date="'+esc(g.key)+'"><h3 class="date-label">'+esc(name)+'</h3>'+html+'</section>';
  }
  function busExpanded(s,returning,rev){
    var html='<div class="eyebrow direction-label">НАПРАВЛЕНИЕ ДВИЖЕНИЯ</div><div class="segments direction" role="group" aria-label="Направление"><button type="button" data-action="direction" data-back="0" aria-pressed="'+(!returning)+'">Туда</button>';
    if(rev)html+='<button type="button" data-action="direction" data-back="1" aria-pressed="'+returning+'">Обратно</button>';
    html+='</div><section class="card schedule-card bus-full">'+tripHeading(returning)+nextBus(s,false)+'<h3 class="eyebrow day-grid-label">ВСЕ РЕЙСЫ СЕГОДНЯ И ЗАВТРА</h3>';
    var days=(s.dayBuses||[]).filter(function(x){return x<C.startOfDay(now)+2*86400000;});
    if(!days.length)html+='<p class="muted">График на эти даты не опубликован.</p>';
    grouped(days,function(x){return x;}).forEach(function(g){
      var inner='<div class="time-grid">'+g.rows.map(function(x){return '<time'+(x+60000<=now?' class="passed"':'')+'>'+esc(C.time(x))+'</time>';}).join('')+'</div>';
      html+=dateCard(g,'bus',inner);
    });
    return html+busInfo(s,returning)+'</section>';
  }
  function lessonCards(rows,detailed){
    var list=rows.slice(0,detailed?72:2),first=list[0],next=list.find(function(l){return l.start>now;});
    var html='<h2 class="section-title">'+(detailed?'Расписание занятий':'Ближайшие занятия')+'</h2>';
    if(!list.length)html+='<section class="card muted">На ближайшие даты пар не опубликовано.</section>';
    grouped(list,function(l){return l.start;}).forEach(function(g){
      var inner=g.rows.map(function(l){
        var running=l.start<=now&&now<l.end;
        var eta=l===first||l===next?'<p class="lesson-eta">'+(running?'До конца: '+esc(exactDuration(l.end-now,false)):'через '+esc(exactDuration(l.start-now,true)))+'</p>':'';
        var lecturer=teachers&&teachers.name(engine.profile,l);
        return '<article class="lesson"><p class="lesson-time">'+(running?'Сейчас&nbsp; ':'')+esc(C.time(l.start))+'–'+esc(C.time(l.end))+'</p>'+eta+'<p class="lesson-name">'+esc(l.title)+'</p><p class="lesson-detail">'+esc([l.type,l.room].filter(Boolean).join(' · '))+'</p>'+(lecturer?'<p class="lesson-teacher">Преподаватель: '+esc(lecturer)+'</p>':'')+'</article>';
      }).join('');
      html+=dateCard(g,'lesson',inner);
    });
    html+='<a class="text-button" href="https://timetable.iate.obninsk.ru/group/'+encodeURIComponent(engine.profile.groupId)+'" target="_blank" rel="noopener noreferrer">Официальное расписание ИАТЭ '+arrowIcon()+'</a>';
    return html;
  }
  function pageHTML(target){
    if(!engine||!out||!back)return '<section class="card">Загружаем расписание…</section>';
    var rev=engine.reverseAvailable(engine.profile),returning=target.back&&rev,s=returning?back:out;
    var lessons=target.tab===1?'':'<section class="card schedule-card lessons-card"><div class="eyebrow">'+esc(engine.groupLabel(engine.profile))+'</div>'+lessonCards(out.lessons,target.tab!==0)+'</section>';
    if(target.tab===0)return busPreview(s,returning)+(rev?busPreview(returning?out:back,!returning):'')+lessons;
    if(target.tab===1)return busExpanded(s,returning,rev);
    return lessons;
  }
  function yPos(){return window.pageYOffset||document.documentElement.scrollTop||0;}
  function clampY(y){var max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);window.scrollTo(0,clamp(y,0,max));}
  function renderHeader(){
    if(!engine||!C)return;
    var day=dateFormatter.format(now);$('clock').textContent=day.charAt(0).toUpperCase()+day.slice(1)+' · '+C.time(now)+' МСК';
    $('profileTitle').textContent=engine.groupLabel(engine.profile);
    q('.title-box .eyebrow').textContent='ОБНИНСК   /   ИАТЭ   /   '+engine.profile.groupName;
    $('routeTitle').textContent=engine.routeNumber(engine.profile)+' · '+engine.direction(engine.profile,false);
    qa('#tabSelector button').forEach(function(b){var active=Number(b.getAttribute('data-tab'))===current.tab;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});
    $('page').setAttribute('aria-label',tabs[current.tab]);
    var s=current.back?back:out;
    $('status').textContent=(s&&s.status||'Загрузка…')+(syncNote?' · '+syncNote:'');
    var pending=engine.refreshing();
    var refreshing=pending.academic&&pending.bus,rb=$('refreshButton');rb.disabled=refreshing;
    if(rb.dataset.pending!==String(refreshing)){rb.dataset.pending=String(refreshing);rb.innerHTML='<span>'+(refreshing?'Сверяю расписание…':'Обновить расписание')+'</span>'+arrowIcon();}
  }
  function render(){
    if(transition){deferred=true;return;}
    var y=screenMode?screenY:yPos();renderHeader();$('page').innerHTML=pageHTML(current);
    if(!screenMode)clampY(y);
  }
  async function loadSnapshots(){
    if(!engine)return;var seq=++requestRevision,p=engine.profile,t=Date.now(),key=tripKey(p);
    if(teachers)teachers.warm(p);
    try{
      var midnight=C.startOfDay(t),reverse=engine.reverseAvailable(p);
      var result=await Promise.all([engine.snapshot(t,false,72,p),reverse?engine.snapshot(t,true,72,p):null,engine.snapshot(midnight,false,512,p),reverse?engine.snapshot(midnight,true,512,p):null]);
      result[0].dayBuses=result[2].buses;if(result[1])result[1].dayBuses=result[3].buses;else result[1]=result[0];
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
  var gestureSurface=$('app'),dragFrame=0,paintDistance=0,suppressClickUntil=0;
  function startTransition(target,dir,overlay){
    if(transition)return;
    var width=pager.clientWidth||1,y=yPos(),height=page.offsetHeight;
    var shell=document.createElement('div');shell.className='reveal-shell';shell.setAttribute('aria-hidden','true');shell.setAttribute('inert','');
    var preview=document.createElement('div');preview.className='page page-preview';preview.innerHTML=pageHTML(target);shell.appendChild(preview);
    var shade=null;if(overlay){shade=document.createElement('span');shade.className='page-shade';preview.appendChild(shade);}
    pager.style.height=height+'px';pager.classList.add('moving');page.style.pointerEvents='none';pager.appendChild(shell);
    var newHeight=preview.offsetHeight,maxY=Math.max(0,document.documentElement.scrollHeight-height+newHeight-window.innerHeight);
    var shift=Math.max(0,y-maxY);preview.style.top=shift+'px';
    preview.style.transformOrigin='center '+clamp(window.innerHeight/2-pager.getBoundingClientRect().top-shift,0,newHeight)+'px';
    transition={target:target,dir:dir,overlay:overlay,width:width,preview:preview,shell:shell,shade:shade,x:0,y:y,animating:false,timeout:0};
    position(0,0,0);
  }
  function position(x,ms,slope){
    var t=transition;if(!t)return;
    t.x=clamp(x,-t.width,t.width);var progress=Math.abs(t.x)/t.width;
    var easing='cubic-bezier(.24,'+slope+',.32,1)',motion=ms?'transform '+ms+'ms '+easing:'none';
    page.style.transition=motion;t.preview.style.transition=motion;
    page.style.transform='translate3d('+t.x+'px,0,0)';
    if(t.overlay){
      page.style.zIndex='3';t.shell.style.zIndex='1';
      var rear=t.dir*t.width*.24*(1-progress),scale=.90+.10*progress;
      t.preview.style.transform='translate3d('+rear+'px,0,0) scale('+scale+')';
      var clipped=t.dir>0?'inset(0 0 0 '+(100*(1-progress))+'%)':'inset(0 '+(100*(1-progress))+'% 0 0)';
      t.shell.style.transition=ms?'clip-path '+ms+'ms '+easing:'none';t.shell.style.clipPath=clipped;
      t.shade.style.transition=ms?'opacity '+ms+'ms '+easing:'none';t.shade.style.opacity=String(.46*(1-progress));
    }else{
      t.preview.style.transform='translate3d('+(t.dir*t.width+t.x)+'px,0,0)';
    }
  }
  function queueDrag(x){
    paintDistance=x;if(dragFrame)return;
    dragFrame=requestAnimationFrame(function(){dragFrame=0;if(transition&&!transition.animating)position(paintDistance,0,0);});
  }
  function clearTransition(t){
    if(dragFrame){cancelAnimationFrame(dragFrame);dragFrame=0;}clearTimeout(t.timeout);
    t.shell.remove();page.removeAttribute('style');pager.style.height='';pager.classList.remove('moving');transition=null;
  }
  function settle(commit,speed){
    var t=transition;if(!t||t.animating)return;
    if(dragFrame){cancelAnimationFrame(dragFrame);dragFrame=0;position(paintDistance,0,0);}
    var dest=commit?-t.dir*t.width:0,remaining=Math.abs(dest-t.x);t.animating=true;
    speed=Math.max(0,Number(speed)||0);var ms=reduced||remaining<1?0:Math.round(clamp(275+150*remaining/t.width-Math.min(45,speed*28),260,440));
    var slope=clamp(speed*ms/Math.max(1,remaining)*.24,0,.60);
    function done(){
      if(transition!==t)return;if(commit){current=t.target;set('returning',current.back?'1':'0');}
      clearTransition(t);deferred=false;render();if(!screenMode)clampY(t.y);
    }
    function finish(e){if(e.target!==page||e.propertyName!=='transform')return;page.removeEventListener('transitionend',finish);done();}
    if(!ms){done();return;}
    page.addEventListener('transitionend',finish);position(dest,ms,slope);t.timeout=setTimeout(function(){page.removeEventListener('transitionend',finish);done();},ms+66);
  }
  function select(target,fromDirection){
    if(!engine||transition)return;
    target.back=!!target.back&&engine.reverseAvailable(engine.profile);
    if(target.tab===current.tab&&target.back===current.back)return;
    var dir=target.tab===current.tab?(target.back?1:-1):(target.tab>current.tab?1:-1);
    if(reduced){var y=yPos();current=target;set('returning',current.back?'1':'0');render();clampY(y);return;}
    startTransition(target,dir,!fromDirection&&themeSwipe()==='overlay');
    requestAnimationFrame(function(){requestAnimationFrame(function(){settle(true,0);});});
  }
  function themeSwipe(){return themes.app.swipeMode;}
  function onTouchStart(e){
    if(!engine||screenMode||transition||e.touches.length!==1)return;
    var pt=e.touches[0];touch={x:pt.clientX,y:pt.clientY,time:performance.now(),axis:null,last:0,velocity:0};
  }
  function onTouchMove(e){
    if(!touch)return;if(e.touches.length!==1){onTouchEnd(e,true);return;}
    if(transition&&transition.animating)return;
    var pt=e.touches[0],x=pt.clientX-touch.x,y=pt.clientY-touch.y;
    if(touch.axis===null){
      if(Math.abs(x)<8&&Math.abs(y)<8)return;
      touch.axis=Math.abs(x)>Math.abs(y)*1.35?'x':'y';
    }
    if(touch.axis!=='x')return;
    if(e.cancelable)e.preventDefault();
    var dir=x<0?1:-1,targetTab=current.tab+dir,t=performance.now();
    touch.velocity=(x-touch.last)/Math.max(1,t-touch.time);touch.time=t;touch.last=x;
    if(transition&&transition.dir!==dir)clearTransition(transition);
    if(targetTab<0||targetTab>2)return;
    if(!transition)startTransition({tab:targetTab,back:current.back},dir,themeSwipe()==='overlay');
    queueDrag(clamp(x,-transition.width,transition.width));
  }
  function onTouchEnd(e,cancel){
    if(!touch)return;var t=touch;touch=null;if(t.axis==='x')suppressClickUntil=performance.now()+350;
    if(!transition||transition.animating)return;
    var speed=performance.now()-t.time<120?Math.abs(t.velocity):0;
    var dx=Math.abs(t.last),dir=Math.sign(t.last),inDirection=dir===Math.sign(t.velocity);
    var commit=!cancel&&(dx>=Math.max(64,transition.width*.28)||(inDirection&&dx>=24&&speed>.50));
    settle(commit,commit&&inDirection?speed:0);
  }
  gestureSurface.addEventListener('touchstart',onTouchStart,{passive:true});
  gestureSurface.addEventListener('touchmove',onTouchMove,{passive:false});
  gestureSurface.addEventListener('touchend',function(e){onTouchEnd(e,false);},{passive:true});
  gestureSurface.addEventListener('touchcancel',function(e){onTouchEnd(e,true);},{passive:true});
  gestureSurface.addEventListener('click',function(e){if(e.detail&&performance.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();}},true);

  /* Profile, appearance, widget instructions. */
  function showScreen(mode,title,html,keep){
    var screen=$('screen'),scroll=keep?screen.scrollTop:0;
    if(!screenMode){lastFocus=document.activeElement;screenY=yPos();document.body.style.top='-'+screenY+'px';document.body.classList.add('modal-open');}
    screenMode=mode;screen.dataset.view=mode;screen.hidden=false;$('app').setAttribute('aria-hidden','true');
    screen.innerHTML='<div class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="sheet-head"><h2>'+esc(title)+'</h2><button class="btn" type="button" data-action="close-screen">Готово</button></div>'+html+'</div>';
    screen.scrollTop=scroll;if(!keep){var done=q('.sheet-head button',screen);if(done)done.focus();}
  }
  function closeScreen(){
    if(teachers)teachers.close();
    if(picker)closeProfilePicker(false);
    $('screen').hidden=true;delete $('screen').dataset.view;$('screen').innerHTML='';screenMode='';$('app').removeAttribute('aria-hidden');
    document.body.classList.remove('modal-open');document.body.style.top='';clampY(screenY);
    if(lastFocus&&lastFocus.focus){try{lastFocus.focus({preventScroll:true});}catch(e){lastFocus.focus();}clampY(screenY);}lastFocus=null;
  }
  var picker=null;
  function profileFields(){
    var p=draftProfile,g=engine.groups.find(function(x){return x.id===p.groupId;}),r=engine.routes.find(function(x){return x.id===p.routeId;});
    var sub=g?engine.subgroups(g).map(function(x){return {id:String(x),name:Number(x)===0?'Вся группа':x+' п/г'};}):[];
    return {
      groupSelect:{label:'Учебная группа',placeholder:'Например, ИС2-Б26',rows:engine.groups,value:p.groupId,empty:'Выбрать группу'},
      subSelect:{label:'Подгруппа',rows:sub,value:String(p.subgroup),empty:g?'Выбрать подгруппу':'Сначала выбери группу'},
      routeSelect:{label:'Маршрут',placeholder:'Номер или название',rows:engine.routes,value:p.routeId,empty:'Выбрать маршрут'},
      fromSelect:{label:'Откуда',placeholder:'Название остановки',rows:r?engine.origins(r.id):[],value:p.fromId,empty:r?'Выбрать остановку':'Сначала выбери маршрут'},
      toSelect:{label:'Куда',placeholder:'Название остановки',rows:r&&p.fromId?engine.destinations(r.id,p.fromId):[],value:p.toId,empty:p.fromId?'Выбрать остановку':'Сначала выбери остановку отправления'}
    };
  }
  function entryLabel(entry){return entry.label||entry.name;}
  function chosen(field){return field.rows.find(function(x){return String(x.id)===String(field.value);});}
  function fieldButton(id,fields){
    var f=fields[id],row=chosen(f),name=row?entryLabel(row):f.empty;
    return '<div class="profile-field"><span id="'+id+'Label">'+esc(f.label)+'</span><button type="button" class="profile-choice" id="'+id+'" data-action="pick-profile" data-field="'+id+'" aria-haspopup="dialog" aria-labelledby="'+id+'Label '+id+'Value" '+(f.rows.length?'':'disabled')+'><span id="'+id+'Value">'+esc(name)+'</span>'+arrowIcon()+'</button></div>';
  }
  function openProfile(){if(engine){draftProfile=Object.assign({},engine.profile);drawProfile(false);}}
  function drawProfile(keep){
    var f=profileFields(),g=chosen(f.groupSelect),valid=Object.keys(f).every(function(k){return !!chosen(f[k]);});
    var html='<p class="sub">Один выбор для приложения и виджета. Общие занятия видны в каждой подгруппе.</p><section class="section profile-study"><p class="eyebrow">01 / ИАТЭ</p><h3>Мои пары</h3>'+fieldButton('groupSelect',f)+fieldButton('subSelect',f)+
      (g&&engine.subgroupExplanation?'<p class="hint">'+esc(engine.subgroupExplanation(g))+'</p>':'')+'<button class="btn" type="button" data-action="refresh-groups">Обновить список групп</button></section>'+
      '<section class="section profile-trip"><p class="eyebrow">02 / ОБНИНСК</p><h3>Мой автобус</h3>'+fieldButton('routeSelect',f)+fieldButton('fromSelect',f)+fieldButton('toSelect',f)+
      '<p class="hint">В списке «Куда» только остановки, до которых идёт выбранный автобус от точки отправления.</p>'+
      (valid?'<p class="hint">'+(engine.reverseAvailable(draftProfile)?'Обратный маршрут доступен.':'Обратный маршрут не подтверждён.')+'</p>':'')+'</section><button class="btn primary block profile-save" type="button" data-action="save-profile" '+(valid?'':'disabled')+'>Сохранить выбор</button>';
    showScreen('profile','Группа и поездка',html,keep);
    var head=q('.sheet-head',$('screen')),done=q('button',head);head.insertBefore(done,head.firstChild);done.innerHTML=arrowIcon('left')+'<span>Назад</span>';
  }
  function normalizeOption(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,'');}
  function filterPicker(query){
    if(!picker)return;var needle=normalizeOption(query);
    var rows=picker.field.rows.filter(function(row){return normalizeOption(entryLabel(row)).indexOf(needle)>=0;});
    var list=$('profileOptions');list.innerHTML=rows.length?rows.map(function(r){
      var active=String(r.id)===String(picker.field.value);
      return '<button class="pick-entry" type="button" data-action="set-profile-option" data-value="'+esc(r.id)+'" aria-pressed="'+active+'">'+esc(entryLabel(r))+'</button>';}).join(''):'<p class="pick-empty" role="status">Ничего не найдено</p>';
    list.scrollTop=0;
  }
  function openProfilePicker(id){
    if(screenMode!=='profile'||picker)return;
    var fields=profileFields(),field=fields[id];if(!field||!field.rows.length)return;picker={id:id,field:field};
    var layer=document.createElement('div');layer.id='profilePicker';layer.className='profile-picker';layer.innerHTML='<div class="pick-panel" role="dialog" aria-modal="true" aria-labelledby="pickTitle"><span class="pick-handle" aria-hidden="true"></span><header><h2 id="pickTitle">'+esc(field.label)+'</h2><button class="pick-close" type="button" data-action="close-profile-picker" aria-label="Закрыть выбор">×</button></header>'+
      (field.placeholder?'<input id="profileSearch" type="search" autocomplete="off" placeholder="'+esc(field.placeholder)+'" aria-label="Поиск: '+esc(field.label)+'">':'')+'<div id="profileOptions" class="pick-list"></div></div>';
    var screen=$('screen'),under=q('.sheet',screen);under.setAttribute('inert','');under.setAttribute('aria-hidden','true');screen.classList.add('picker-open');screen.appendChild(layer);filterPicker('');
    // Opening the keyboard automatically would hide most of the list on a phone.
    q('.pick-close',layer).focus({preventScroll:true});
  }
  function closeProfilePicker(restore){
    if(!picker)return;var id=picker.id,screen=$('screen');picker=null;
    var layer=$('profilePicker');if(layer)layer.remove();screen.classList.remove('picker-open');
    var under=q('.sheet',screen);if(under){under.removeAttribute('inert');under.removeAttribute('aria-hidden');}
    if(restore&&$(id))$(id).focus({preventScroll:true});
  }
  function chooseProfileOption(value){
    if(!picker)return;var id=picker.id,f=picker.field,row=f.rows.find(function(x){return String(x.id)===String(value);});if(!row)return;
    var p=draftProfile,changed=String(f.value)!==String(value);closeProfilePicker(false);
    if(changed){
      if(id==='groupSelect'){p.groupId=row.id;p.groupName=row.name;var allowed=engine.subgroups(row);p.subgroup=allowed.length===1?allowed[0]:-1;}
      if(id==='subSelect')p.subgroup=Number(row.id);
      if(id==='routeSelect'){p.routeId=row.id;p.fromId='';p.toId='';}
      if(id==='fromSelect'){p.fromId=row.id;p.toId='';}
      if(id==='toSelect')p.toId=row.id;
    }
    drawProfile(true);
    if(id==='groupSelect'&&changed&&p.subgroup<0)openProfilePicker('subSelect');else if($(id))$(id).focus({preventScroll:true});
  }
  function borderColor(t){return t.border==null?t.values[6]:t.border;}
  function previewHTML(t,target,photo,id){
    var c=t.values,app=target==='app',compact=id==='modal-preview',vars='--preview-bg:'+hex(c[0])+';--preview-card:'+rgba(c[1],t.style==='glass'?.85:t.backdrop==='solid'?1:.94)+';--preview-ink:'+hex(c[2])+';--preview-muted:'+hex(c[3])+';--preview-bus:'+hex(c[4])+';--preview-lesson:'+hex(c[5])+';--preview-control:'+hex(c[6])+';--preview-stroke:'+hex(borderColor(t))+';--preview-radius:'+t.radius+'px;background-image:'+wall(t,photo);
    var route=engine?engine.routeNumber(engine.profile)+' · '+engine.direction(engine.profile,false):'№2 · Универмаг → ИАТЭ';
    var group=engine?engine.profile.groupName+(engine.profile.subgroup?' · '+engine.profile.subgroup+' п/г':' · вся группа'):'ИС2-Б26 · 1 п/г';
    var inside=app?'<div class="pv-stack">'+(compact?'':'<div class="pv-kicker">РАСПИСАНИЕ ИАТЭ</div><div class="pv-title">Пары и маршрут</div><div class="pv-group">'+esc(group)+'</div><div class="pv-short">Вебдеканат　↗</div><div class="pv-short">Преподаватели　→</div><div class="pv-nav">Сейчас　 Автобусы　 Занятия</div>')+
      '<div class="pv-card"><div class="pv-kicker">МАРШРУТ · ТУДА</div><b>'+esc(route)+'</b><strong class="pv-time">08:18</strong><small>По расписанию</small></div><div class="pv-card"><div class="pv-kicker">ЗАНЯТИЯ</div><b>Ближайшее занятие</b><strong class="pv-date">Сегодня · 15:00–16:35</strong><small>Физическая культура · СК</small></div></div>':
      '<div class="mini-card"><div class="mini-row"><strong>'+esc(route)+'</strong><span>⚙</span></div><p class="preview-bus">08:18　→　08:40</p><p class="preview-lesson">Сегодня · 15:00–16:35</p><strong>Физическая культура</strong><div class="mini-row"><small class="mini-muted">'+esc(group)+'</small><span>↻</span></div></div>';
    return '<div class="preview '+(app?'app-preview':'widget-preview')+(compact?' compact-sample':'')+'" id="'+esc(id||'themePreview')+'" role="img" aria-label="Пример оформления '+(app?'приложения':'виджета')+'" style="'+esc(vars)+'">'+inside+'</div>';
  }
  var appearanceY={app:0,widget:0};
  function openAppearance(target){scope=target==='widget'?'widget':'app';appearanceY={app:0,widget:0};drawAppearance(false);}
  function syncSample(id,t){var el=$(id);if(el&&window.IATESnow)window.IATESnow.setPreview(el,!!t.snow);}
  function drawAppearance(keep,restore){
    var t=themes[scope],photo=photos[scope],isApp=scope==='app';
    var html='<div class="segments settings-scopes" role="group" aria-label="Что оформить">'+[['app','Приложение'],['widget','Виджет']].map(function(x){return '<button type="button" data-action="scope" data-scope="'+x[0]+'" aria-pressed="'+(x[0]===scope)+'">'+x[1]+'</button>';}).join('')+'</div><p class="sub">'+(isApp?'Изменения только для экрана расписания':'Изменения только для виджета на рабочем столе')+'</p>'+previewHTML(t,scope,photo,scope+'-theme-preview');
    html+='<div class="section"><h3>Зимняя атмосфера</h3><button class="snow-switch" type="button" role="switch" aria-checked="'+!!t.snow+'" data-action="snow"><span>'+(isApp?'Снег на экране':'Снег на виджете')+'</span><span class="switch-track" aria-hidden="true"></span></button><p class="hint">'+(isApp?'Снег на всех страницах. Зимой он включён по умолчанию, пока ты не выберешь иначе.':'Снежинки меняют положение при обновлении виджета. Настройка не меняет снег в приложении.')+'</p>'+(isApp&&t.snow&&window.IATESnow&&window.IATESnow.needsMotionPermission()?'<button type="button" data-action="snow-motion" class="btn">Разрешить реакцию на наклон</button>':'')+'</div>';
    if(isApp){
      html+='<div class="section"><h3>Иконка на главном экране</h3><div class="options icons">'+iconNames.map(function(x){return '<button class="option icon-choice" type="button" data-action="icon" data-icon="'+x[0]+'"><img loading="lazy" src="./icons/'+x[0]+'-180.png" alt="">'+x[1]+'</button>';}).join('')+'</div><p class="hint">Чтобы сменить установленную иконку, открой нужную версию и добавь её на главный экран.</p></div><div class="section"><h3>Анимация вкладок</h3><div class="options">'+[['slide','Свайп','Страницы движутся рядом.'],['overlay','Свайп с накладыванием','Одна страница накрывает другую.']].map(function(m){return '<button type="button" aria-pressed="'+(t.swipeMode===m[0])+'" class="option '+(t.swipeMode===m[0]?'selected':'')+'" data-action="swipe-style" data-value="'+m[0]+'">'+m[1]+'<small class="hint">'+m[2]+'</small></button>';}).join('')+'</div></div>';
    }else{
      html+='<div class="section"><h3>Виджет iPhone</h3><p class="hint">Перенеси параметры в Scriptable. Фото в параметры не входит: его можно отдельно сохранить и выбрать в самом виджете.</p><button class="btn block" data-action="widget-guide" type="button">Настроить виджет</button>'+
       (photo&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo)?'<a class="btn block btn-link" href="'+photo+'" download="IATE-widget-wallpaper.jpg">Скачать кадр для Scriptable</a>':'')+'</div>';
    }
    html+='<div class="section"><h3>Цветовая гамма</h3><div class="options">'+palette.map(function(p,i){var selected=String(p[1])===String(t.values)&&(!isApp||t.border==null);return '<button class="option '+(selected?'selected':'')+'" aria-pressed="'+selected+'" type="button" data-action="palette" data-index="'+i+'">'+(selected?'✓ ':'')+p[0]+'<span class="dots">'+[0,2,4,5].map(function(k){return '<span class="dot" style="background:'+hex(p[1][k])+'"></span>';}).join('')+'</span></button>';}).join('')+'</div></div>';
    html+='<div class="section"><h3>Свои цвета</h3>'+(isApp?colorNames.concat(['Контур окон']):colorNames).map(function(n,i){var v=i===7?borderColor(t):t.values[i];return '<button class="choice-line" type="button" data-action="color" data-index="'+i+'"><span class="swatch" style="background:'+hex(v)+'"></span><span class="name">'+n+'</span><span class="value">'+(i===7&&t.border==null?'По теме':hex(v))+'　→</span></button>';}).join('')+'</div>';
    html+='<div class="section"><h3>Стиль '+(isApp?'приложения':'виджета')+'</h3><div class="options">'+styles.map(function(s){return '<button class="option '+(t.style===s[0]?'selected':'')+'" type="button" aria-pressed="'+(t.style===s[0])+'" data-action="style" data-value="'+s[0]+'"><span class="style-thumb" style="border-radius:'+s[2]+'px;background:'+hex(t.values[1])+';'+(s[0]==='glass'?'background-image:linear-gradient(145deg,rgba(255,255,255,.25),transparent 75%);':'')+'"><span style="color:'+hex(t.values[4])+'">08:18</span><small style="color:'+hex(t.values[5])+'">15:00–16:35</small></span>'+(t.style===s[0]?'✓ ':'')+s[1]+'</button>';}).join('')+'</div><button type="button" class="choice-line" data-action="radius"><span class="name">Закругление</span><span class="value">'+t.radius+'　→</span></button></div>';
    html+='<div class="section"><h3>'+(isApp?'Обои приложения':'Фон виджета')+'</h3><div class="options">'+backdrops.filter(function(b){return b[0]!=='photo'||photo;}).map(function(b){var a=cloneTheme(t);a.backdrop=b[0];return '<button type="button" aria-pressed="'+(t.backdrop===b[0])+'" class="option '+(t.backdrop===b[0]?'selected':'')+'" data-action="background" data-value="'+b[0]+'"><span class="mini-background" style="background-color:'+hex(t.values[0])+';background-image:'+esc(wall(a,photo))+'"></span>'+(t.backdrop===b[0]?'✓ ':'')+b[1]+'</button>';}).join('')+'</div><label class="btn block photo-pick">Выбрать фото из галереи<input type="file" id="wallpaperInput" accept="image/*"></label><p class="hint">Фото и выбранный кадр остаются на устройстве.</p>';
    if(photo)html+='<button class="btn danger block" type="button" data-action="clear-photo">Удалить сохранённую копию</button>';
    if(t.backdrop!=='solid')html+='<button type="button" class="choice-line" data-action="tint"><span class="name">Оттенок и затемнение</span><span class="value">'+Math.round(t.dim*100)+'%　→</span></button>';
    html+='</div><button type="button" class="btn danger block" data-action="reset-theme">Сбросить оформление</button>';
    showScreen('appearance','Оформление',html,keep);
    q('.sheet',$('screen')).classList.add('appearance-sheet');
    if(restore!=null)$('screen').scrollTop=restore;
    syncSample(scope+'-theme-preview',t);
  }
  function modalShow(markup){
    var layer=$('dialogLayer');layer.innerHTML=markup;layer.hidden=false;$('screen').inert=true;$('screen').setAttribute('aria-hidden','true');
    var focus=q('input,button',layer);if(focus)focus.focus({preventScroll:true});
  }
  function editModal(kind,index){
    if(dialog)return;
    dialog={kind:kind,index:index,target:scope,draft:cloneTheme(themes[scope]),opener:document.activeElement};
    drawDialog();
  }
  function colorAt(d){return d.index===7?borderColor(d.draft):d.draft.values[d.index];}
  function putColor(d,v){if(d.index===7)d.draft.border=v;else d.draft.values[d.index]=v;}
  function drawDialog(){
    var d=dialog,t=d.draft,isRadius=d.kind==='radius',isTint=d.kind==='tint',isConfirm=d.kind==='reset'||d.kind==='delete',title=isRadius?'Закругление':isTint?'Оттенок фона':d.kind==='reset'?'Сбросить оформление?':d.kind==='delete'?'Удалить сохранённый кадр?':d.index===7?'Контур окон':colorNames[d.index];
    var html='<div class="dialog appearance-dialog" role="dialog" aria-modal="true" aria-labelledby="colorDialogTitle"><h2 id="colorDialogTitle">'+title+'</h2>';
    if(isConfirm){html+='<p>'+(d.kind==='delete'?'Оригинал в галерее и фон другого оформления не изменятся.':'Изменится только текущее оформление. Группа, маршрут и сохранённая копия фото останутся.')+'</p>';}
    else{
      if(isRadius||isTint)html+='<div id="modalPreview">'+previewHTML(t,d.target,photos[d.target],'modal-preview')+'</div>';
      if(isRadius||isTint)html+='<label>'+(isRadius?'Радиус':'Затемнение')+' · <span id="rangeValue">'+(isRadius?t.radius:Math.round(t.dim*100)+'%')+'</span><input id="modalRange" type="range" min="0" max="'+(isRadius?32:100)+'" step="1" value="'+(isRadius?t.radius:Math.round(t.dim*100))+'"></label>';
      if(!isRadius){
        var v=colorAt(d);
        html+='<div class="color-pair"><input type="color" id="modalColor" aria-label="Выбрать цвет" value="'+hex(v)+'"><input class="input" type="text" id="modalHex" aria-label="HEX" value="'+hex(v)+'" maxlength="7" autocapitalize="characters" autocorrect="off" spellcheck="false"></div><div class="quick-grid">'+quick.map(function(n){return '<button type="button" aria-label="'+hex(n)+'" style="background:'+hex(n)+'" data-action="quick-color" data-color="'+n+'"></button>';}).join('')+'</div>';
        html+='<div class="rgb-inputs">'+['R','G','B'].map(function(name,i){var channel=v>>((2-i)*8)&255;return '<label>'+name+'<input type="range" data-rgb="'+i+'" min="0" max="255" value="'+channel+'"><output>'+channel+'</output></label>';}).join('')+'</div>';
        if(d.index===7)html+='<button class="btn block" type="button" data-action="border-auto">Использовать цвет темы</button>';
      }
    }
    html+='<div class="footer-actions"><button type="button" class="btn" data-action="cancel-dialog">Отмена</button><button type="button" id="applyDialog" class="btn primary" data-action="apply-dialog">'+(d.kind==='delete'?'Удалить':d.kind==='reset'?'Сбросить':'Применить')+'</button></div></div>';
    modalShow(html);syncSample('modal-preview',t);
  }
  function updateDialogPreview(){
    var d=dialog;if(!d)return;
    if($('modalPreview')){$('modalPreview').innerHTML=previewHTML(d.draft,d.target,photos[d.target],'modal-preview');syncSample('modal-preview',d.draft);}
    if(d.kind==='radius')$('rangeValue').textContent=d.draft.radius;
    if(d.kind==='tint')$('rangeValue').textContent=Math.round(d.draft.dim*100)+'%';
    if($('modalColor')){var v=colorAt(d);$('modalColor').value=hex(v);if(document.activeElement!==$('modalHex'))$('modalHex').value=hex(v);
      qa('[data-rgb]',$('dialogLayer')).forEach(function(el,i){var n=v>>((2-i)*8)&255;el.value=n;el.nextElementSibling.textContent=n;});}
  }
  function closeDialog(apply){
    var d=dialog;if(!d)return;dialog=null;if(d.dispose)d.dispose();
    $('dialogLayer').hidden=true;$('dialogLayer').innerHTML='';$('screen').inert=false;$('screen').removeAttribute('aria-hidden');
    if(apply){
      if(d.kind==='reset'){var fresh=themeDefault();fresh.swipeMode=d.draft.swipeMode;fresh.snow=d.draft.snow;fresh.autoSnow=d.draft.autoSnow;saveTheme(d.target,fresh,true);}
      else if(d.kind==='delete'){remove('photo.'+d.target);photos[d.target]=null;if(d.draft.backdrop==='photo')d.draft.backdrop='solid';saveTheme(d.target,d.draft,true);}
      else saveTheme(d.target,d.draft,true);
    }
    if(d.opener){var b=d.opener;if(!b.isConnected&&b.dataset&&b.dataset.action)b=q('[data-action="'+b.dataset.action+'"]'+(b.dataset.index!=null?'[data-index="'+b.dataset.index+'"]':''),$('screen'));if(b&&b.isConnected)b.focus({preventScroll:true});}
  }
  function importPhoto(file,target){
    if(!file||dialog||screenMode!=='appearance')return;
    if(!window.IATEWallpaperFrame){showToast('Редактор не загрузился. Обнови сайт и попробуй снова.');return;}
    var d=dialog={kind:'photo',target:target,draft:cloneTheme(themes[target]),opener:$('wallpaperInput')};
    modalShow('<div class="dialog appearance-dialog" role="dialog" aria-modal="true" aria-label="Открытие фото"><p>Открываю фото…</p><button class="btn" type="button" data-action="cancel-dialog">Отмена</button></div>');
    try{d.dispose=window.IATEWallpaperFrame.open({file:file,target:target,aspect:target==='widget'?2.15:innerWidth/Math.max(innerHeight,1),fill:hex(d.draft.values[0]),layer:$('dialogLayer'),
      onApply:function(url){if(dialog!==d)return;var t=cloneTheme(d.draft),key='theme.'+target,old=get(key);t.backdrop='photo';
        if(!set(key,JSON.stringify(t))){showToast('Не удалось сохранить кадр. Прежние обои не изменились.');return;}
        if(!set('photo.'+target,url)){if(old===null)remove(key);else set(key,old);showToast('Не хватило памяти браузера. Прежние обои не изменились.');return;}
        photos[target]=url;themes[target]=t;closeDialog(false);if(target==='app')applyTheme();drawAppearance(true);},
      onError:function(msg){if(dialog===d){closeDialog(false);showToast(msg);}}
    });}catch(e){closeDialog(false);showToast('Не удалось открыть выбранное фото.');}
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
    if(e.target===$('profilePicker')){closeProfilePicker(true);return;}
    if(e.target===$('dialogLayer')){closeDialog(false);return;}
    var button=e.target.closest&&e.target.closest('[data-action]');if(!button||button.disabled)return;
    var action=button.getAttribute('data-action'),a=button.dataset;
    if(action==='tab')select({tab:Number(a.tab),back:current.back},false);
    else if(action==='all-buses'||action==='direction')select({tab:1,back:a.back==='1'},true);
    else if(action==='teachers'&&engine&&teachers)teachers.open(engine.profile);
    else if(action==='appearance')openAppearance('app');
    else if(action==='profile')openProfile();
    else if(action==='pick-profile')openProfilePicker(a.field);
    else if(action==='close-profile-picker')closeProfilePicker(true);
    else if(action==='set-profile-option')chooseProfileOption(a.value);
    else if(action==='close-screen')closeScreen();
    else if(action==='refresh')refresh(true);
    else if(action==='install')openInstall();
    else if(action==='widget-guide')widgetGuide();
    else if(action==='icon')iconInstall(a.icon);
    else if(action==='copy-install-link')copy(baseURL()+iconPage(a.icon));
    else if(action==='copy-widget')copy(widgetConfig());
    else if(action==='download-widget-config')downloadConfig();
    else if(action==='scope'){var wanted=a.scope==='widget'?'widget':'app';if(wanted!==scope){appearanceY[scope]=$('screen').scrollTop;scope=wanted;drawAppearance(true,appearanceY[scope]);}}
    else if(action==='save-profile'){
      if(!engine||!draftProfile)return;
      var group=engine.groups.find(function(g){return g.id===draftProfile.groupId;});
      if(group)draftProfile.groupName=group.name;
      draftProfile.configured=true;
      if(engine.saveProfile(draftProfile)){current.back=false;set('returning','0');syncNote='';closeScreen();loadSnapshots();refresh(true);}
      else showToast('Проверь группу, подгруппу, маршрут и остановки.');
    }
    else if(action==='refresh-groups'){button.disabled=true;engine.refreshGroups().then(function(note){showToast(note);if(screenMode==='profile'&&!picker)drawProfile(true);},function(){showToast('Источник недоступен.');button.disabled=false;});}
    else if(action==='palette'){var t=cloneTheme(themes[scope]);t.values=palette[Number(a.index)][1].slice();if(scope==='app')t.border=null;saveTheme(scope,t,true);}
    else if(action==='snow'){var sn=cloneTheme(themes[scope]);sn.snow=!sn.snow;sn.autoSnow=false;saveTheme(scope,sn,true);}
    else if(action==='snow-motion'&&window.IATESnow&&window.IATESnow.requestMotion)window.IATESnow.requestMotion();
    else if(action==='swipe-style'){var st=cloneTheme(themes.app);st.swipeMode=a.value;saveTheme('app',st,true);}
    else if(action==='style'){var ts=cloneTheme(themes[scope]),style=styles.find(function(x){return x[0]===a.value;});if(style){ts.style=style[0];ts.radius=style[2];saveTheme(scope,ts,true);}}
    else if(action==='background'){var tb=cloneTheme(themes[scope]);tb.backdrop=a.value;saveTheme(scope,tb,true);}
    else if(action==='color')editModal('color',Number(a.index));
    else if(action==='radius')editModal('radius',-1);
    else if(action==='tint')editModal('tint',0);
    else if(action==='apply-dialog'){if(!$('applyDialog').disabled)closeDialog(true);}
    else if(action==='cancel-dialog')closeDialog(false);
    else if(action==='quick-color'&&dialog){putColor(dialog,Number(a.color));$('modalHex').value=hex(Number(a.color));$('applyDialog').disabled=false;updateDialogPreview();}
    else if(action==='border-auto'&&dialog&&dialog.index===7){dialog.draft.border=null;$('modalHex').value=hex(colorAt(dialog));$('applyDialog').disabled=false;updateDialogPreview();}
    else if(action==='clear-photo')editModal('delete',-1);
    else if(action==='reset-theme')editModal('reset',-1);
  }
  document.addEventListener('click',handleClick);
  document.addEventListener('change',function(e){
    var el=e.target,id=el.id;
    if(id==='wallpaperInput'){var f=el.files&&el.files[0];el.value='';importPhoto(f,scope);}
  });
  document.addEventListener('input',function(e){
    var el=e.target,id=el.id;
    if(id==='profileSearch'&&picker){filterPicker(el.value);return;}
    if(!dialog)return;
    if(id==='modalRange'){if(dialog.kind==='radius')dialog.draft.radius=Number(el.value);else dialog.draft.dim=Number(el.value)/100;updateDialogPreview();}
    else if(id==='modalColor'||id==='modalHex'){var h=parseHex(el.value);$('applyDialog').disabled=h===null;if(h!==null){putColor(dialog,h);updateDialogPreview();}}
    else if(el.hasAttribute('data-rgb')){var shift=(2-Number(el.dataset.rgb))*8,v=(colorAt(dialog)&~(255<<shift))|(Number(el.value)<<shift);putColor(dialog,v);$('applyDialog').disabled=false;updateDialogPreview();}
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(picker){closeProfilePicker(true);return;}if(dialog)closeDialog(false);else if(screenMode)closeScreen();}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){if(document.activeElement&&document.activeElement.getAttribute('role')==='tab'){e.preventDefault();var index=clamp(Number(document.activeElement.dataset.tab)+(e.key==='ArrowRight'?1:-1),0,2);select({tab:index,back:current.back},false);q('[data-tab="'+index+'"]',$('tabSelector')).focus({preventScroll:true});}}});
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
      if(window.IATETeachers)teachers=window.IATETeachers.create({
        get:get,set:set,seed:function(path){return fetchText('./data/'+path);},source:fetchSource,
        show:function(html){showScreen('teachers','Преподаватели',html,false);},screen:function(){return $('screen');},
        isOpen:function(){return screenMode==='teachers';},
        onNames:function(id,name){if(out&&engine&&engine.profile.groupId===id&&engine.profile.groupName===name)render();}
      });
      engine=window.IATEEngine.create({
        read:function(path){return fetchText('./data/'+path);},
        fetch:function(url){var path=window.IATEEngine.proxyPath(url);if(!path||path.indexOf('/api/')!==0)throw new Error('unsupported');
          if(teachers&&engine&&path==='/api/group/'+engine.profile.groupId){
            var p=Object.assign({},engine.profile);return teachers.groupPage(p.groupId).then(function(raw){teachers.capture(p,raw);return raw;});
          }return fetchSource(path);},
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
