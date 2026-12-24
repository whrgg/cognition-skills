(function(){
'use strict';
const sr=24000, N=512, half=N/2;
const clamp=(v,a,b)=>Math.min(Math.max(a,v),b);
const time=t=>{
 const v=Math.max(0,Math.round(t*1000));
 return String(Math.floor(v/60000)).padStart(2,'0')+':'+String(Math.floor(v/1000)%60).padStart(2,'0')+'.'+String(v%1000).padStart(3,'0')
};
const nf=n=>n.toLocaleString('en-US');
function makeFFT(){
 const re=new Float64Array(N),im=re.slice(),cos=re.slice(),sin=re.slice(),win=re.slice(),perm=new Uint16Array(N),mag=new Float32Array(half+1);
 for(let j=0;j<N;j++){
  const a=2*Math.PI*j/N;
  win[j]=(1-Math.cos(a))*.5;cos[j]=Math.cos(a);sin[j]=-Math.sin(a);
  if(j)perm[j]=(perm[j>>1]>>1)|((j&1)*half)
 }
 return (p,i)=>{
  im.fill(0);
  for(let j=0;j<N;j++)re[perm[j]]=(p[i-half+j]||0)*win[j];
  for(let len=2;len<=N;len*=2)for(let k=0;k<N;k+=len)for(let j=0;j<len/2;j++){
   const a=k+j,b=a+len/2,ix=N/len*j,v=re[b]*cos[ix]-im[b]*sin[ix],w=re[b]*sin[ix]+im[b]*cos[ix];
   re[b]=re[a]-v;im[b]=im[a]-w;re[a]+=v;im[a]+=w
  }
  let peak=0,best=0;
  for(let j=0;j<=half;j++){
   const f=(j===0||j===half?2:4)/N,power=(re[j]*re[j]+im[j]*im[j])*f*f;
   if(j&&power>peak){peak=power;best=j}
   mag[j]=power
  }
  return {hz:peak>1e-12?best*sr/N:null,mag}
 }
}
const colors=[[13,30,48],[18,57,80],[24,117,130],[61,200,171],[248,221,140],[255,129,72]];
function paint(c,p,a,b,fft){
 const w=c.width=Math.max(3,Math.min(1250,Math.ceil((b-a)/96))),h=c.height=half+1,g=c.getContext('2d'),pix=g.createImageData(w,h),raw=pix.data;
 const wv=c.nextElementSibling;wv.width=w;wv.height=120;
 const q=wv.getContext('2d');
 q.fillStyle='#102437';q.fillRect(0,0,w,120);
 q.fillStyle='#365365';q.fillRect(0,60,w,1);q.fillStyle='#74dfc6';
 for(let x=0;x<w;x++){
  let low=1,high=-1;
  const from=Math.floor(a+(b-a)*x/w),to=Math.ceil(a+(b-a)*(x+1)/w);
  for(let i=from;i<to;i++){low=Math.min(low,p[i]);high=Math.max(high,p[i])}
  q.fillRect(x,60-58*high,1,Math.max(1,58*(high-low)));
  const values=fft(p,(from+to)>>1).mag;
  for(let k=0;k<h;k++){
   const scale=clamp(5+10*Math.log10(values[k])/16,0,5),ix=Math.min(4,Math.floor(scale)),mix=scale-ix,offset=4*((h-k-1)*w+x);
   for(let j=0;j<3;j++)raw[offset+j]=colors[ix][j]*(1-mix)+colors[ix+1][j]*mix;
   raw[offset+3]=255
  }
 }
 g.putImageData(pix,0,0)
}
window.attachWavePlayer=function(element,data){
 if(typeof data?.src!=='string'||!/^data:audio\/(?:mpeg|mp3);base64,/i.test(data.src))throw Error('需要本机内嵌 MP3 数据');
 const start=+data.start||0;
 let duration=+data.duration||0;
 const wrap=document.createElement('section');wrap.className='iwave';
 wrap.innerHTML='<div class="iw-head"><strong></strong><span></span></div>'+
 '<div class="iw-bar"><button type="button" class="iw-play" aria-label="播放这段音频">▶ 播放</button><output class="iw-clock"></output><button type="button" class="iw-mode" aria-pressed="true" disabled>全段</button><button type="button" class="iw-mode" aria-pressed="false" disabled>放大 1 秒</button></div>'+
 '<div class="iw-board"><div class="iw-axis"><span>振幅</span><span>12 kHz</span><span>6 kHz</span><span>0 Hz</span></div>'+
 '<div class="iw-plots"><canvas class="iw-spectrum" role="img" aria-label="各个时刻的声谱图，越靠上频率越高"></canvas><canvas class="iw-wave" role="img" aria-label="各个时刻的振幅波形"></canvas><i></i><div class="iw-status">正在本地解码并计算声谱…</div></div></div>'+
 '<div class="iw-times"></div><div class="iw-track"><span>全段</span><input aria-label="定位原片音频" class="iw-seek" type="range" min="0" max="1" value="0" step="1"></div>'+
 '<div class="iw-readings"><span>本段采样号 <b></b></span><span>瞬时振幅 <b></b></span><span>最强频点 <b></b></span></div>'+
 '<div class="iw-note">拖动橙线定位，再点播放。上图看振幅，下图看频率，颜色越暖越强。<span>−80 <i></i> 0 dBFS</span></div>'+
 '<details><summary>从 MP3 到这两张图，中间算了什么？</summary><p class="iw-data"></p><p>上图按每一列覆盖的时间，保留振幅的最大值和最小值。下图在每列中心取 512 个相邻采样点，约 21.33 毫秒。用 Hann 窗让两端平缓衰减，再用快速傅里叶变换（FFT）分离不同频率的振动。全段视图只抽取部分窗口，放大可以看更密的时间窗。</p><p>相邻频点间隔为 24,000 ÷ 512 = 46.875 Hz。各列用 20 × log₁₀(振幅) 着色，低于 −80 dBFS 显示底色。游标处的最强频点单独以当前采样为中心计算，忽略直流。它并不一定是人声的音高。图只能说明振幅与频率怎样变化，无法直接给出说了哪些字。</p></details>'+
 '<audio preload="metadata" hidden></audio>';
 element.replaceChildren(wrap);
 const q=s=>wrap.querySelector(s),audio=q('audio'),seekbar=q('.iw-seek'),clock=q('.iw-clock'),play=q('.iw-play'),plots=q('.iw-plots'),status=q('.iw-status');
 const [whole,detail]=wrap.querySelectorAll('.iw-mode'),[idx,v,hz]=wrap.querySelectorAll('.iw-readings b');
 const fft=makeFFT();
 let p=null,L=0,from=0,to=0,zoom=false,dead=false,drag=false,raf=0,last=-1;
 audio.src=data.src;
 q('.iw-head strong').textContent=data.label||'MP3 音频';
 q('.iw-head span').textContent='FFmpeg 提取 · 图表为本次复算';
 const setTime=t=>{clock.textContent=time(start+t)+' / '+time(start+duration)};
 setTime(0);
 function paintPanel(i){
  const span=zoom?Math.min(L,sr):L;
  from=clamp(i-Math.floor(span/2),0,L-span);to=from+span;
  const a=start+from/sr,b=start+to/sr;
  q('.iw-times').innerHTML=[a,(a+b)/2,b].map(t=>'<span>'+time(t)+'</span>').join('');
  paint(q('.iw-spectrum'),p,from,to,fft);
  q('.iw-data').textContent='本次浏览器把 MP3 解码为每秒 24,000 个单声道振幅值。这一段共有 '+nf(L)+' 个样本，图中序号从 0 开始。原片秒数 = '+start+' + 采样号 ÷ 24,000。振幅约在 −1 与 1 之间，越靠近 0，当前这一瞬的波动越小。左右边缘缺少的采样按零处理。';
 }
 function draw(at,force=false){
  if(dead)return;
  const t=at??audio.currentTime;
  setTime(t);
  if(!p)return;
  const i=clamp(Math.round(t*sr),0,L-1);
  if(i===last&&!force)return;
  if(force||i<from||i>=to)paintPanel(i);
  last=i;
  q('.iw-plots i').style.left=clamp(100*(i-from)/(to-from),0,100)+'%';
  const f=fft(p,i).hz;
  seekbar.value=i;seekbar.setAttribute('aria-valuetext',time(start+i/sr));
  idx.textContent=nf(i);v.textContent=p[i].toFixed(5);hz.textContent=f==null?'—':Number(f.toFixed(3))+' Hz';
  element.dispatchEvent(new CustomEvent('wavecursor',{bubbles:true,detail:{seconds:i/sr,absolute:start+i/sr,index:i,amplitude:p[i],hz:f}}))
 }
 const seek=t=>{if(dead||!p)return;t=clamp(t,0,(L-1)/sr);audio.currentTime=t;draw(t)};
 function loop(){
  if(dead)return;
  if(!drag)draw();
  if(!audio.paused)raf=requestAnimationFrame(loop)
 }
 const pause=()=>{cancelAnimationFrame(raf);audio.pause()};
 function updateButtons(){
  play.textContent=audio.paused?'▶ 播放':'Ⅱ 暂停';
  play.setAttribute('aria-label',audio.paused?'播放这段音频':'暂停这段音频')
 }
 audio.onloadedmetadata=()=>{if(!p&&Number.isFinite(audio.duration)){duration=audio.duration;setTime(audio.currentTime)}};
 audio.onplay=()=>{updateButtons();cancelAnimationFrame(raf);loop()};
 audio.onpause=()=>{cancelAnimationFrame(raf);updateButtons();if(!drag)draw()};
 audio.onseeked=()=>{if(!drag)draw()};
 audio.onended=()=>{updateButtons();draw(duration)};
 function fail(message){status.textContent=message;status.hidden=false}
 play.onclick=async()=>{if(!audio.paused){pause();return}try{if(audio.ended||audio.currentTime>=duration-1/sr)audio.currentTime=0;await audio.play()}catch(e){if(e.name!=='AbortError')fail('浏览器无法播放这段 MP3')}};
 whole.onclick=detail.onclick=e=>{
  if(!p)return;
  zoom=e.currentTarget===detail;whole.setAttribute('aria-pressed',!zoom);detail.setAttribute('aria-pressed',zoom);draw(undefined,true)
 };
 seekbar.oninput=()=>seek(+seekbar.value/sr);
 const move=e=>{
  if(!p)return;
  const r=plots.getBoundingClientRect(),prop=clamp((e.clientX-r.left)/r.width,0,1);
  seek(Math.round(from+prop*(to-from-1))/sr)
 };
 plots.onpointerdown=e=>{if(!p)return;drag=true;plots.setPointerCapture(e.pointerId);move(e)};
 plots.onpointermove=e=>{if(drag)move(e)};
 plots.onlostpointercapture=()=>{drag=false};
 async function init(){
  try{
   const b=atob(data.src.slice(data.src.indexOf(',')+1)),arr=new Uint8Array(b.length);
   for(let i=0;i<b.length;i++)arr[i]=b.charCodeAt(i);
   const decoder=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,sr);
   const buf=await decoder.decodeAudioData(arr.buffer);
   if(dead)return;
   if(buf.sampleRate!==sr||!buf.length)throw Error('采样率或时长不符');
   L=buf.length;p=buf.getChannelData(0);
   if(buf.numberOfChannels>1){
    for(let j=1;j<buf.numberOfChannels;j++){
     const channel=buf.getChannelData(j);
     for(let i=0;i<L;i++)p[i]+=channel[i]
    }
    for(let i=0;i<L;i++)p[i]/=buf.numberOfChannels
   }
   duration=L/sr;seekbar.max=L-1;whole.disabled=false;detail.disabled=L<=sr;
   status.hidden=true;draw(undefined,true);wrap.dataset.ready='true';return true
  }catch(e){if(!dead){fail('未能计算声谱。可使用下方原生播放器试听。');audio.hidden=false;audio.controls=true;wrap.dataset.ready='false'}return false}
 }
 return {pause,seek,ready:init(),destroy(){dead=true;pause();p=null;audio.removeAttribute('src');audio.load();wrap.remove()}};
};
})();

