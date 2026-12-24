(function(){
'use strict';
const RATE=24000,HOP=120,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fmt=n=>n.toLocaleString('en-US'),sec=x=>x.toFixed(3)+' s';
const active=new Set();
function spectrum(p,n){
  // Periodic Hann window, single-sided peak amplitude in dBFS.
  const w=new Float64Array(n),re=w.slice(),im=w.slice(),cs=w.slice(),sn=w.slice(),ix=new Uint16Array(n);
  for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n;
    w[j]=(1-Math.cos(a))/2;cs[j]=Math.cos(a);sn[j]=-Math.sin(a);
    if(j)ix[j]=(ix[j>>1]>>1)|((j&1)?n/2:0);
  }
  const cols=Math.ceil(p.length/HOP),rows=n/2+1,peak=[],db=[];
  const c=document.createElement('canvas');c.width=cols;c.height=rows;
  const ctx=c.getContext('2d'),pix=ctx.createImageData(cols,rows);
  const colors=[[15,31,44],[22,68,83],[17,150,148],[125,220,185],[251,214,130],[255,135,74]];
  for(let x=0;x<cols;x++){
    im.fill(0);
    for(let j=0;j<n;j++)re[ix[j]]=(p[x*HOP+j-n/2]||0)/32768*w[j];
    for(let size=2;size<=n;size*=2){
      for(let i=0;i<n;i+=size)for(let j=0;j<size/2;j++){
        const a=i+j,b=a+size/2,z=n/size*j,t=re[b]*cs[z]-im[b]*sn[z],u=re[b]*sn[z]+im[b]*cs[z];
        re[b]=re[a]-t;im[b]=im[a]-u;re[a]+=t;im[a]+=u;
      }
    }
    let highest=-Infinity,k=0;
    for(let j=0;j<rows;j++){
      const d=20*Math.log10(Math.hypot(re[j],im[j])*(j&&j<n/2?4:2)/n);
      if(j>0&&d>highest){highest=d;k=j;}
      const s=clamp(5+d/16,0,5),l=Math.min(4,Math.floor(s)),m=s-l,off=((rows-1-j)*cols+x)*4;
      for(let i=0;i<3;i++)pix.data[off+i]=colors[l][i]*(1-m)+colors[l+1][i]*m;
      pix.data[off+3]=255;
    }
    db.push(highest);peak.push(k);
  }
  ctx.putImageData(pix,0,0);return {c,peak,db};
}
window.mountAudioLab=function(element,data){
  if(!data||data.version!==1||data.rate!==RATE||typeof data.pcm!=='string'||data.pcm.length>512000)throw Error('声音实验数据格式有误');
  const raw=atob(data.pcm),N=raw.length/2,D=N/RATE,p=new Int16Array(N);
  if(!Number.isInteger(N)||N<960)throw Error('采样点不足');
  for(let i=0;i<N;i++)p[i]=raw.charCodeAt(2*i)+256*raw.charCodeAt(2*i+1);
  const marks=(data.marks||[]).filter(m=>m.start>=0&&m.start<m.end&&m.end<=D);
  const box=document.createElement('section');box.className='arlab';
  box.innerHTML='<div class="ar-kicker">补做实验　/　真实音频切片</div><h3></h3>'+
   '<p>先正放，再倒放。两次用的数字完全相同，顺序相反。听听你还能辨认出哪些声音。拖动橙线，下面三幅图会一起移动。</p>'+
   '<div class="ar-tools"><button data-x="go">▶ 正放</button><button data-x="back">◀ 倒放</button><button data-x="pause" disabled>暂停</button><output class="ar-clock"></output></div>'+
   '<div class="ar-error" role="alert"></div><div class="ar-grids">'+
   '<div class="ar-title">① 波形 <span>时间 →　上下起伏表示振幅</span></div><div class="ar-plot"><canvas class="ar-wave" aria-label="音频振幅波形"></canvas><i></i></div>'+
   '<div class="ar-title">② 声谱图 <span>越高频率越高，暖色越强</span></div><div class="ar-plot"><canvas class="ar-spec" aria-label="短时傅里叶变换频谱"></canvas><i></i></div>'+
   '<div class="ar-times"></div><input class="ar-range" type="range" min="0" step="1" aria-label="移动声音游标"><div class="ar-key">−80 <b></b> 0 dBFS</div></div>'+
   '<div class="ar-marks"></div><div class="ar-title">③ 放大波形 <select aria-label="放大时长"><option value="120">5 毫秒</option><option value="24">1 毫秒</option><option value="480">20 毫秒</option></select></div>'+
   '<canvas class="ar-zoom" aria-label="局部逐点波形"></canvas><div class="ar-numbers"></div><div class="ar-read"></div>'+
   '<div class="ar-explain"><div><strong>为什么声音是一串数字？</strong><p class="ar-pcm"></p><p>横向读波形，就像逐个读这些数。全图每列保留一小段的最高值和最低值，放大才看得清相邻采样点。数值越接近零，瞬时振幅越小。单个零值也可能只是一瞬间穿过中线。</p></div>'+
   '<div><strong>颜色是怎么算出来的？</strong><p>每隔 5 毫秒取一小段声音，给中间的采样点更高权重，让两端平缓降到接近零。再用快速傅里叶变换（FFT）测出不同频率的强弱，画成一列。把这些列按时间排好，就得到声谱图。</p>'+
   '<label>试着切换分析窗口 <select aria-label="频谱窗口"><option value="512">512 点</option><option value="2048">2,048 点</option></select></label><p class="ar-fft"></p></div></div>'+
   '<details><summary>为什么图上没有直接写出汉字？</summary><p>波形记下振动的先后，声谱图把振动拆成高低不同的频率。倒放时，图里的强弱和频率分布也会随时间倒过来。人要靠声音的先后、语音经验和上下文理解词句。仅找最大波峰，分不清“是”和“事”。</p><p>一种常见的语音识别做法是把声学特征送进训练过的网络，让它结合前后片段，为候选文字打分。波形面板本身没有运行语音识别。此图只能说明这份样本能怎样被分析。</p></details>'+
   '<details><summary>核对采样和计算公式</summary><p class="ar-formula"></p><p>分析使用周期 Hann 窗，步长 120 点，两端超出切片处补零。每列取单边频谱，普通频点的振幅为 4 × |FFT| ÷ 窗长，直流和奈奎斯特频点系数为 2。颜色取 20 × log₁₀(振幅)，低于 −80 dBFS 取底色。0 dBFS 对应满刻度正弦的峰值。最强频点排除直流，不一定是人声的基频。</p></details>';
  element.replaceChildren(box);
  const $=s=>box.querySelector(s),all=s=>[...box.querySelectorAll(s)];
  $('h3').textContent=data.label;
  const slider=$('.ar-range'),go=$('[data-x=go]'),back=$('[data-x=back]'),hold=$('[data-x=pause]'),[zoom,win]=all('select'),tags=[];
  slider.max=N-1;
  $('.ar-pcm').textContent='这次把声音解码为单声道 PCM。每秒量 24,000 次，每次用一个 −32,768 到 32,767 之间的整数记振幅。这里有 '+fmt(N)+' 个数，共 '+fmt(2*N)+' 字节，能放 '+sec(D)+'。';
  $('.ar-formula').textContent='切片起点距文件开头 '+sec(+data.start||0)+'。图上从 0 秒重新计时。采样序号从 0 开始，序号 ÷ 24,000 就是秒数。每两个字节按低位在前读成一个有符号整数，再除以 32,768 送到浏览器播放。';
  for(let j=0;j<=4;j++){const sp=document.createElement('span');sp.textContent=(j*D/4).toFixed(2)+(j===4?' s':'');$('.ar-times').append(sp);}
  let n=512,stft,pos=marks.length?Math.round(marks[marks.length-1].start*RATE):0,dir=0,ctx,src,at,from,stopAt,raf,drag=false;
  if(!marks.length)for(let i=1;i<N;i++)if(Math.abs(p[i])>Math.abs(p[pos]))pos=i;
  function analyze(){
    n=+win.value;stft=spectrum(p,n);
    $('.ar-fft').textContent='现在每列看 '+(n/24).toFixed(2)+' 毫秒，频点间隔 '+(RATE/n).toFixed(2)+' Hz。长窗能分辨更接近的频率，短窗更容易看清声音何时突变。';
  }
  function canvas(el,h){
    const w=el.clientWidth,scale=Math.min(devicePixelRatio||1,2);
    if(w===0)return [];
    if(el.width!==Math.round(w*scale)||el.height!==Math.round(h*scale)){el.width=Math.round(w*scale);el.height=Math.round(h*scale);}
    const g=el.getContext('2d');g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,w,h);return [g,w];
  }
  function draw(){
    const [g,w]=canvas($('.ar-wave'),104),[s,v]=canvas($('.ar-spec'),148);if(!g||!s)return;
    g.fillStyle='#10222e';g.fillRect(0,0,w,104);g.fillStyle='#395364';g.fillRect(0,52,w,1);
    g.fillStyle='#76ddc1';
    for(let x=0;x<w;x++){
      let lo=32767,hi=-32768;
      for(let j=Math.floor(x*N/w);j<Math.ceil((x+1)*N/w);j++){lo=Math.min(lo,p[j]);hi=Math.max(hi,p[j]);}
      g.fillRect(x,52-hi/655,1.1,Math.max(1,(hi-lo)/655));
    }
    s.drawImage(stft.c,0,0,v,148);
    for(let i=0;i<=4;i++){
      const y=i*37;s.fillStyle='#eeeeee33';s.fillRect(0,y,v,1);s.fillStyle='#081721bd';s.fillRect(0,clamp(y-8,0,132),48,16);
      s.fillStyle='#e0f2f9';s.font='11px monospace';s.fillText((12-i*3)+' kHz',4,clamp(y+4,12,144));
    }
    refresh();
  }
  function refresh(){
    pos=clamp(Math.round(pos),0,N-1);slider.value=pos;
    $('.ar-clock').textContent=sec(pos/RATE)+' / '+sec(D);
    for(const i of all('.ar-plot i'))i.style.left=(100*pos/N)+'%';
    for(const [b,m] of tags)b.classList.toggle('ar-hot',pos/RATE>=m.start&&pos/RATE<m.end);
    const cnt=+zoom.value,base=clamp(pos-cnt/2,0,N-cnt),[g,w]=canvas($('.ar-zoom'),96);
    if(g){
      const X=i=>(i-base)*w/(cnt-1),Y=i=>48-44*p[i]/32768;
      g.fillStyle='#b7cec9';g.fillRect(0,48,w,1);
      g.strokeStyle='#087963';g.lineWidth=1.6;g.beginPath();
      for(let j=base;j<base+cnt;j++)g.lineTo(X(j),Y(j));g.stroke();
      if(w/cnt>=4){g.fillStyle='#087963';for(let j=base;j<base+cnt;j++){g.beginPath();g.arc(X(j),Y(j),2,0,Math.PI*2);g.fill();}}
      g.fillStyle='#dd6627';g.fillRect(X(pos)-1,0,2,96);g.beginPath();g.arc(X(pos),Y(pos),4,0,Math.PI*2);g.fill();
    }
    const idx=Math.min(N-8,pos),k=Math.min(stft.db.length-1,Math.round(pos/HOP));
    $('.ar-numbers').textContent='#'+idx+' … '+(idx+7)+'　'+Array.from(p.slice(idx,idx+8)).join('  ');
    $('.ar-read').textContent='游标 #'+pos+'　振幅 '+p[pos]+'　·　附近 '+(k*5)+' ms 处'+(isFinite(stft.db[k])?'，最强频点 '+(stft.peak[k]*RATE/n).toFixed(1)+' Hz（'+stft.db[k].toFixed(1)+' dBFS）':'，这扇窗里没有可测的频率分量');
  }
  function current(){return dir?clamp(from+dir*Math.round((ctx.currentTime-at)*RATE),Math.min(from,stopAt),Math.max(from,stopAt)):pos;}
  function pause(){
    pos=current();cancelAnimationFrame(raf);dir=0;
    if(src){src.onended=null;try{src.stop();}catch(_){}src.disconnect();src=null;}
    hold.disabled=true;hold.textContent='暂停';active.delete(pause);refresh();
  }
  function seek(seconds){pause();pos=seconds*RATE;refresh();}
  function play(direction,a,b){
    pause();for(const fn of active)fn();
    try{
      if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
      ctx.resume().catch(fail);
      const count=b-a,buf=ctx.createBuffer(1,count,RATE),ch=buf.getChannelData(0);
      for(let i=0;i<count;i++)ch[i]=p[direction>0?a+i:b-1-i]/32768;
      src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);
      from=direction>0?a:b-1;stopAt=direction>0?b-1:a;dir=direction;
      at=ctx.currentTime;src.onended=()=>{pos=stopAt;dir=0;pause();};src.start(at);
      active.add(pause);hold.disabled=false;
      function tick(){pos=current();refresh();raf=requestAnimationFrame(tick);}tick();
    }catch(_){fail();}
  }
  function fail(){pause();$('.ar-error').textContent='浏览器未能播放音频，仍可拖动查看采样和频谱。';}
  go.onclick=()=>play(1,0,N);back.onclick=()=>play(-1,0,N);
  hold.onclick=()=>{if(dir){pause();hold.disabled=false;hold.textContent='继续';}else{hold.textContent='暂停';if(stopAt>pos)play(1,pos,stopAt+1);else if(stopAt<pos)play(-1,stopAt,pos+1);}};
  function reset(){hold.textContent='暂停';hold.disabled=true;}
  slider.oninput=()=>{const a=+slider.value;seek(a/RATE);reset();};
  for(const c of all('.ar-plot canvas')){
    const move=e=>{const r=c.getBoundingClientRect();seek(clamp((e.clientX-r.left)/r.width,0,1)*D);reset();};
    c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=true;move(e);};
    c.onpointermove=e=>{if(drag)move(e);};c.onlostpointercapture=()=>{drag=false;};
  }
  if(marks.length){
    $('.ar-marks').append('点标记试听 ');
    for(const m of marks){
      const b=document.createElement('button');b.textContent=m.text+' · '+sec(m.start);
      b.onclick=()=>play(1,Math.floor(RATE*m.start),Math.ceil(RATE*m.end));tags.push([b,m]);$('.ar-marks').append(b);
    }
    const note=document.createElement('p');note.textContent='文字和时间由制作者提供，图表按这些标记切片。编码延迟可能让听感与标记略有偏差。';$('.ar-marks').append(note);
  }
  zoom.onchange=refresh;win.onchange=()=>{analyze();draw();};analyze();draw();
  const resize=new ResizeObserver(draw);resize.observe(box);
  return {pause,seek,destroy(){pause();resize.disconnect();if(ctx)ctx.close();box.remove();}};
};
})();
