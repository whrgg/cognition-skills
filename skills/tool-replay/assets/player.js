const mv=el('movie'),slider=el('scrub'),clampF=f=>Math.max(0,Math.min(T.total-1,Math.floor(f)));
const linked=E.filter(r=>r.frame!=null),chapters=T.chapters;
let currentFrame=linked[0]?.frame??0,movieReady=false,pendingFrame=currentFrame,startPlay=false,loopFrame=0,lastN=-1;
function tc(f,ms=true){const k=Math.round(1000*f/T.fps);return pad(Math.floor(k/60000))+':'+pad(Math.floor(k/1000)%60)+(ms?'.'+pad(k%1000,3):'')}
function initMovie(){
 slider.max=T.total-1;
 el('chapterCount').textContent=chapters.length+' 个章节 · 点击跳转';
 $('.chapters').hidden=!chapters.length;
 if(movieReady){drawFrame(currentFrame,true);return}
 movieReady=true;
 el('chapterGrid').innerHTML=chapters.map(r=>'<button data-seek="'+r.start+'"><span class="mono">'+tc(r.start,false)+'</span>'+esc(r.title)+'</button>').join('');
 const bytes=atob(VIDEO),data=new Uint8Array(bytes.length);
 for(let i=0;i<data.length;i++)data[i]=bytes.charCodeAt(i);
 mv.src=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));mv.preload='auto';mv.load();
 drawFrame(currentFrame,true);
}
function playNow(){
 const p=mv.play();if(p)p.catch(e=>{if(e.name!=='AbortError')toast('点播放器的播放键即可继续')})
}
function seek(f,play=false){
 f=clampF(f);mv.pause();
 pendingFrame=f;startPlay=play;
 drawFrame(f,true);
 if(mv.readyState>0){
  pendingFrame=null;mv.currentTime=(f+.1)/T.fps;
  if(play){startPlay=false;playNow()}
 }
}
mv.addEventListener('loadedmetadata',()=>{if(pendingFrame!==null)seek(pendingFrame,startPlay)});
mv.addEventListener('error',()=>toast('当前浏览器无法播放内嵌视频。'));
function alignFrame(){if(mv.readyState>0&&pendingFrame===null)drawFrame(clampF(mv.currentTime*T.fps+.00001))}
function runFrame(){alignFrame();if(!mv.paused&&!mv.ended)loopFrame=requestAnimationFrame(runFrame)}
mv.addEventListener('play',()=>{cancelAnimationFrame(loopFrame);runFrame()});
mv.addEventListener('pause',()=>{cancelAnimationFrame(loopFrame);alignFrame()});
mv.addEventListener('seeked',alignFrame);
mv.addEventListener('timeupdate',alignFrame);
mv.addEventListener('ratechange',()=>{el('speed').value=String(mv.playbackRate).replace(/^0\./,'.')});
el('prevF').onclick=()=>seek(currentFrame-1);
el('nextF').onclick=()=>seek(currentFrame+1);
el('speed').onchange=e=>mv.playbackRate=+e.target.value;
slider.oninput=e=>seek(+e.target.value);
let bars=[],lastWidth=0;
function waveform(f){
 const {c,w,h}=initCanvas(el('wave'),60),max=T.total,pt=6+(w-12)*f/Math.max(1,max-1);
 if(lastWidth!==w){
  bars=[];lastWidth=w;
  const count=Math.max(4,Math.floor((w-12)/3));
  for(let j=0;j<count;j++){
   const from=Math.floor(j*max/count),to=Math.floor((j+1)*max/count);
   let m=0;for(let k=from;k<to;k++)m=Math.max(m,T.peaks[k]||0);
   bars.push([6+j*(w-12)/count,Math.max(2,Math.round(38*m))]);
  }
 }
 for(const [x,b] of bars){c.fillStyle=x<=pt?'#4265de':'#b4c7f5';c.fillRect(x,32-b/2,2,b)}
 for(const [x] of T.lands){const at=6+x*(w-12)/max;c.beginPath();c.moveTo(at-3,1);c.lineTo(at+3,1);c.lineTo(at,7);c.closePath();c.fillStyle='#da8635';c.fill()}
 c.fillStyle='#132956';c.fillRect(pt-1,8,2,50);c.beginPath();c.arc(pt,8,4,0,Math.PI*2);c.fill()
}
Object.assign(paths,{
 sound:'M3 9h4l5-5v16l-5-5H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 silent:'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'
});
const playSwitch=el('playSwitch'),muteSwitch=el('muteSwitch'),zoomSwitch=el('zoomSwitch');
function setControls(){
 playSwitch.innerHTML=icon(mv.paused?'play':'pause')+'<span>'+(mv.paused?'播放':'暂停')+'</span>';
 playSwitch.setAttribute('aria-label',mv.paused?'播放':'暂停');
 muteSwitch.innerHTML=icon(mv.muted?'silent':'sound');muteSwitch.title=mv.muted?'取消静音':'静音';muteSwitch.setAttribute('aria-label',muteSwitch.title);
 zoomSwitch.innerHTML=icon('full');
}
function toggleMovie(){if(mv.paused){if(mv.ended)seek(0,true);else playNow()}else mv.pause()}
playSwitch.onclick=toggleMovie;
mv.onclick=()=>{if(!mv.controls)toggleMovie()};
muteSwitch.onclick=()=>{mv.muted=!mv.muted};
['play','pause','ended','volumechange'].forEach(t=>mv.addEventListener(t,setControls));
zoomSwitch.onclick=async()=>{try{if(mv.requestFullscreen)await mv.requestFullscreen();else if(mv.webkitEnterFullscreen)mv.webkitEnterFullscreen();else toast('浏览器不支持全屏播放')}catch{toast('浏览器未开启全屏权限')}};
document.addEventListener('fullscreenchange',()=>{mv.controls=document.fullscreenElement===mv});
document.addEventListener('keydown',e=>{if(tab==='sync'&&e.code==='Space'&&!e.target.closest('input,button,video,audio,select,summary,dialog,a')&&!$('dialog[open]')){e.preventDefault();toggleMovie()}});
setControls();
