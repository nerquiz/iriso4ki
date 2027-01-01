/* Offline cache only for this app's public static resources. APIs/auth always use network. */
'use strict';
// Origin-wide Cache Storage on GitHub Pages also serves other repositories.
var CACHE='iriso4ki-pages-shell-2027-01-02-v4';
var ROOT=new URL(self.registration.scope);
var SHELL=['index.html','cat.html','sunflower.html','duo.html','app.js','engine.js','style.css','appearance.css','teachers.css','snow.css','wallpaper-frame.js','teachers.js','snow.js',
  'manifest.webmanifest','manifest-cat.webmanifest','manifest-sunflower.webmanifest','manifest-duo.webmanifest',
  'icons/moon-180.png','icons/moon-192.png','icons/moon-512.png',
  'icons/cat-180.png','icons/cat-192.png','icons/cat-512.png',
  'icons/sunflower-180.png','icons/sunflower-192.png','icons/sunflower-512.png',
  'icons/duo-180.png','icons/duo-192.png','icons/duo-512.png'];
var CORE=['index.html','app.js','engine.js','style.css','appearance.css','teachers.css','snow.css','wallpaper-frame.js','teachers.js','snow.js','manifest.webmanifest','icons/moon-180.png','icons/moon-192.png','icons/moon-512.png',
  'data/precache.json','data/groups.tsv','data/academic/index.tsv','data/academic/group_671_0.tsv','data/academic/group_671_1.tsv','data/academic/group_671_2.tsv','data/transit/2.tsv'];
var warming=null;
function url(path){return new URL(path,ROOT.href).href;}
function allowed(path){
  return SHELL.indexOf(path)>=0||path==='widget.js'||path==='data/precache.json'||
    /^data\/(groups|lessons|group_\d+_\d+)\.tsv$/.test(path)||
    /^data\/academic\/(index|group_\d+_\d+)\.tsv$/.test(path)||
    /^data\/teachers\/(?:group|teacher)_\d{1,12}\.tsv$/.test(path)||
    /^data\/transit\/(?:[1-9]|10)[a-z]*\.tsv$/.test(path);
}
function relative(request){
  var u=new URL(request.url);
  if(u.origin!==ROOT.origin||u.pathname.indexOf(ROOT.pathname)!==0||u.search)return null;
  var path=u.pathname.slice(ROOT.pathname.length);
  if(path==='')path='index.html';
  return allowed(path)?path:null;
}
async function verified(path,response){
  if(!response||!response.ok||response.redirected||response.type==='opaque')return false;
  var type=(response.headers.get('content-type')||'').toLowerCase();
  if(/\.html$/.test(path)){
    // Do not save an authentication/interstitial page that happens to be returned
    // with an HTTP 200 status. The actual shell contains this unique element.
    var content=await response.clone().text();return content.indexOf('id="app"')>=0&&content.indexOf('ИАТЭ ИриСочки')>=0;
  }
  if(type.indexOf('text/html')>=0)return false;
  if(/\.png$/.test(path)){var data=new Uint8Array(await response.clone().arrayBuffer());return data.length>8&&data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71;}
  if(path==='data/precache.json'){
    try{var rows=await response.clone().json();return Array.isArray(rows)&&rows.every(function(p){return typeof p==='string'&&allowed(p)&&p.indexOf('data/')===0;});}catch(e){return false;}
  }
  return true;
}
async function ensure(cache,path){
  var key=url(path),hit=await cache.match(key);
  if(hit)return true;
  try{
    var response=await fetch(key,{credentials:'same-origin',cache:'no-store'});
    if(await verified(path,response)){await cache.put(key,response.clone());return true;}
  }catch(e){}
  return false;
}
async function bounded(paths,cache,n){
  var index=0,all=true;
  async function worker(){while(index<paths.length){var path=paths[index++];try{if(!await ensure(cache,path))all=false;}catch(e){all=false;}}}
  var jobs=[];for(var i=0;i<Math.min(n,paths.length);i++)jobs.push(worker());
  await Promise.all(jobs);return all;
}
self.addEventListener('install',function(event){
  event.waitUntil((async function(){
    var cache=await caches.open(CACHE);
    await bounded(CORE,cache,3); // partial shell/data never makes the whole installation fail
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',function(event){
  event.waitUntil((async function(){
    var names=await caches.keys();
    await Promise.all(names.filter(function(n){return n.indexOf('iriso4ki-pages-shell-')===0&&n!==CACHE;}).map(function(n){return caches.delete(n);}));
    await self.clients.claim();
  })());
});
async function warm(){
  if(warming)return warming;
  warming=(async function(){
    var cache=await caches.open(CACHE),ok=await bounded(CORE,cache,3),paths=SHELL.slice();
    var index=await cache.match(url('data/precache.json'));
    if(index){
      try{var list=await index.json();paths=paths.concat(list.filter(function(p){return allowed(p);}));}catch(e){ok=false;}
    }else ok=false;
    // Small concurrent batches avoid a burst of hundreds of requests.
    var unique=paths.filter(function(p,i){return paths.indexOf(p)===i;});
    var restOK=await bounded(unique,cache,4);
    return ok&&restOK;
  })();
  try{return await warming;}finally{warming=null;}
}
self.addEventListener('message',function(event){
  if(!event.data||event.data.type!=='IATE_CACHE_STATUS')return;
  event.waitUntil(warm().then(function(ok){if(event.source)event.source.postMessage({type:'IATE_CACHE',ok:ok});}).catch(function(){if(event.source)event.source.postMessage({type:'IATE_CACHE',ok:false});}));
});
self.addEventListener('fetch',function(event){
  if(event.request.method!=='GET')return;
  var path=relative(event.request);
  // Never intercept online API, login/auth, unrelated site paths, or cross-origin requests.
  if(path===null)return;
  event.respondWith((async function(){
    var cache=await caches.open(CACHE),key=url(path),hit=await cache.match(key);
    if(hit)return hit;
    try{
      var response=await fetch(event.request);
      if(await verified(path,response)){try{await cache.put(key,response.clone());}catch(e){}}
      return response;
    }catch(e){
      if(event.request.mode==='navigate'){
        var main=await cache.match(url('index.html'));if(main)return main;
      }
      return new Response('Нет сети. Ресурс не сохранён.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    }
  })());
});
