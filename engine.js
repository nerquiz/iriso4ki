/* Shared IATE schedule engine, offline-first. ES2017, no DOM, no GPS, no accounts. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  root.IATEEngine=api;
})(typeof globalThis!=='undefined'?globalThis:typeof self!=='undefined'?self:this,function(){
'use strict';
var DAY=86400000,MIN=60000,MSK=180*MIN;
var ACADEMIC='https://timetable.iate.obninsk.ru/', BUS='https://obninsk.ru/obninsk/transportation-services/transport/shedule/marshrut';
var ROUTE_IDS=['1','2','2abz','2kg','3','3abz','3kg','4','4a','4b','5','6','7','8','9a','9b','10a','10b','10v'];
var ROUTE_LABELS=['1','2','2 АБЗ','2 КГ','3','3 АБЗ','3 КГ','4','4А','4Б','5','6','7','8','9А','9Б','10А','10Б','10В'];
var ROUTES=ROUTE_IDS.map(function(id,i){return {id:id,label:'№'+ROUTE_LABELS[i],name:'№'+ROUTE_LABELS[i],url:BUS+id+'/'};});
var DEFAULT={groupId:'671',groupName:'ИС2-Б26',subgroup:1,routeId:'2',fromId:'s9',toId:'s20',configured:false};
function fail(s){throw new Error(s||'Неподтверждённое расписание');}
function need(x,s){if(!x)fail(s);}
function pad(n){return ('0'+n).slice(-2);}
function zoned(ms){return new Date(Number(ms)+MSK);}
var clock={
  minute:function(ms){return Math.floor(Number(ms)/MIN)*MIN;},
  startOfDay:function(ms){return Math.floor((Number(ms)+MSK)/DAY)*DAY-MSK;},
  time:function(ms){var d=zoned(ms);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());},
  day:function(ms){var d=zoned(ms);return pad(d.getUTCDate())+'.'+pad(d.getUTCMonth()+1)+'.'+d.getUTCFullYear();},
  dayKey:function(ms){var d=zoned(ms);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());},
  working:function(ms){var d=zoned(ms),y=d.getUTCFullYear(),m=d.getUTCMonth()+1,day=d.getUTCDate(),w=d.getUTCDay(),k=y*10000+m*100+day,mm=m*100+day;
    if(k===20270220)return true;
    return w!==0&&w!==6&&!(mm>=101&&mm<=108)&&[223,308,501,509,612,1104].indexOf(mm)<0&&
      [20260309,20260511,20261231,20270222,20270503,20270510,20270614,20271105,20271231].indexOf(k)<0;
  }
};
function parseDay(s,iso){var m=(iso?/^(\d{4})-(\d{2})-(\d{2})$/:/^(\d{2})\.(\d{2})\.(\d{4})$/).exec(s);
  if(!m)return null;var y=Number(m[iso?1:3]),month=Number(m[2]),d=Number(m[iso?3:1]);
  if(y<2000||y>2199||month<1||month>12||d<1||d>31)return null;
  var t=Date.UTC(y,month-1,d)-MSK;return zoned(t).getUTCDate()===d?t:null;
}
function parseTime(s){var m=/^(\d{1,2}):(\d{2})$/.exec(s);if(!m)return null;var h=+m[1],v=+m[2];return h<24&&v<60?h*60+v:null;}
function clean(s){return String(s||'').replace(/<[^>]{1,2048}>/g,' ').replace(/&nbsp;|&#160;|\u00a0/gi,' ')
  .replace(/&ndash;/gi,'–').replace(/&mdash;/gi,'—').replace(/&quot;/gi,'"').replace(/&laquo;/gi,'«').replace(/&raquo;/gi,'»').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();}
function re(p,flags){return new RegExp(p,flags||'gi');}
function matches(p,s){var r=p instanceof RegExp?new RegExp(p.source,p.flags.indexOf('g')>=0?p.flags:p.flags+'g'):re(p),m,out=[];while((m=r.exec(s))){out.push(m);if(!m[0].length)r.lastIndex++;}return out;}
function first(p,s){var a=matches(p,s);return a.length?a[0]:null;}
function cap(p,s){var m=first(p,s);return m?clean(m[1]):'';}
function escapeRE(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function lines(s){return s.split(/\r?\n/).filter(function(x){return x.length;});}
function clampLimit(n){return Math.max(0,Math.min(512,Math.floor(Number(n)||0)));}
function byName(a,b){return a.name.localeCompare(b.name,'ru',{numeric:true,sensitivity:'base'});}
function validGroup(id,name){return typeof id==='string'&&/^\d{1,12}$/.test(id)&&typeof name==='string'&&name.trim().length>0&&name.length<=80&&!/[\t\r\n<>]/.test(name);}
function group(id,name){return {id:id,name:name,label:name};}
function decodeDirectory(raw){
  var ids={},names={};return lines(raw).reduce(function(out,line){var p=line.split('\t');if(p.length===2&&validGroup(p[0],p[1])&&!ids[p[0]]&&!Object.prototype.hasOwnProperty.call(names,p[1])){
    ids[p[0]]=p[1];names[p[1]]=p[0];out.push(group(p[0],p[1]));}return out;},[]).sort(byName);
}
function parseDirectory(html){
  var p=/<div\b[^>]*class=["'][^"']*\bfound-group\b[^"']*["'][^>]*>\s*<a\b[^>]*href=["'](?:https:\/\/timetable\.iate\.obninsk\.ru)?\/group\/(\d{1,12})\/?["'][^>]*>([^<]+)<\/a>/gi;
  var ids=Object.create(null),names=Object.create(null);
  matches(p,html).forEach(function(m){var id=m[1],name=clean(m[2]);need(validGroup(id,name)&&(!ids[id]||ids[id]===name)&&(!names[name]||names[name]===id),'Другой каталог');ids[id]=name;names[name]=id;});
  var out=Object.keys(ids).map(function(id){return group(id,ids[id]);});need(out.length>=10,'Нет полного каталога');return out.sort(byName);
}
function classTag(token){return '<div\\b[^>]*\\bclass\\s*=\\s*["\'](?:[^"\']*\\s)?'+token+'(?:\\s[^"\']*)?["\'][^>]*>';}
var D='(\\d{2}\\.\\d{2}\\.\\d{4})',NUM='\\d+(?:\\s*(?:[,;/&+–—-]|и)\\s*\\d+)*',SEP='(?:[,;/&+–—-]|и)',ONE=NUM+'\\s*(?:п\\s*/?\\s*г|подгрупп[а-яё]*)(?![а-яё])';
var GP=['\\s*[-–—]?\\s*\\(?\\b'+ONE+'(?:\\s*'+SEP+'\\s*'+ONE+')*\\)?','\\s*[-–—]?\\s*\\(?подгрупп[а-яё]*\\s+'+NUM+'\\)?'];
var MARK=/(?:п\s*\/\s*г|подгрупп[а-яё]*)(?![а-яё])/i;
function subgroupIds(raw){
  var ids=new Set();
  GP.forEach(function(p){matches(p,raw).forEach(function(g){matches(/\d+/g,g[0]).forEach(function(n){var v=+n[0];if(v>=1&&v<=99)ids.add(v);});matches(/(\d+)\s*[-–—]\s*(\d+)/g,g[0]).forEach(function(r){var a=+r[1],b=+r[2];if(a>=1&&b<=99&&b>=a)for(var j=a;j<=b;j++)ids.add(j);});});});
  return Array.from(ids).sort(function(a,b){return a-b;});
}
function title(raw,sg){if(sg===0)return raw;var ids=subgroupIds(raw);if((ids.length&&ids.indexOf(sg)<0)||(!ids.length&&MARK.test(raw)))return null;var cleaned=GP.reduce(function(s,p){return s.replace(re(p),' ');},raw).replace(/\s+/g,' ').trim();return cleaned||'Предмет не указан';}
function numberWeeks(raw,week){
  var found=false,parts=raw.replace(/[–—]/g,'-').split(',');
  for(var i=0;i<parts.length;i++){var n=parts[i].trim().split(/\s*-\s*/);if(n.length<1||n.length>2||!n.every(function(v){return /^\d+$/.test(v);}))return false;
    var a=+n[0],b=+n[n.length-1];if(a>b)return false;if(a<=week&&week<=b)found=true;
  }return found;
}
function weekAllows(t,w){return matches(/\(([^()]*)нед(?:ел[а-яё]*|\.)[^()]*\)/gi,t).every(function(m){return numberWeeks(m[1],w);});}
function weeklyTitle(raw,w,sg){
  var all=matches(/\(([^()]*)\)/g,raw),normalized=raw;
  for(var i=0;i<all.length;i++){var m=all[i];if(!/нед/i.test(m[1])||!subgroupIds(m[1]).length)continue;
    var active=new Set(),clauses=m[1].split(';');
    for(var j=0;j<clauses.length;j++){
      var cl=/^\s*([0-9,\s–—-]+)\s*нед(?:ел[а-яё]*|\.)\s*[-–—:]\s*(.+?)\s*$/i.exec(clauses[j]);if(!cl)return null;
      var ids=subgroupIds(cl[2]);if(!ids.length)return null;if(numberWeeks(cl[1],w))ids.forEach(function(n){active.add(n);});
    }
    if(!active.size)return null;
    normalized=normalized.split(m[0]).join('('+Array.from(active).sort(function(a,b){return a-b;}).join(', ')+' п/г)');
  }
  return weekAllows(normalized,w)?title(normalized,sg):null;
}
function normType(s){var t={'зач.':'Зачёт','зчо.':'Дифф. зачёт','конс.':'Консультация','экзамен':'Экзамен','пр':'Практика','лек':'Лекция','лаб':'Лабораторная'};return t[s.toLowerCase()]||s;}
function lesson(start,end,ti,room,type){return {start:start,end:end,title:ti,room:room,type:type,id:[start,end,ti,room,type].join('|')};}
function lessonSort(a,b){return a.start-b.start||a.id.localeCompare(b.id,'ru');}
function slots(html,withTeachers){
  var list=[],count=0;
  html.split(re(classTag('lesson'))).slice(1).forEach(function(segment){
    var a=null,b=null;
    segment.split(re(classTag('row'))).forEach(function(row){
      var tm=first(/(\d{1,2}:\d{2})\s*[—–-]\s*(\d{1,2}:\d{2})/g,clean(row));if(tm){a=parseTime(tm[1]);b=parseTime(tm[2]);}
      var name=cap(classTag('lesson-name')+'([\\s\\S]*?)</div>',row);if(!name)return;count++;
      need(a!==null&&b!==null&&a<b,'Неизвестное время пары');need(subgroupIds(name).length||!MARK.test(name),'Неизвестная подгруппа');
      var room=cap(/<a\b[^>]*href=["'][^"']*\/room\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi,row);
      list.push({a:a,b:b,title:name,room:room||'не указана',type:normType(cap(classTag('lesson-type')+'([\\s\\S]*?)</div>',row)),parity:cap(/title=["'](Еженедельно|Неч[её]тная неделя|Ч[её]тная неделя)["']/gi,row).toLowerCase()});
      if(withTeachers)list[list.length-1].teacherIds=matches(/<a\b[^>]*?\shref\s*=\s*["'](?:https:\/\/timetable\.iate\.obninsk\.ru)?\/teacher\/(\d{1,12})\/?["'][^>]*>/gi,row).map(function(m){return m[1];});
    });
  });
  need(count===matches(classTag('lesson-name'),html).length,'Разметка занятий изменилась');
  return list;
}
function dow(name){var n=name.toLowerCase();return ['вос','пон','вто','сре','чет','пят','суб'].findIndex(function(stem){return n.indexOf(stem)===0;});}
function groupPage(html,name){
  var marker=html.indexOf('group-timetable');need(marker>=0&&cap(classTag('group-name')+'([\\s\\S]*?)</div>',html.slice(marker))===name,'Не та группа');
  var days=html.slice(marker).split(re(classTag('day-of-week'))).slice(1);need(days.length,'Нет расписания');return {notice:clean(html.slice(0,marker)),days:days};
}
function detectSubgroups(html,name){
  var pg=groupPage(html,name),found=new Set(),count=0;
  pg.days.forEach(function(day){
    var heading=cap(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi,day);
    if(dow(heading)<0&&!first('^'+D,heading))return;
    slots(day).forEach(function(s){count++;subgroupIds(s.title).forEach(function(n){found.add(n);});});
  });
  need(count,'Нет подтверждённых занятий');return found.size?Array.from(found).sort(function(a,b){return a-b;}):[0];
}
function parseGroup(html,name,sg,onLesson){
  need(validSubgroup(sg),'Не выбрана подгруппа');
  var pg=groupPage(html,name),set=new Map(),regular={},dated=new Set(),seen=false;
  function insert(s,d,ti){var r=lesson(d+s.a*MIN,d+s.b*MIN,ti,s.room,s.type);set.set(r.id,r);if(onLesson)onLesson(r,s.teacherIds||[]);}
  pg.days.forEach(function(day){
    var heading=cap(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi,day),m=first('^'+D,heading),d=m?parseDay(m[1],false):null,weekday=dow(heading);
    if(d!==null){dated.add(d);slots(day,!!onLesson).forEach(function(s){var ti=title(s.title,sg);if(ti!==null)insert(s,d,ti);});}
    else if(weekday>=0)regular[weekday]=(regular[weekday]||[]).concat(slots(day,!!onLesson));
    else need(!matches(classTag('lesson'),day).length,'Нераспознанный день');
  });
  // JavaScript deliberately uses a left boundary instead of lookbehind (old Safari).
  var cohort=name.replace(/([А-Яа-яЁёA-Za-z]+)\d+-/,'$1-').toLowerCase(),stop=null;
  var after=matches('(?:^|[^а-яё])с\\s+'+D+'\\s*[–—-]\\s*(?:зач[её]т[а-яё]*|сесси[а-яё]*|экзамен[а-яё]*|каникул[а-яё]*)(?:\\s*\\(кроме\\s+групп[ы]?\\s+([^)]*)\\))?',pg.notice);
  after.forEach(function(m){var exc=(m[2]||'').split(/[,;]/).map(function(x){return x.trim().toLowerCase();});var d=parseDay(m[1],false);if(d!==null&&exc.indexOf(name.toLowerCase())<0&&exc.indexOf(cohort)<0)stop=stop===null?d:Math.min(d,stop);});
  matches('(?:^|[^а-яё])с\\s+'+D+'\\s+по\\s+'+D+'\\s*[-–—]\\s*(\\d{1,2})\\s*недел',pg.notice).forEach(function(m){
    var a=parseDay(m[1],false),b=parseDay(m[2],false),w=+m[3];if(a===null||b===null||a>b||b-a>6*DAY||w<1||w>54)return;seen=true;
    for(var d=a;d<=b;d+=DAY){
      if((stop!==null&&d>=stop)||dated.has(d))continue;
      var day=zoned(d).getUTCDay(),week=w,pat=escapeRE(clock.day(d))+'\\s*\\([а-яё]+\\)\\s*[-–—]';
      var ex=first(pat+'\\s*занятия по расписанию\\s+([а-яё]+)\\s+(\\d{1,2})\\s+недел',pg.notice);
      if(ex){day=dow(ex[1]);week=+ex[2];if(day<0||week<1||week>54)continue;}
      else if(first(pat,pg.notice))continue;
      (regular[day]||[]).forEach(function(s){var parity=s.parity,ok=parity==='еженедельно'||(parity.indexOf('неч')===0&&week%2===1)||(parity.indexOf('ч')===0&&week%2===0);
        if(ok){var ti=weeklyTitle(s.title,week,sg);if(ti!==null)insert(s,d,ti);}
      });
    }
  });
  need(dated.size||seen,'Нет подтверждённых дат');
  return Array.from(set.values()).sort(lessonSort);
}
function decodeTSV(raw){
  return lines(raw).reduce(function(out,row){var a=row.split('\t');if(a.length!==6)return out;var d=parseDay(a[0],true),s=parseTime(a[1]),e=parseTime(a[2]);
    if(d!==null&&s!==null&&e!==null&&e>s)out.push(lesson(d+s*MIN,d+e*MIN,a[4]||'Предмет не указан',a[5],normType(a[3])));return out;
  },[]).sort(lessonSort);
}
function norm(s){return s.toLowerCase().replace(/ё/g,'е').replace(/['"«»#№.\s\-]/g,'').replace(/школаn/g,'школа');}
function validCodes(a){return Array.isArray(a)&&a.length<=250&&a.every(function(x,i){return Number.isInteger(x)&&x>=0&&x<2880*4&&(!i||a[i-1]<x);});}
function routeFor(id){return ROUTES.find(function(r){return r.id===id;});}
function makeSheet(id,date,notes,rawPoints){
  need(routeFor(id)&&parseDay(date,false)!==null&&typeof notes==='string'&&Array.isArray(rawPoints)&&rawPoints.length>=3&&rawPoints.length<=180,'Некорректный маршрут');
  var p=rawPoints.map(function(x){need(typeof x.name==='string'&&x.name.length&&x.name.length<=240&&validCodes(x.work)&&validCodes(x.off),'Некорректная остановка');return {name:x.name,key:norm(x.name),work:x.work,off:x.off};});
  function find(n){return p.findIndex(function(x){return x.key===norm(n);});}
  var pivot=['1','3'].indexOf(id)>=0?find('Экодолье'):id==='2'?find('ИАТЭ'):-1,branchA=id==='5'?find('ИФЗ'):-1,branchB=branchA<0?-1:branchA+3,tech=['6','8'].indexOf(id)>=0?find('Технология'):-1,split=['10b','10v'].indexOf(id)>=0?find('ВНИИСХР'):-1;
  need(['1','2','3'].indexOf(id)<0||pivot>=1,'Неизвестная конечная');
  need(id!=='5'||(branchA>=1&&p[branchB]&&p[branchB].key==='ифз'),'Неизвестный заезд');
  need(['6','8'].indexOf(id)<0||tech>=0,'Нет Технологии');
  need(['10b','10v'].indexOf(id)<0||(split>=1&&p[split+1]&&p[split+1].name.indexOf('Карпова')>=0),'Неизвестный укороченный рейс');
  var counts=Object.create(null);p.forEach(function(x){counts[x.key]=(counts[x.key]||0)+1;});
  var stops=p.map(function(x,i){var hint=i===p.length-1?'конечная':i===0?'отправление':'далее: '+p[i+1].name;
    return {id:'s'+i,name:x.name,label:counts[x.key]>1?x.name+' · '+hint:x.name};});
  return {id:id,date:date,notes:notes,points:p,stops:stops,pivot:pivot,branchA:branchA,branchB:branchB,tech:tech,split:split};
}
function decodeTransit(raw){
  var rows=lines(raw),h=(rows.shift()||'').split('\t');need(h.length===3);
  function nums(s){if(!s)return [];var p=s.split(',');need(p.every(function(x){return /^\d+$/.test(x);}));return p.map(Number);}
  var points=rows.map(function(r){var a=r.split('\t');need(a.length===3);return {name:a[0],work:nums(a[1]),off:nums(a[2])};});
  return makeSheet(h[0],h[1],h[2],points);
}
function encodeTransit(s){return [s.id+'\t'+s.date+'\t'+s.notes].concat(s.points.map(function(x){return [x.name,x.work.join(','),x.off.join(',')].join('\t');})).join('\n');}
function index(s,id){if(!s||typeof id!=='string'||!/^s(?:0|[1-9]\d*)$/.test(id))return -1;var i=Number(id.slice(1));return i<s.points.length?i:-1;}
function runs(s,i,j,code,work){
  if(!s||i<0||j<=i||j>=s.points.length||s.points[i].key===s.points[j].key)return false;var m=code%4;
  if(s.pivot>0){if(i<s.pivot&&j>s.pivot)return false;if(m===2&&(j>s.pivot||i>=s.pivot))return false;if(m===1&&i<s.pivot)return false;}
  if(s.split>0){if((i<s.split&&j>s.split)||i===s.split)return false;if((m===1&&j>s.split)||(m===2&&i<=s.split))return false;}
  if(s.branchA>=0&&i<s.branchA&&j>=s.branchA&&j<=s.branchB&&m!==1)return false;
  if(s.tech>=0&&j===s.tech&&m===1)return false;if(s.id==='7'&&m===1&&!work)return false;return true;
}
function direct(s,i,j){if(!s||i<0||j<=i||j>=s.points.length)return false;return s.points[i].work.some(function(x){return runs(s,i,j,x,true);})||s.points[i].off.some(function(x){return runs(s,i,j,x,false);});}
function origins(s){if(!s)return [];return s.stops.filter(function(_,i){for(var j=i+1;j<s.points.length;j++)if(direct(s,i,j))return true;return false;});}
function destinations(s,id){var i=index(s,id);return i>=0?s.stops.filter(function(_,j){return direct(s,i,j);}):[];}
function reverse(s,i,j){
  if(!direct(s,i,j))return null;var a,b,r=null;
  for(a=0;a<s.points.length-1;a++)if(s.points[a].key===s.points[j].key)for(b=a+1;b<s.points.length;b++)if(s.points[b].key===s.points[i].key&&direct(s,a,b)){if(r)return null;r=[a,b];}
  return r;
}
function next(s,i,j,now,limit){
  var cap=clampLimit(limit);if(!cap||!direct(s,i,j))return [];
  var minute=clock.minute(now),start=clock.startOfDay(minute),effective=parseDay(s.date,false),all=new Set();
  for(var offset=-1;offset<40;offset++){
    var d=start+offset*DAY;if(zoned(d).getUTCFullYear()>2027)break;if(d<effective)continue;
    var work=clock.working(d),times=work?s.points[i].work:s.points[i].off;
    times.forEach(function(v){if(runs(s,i,j,v,work)){var t=d+Math.floor(v/4)*MIN;if(t>=minute)all.add(t);}});
    if(all.size>=cap&&offset>=1)break;
  }return Array.from(all).sort(function(a,b){return a-b;}).slice(0,cap);
}
function compatible(old,fresh){
  if(!old||!fresh||fresh.id!==old.id||fresh.notes!==old.notes||fresh.points.length!==old.points.length||parseDay(fresh.date,false)<parseDay(old.date,false))return false;
  return old.points.every(function(p,i){var q=fresh.points[i];return p.key===q.key&&(!p.work.length||q.work.length)&&(!p.off.length||q.off.length);});
}
function parseTransit(id,html){
  var route=routeFor(id),start=html.toLowerCase().indexOf('<table');need(route&&start>=0,'Нет таблиц остановок');
  var intro=clean(html.slice(0,start)),eff=/Расписание\s+движения\s+маршрута\s*№\s*([^<>]{1,28}?)\s+с\s+(\d{2}\.\d{2}\.\d{4})/i.exec(intro);
  need(eff&&parseDay(eff[2],false)!==null&&(norm(eff[1])===norm(route.label)||(id==='2'&&norm(eff[1])==='2иатэ')),'Не подтверждён маршрут/дата');
  var lead=intro.slice(0,eff.index),tables=matches(/<table\b[^>]*>([\s\S]*?)<\/table>/gi,html),points=[],notes=new Set(),nextName='',special=id.indexOf('10')===0,VALUE=/^(\d{1,2})(\*{0,2})$/;
  function rowsOf(t){return matches(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi,t).map(function(r){return matches(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi,r[1]).map(function(c){return clean(c[1]);});}).filter(function(r){return r.length;});}
  tables.forEach(function(t){
    var rows=rowsOf(t[1]);need(rows.length>=2,'Неизвестная таблица');var top=rows[0],name;
    if(special){if(!points.length){need(top.length===1);nextName=top[0];}name=nextName;nextName='';need(name,'Нет названия остановки');}
    else {need(top.length===2&&top[0].toLowerCase().indexOf('маршрут')===0);name=top[1];}
    var hours=[],blocks=[],block=null;
    rows.forEach(function(row,rn){
      if(rn===0&&(!special||!points.length))return;
      var h=row.findIndex(function(x){return x==='Ч.'||x==='Ч';});
      if(h>=0){var back=0,prev=-1;hours=row.slice(h+1).map(function(x){if(!x)return -1;need(/^\d{1,2}$/.test(x)&&+x<=23);var v=+x;if(prev>v)back+=24;prev=v;return v+back;});block=null;return;}
      var non=row.filter(Boolean);if(!non.length)return;
      var foot=non.filter(function(x){return x.charAt(0)==='*'&&x.length>10;});if(foot.length){foot.forEach(function(x){notes.add(x);});return;}
      if(special&&non.length===1&&!VALUE.test(non[0])&&rn>1&&non[0].toLowerCase()!=='рабочие дни'){nextName=non[0];return;}
      var off=row.length-hours.length;need(hours.length&&off>=0);
      row.slice(0,off).forEach(function(cell){var v=cell.toLowerCase();if(!v||/^\d+$/.test(v))return;
        need(['рабочие дни','выходные и праздничные дни','ежедневно'].indexOf(v)>=0,'Неизвестный тип дня');
        block={mode:v,times:new Set()};blocks.push(block);
      });
      need(block,'Не указаны дни обслуживания');
      hours.forEach(function(hour,i){var v=row[off+i];if(!v)return;var m=VALUE.exec(v);need(hour>=0&&m);var min=+m[1];
        if(min>59){if(id==='10b'&&name==='ВНИИСХР'&&v==='80*')return;fail('Некорректная минута');}block.times.add((hour*60+min)*4+m[2].length);
      });
    });
    need(blocks.length,'Нет дней обслуживания');var w=null,o=null;
    function intersection(a,b){return new Set(Array.from(a).filter(function(x){return b.has(x);}));}
    blocks.forEach(function(b){if(b.mode.indexOf('выход')!==0)w=w?intersection(w,b.times):b.times;if(b.mode.indexOf('рабоч')!==0)o=o?intersection(o,b.times):b.times;});
    points.push({name:name,work:w?Array.from(w).sort(function(a,b){return a-b;}):[],off:o?Array.from(o).sort(function(a,b){return a-b;}):[]});
  });
  need(points.length,'Нет остановок');var end=id==='10a'?'ВНИИСХР':id==='10b'?'гост. «Юбилейная»':points[0].name;
  need(norm(lead).slice(-norm(end).length)===norm(end),'Конец маршрута не подтверждён');
  if(norm(points[points.length-1].name)!==norm(end))points.push({name:end,work:[],off:[]});
  return makeSheet(id,eff[2],Array.from(notes).sort().join(' | '),points);
}
function proxyPath(url){
  if(url===ACADEMIC)return '/api/catalog';
  var g=/^https:\/\/timetable\.iate\.obninsk\.ru\/group\/(\d{1,12})$/.exec(url);
  if(g)return '/api/group/'+g[1];
  var r=ROUTES.find(function(v){return v.url===url;});return r?'/api/bus/'+r.id:null;
}
function clone(p){return Object.assign({},p);}
function validSubgroup(n){return Number.isInteger(n)&&n>=0&&n<=99;}
function subgroupLabel(n){return n===0?'Вся группа':n+' п/г';}
function validProfile(p){return p&&validGroup(p.groupId,p.groupName)&&validSubgroup(p.subgroup)&&!!routeFor(p.routeId)&&typeof p.fromId==='string'&&typeof p.toId==='string';}
function acKey(p){return 'academic.'+p.groupId+'.'+p.subgroup+'.'+encodeURIComponent(p.groupName);}
function groupKey(g){return 'catalog.evidence.'+g.id+'.'+encodeURIComponent(g.name);}
function busKey(id){return 'transit.'+id;}
function stamp(t){return clock.day(t).slice(0,5)+' '+clock.time(t)+' МСК';}
function Engine(opts){
  opts=opts||{};this._read=opts.read;this._fetch=opts.fetch;this._get=opts.get||function(){return null;};this._set=opts.set||function(){};
  this.groups=[];this.routes=ROUTES.map(clone);this._evidence=Object.create(null);this._sheets=Object.create(null);this._baseLessons=Object.create(null);this._running=new Map();this._refreshState=new Map();this._inited=null;
}
Engine.prototype._safeGet=function(k){try{return this._get(k);}catch(e){return null;}};
Engine.prototype._safeSet=function(k,v){try{return this._set(k,String(v))!==false;}catch(e){return false;}};
Engine.prototype._record=function(k){try{var r=JSON.parse(this._safeGet(k));return r&&Number.isFinite(r.updated)&&r.updated>0&&Object.prototype.hasOwnProperty.call(r,'payload')?r:null;}catch(e){return null;}};
Engine.prototype._cache=function(k,payload,stampAt){
  var previous=this._record(k);if(previous&&previous.updated>stampAt)return true;
  return this._safeSet(k,JSON.stringify({updated:stampAt,payload:payload}));
};
Engine.prototype._resource=async function(path){need(typeof this._read==='function','Ресурсы недоступны');var raw=await this._read(path);need(typeof raw==='string'&&raw.length<=1000000,'Некорректный файл');return raw;};
Engine.prototype._page=async function(url){need(proxyPath(url)&&typeof this._fetch==='function','Источник недоступен');var html=await this._fetch(url);need(typeof html==='string'&&html.length>0&&html.length<=768*1024,'Некорректный ответ');return html;};
Engine.prototype.init=function(){
  var self=this;if(this._inited)return this._inited;
  this._inited=(async function(){
    var source=await Promise.all([self._resource('groups.tsv').catch(function(){return '';}),self._resource('academic/index.tsv').catch(function(){return '';})]);
    var base=decodeDirectory(source[0]),record=self._record('catalog.groups');
    self.groups=record&&Array.isArray(record.payload)?record.payload.filter(function(g){return g&&validGroup(g.id,g.name);}).sort(byName):base;
    if(!self.groups.length)self.groups=base;
    lines(source[1]).forEach(function(line){var a=line.split('\t');if(a.length===4&&validGroup(a[0],a[1]))self._evidence[a[0]]={name:a[1],observed:a[2].split(',').filter(Boolean).map(Number),available:a[3].split(',').filter(Boolean).map(Number)};});
    await Promise.all(self.routes.map(async function(r){
      var old=self._record(busKey(r.id)),s=null;
      try{if(old){s=decodeTransit(old.payload);need(s.id===r.id);}}catch(e){s=null;}
      if(s)self._sheets[r.id]=s;
      else try{s=decodeTransit(await self._resource('transit/'+r.id+'.tsv'));if(s.id===r.id)self._sheets[r.id]=s;}catch(e){}
    }));
    return self;
  })();return this._inited;
};
Object.defineProperty(Engine.prototype,'profile',{get:function(){try{var p=JSON.parse(this._safeGet('universal.profile'));return validProfile(p)?clone(p):clone(DEFAULT);}catch(e){return clone(DEFAULT);}}});
function groupChoices(engine,g){
  var e=engine._evidence[g.id],r=engine._record(groupKey(g)),marked=new Set(),available=new Set([0]),known=false;
  // 'available' means a real, scoped offline snapshot exists. It is not proof
  // of a division: some cohorts publish only common lessons in 1/2 snapshots.
  function evidence(n){if(validSubgroup(n)){known=true;if(n>0){marked.add(n);available.add(n);}}}
  if(e&&e.name===g.name){e.observed.forEach(evidence);e.available.forEach(function(n){if(validSubgroup(n))available.add(n);});}
  if(r&&Array.isArray(r.payload))r.payload.forEach(evidence);
  // A configuration and its isolated cache remain usable after a catalog change.
  var p=engine.profile;if(p.configured&&p.groupId===g.id&&p.groupName===g.name)available.add(p.subgroup);
  var sort=function(a,b){return a-b;};
  return {ids:Array.from(available).sort(sort),marked:Array.from(marked).sort(sort),known:known};
}
Engine.prototype.subgroups=function(g){return groupChoices(this,g).ids;};
Engine.prototype.subgroupLabel=subgroupLabel;
Engine.prototype.subgroupExplanation=function(g){var c=groupChoices(this,g);
  return c.marked.length?'В расписании явно отмечены: '+c.marked.map(subgroupLabel).join(', ')+'. Общие пары видны в каждой подгруппе.':c.known?'В опубликованном расписании подгруппы не подписаны. Общие занятия видны при любом выборе.':'Подгруппы пока не подтверждены. Выбери «Вся группа» и обнови расписание.';
};
Engine.prototype.origins=function(id){return origins(this._sheets[id]);};
Engine.prototype.destinations=function(id,from){return destinations(this._sheets[id],from);};
Engine.prototype.stop=function(id,stopId){var s=this._sheets[id],i=index(s,stopId);return i>=0?s.stops[i]:null;};
Engine.prototype._trip=function(p,returning){var s=this._sheets[p.routeId],i=index(s,p.fromId),j=index(s,p.toId);if(!direct(s,i,j))return null;if(returning){var r=reverse(s,i,j);if(!r)return null;i=r[0];j=r[1];}return {sheet:s,i:i,j:j};};
Engine.prototype.reverseAvailable=function(p){return !!this._trip(p||this.profile,true);};
Engine.prototype.direction=function(p,returning){var t=this._trip(p||this.profile,returning);return t?t.sheet.points[t.i].name+' → '+t.sheet.points[t.j].name:returning?'Нет обратного рейса':'Выбери остановки';};
Engine.prototype.routeNumber=function(p){var r=routeFor((p||this.profile).routeId);return r?r.label:'№?';};
Engine.prototype.groupLabel=function(p){p=p||this.profile;return p.groupName+' · '+(p.subgroup===0?'вся группа':subgroupLabel(p.subgroup));};
Engine.prototype.saveProfile=function(p){
  if(!validProfile(p))return false;var g=this.groups.find(function(x){return x.id===p.groupId&&x.name===p.groupName;});
  if(!g||this.subgroups(g).indexOf(p.subgroup)<0||!this._trip(p,false))return false;
  var old=this.profile,next=clone(p);next.configured=true;
  if(!this._safeSet('universal.profile',JSON.stringify(next)))return false;
  if(next.routeId!==old.routeId||next.fromId!==old.fromId||next.toId!==old.toId)this._safeSet('display.returning','false');return true;
};
Engine.prototype._lessons=async function(p){
  var k=acKey(p),saved=this._record(k),e=this._evidence[p.groupId];
  if(saved&&Array.isArray(saved.payload))return {rows:saved.payload,updated:saved.updated,exists:true};
  if(Object.prototype.hasOwnProperty.call(this._baseLessons,k))return this._baseLessons[k];
  var value={rows:[],updated:0,exists:false};
  if(e&&e.name===p.groupName&&e.available.indexOf(p.subgroup)>=0){try{
    var t=await this._resource('academic/group_'+p.groupId+'_'+p.subgroup+'.tsv');value={rows:decodeTSV(t),updated:0,exists:true};this._baseLessons[k]=value;
  }catch(e){}}
  return value;
};
Engine.prototype.refreshing=function(p){
  p=p||this.profile;return {academic:this._running.has(acKey(p)),bus:this._running.has(busKey(p.routeId))};
};
Engine.prototype._sourceState=function(k){
  var state=this._refreshState.get(k);
  return state==='pending'?' (сверяю…)':state==='failed'?' (не удалось обновить)':'';
};
Engine.prototype.snapshot=async function(date,returning,limit,p){
  await this.init();if(date===undefined)date=Date.now();if(returning===undefined)returning=false;if(limit===undefined)limit=12;p=p||this.profile;
  var n=clampLimit(limit),a=await this._lessons(p),t=this._trip(p,returning),saved=this._record(busKey(p.routeId));
  return {lessons:a.rows.filter(function(l){return l.end>Number(date);}).slice(0,n),buses:t?next(t.sheet,t.i,t.j,Number(date),n):[],
    status:'Пары: '+(a.updated?stamp(a.updated):a.exists?'копия от 26.12.2026':'нет загруженных данных')+this._sourceState(acKey(p))+' · автобус: '+(saved?stamp(saved.updated):this._sheets[p.routeId]?'копия от 26.12.2026':'нет данных')+this._sourceState(busKey(p.routeId))+' · по плану'};
};
Engine.prototype.refreshGroups=async function(){
  try{var groups=parseDirectory(await this._page(ACADEMIC));need(this._cache('catalog.groups',groups,Date.now()),'Не удалось сохранить');this.groups=groups;return 'Список групп обновлён';}
  catch(e){return 'Не удалось обновить список групп. Доступна сохранённая копия.';}
};
Engine.prototype.refresh=async function(force,background,onUpdate){
  await this.init();var self=this,p=this.profile,now=Date.now(),ak=acKey(p),bk=busKey(p.routeId);
  function due(k,interval){var last=Number(self._safeGet(k+'.attempt'))||0;return !self._running.has(k)&&(!!force||last<=0||now<last||now-last>=interval);}
  var acad=validGroup(p.groupId,p.groupName)&&due(ak,4*3600*1000),bus=!!routeFor(p.routeId)&&due(bk,background?15*MIN:MIN);
  if(!acad&&!bus)return self._running.has(ak)||self._running.has(bk)?'Обновление уже идёт':'Используется сохранённое расписание';
  function notify(k){if(typeof onUpdate==='function')try{onUpdate(k,self._refreshState.get(k));}catch(e){}}
  function begin(k){self._safeSet(k+'.attempt',now);self._running.set(k,true);self._refreshState.set(k,'pending');}
  // Mark both requested sources before notifying the UI; suppress duplicate
  // fetches per group/subgroup and route, not per combined profile.
  if(acad)begin(ak);if(bus)begin(bk);
  if(acad)notify(ak);if(bus)notify(bk);
  async function run(k,enabled,work){
    if(!enabled)return true;
    var ok=false;
    try{await work();ok=true;}catch(e){}
    finally{self._running.delete(k);self._refreshState.set(k,ok?'ok':'failed');notify(k);}
    return ok;
  }
  async function academic(){
    var html=await self._page(ACADEMIC+'group/'+p.groupId);
    // A proxy can return an HTTP 200 yet cut the body after the first days.
    // Validate its envelope before allowing any partial data into local storage.
    if(/<html(?:\s|>)/i.test(html))need(/<\/html\s*>/i.test(html),'Неполная страница расписания');
    if(/<main(?:\s|>)/i.test(html))need(/<\/main\s*>/i.test(html),'Неполная страница расписания');
    var observedNow=detectSubgroups(html,p.groupName),rows=parseGroup(html,p.groupName,p.subgroup);
    need(self._cache(ak,rows,Date.now()),'Не удалось сохранить пары');
    try{var g={id:p.groupId,name:p.groupName},k=groupKey(g),old=self._record(k),ids=new Set(observedNow.concat(old&&Array.isArray(old.payload)?old.payload:[]));
      var observed=Array.from(ids).filter(function(n){return n>0;}).sort(function(a,b){return a-b;});self._cache(k,observed.length?observed:[0],Date.now());
    }catch(e){}
  }
  async function buses(){
    var old=self._sheets[p.routeId];need(old,'Нет исходного маршрута');var fresh=parseTransit(p.routeId,await self._page(routeFor(p.routeId).url));
    need(compatible(old,fresh)&&parseDay(fresh.date,false)<=Date.now(),'Изменилась схема маршрута');
    need(self._cache(bk,encodeTransit(fresh),Date.now()),'Не удалось сохранить автобус');
    var latest=self._record(bk);self._sheets[p.routeId]=latest?decodeTransit(latest.payload):fresh;
  }
  var both=await Promise.all([run(ak,acad,academic),run(bk,bus,buses)]);
  var current=this.profile;
  if(acKey(current)!==ak||busKey(current.routeId)!==bk)return 'Профиль изменён; показано расписание выбранной группы.';
  if(!both[0]||!both[1])return 'Не удалось обновить: '+[both[0]?null:'ИАТЭ',both[1]?null:'автобус'].filter(Boolean).join(', ')+'. Доступны сохранённые данные.';
  return acad&&bus?'Пары и автобус обновлены':acad?'Расписание пар обновлено':'Расписание автобуса обновлено';
};
return {create:function(opts){return new Engine(opts);},Engine:Engine,clock:clock,defaultProfile:function(){return clone(DEFAULT);},proxyPath:proxyPath,
  // Pure helpers used for deterministic test coverage and shared Scriptable runtime.
  parseGroup:parseGroup,detectSubgroups:detectSubgroups,parseDirectory:parseDirectory,decodeTSV:decodeTSV,
  subgroupLabel:subgroupLabel,title:title,weeklyTitle:weeklyTitle,decodeTransit:decodeTransit,parseTransit:parseTransit,encodeTransit:encodeTransit,direct:direct,reverse:reverse,next:next,compatible:compatible,
  runs:runs,index:index,routeIds:ROUTE_IDS.slice()};
});
