/* Private, local-only wallpaper editor. A frame's geometry is shared by preview
 * and export; the dimmed context never becomes part of the resulting image. */
(function(w){
'use strict';
var clamp=function(v,a,b){return Math.max(a,Math.min(v,b));};
function Frame(iw,ih,aspect){
 this.iw=iw;this.ih=ih;this.a=clamp(aspect,1/32,32);this.angle=0;this.x=this.y=0;
 this.z=clamp(Math.max(this.a/iw,1/ih)/Math.min(this.a/iw,1/ih),1,8);
}
Frame.prototype.metrics=function(){var r=this.angle*Math.PI/180,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r)),width=c*this.iw+s*this.ih,height=s*this.iw+c*this.ih;
 var k=Math.min(this.a/width,1/height)*this.z;return {r:r,k:k,sx:.5*Math.abs(width*k/this.a-1),sy:.5*Math.abs(height*k-1)};};
Frame.prototype.bounds=function(){var m=this.metrics();this.x=clamp(this.x,-m.sx,m.sx);this.y=clamp(this.y,-m.sy,m.sy);};
Frame.prototype.zoom=function(value,fx,fy){var z=clamp(value,1,8),ratio=z/this.z;this.z=z;this.x=fx+(this.x-fx)*ratio;this.y=fy+(this.y-fy)*ratio;this.bounds();};
Frame.prototype.rotate=function(angle){this.angle=Math.round(angle)%360;if(this.angle>180)this.angle-=360;if(this.angle< -180)this.angle+=360;this.bounds();};
Frame.prototype.pan=function(dx,dy){this.x+=dx;this.y+=dy;this.bounds();};
Frame.prototype.fit=function(){this.z=1;this.x=this.y=0;};
Frame.prototype.draw=function(c,img,r){var m=this.metrics(),k=m.k*r.h;c.save();c.translate(r.x+r.w*(.5+this.x),r.y+r.h*(.5+this.y));c.rotate(m.r);c.scale(k,k);c.drawImage(img,-this.iw/2,-this.ih/2,this.iw,this.ih);c.restore();};
function editor(cfg){
 var file=cfg.file,wid=cfg.target==='widget',layer=cfg.layer,closed=false,frame=null,img=null,queued=0,ro=null,urls=[],clean=[],rect=null;
 function on(el,ev,fn,opts){el.addEventListener(ev,fn,opts);clean.push(function(){el.removeEventListener(ev,fn,opts);});}
 function dispose(){closed=true;if(ro)ro.disconnect();if(queued)cancelAnimationFrame(queued);clean.forEach(function(f){f();});urls.forEach(function(u){URL.revokeObjectURL(u);});if(img&&img.close)img.close();img=null;}
 function fail(msg){if(!closed)cfg.onError(msg);}
 function loaded(source){
   if(closed){if(source.close)source.close();return;}
   var iw=source.naturalWidth||source.width,ih=source.naturalHeight||source.height;
   if(!iw||!ih||iw*ih>106000000){if(source.close)source.close();fail('Изображение слишком велико. Выбери уменьшенную копию.');return;}
   var scale=Math.min(1,2048/Math.max(iw,ih));
   if(scale<1){try{var small=document.createElement('canvas');small.width=Math.max(1,Math.round(iw*scale));small.height=Math.max(1,Math.round(ih*scale));small.getContext('2d').drawImage(source,0,0,small.width,small.height);if(source.close)source.close();source=small;}catch(e){fail('Не хватило памяти для этого фото. Выбери уменьшенную копию.');return;}}
   img=source;frame=new Frame(img.naturalWidth||img.width,img.naturalHeight||img.height,cfg.aspect);
   layer.innerHTML='<div class="dialog frame-dialog" role="dialog" aria-modal="true" aria-labelledby="frameTitle"><h2 id="frameTitle">'+(wid?'Кадр фона виджета':'Кадр обоев приложения')+'</h2><p class="frame-help">В рамке видны будущие обои. Передвигай фото пальцем; два пальца меняют масштаб и угол.</p><canvas class="frame-stage" aria-label="Область кадрирования фото" tabindex="0"></canvas><div class="frame-adjust"><label>Масштаб · <output id="frameZoomText"></output><input type="range" min="100" max="800" value="100" id="frameZoom"></label><div class="frame-row"><button type="button" class="btn frame-sign" aria-label="Отдалить" data-frame="minus">−</button><button type="button" class="btn" data-frame="fit">Вписать всё</button><button type="button" class="btn frame-sign" aria-label="Приблизить" data-frame="plus">+</button></div><label>Поворот · <output id="frameRotText"></output><input type="range" min="-180" max="180" value="0" id="frameRotation"></label><div class="frame-row"><button type="button" class="btn" aria-label="Повернуть влево" data-frame="left">↶ 90°</button><button class="btn" type="button" data-frame="zero">0°</button><button type="button" class="btn" aria-label="Повернуть вправо" data-frame="right">↷ 90°</button></div></div><div class="footer-actions"><button type="button" class="btn" data-action="cancel-dialog">Отмена</button><button type="button" class="btn primary" data-frame="apply">Применить</button></div></div>';
   var stage=layer.querySelector('.frame-stage'),zoom=layer.querySelector('#frameZoom'),rot=layer.querySelector('#frameRotation'),pts={},last=null,ours=layer.querySelector('.frame-dialog');
   function paint(){
     queued=0;if(closed)return;var cw=stage.clientWidth,ch=stage.clientHeight;if(cw<2||ch<2)return;
     var dpr=Math.min(w.devicePixelRatio||1,2),bw=Math.round(cw*dpr),bh=Math.round(ch*dpr);
     if(stage.width!==bw||stage.height!==bh){stage.width=bw;stage.height=bh;}
     var c=stage.getContext('2d');c.setTransform(bw/cw,0,0,bh/ch,0,0);
     var fw=Math.min(cw-8,(ch-8)*frame.a),fh=fw/frame.a;rect={x:(cw-fw)/2,y:(ch-fh)/2,w:fw,h:fh};
     c.fillStyle=cfg.fill;c.fillRect(0,0,cw,ch);frame.draw(c,img,rect);c.fillStyle='rgba(16,18,20,.62)';c.fillRect(0,0,cw,ch);
     c.save();c.beginPath();c.rect(rect.x,rect.y,fw,fh);c.clip();c.fillStyle=cfg.fill;c.fillRect(rect.x,rect.y,fw,fh);frame.draw(c,img,rect);c.restore();c.lineWidth=1.5;c.strokeStyle='#f9f9f9';c.strokeRect(rect.x,rect.y,fw,fh);
   }
   function refresh(){zoom.value=Math.round(frame.z*100);rot.value=frame.angle;layer.querySelector('#frameZoomText').textContent=zoom.value+'%';layer.querySelector('#frameRotText').textContent=frame.angle+'°';if(!queued)queued=requestAnimationFrame(paint);}
   function exportFrame(){var max=wid?960:1280,cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(max*Math.min(1,frame.a)));cv.height=Math.max(1,Math.round(max*Math.min(1,1/frame.a)));
    var c=cv.getContext('2d');c.fillStyle=cfg.fill;c.fillRect(0,0,cv.width,cv.height);frame.draw(c,img,{x:0,y:0,w:cv.width,h:cv.height});var result=cv.toDataURL('image/jpeg',.84);if(result.length>1200000)result=cv.toDataURL('image/jpeg',.65);if(!/^data:image\/jpeg;base64,./.test(result))throw new Error('export');return result;}
   on(ours,'click',function(e){var b=e.target.closest('[data-frame]');if(!b)return;var key=b.dataset.frame;
    if(key==='apply'){try{cfg.onApply(exportFrame());}catch(err){fail('Не удалось сохранить кадр. Прежние обои не изменились.');}return;}
    if(key==='fit')frame.fit();else if(key==='plus'||key==='minus')frame.zoom(frame.z*(key==='plus'?1.2:1/1.2),0,0);else frame.rotate(key==='zero'?0:frame.angle+(key==='right'?90:-90));refresh();});
   on(zoom,'input',function(){frame.zoom(+zoom.value/100,0,0);refresh();});on(rot,'input',function(){frame.rotate(+rot.value);refresh();});
   function setPoint(id,x,y){var bb=stage.getBoundingClientRect();pts[id]={x:x-bb.left,y:y-bb.top};}
   function measure(){var keys=Object.keys(pts);if(!keys.length)return null;var a=pts[keys[0]],b=keys[1]&&pts[keys[1]];return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y),theta:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI}:{x:a.x,y:a.y,d:0,theta:0};}
   function move(now){if(last&&now&&rect){if(last.d&&now.d){var delta=((now.theta-last.theta+540)%360)-180;now.spin=(last.spin==null?frame.angle:last.spin)+delta;frame.rotate(now.spin);frame.zoom(frame.z*now.d/last.d,(last.x-rect.x)/rect.w-.5,(last.y-rect.y)/rect.h-.5);}frame.pan((now.x-last.x)/rect.w,(now.y-last.y)/rect.h);refresh();}last=now;}
   if(w.PointerEvent){
    on(stage,'pointerdown',function(e){if(e.button!==0)return;e.preventDefault();stage.setPointerCapture(e.pointerId);setPoint(e.pointerId,e.clientX,e.clientY);last=measure();});
    on(stage,'pointermove',function(e){if(!pts[e.pointerId])return;setPoint(e.pointerId,e.clientX,e.clientY);move(measure());});
    ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){on(stage,ev,function(e){delete pts[e.pointerId];last=measure();});});
   }else{
    ['touchstart','touchmove','touchend','touchcancel'].forEach(function(ev){on(stage,ev,function(e){e.preventDefault();pts={};Array.prototype.forEach.call(e.touches,function(p){setPoint(p.identifier,p.clientX,p.clientY);});if(ev==='touchmove')move(measure());else last=measure();},{passive:false});});
   }
   on(stage,'keydown',function(e){var v={ArrowUp:[0,-.035],ArrowDown:[0,.035],ArrowLeft:[-.035,0],ArrowRight:[.035,0]}[e.key];if(!v)return;e.preventDefault();frame.pan(v[0],v[1]);refresh();});
   on(stage,'wheel',function(e){e.preventDefault();if(!rect)return;var b=stage.getBoundingClientRect();frame.zoom(frame.z*Math.exp(-clamp(e.deltaY,-150,150)*.002),(e.clientX-b.left-rect.x)/rect.w-.5,(e.clientY-b.top-rect.y)/rect.h-.5);refresh();},{passive:false});
   if(w.ResizeObserver){ro=new ResizeObserver(refresh);ro.observe(stage);}else on(w,'resize',refresh);
   refresh();stage.focus({preventScroll:true});
 }
 // Only local File objects are accepted. Object URLs are revoked on any exit.
 if(!file||file.size>40*1024*1024){setTimeout(function(){fail('Выбери фото размером до 40 МБ.');},0);return dispose;}
 var local=URL.createObjectURL(file);urls.push(local);var source=new Image();source.onload=function(){loaded(source);};source.onerror=function(){fail('Браузер не открыл этот формат. Попробуй JPEG, PNG или WebP.');};source.src=local;
 return dispose;
}
w.IATEWallpaperFrame={open:editor,Frame:Frame};
})(window);
