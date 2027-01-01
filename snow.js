/* IriSo4ki: optional local-only winter atmosphere. No input interception, network,
   storage, polling or timer; at most one canvas and one vsync callback per page. */
(function (w, d) {
  'use strict';
  var TAU = 2 * Math.PI, AREA = 4000, CAP = 96;
  var enabled = false, mounted = false, canvas, ctx, host, sheet, observer, viewportObserver;
  var width = 0, height = 0, scale = 0, flakes = [], rim = false;
  var raf = null, lastFrame = null, pageActive = true, focused = !d.hasFocus || d.hasFocus();
  var reduce = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)');
  var scrollSamples = new WeakMap(), scrollGoal = 0, scrollV = 0, scrollAt = -Infinity;
  var listening = false, granted = false, requested = null;
  var gX = 0, gY = 0, deviceAt = -Infinity, goalX = 0, goalY = 0;
  var stageX = 0, stageY = 0, motionX = 0, motionY = 0;
  var passive = {passive:true}, capture = {passive:true,capture:true};
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function now() { return w.performance.now(); }
  function ema(a, b, dt, tau) { return a + (b - a) * (1 - Math.exp(-dt / tau)); }
  function maxY(el) { return Math.max(0,el.scrollHeight-el.clientHeight); }
  function rootScroller() { return d.scrollingElement || d.documentElement; }
  function screenOpen() { return sheet && !sheet.hidden; }
  function cacheScroll(el, t) {
    var m = maxY(el); scrollSamples.set(el, [clamp(el.scrollTop,0,m), t]);
  }
  function prime(e) {
    if (!running()) return;
    var t=now(), el=e.target;
    while (el && el.nodeType===1) {
      // Only rebase stale samples, otherwise a wheel stream could erase every delta.
      var sample = scrollSamples.get(el);
      if ((!sample || t - sample[1] > 160) && maxY(el)>0) cacheScroll(el,t);
      el=el.parentElement;
    }
  }
  function onScroll(e) {
    if (!running()) return;
    var el = e.target===d || e.target===w ? rootScroller() : e.target;
    if (!el || el.nodeType!==1 || (screenOpen() && el===rootScroller())) return;
    var m=maxY(el), y=clamp(el.scrollTop,0,m), t=now(), old=scrollSamples.get(el);
    scrollSamples.set(el,[y,t]);
    if (!old || !m) return;
    var dy=y-old[0]; // real consumed displacement; elastic overscroll is clamped away
    if (!dy) return;
    var dist=dy>0 ? m-y : y, gap=clamp(t-old[1],4,70);
    if (dist<0.6 || Math.abs(dy)>Math.max(150,height*.42)) {
      scrollGoal=scrollV=0; scrollAt=-Infinity; return;
    }
    var speed=clamp(-dy*640/gap,-390,390), limit=dist/.12;
    scrollGoal=clamp(ema(scrollGoal,speed,gap/1000,.035),-limit,limit);
    scrollV=clamp(scrollV,-limit,limit); scrollAt=t;
  }
  function resetWind() {
    scrollGoal=scrollV=0; scrollAt=-Infinity; deviceAt=-Infinity;
    stageX=stageY=motionX=motionY=goalX=goalY=gX=gY=0;
  }
  function motionAPI() { try { return w.isSecureContext!==false && w.DeviceMotionEvent; } catch (_) { return null; } }
  function needsMotionPermission() {
    var api=motionAPI(); return !!(api && typeof api.requestPermission==='function' && !granted);
  }
  function onMotion(e) {
    var t=now(), a=e.acceleration, x, y;
    if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) { x=a.x; y=a.y; }
    else {
      a=e.accelerationIncludingGravity;
      if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return;
      var gap=t-deviceAt;
      if (gap>500 || gap<=0) { gX=a.x;gY=a.y;gap=40; }
      gX=ema(gX,a.x,gap/1000,.34); gY=ema(gY,a.y,gap/1000,.34);
      x=a.x-gX; y=a.y-gY;
    }
    var angle=(w.screen && w.screen.orientation && w.screen.orientation.angle) || w.orientation || 0;
    var rad=angle*Math.PI/180, c=Math.cos(rad), s=Math.sin(rad);
    var mag=Math.hypot(x,y), gain=mag>0 ? Math.min(230,Math.max(0,mag-.2)*75)/mag : 0;
    goalX=-(x*c-y*s)*gain; goalY=(x*s+y*c)*gain; deviceAt=t;
  }
  function startInput() {
    if (!listening && motionAPI() && !needsMotionPermission()) {
      try { w.addEventListener('devicemotion',onMotion,passive);listening=true; } catch (_) { /* Optional. */ }
    }
  }
  // The only path to a permission sheet: call directly from a dedicated user click.
  function requestMotion() {
    var api=motionAPI();
    if (!api || !enabled || (reduce&&reduce.matches)) return Promise.resolve(false);
    if (!needsMotionPermission()) { if (running()) startInput(); return Promise.resolve(true); }
    if (requested) return requested;
    if (w.navigator.userActivation && !w.navigator.userActivation.isActive) return Promise.resolve(false);
    try {
      requested=Promise.resolve(api.requestPermission()).then(function(result){
        granted=result==='granted'; if(granted && running()) startInput(); return granted;
      },function(){return false;}).then(function(ok){requested=null;return ok;});
      return requested;
    } catch (_) { return Promise.resolve(false); }
  }
  function newFlake(i) {
    var band=i%10, r=band<6 ? .8+.55*Math.random() :
      band<9 ? 1.4+.65*Math.random() : 2.2+.75*Math.random();
    return {x:Math.random()*width,y:Math.random()*height,r:r,
      rate:17+20*Math.random(),drift:9*(Math.random()-.5),
      phase:TAU*Math.random(), turn:.55+.75*Math.random(), response:.85+.25*(r-.8)/2.15};
  }
  function resize() {
    if (!canvas || !host || !ctx) return;
    var nw=Math.round(canvas.clientWidth), nh=Math.round(canvas.clientHeight);
    var ns=clamp(w.devicePixelRatio || 1,1,2);
    if (width===nw && height===nh && scale===ns) return;
    var ow=width, oh=height;
    width=nw; height=nh; scale=ns;
    canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
    if (!width || !height) { flakes.length=0; return; }
    ctx.setTransform(scale,0,0,scale,0,0);
    var count=clamp(Math.round(width*height/AREA),1,CAP);
    for (var i=0; i<count; i++) {
      if (!flakes[i] || !ow || !oh) flakes[i]=newFlake(i);
      else { flakes[i].x*=width/ow; flakes[i].y*=height/oh; }
    }
    flakes.length=count; draw();
  }
  function setRim() {
    if (!host) return;
    var rgb=w.getComputedStyle(host).backgroundColor.match(/[\d.]+/g);
    if (!rgb||rgb.length<3 || (rgb.length>3 && Number(rgb[3])===0)) {
      var wall=d.getElementById('wallpaper');
      rgb=wall && w.getComputedStyle(wall).backgroundColor.match(/[\d.]+/g);
    }
    // A very fine neutral outline also helps photo backgrounds with bright patches.
    rim=!!(rgb && .213*rgb[0]+.715*rgb[1]+.072*rgb[2]>178) ||
      w.getComputedStyle(host).backgroundImage!=='none' ||
      (d.getElementById('wallpaper') && w.getComputedStyle(d.getElementById('wallpaper')).backgroundImage!=='none');
  }
  function draw() {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0,0,width,height);
    // One fill per size-independent path; no images or per-frame allocations.
    function dots(extra, color) {
      ctx.fillStyle=color;ctx.beginPath();
      for(var i=0;i<flakes.length;i++) {
        var f=flakes[i], r=f.r+extra;ctx.moveTo(f.x+r,f.y);ctx.arc(f.x,f.y,r,0,TAU);
      }
      ctx.fill();
    }
    if(rim) dots(.28,'#929da7'); dots(0,'#fff');
  }
  function running() {
    return mounted && !!ctx && enabled && pageActive && !d.hidden && focused && !(reduce&&reduce.matches);
  }
  function tick(t) {
    raf=null;if(!running()) return;
    var dt=lastFrame===null?0:clamp((t-lastFrame)/1000,0,1/30);
    lastFrame=t;
    if (dt>0) {
      var oldX=motionX, oldY=motionY+scrollV, driving=t-deviceAt<140;
      scrollV=ema(scrollV,t-scrollAt<60?scrollGoal:0,dt,t-scrollAt<60?.055:.145);
      if(t-scrollAt>=60) scrollGoal=0;
      stageX=ema(stageX,driving?goalX:0,dt,driving?.04:.125);
      stageY=ema(stageY,driving?goalY:0,dt,driving?.04:.125);
      motionX=ema(motionX,stageX,dt,.04); motionY=ema(motionY,stageY,dt,.04);
      var vx=(oldX+motionX)*.5, vy=(oldY+motionY+scrollV)*.5;
      for(var i=0;i<flakes.length;i++) {
        var f=flakes[i], margin=3*f.r;
        f.x+=(f.drift+8*Math.sin(f.phase+.5*f.turn*dt)+vx*f.response)*dt;
        f.y+=(f.rate+vy*f.response)*dt; f.phase=(f.phase+f.turn*dt)%TAU;
        if(f.y>height+margin) {f.y-=height+2*margin;f.x=Math.random()*width;}
        if(f.y< -margin) f.y+=height+2*margin;
        if(f.x>width+margin) f.x-=width+2*margin;
        if(f.x< -margin) f.x+=width+2*margin;
      }
    }
    draw();raf=w.requestAnimationFrame(tick);
  }
  function clock() {
    if(running()) {
      startInput();if(raf===null) { lastFrame=null;raf=w.requestAnimationFrame(tick); }
    } else {
      if(raf!==null) w.cancelAnimationFrame(raf);
      raf=null;lastFrame=null;
      if(listening) { w.removeEventListener('devicemotion',onMotion,passive);listening=false; }
      resetWind();
    }
  }
  function attachSurface() {
    if (!mounted) return;
    var next=screenOpen()?sheet:d.getElementById('wallpaper');
    if (!next) return;
    if(next!==host) {
      if(host) host.classList.remove('iate-snow-host');
      host=next;host.classList.add('iate-snow-host');resetWind();
    }
    if(canvas.parentElement!==host) {
      host.insertBefore(canvas,host.firstChild);
      cacheScroll(host,now()); cacheScroll(rootScroller(),now());
      resize();setRim();draw();clock();
    }
  }
  function pageVis() { if (!d.hidden && d.hasFocus) focused=d.hasFocus(); clock(); }
  function focusOn() { focused=true;clock(); }
  function focusOff(){ focused=false;clock(); }
  function pageShow(){ pageActive=true;pageVis(); }
  function pageHide(){ pageActive=false;clock(); }
  function mediaChange(){ clock();if(enabled) draw(); }
  function subscriptions(on) {
    var m=on?'addEventListener':'removeEventListener';
    w[m]('resize',resize,passive);w[m]('focus',focusOn);w[m]('blur',focusOff);
    w[m]('pageshow',pageShow);w[m]('pagehide',pageHide);d[m]('visibilitychange',pageVis);
    d[m]('scroll',onScroll,capture);d[m]('wheel',prime,capture);
    d[m](w.PointerEvent?'pointerdown':'touchstart',prime,capture);
    if(reduce) {
      if(reduce.addEventListener) reduce[m]('change',mediaChange);
      else reduce[on?'addListener':'removeListener'](mediaChange);
    }
  }
  function setEnabled(on) {
    enabled=!!on;
    if(enabled && !mounted) {
      if(!d.body || !d.getElementById('wallpaper')) return;
      if(!canvas) {
        canvas=d.createElement('canvas');canvas.className='iate-snow-layer';
        canvas.setAttribute('aria-hidden','true');canvas.setAttribute('role','presentation');
        try { ctx=canvas.getContext('2d',{alpha:true}); } catch (_) {}
      }
      if(!ctx) return;
      mounted=true;sheet=d.getElementById('screen');
      focused=!d.hasFocus || d.hasFocus();pageActive=true;
      attachSurface();
      if(sheet && w.MutationObserver){
        observer=new MutationObserver(attachSurface);
        observer.observe(sheet,{childList:true,attributes:true,attributeFilter:['hidden']});
      }
      if(w.ResizeObserver){ viewportObserver=new ResizeObserver(resize);viewportObserver.observe(canvas); }
      subscriptions(true);clock();
    } else if(!enabled && mounted) {
      mounted=false;clock();subscriptions(false);
      if(observer) observer.disconnect();
      if(viewportObserver) viewportObserver.disconnect();
      if(canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if(host) host.classList.remove('iate-snow-host');
      host=observer=viewportObserver=null;scrollSamples=new WeakMap();
    } else if(enabled) { setRim(); if(!running()) draw(); }
  }
  function setPreview(el,on) {
    if(!el || !el.setAttribute) return;
    if(on) el.setAttribute('data-iate-snow-preview','on');else el.removeAttribute('data-iate-snow-preview');
  }
  w.IATESnow={setEnabled:setEnabled,setPreview:setPreview,needsMotionPermission:needsMotionPermission,requestMotion:requestMotion};
  if(d.readyState==='loading') d.addEventListener('DOMContentLoaded',function(){if(enabled&&!mounted)setEnabled(true);},{once:true});
})(window, document);
