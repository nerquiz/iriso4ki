/* IriSo4ki · public IATE teacher timetables. Group, teacher identity and term
 * are checked before using a packet: numeric IDs can be reused next semester. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine.js'));else root.IATETeachers=factory(root.IATEEngine);})(typeof self!=='undefined'?self:this,function(E){
'use strict';
var BASE='https://timetable.iate.obninsk.ru/',TTL=4*3600000,days=['','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
var ids={G:['670','671'],F:['1','7','9','11','15','19','39','45','62','66','81','281']};
function check(x){if(!x)throw Error('Неполное или неверное расписание');}
function validId(i){return /^\d{1,12}$/.test(i);}
function escape(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function esc(s){return escape(s);}
function clean(s){return String(s||'').replace(/<[^>]{1,2048}>/g,' ').replace(/&nbsp;|&#160;|\u00a0/gi,' ').replace(/&ndash;/gi,'–').replace(/&mdash;/gi,'—').replace(/&quot;/gi,'"').replace(/&laquo;/gi,'«').replace(/&raquo;/gi,'»').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();}
function type(t){return ({'зач.':'Зачёт','зчо.':'Дифф. зачёт','конс.':'Консультация','экзамен':'Экзамен','пр':'Практика','лек':'Лекция','лаб':'Лабораторная'})[t.toLowerCase()]||t;}
function isoOk(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
function cmp(a,b){return a.localeCompare(b,'ru',{sensitivity:'accent',numeric:true});}
function keyPart(ms){return new Date(ms+10800000).toISOString();}
function packet(kind,id,name,term,at){return {kind:kind,id:id,name:name,term:term,at:at,people:Object.create(null),rows:[],indices:Object.create(null)};}
function addPerson(p,id,n){check(validId(id)&&n&&n.length<=150&&!/[\t\r\n]/.test(n)&&(!p.people[id]||p.people[id]===n));p.people[id]=n;}
function addRow(p,f){
  var k=f[0];check((k==='A'&&p.kind==='G'&&f.length===8)||(k==='D'&&f.length===9)||(k==='W'&&f.length===10));
  check(p.people[f[1]]&&f[6]&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f[3])&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f[4])&&f[4]>f[3]&&(k==='W'?/^[1-7]$/.test(f[2]):isoOk(f[2])));
  p.rows.push(f);
}
function decode(raw,kind,id,name,term){
  check(typeof raw==='string'&&raw.length>0&&raw.length<4000000&&validId(id));
  var lines=raw.trimEnd().split(/\r?\n/),h=lines.shift().split('\t');check(h.length===6&&h[0]==='T1'&&h[1]===kind&&h[2]===String(id)&&h[3]===name&&/^\d{4}-\d{4}-[12]$/.test(h[4])&&(!term||h[4]===term)&&Number.isFinite(+h[5])&&+h[5]>0);
  var p=packet(kind,String(id),name,h[4],+h[5]);lines.forEach(function(line){var f=line.split('\t');if(f[0]==='T'&&f.length===3)addPerson(p,f[1],f[2]);else addRow(p,f);});
  check(Object.keys(p.people).length&&(kind==='G'||(Object.keys(p.people).length===1&&p.people[id]===name)));return p;
}
function encode(p){return [['T1',p.kind,p.id,p.name,p.term,p.at]].concat(Object.keys(p.people).map(function(id){return ['T',id,p.people[id]];}),p.rows).map(function(f){return f.join('\t');}).join('\n')+'\n';}
function classTag(token){return '<div\\b[^>]*\\bclass\\s*=\\s*["\'](?:[^"\']*\\s)?'+token+'(?:\\s[^"\']*)?["\'][^>]*>';}
function cell(s,k){var m=new RegExp(classTag(k)+'([\\s\\S]*?)</div>','i').exec(s);return clean(m&&m[1]);}
function links(row,k){var re=new RegExp('<a\\b[^>]*?\\shref\\s*=\\s*["\'](?:https://timetable\\.iate\\.obninsk\\.ru)?/'+k+'/(\\d{1,12})/?["\'][^>]*>([\\s\\S]*?)</a>','gi'),a=[],m;while((m=re.exec(row)))a.push({id:m[1],name:clean(m[2])});return a;}
function names(links){return Array.from(new Set(links.map(function(x){return x.name;}).filter(Boolean))).join(', ');}
function parse(html,kind,id,name,term,at){
  check(typeof html==='string'&&html.length<=1000000&&/<\/html\s*>\s*$/i.test(html)&&validId(id));
  var headers=html.match(/<h3\b[^>]*>[\s\S]*?<\/h3>/gi)||[],sem;
  sem=/(осенний|весенний)\s+семестр\s+(\d{4})\s*[-–—]\s*(\d{4})/i.exec(clean(headers.join(' ')));
  check(sem);var actual=sem[2]+'-'+sem[3]+'-'+(sem[1].toLowerCase()==='осенний'?'1':'2');check(!term||term===actual);
  var idx=html.indexOf('group-timetable'),table=html.slice(idx);check(idx>=0&&cell(table,'group-name')===name);
  var p=packet(kind,String(id),name,actual,at||Date.now()),seen=0,rowSet=new Set();
  if(kind==='F')addPerson(p,String(id),name);
  function put(f){var s=f.join('\t');if(!rowSet.has(s)){check(rowSet.size<25000);rowSet.add(s);addRow(p,f);}}
  table.split(new RegExp(classTag('day-of-week'),'gi')).slice(1).forEach(function(block){
    var d=/<strong\b[^>]*>([\s\S]*?)<\/strong>/i.exec(block),h=clean(d&&d[1]),date=/^(\d\d)\.(\d\d)\.(\d{4})(?:\s|$)/.exec(h);
    var day=days.findIndex(function(x){return x.toLowerCase()===h.toLowerCase();});
    if(!date&&day<1)return;var label=date?[date[3],date[2],date[1]].join('-'):String(day);
    block.split(new RegExp(classTag('lesson'),'gi')).slice(1).forEach(function(seg){
      var a='',b='';seg.split(new RegExp(classTag('row'),'gi')).forEach(function(row){
        var tm=/(\d{1,2}:\d\d)\s*[-–—]\s*(\d{1,2}:\d\d)/.exec(clean(row));if(tm){a=('0'+tm[1]).slice(-5);b=('0'+tm[2]).slice(-5);}
        var title=cell(row,'lesson-name');if(!title)return;seen++;
        check(a&&b);var room=names(links(row,'room'))||'не указана',groups=kind==='G'?name:names(links(row,'group'))||'Группа не указана',ty=type(cell(row,'lesson-type'));
        var par=/\btitle\s*=\s*["'](Еженедельно|Неч[её]тная неделя|Ч[её]тная неделя)["']/i.exec(row);
        var people=kind==='G'?links(row,'teacher').filter(function(x){return x.name&&!/^(каф\.|кафедра)(?:\s|$)/i.test(x.name);}):[{id:String(id),name:name}];
        people.forEach(function(x){addPerson(p,x.id,x.name);var f=[date?'D':'W',x.id,label,a,b,ty,title,room,groups];if(!date)f.push(par?par[1]:'Неделя не указана');put(f);});
      });
    });
  });
  check(seen>0&&Object.keys(p.people).length>0);
  if(kind==='G'&&E){
    // Use the same calendar exception, term-week, parity and subgroup rules
    // as the main timetable. Never invent dates from bare weekdays.
    var extras=[];try{E.parseGroup(html,name,0,function(l,refs){var start=keyPart(l.start),end=keyPart(l.end);refs.forEach(function(ref){if(p.people[ref])extras.push(['A',ref,start.slice(0,10),start.slice(11,16),end.slice(11,16),l.type,l.title,l.room]);});});}catch(_){extras=[];}
    if(extras.length+rowSet.size<25000)extras.forEach(put);
  }
  return p;
}
function lessonName(p,sg,l){
  if(!p||p.kind!=='G'||!l||!E||!Number.isFinite(l.start)||!Number.isFinite(l.end))return '';
  var idx=p.indices[sg];if(!idx){idx=p.indices[sg]=new Map();p.rows.forEach(function(f){
    if(f[0]!=='D'&&f[0]!=='A')return;var title=E.title(f[6],+sg);if(!title)return;
    var k=[f[2],f[3],f[4],type(f[5]),title,f[7]].join('\t');if(!idx.has(k))idx.set(k,new Set());idx.get(k).add(p.people[f[1]]);});}
  var a=keyPart(l.start),b=keyPart(l.end);if(a.slice(0,10)!==b.slice(0,10))return '';
  var match=idx.get([a.slice(0,10),a.slice(11,16),b.slice(11,16),type(l.type),l.title,l.room].join('\t'));
  return match?Array.from(match).sort(cmp).join(', '):'';
}
function tokens(s){return Array.from(new Set((s||'').split(',').map(function(x){return x.trim();}).filter(function(x){return x&&!/^(?:групп[аы]?\s+)?не указан[аы]$|^[—-]$/i.test(x);})));}
function parts(rows,g,only){var p=[[],[],[]];rows.forEach(function(f){var gs=tokens(f[8]);p[only||gs.includes(g)?0:gs.length?1:2].push(f);});return p;}
function stamp(at){return new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Moscow'}).format(at);}
function dateCaption(s){return new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'}).format(new Date(s+'T12:00:00+03:00'));}
function sections(rows,g,scope,weekly){
 var captions=['Моя группа · '+g,'Другие группы','Группа не указана'];
 return parts(rows,g,scope).map(function(list,i){if(!list.length&&i!==0)return '';var prev='',out='';
 list.forEach(function(f){if(f[2]!==prev){out+='<h5>'+esc(weekly?days[+f[2]]:dateCaption(f[2]))+'</h5>';prev=f[2];}
 var gs=tokens(f[8]),shared=gs.length>1;
 out+='<div class="teacher-class"><b><time>'+esc(f[3]+'–'+f[4])+'</time> '+esc(f[6])+'</b><div class="teacher-groups'+(shared?' shared':'')+'">'+(gs.length>1?'Группы: ':'Группа: ')+esc(gs.length?gs.join(', '):'не указана')+'</div><div>'+esc(f[5])+' · <strong>ауд. '+esc(f[7]||'не указана')+'</strong></div>'+(weekly?'<small>'+esc(f[9])+'</small>':'')+'</div>';});
 return '<section class="teacher-section '+(i===0?'mine':'others')+'"><h4>'+esc(captions[i])+'</h4>'+(out||'<p class="muted">Занятий с выбранной группой здесь нет.</p>')+'</section>';}).join('');
}
function detail(p,id,g,fromLive,ms){
 var rows=p.rows.filter(function(f){return f[1]===id&&f[0]!=='A';}),only=p.kind==='G';
 function order(a,b){return cmp(a[2],b[2])||cmp(a[3],b[3])||cmp(a[6],b[6]);}
 var dated=rows.filter(function(f){return f[0]==='D';}).sort(order),week=rows.filter(function(f){return f[0]==='W';}).sort(order);
 var future=[],past=[];dated.forEach(function(f){(Date.parse(f[2]+'T'+f[4]+':00+03:00')>ms?future:past).push(f);});past.reverse();
 var out='<p class="teacher-stamp">'+esc(only?'Только занятия с группой '+g+'; не полное расписание преподавателя.':fromLive?'Данные ИАТЭ.':'Сохранённое расписание преподавателя.')+' Сверено: '+esc(stamp(p.at))+'</p>';
 out+=future.length?sections(future,g,only,false):'<p>Предстоящих занятий с указанной датой нет.</p>';
 if(past.length)out+='<details class="teacher-more"><summary>Прошедшие занятия ('+past.length+')</summary>'+sections(past,g,only,false)+'</details>';
 if(week.length)out+='<details class="teacher-more"'+(!future.length?' open':'')+'><summary>Сетка семестра · не календарь занятий</summary><p class="teacher-stamp">Дни недели без привязки к датам; возможны переносы.</p>'+sections(week,g,only,true)+'</details>';
 return out+'<a class="teacher-source" href="'+BASE+'teacher/'+id+'" target="_blank" rel="noopener noreferrer">Страница преподавателя в ИАТЭ ↗</a>';
}
function create(o){
 var packets=new Map(),reads=new Map(),requests=new Map(),view=null,last=null;
 function key(k,id,n,t){return [k,id,n,k==='F'?t:''].join('|');}
 function store(p,save){var k=key(p.kind,p.id,p.name,p.term),old=packets.get(k);if(old&&old.at>p.at)return old;
   packets.set(k,p);if(save){try{o.set('teacher.v1.'+k,encode(p));}catch(_){}}
   if(p.kind==='G'&&o.onNames&&old!==p)o.onNames(p.id,p.name);return p;}
 function local(k,id,name,term){
   id=String(id);var cacheKey=key(k,id,name,term),mem=packets.get(cacheKey);
   if(reads.has(cacheKey))return reads.get(cacheKey).then(function(){return packets.get(cacheKey)||null;});
   var r=Promise.resolve().then(async function(){
     try{var saved=o.get('teacher.v1.'+cacheKey);if(saved)store(decode(saved,k,id,name,term),false);}catch(_){}
     if(ids[k].includes(id)){try{var raw=await o.seed('teachers/'+(k==='G'?'group_':'teacher_')+id+'.tsv');store(decode(raw,k,id,name,term),false);}catch(_){}}
     return packets.get(cacheKey)||mem||null;
   });reads.set(cacheKey,r);return r;
 }
 function groupPage(id){return network('/api/group/'+id);}
 function network(path){if(!requests.has(path)){var pending=Promise.resolve().then(function(){return o.source(path);}).finally(function(){requests.delete(path);});requests.set(path,pending);}return requests.get(path);}
 function capture(profile,raw){
   // A bad/empty response must never replace a good cache or reject the regular timetable.
   if(!profile||!validId(profile.groupId))return null;
   try{var result=store(parse(raw,'G',profile.groupId,profile.groupName,null,Date.now()),true);
   if(active(view)&&view.id===result.id&&view.g===result.name){view.roster=result;refreshList(view,'Данные ИАТЭ · '+stamp(result.at));}
   return result;}catch(_){return null;}
 }
 function active(v){return !!v&&view===v&&o.isOpen()&&v.group.isConnected;}
 function warm(p){if(!p||!validId(p.groupId))return;var k=key('G',p.groupId,p.groupName);if(last===k)return;last=k;local('G',p.groupId,p.groupName,null);}
 function name(p,l){return p?lessonName(packets.get(key('G',p.groupId,p.groupName)),p.subgroup,l):'';}
 function refreshList(v,msg){
   if(!active(v))return;
   var p=v.roster;v.status.textContent=msg;
   if(!p){v.list.innerHTML='';return;}
   var people=Object.keys(p.people).sort(function(a,b){return cmp(p.people[a],p.people[b])||cmp(a,b);});
   var signature=p.term+'|'+people.map(function(id){return id+':'+p.people[id];}).join('|');
   if(signature===v.sig)return;
   v.sig=signature;v.selected=null;v.access++;
   v.list.innerHTML=people.map(function(id){
     return '<section class="teacher-fold"><h3><button type="button" class="teacher-toggle" data-person="'+id+'" id="teacher-button-'+id+'" aria-controls="teacher-detail-'+id+'" aria-expanded="false"><span>'+esc(p.people[id])+'</span><span class="teacher-chevron" aria-hidden="true">↓</span></button></h3><div id="teacher-detail-'+id+'" class="teacher-panel" inert aria-hidden="true" role="region" aria-labelledby="teacher-button-'+id+'"><div class="teacher-clip"><div class="teacher-body"></div></div></div></section>';
   }).join('');
 }
 async function roster(v,force){
   if(!active(v)||v.busy)return;v.busy=true;v.retry.disabled=true;
   try{
    var p=await local('G',v.id,v.g,null);if(!active(v))return;
    if(p){v.roster=p;refreshList(v,'Сохранённый список · '+stamp(p.at));}
    if(!force&&p&&Date.now()-p.at>=0&&Date.now()-p.at<TTL)return;
    v.status.textContent=p?'Сохранённый список · '+stamp(p.at)+' · проверяем обновления…':'Загружаем преподавателей из ИАТЭ…';
    var raw=await groupPage(v.id);if(!active(v))return;
    var live=capture({groupId:v.id,groupName:v.g},raw);check(live);
    v.roster=live;refreshList(v,'Данные ИАТЭ · '+stamp(live.at));
   }catch(_){if(active(v))refreshList(v,v.roster?'ИАТЭ не ответил. Сохранённый список от '+stamp(v.roster.at)+'.':'Список для этой группы ещё не сохранён. Источник ИАТЭ недоступен.');}
   finally{if(active(v)){v.busy=false;v.retry.disabled=false;}}
 }
 function showDetail(body,html){var old=Array.from(body.querySelectorAll('details')).map(function(x){return x.open;});body.innerHTML=html;Array.from(body.querySelectorAll('details')).forEach(function(x,i){if(i<old.length)x.open=old[i];});}
 function fold(v,id,opened){
   var btn=v.list.querySelector('[data-person="'+id+'"]'),panel=v.list.querySelector('#teacher-detail-'+id);if(!btn||!panel)return;
   btn.setAttribute('aria-expanded',String(opened));panel.setAttribute('aria-hidden',String(!opened));
   if(opened)panel.removeAttribute('inert');else panel.setAttribute('inert','');panel.classList.toggle('open',opened);
   return panel.querySelector('.teacher-body');
 }
 async function select(v,id){
   if(!active(v)||!v.roster||!validId(id)||!v.roster.people[id])return;
   var was=v.selected,seq=++v.access;if(was)fold(v,was,false);v.selected=was===id?null:id;if(!v.selected)return;
   var p=v.roster,tn=p.people[id],body=fold(v,id,true),isCurrent=function(){return active(v)&&v.access===seq&&v.selected===id&&v.roster.term===p.term;};
   var full=await local('F',id,tn,p.term);if(!isCurrent())return;
   var fallback=full||p;showDetail(body,detail(fallback,id,v.g,false,Date.now()));
   if(full&&Date.now()-full.at>=0&&Date.now()-full.at<TTL)return;
   var note=document.createElement('p');note.className='teacher-stamp';note.setAttribute('role','status');note.textContent='Проверяем обновления…';body.appendChild(note);
   try{var raw=await network('/api/teacher/'+id),live=store(parse(raw,'F',id,tn,p.term,Date.now()),true);if(isCurrent())showDetail(body,detail(live,id,v.g,true,Date.now()));}
   catch(_){if(isCurrent())note.textContent='Обновить не удалось. Показаны сохранённые данные.';}
 }
 function close(){view=null;}
 function open(p){
   if(!p||!validId(p.groupId))return;
   o.show('<div class="teacher-page"><div class="teacher-toolbar"><span class="teacher-badge">'+esc(p.groupName)+' · вся группа</span><button class="btn teacher-refresh" type="button">Обновить список</button></div><p class="teacher-stamp teacher-status" role="status" aria-live="polite">Загружаем список…</p><div class="teacher-list"></div><a class="teacher-source" href="'+BASE+'group/'+p.groupId+'" target="_blank" rel="noopener noreferrer">Официальное расписание группы ↗</a></div>');
   var group=o.screen().querySelector('.teacher-page');if(!group)return;
   var head=o.screen().querySelector('.sheet-head'),heading=head&&head.querySelector('h2'),back=head&&head.querySelector('button');
   if(head&&heading&&back){back.innerHTML='<span aria-hidden="true">←</span> Назад';head.classList.add('teacher-nav');head.insertBefore(back,heading);head.appendChild(group.querySelector('.teacher-badge'));group.insertBefore(heading,group.firstChild);}
   var v=view={id:String(p.groupId),g:p.groupName,group:group,status:group.querySelector('.teacher-status'),retry:group.querySelector('.teacher-refresh'),list:group.querySelector('.teacher-list'),access:0,started:Date.now()};
   v.retry.addEventListener('click',function(){roster(v,true);});
   v.list.addEventListener('click',function(ev){var btn=ev.target.closest('[data-person]');if(btn)select(v,btn.dataset.person);});roster(v,false);
 }
 return {open:open,close:close,warm:warm,name:name,groupPage:groupPage,capture:capture};
}
return {create:create,decode:decode,encode:encode,parse:parse,lessonName:lessonName,parts:parts,detail:detail,seedIds:ids};
});
