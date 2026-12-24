(function(){
 window.showRecognition=function(root,report,hook={}){
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clips=report.clips;
 let which=0,i=0,alt=0;
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 root.classList.add('recog');
 root.innerHTML='<div class="rk">补做实验　/　'+escape(report.model)+'　·　'+escape(report.version)+'</div><h3>声音怎样变成一行字？</h3>'+
 '<p>用同一段声音在本机跑两次，指定中文转写、关闭时间戳，不提供台词。点选正放或倒放，比较模型实际写出的文字。下面回放已计算好的数据，不会联网重新识别。</p>'+
 '<div class="rchoices"></div><div class="rcaption"></div>'+
 '<h4>1　把声音切成重叠的小段</h4><p class="rcut"></p>'+
 '<div class="rpath"><div><small>每段 25 毫秒</small><b>400 个点</b>中心权重大，两端小</div><div><small>分出高低频率</small><b>201 个频点</b>相邻频点相隔 40 Hz</div><div><small>按频带加权汇总</small><b>80 个特征</b>压缩强弱差，排成一列</div></div>'+
 '<p>一段声音常常同时含有多个频率。先用傅里叶变换测每种频率有多强，再把相邻频点的能量加权合并。低频分得细，高频分得宽，这种分组叫 Mel 滤波。最后取对数、限制范围并缩放，弱音也更容易跟强音放在一起比较。</p>'+
 '<div class="rmhead"><b>实际送入编码器的 log-Mel 特征</b><span>上方是高频带，浅色表示数值较大</span></div>'+
 '<div class="rplot"><canvas class="rmel" role="img" aria-label="模型实际输入的八十行对数梅尔特征"></canvas><i></i></div><input class="rscan" aria-label="查看每个时间窗的模型输入" type="range" min="0" step="1"><div class="rvals"></div>'+
 '<h4>2　把前后的声音联系起来</h4><p>单看一个时间窗，分不清这是一个字的开头、结尾，还是背景声。编码器先用两层卷积找相邻的声音模式，其中一层每两列取一次。再加上位置，经过六层自注意力等运算。每个位置会按学到的相关程度汇总其他位置的信息。</p>'+
 '<div class="rencoded"></div><p>这些数字由模型从大量声音与文字的配对样本中学出的参数算出。一行能携带邻近发音和远处上下文，无法给其中某个数固定贴上一个汉字。</p>'+
 '<h4>3　结合已经写下的字，选下一段文字</h4><p>解码器从“开始、中文、转写、无时间戳”四个控制标记出发，用交叉注意力读取编码器的特征。每一步都把前面选中的内容一起考虑，算出词表中各候选的分数。屏蔽不允许的项后，softmax 把分数换成总和为 100% 的概率。这次每一步选概率最高的一项。</p>'+
 '<div class="rdecode"><div class="rsteps"></div><div class="rseq"></div><div class="roptions"></div><div class="rtry" aria-live="polite"></div><p class="rextra"></p></div>'+
 '<p>一个 token 是一次选择的文字单元，可能是几个字，也可能只是一部分字节。这里只列前三项，数值是给定声音和已选前缀时，对下一个单元的相对偏好，不能当作整句话正确的概率。</p>'+
 '<details><summary>复核设置与公开实现</summary><p class="rmeta"></p><p>可查阅 OpenAI 公开的 Whisper 源码　<a target="_blank" rel="noreferrer" href="https://github.com/openai/whisper/blob/v20250625/whisper/audio.py">声音特征 ↗</a>　<a target="_blank" rel="noreferrer" href="https://github.com/openai/whisper/blob/v20250625/whisper/model.py">网络结构 ↗</a>　<a target="_blank" rel="noreferrer" href="https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py">解码规则 ↗</a></p></details>'+
 '<p class="rlimit">这次实验展示一种可验证的语音识别方法。原任务用的是哪种模型、有没有先转写、如何在内部表示声音，必须另有证据才能确定。</p>';
 const changeCursor=()=>{
  const a=clips[which],idx=+$('.rscan').value;
  $('.rplot i').style.left=100*(idx+.5)/a.mel[0].length+'%';
  $('.rvals').textContent='中心 '+(idx*.01).toFixed(2)+' 秒　·　第 '+(idx+1)+' 列　·　由低到高前 8 个实际值　'+a.mel.slice(0,8).map(row=>row[idx].toFixed(3)).join('  ');
 };
 $('.rscan').oninput=changeCursor;
 const click=e=>{const r=$('.rmel').getBoundingClientRect();$('.rscan').value=Math.floor((e.clientX-r.left)/r.width*clips[which].mel[0].length);changeCursor()};
 $('.rmel').onclick=click;
 function plot(){
  const a=clips[which],c=$('.rmel'),w=c.width=a.mel[0].length,h=c.height=80;
  const g=c.getContext('2d'),p=g.createImageData(w,h);
  const vals=clips.flatMap(cl=>cl.mel.flat()),mn=vals.reduce((m,v)=>Math.min(m,v),Infinity),mx=vals.reduce((m,v)=>Math.max(m,v),-Infinity);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const t=(a.mel[79-y][x]-mn)/Math.max(1e-9,mx-mn),k=4*(y*w+x);
   p.data[k]=15+239*t**2;p.data[k+1]=28+198*t;p.data[k+2]=52+90*t;p.data[k+3]=255;
  }
  g.putImageData(p,0,0);
  $('.rscan').max=w-1;$('.rscan').value=Math.min(w-1,hook.focus??Math.floor(w*.36));changeCursor();
 }
 function decode(){
  const a=clips[which],s=a.steps[i],before=i?a.steps[i-1].decoded:'';
  $('.rsteps').innerHTML=a.steps.map((step,index)=>'<button data-rstep="'+index+'" aria-pressed="'+(index===i)+'">'+(index+1)+'</button>').join('');
  $('.rseq').textContent='第 '+(i+1)+' 步 / 共 '+a.steps.length+' 步　　已写出　'+(before||'（刚开始）')+'　→　下一项选什么？';
  const bits=j=>a.steps.slice(0,i).map(x=>x.candidates[0]).concat(s.candidates[j]).filter(z=>z.id<50257).map(z=>z.hex).join(' ').trim();
  const result=j=>{
   const hex=bits(j),buf=new Uint8Array(hex?hex.split(' ').map(x=>parseInt(x,16)):[]);
   return new TextDecoder().decode(buf).replace(/\ufffd$/,'')
  };
  const option=(z,j)=>{
   const partial=result(j),txt=z.id===50257?'结束':partial.slice(before.length)||'字节未齐';
   return '<button class="rbar" aria-pressed="'+(j===alt)+'" data-rcandidate="'+j+'"><b>'+escape(txt.trim()?txt:"空格")+'</b><code>#'+z.id+' · '+escape(z.hex.toUpperCase())+'</code><span><i style="width:'+100*z.p+'%"></i></span><strong>'+(z.p*100).toFixed(2)+'%</strong></button>'
  };
  $('.roptions').innerHTML=s.candidates.map(option).join('');
  const z=s.candidates[alt],tail=bits(alt).split(' ').slice(-3).join(' ').toUpperCase(),got=result(alt);
  $('.rtry').textContent=(alt?'假如改选这一项　':'本次实际选择　')+(got||'（尚无完整文字）')+(z.id===50257?'　·　结束':got===before?'　·　还需下一个单元才能拼成字':'　·　末尾字节 '+tail);
  $('.rextra').textContent=alt?'这里只演示更换一次选择对字节拼接的影响。后面的步骤仍按原始选择回放，没有重新计算。':(hook.explain?.(which,i)||'点另外两个候选，看看当前前缀会变成什么。点击上方数字切换解码步骤。');
 }
 function choose(n){
  which=n;const a=clips[n];i=n?0:Math.min(a.steps.length-1,hook.step??0);alt=0;
  $('.rchoices').innerHTML=clips.map((c,j)=>'<button aria-pressed="'+(j===n)+'" data-rclip="'+j+'"><small>'+(j?'倒放':'正放')+'识别结果'+(c.truncated?'（截断）':'')+'</small><b>'+escape(c.text||'（无文字）')+'</b></button>').join('');
  $('.rcaption').textContent=hook.caption?.(n)||'对照原声核实文字。倒放时即使模型写出了完整句子，也不能证明声音里真的有这句话。';
  $('.rcut').textContent='这次识别把样本解码到 16 kHz 的单声道，得到 '+a.samples.toLocaleString('en-US')+' 个数。将'+(n?'逆序后的':'原顺序的')+'采样在末尾补零到 30 秒。每次看 400 个数，向前移动 160 个数，也就是每 10 毫秒产生一列。相邻两段重叠 240 个数。';
  $('.rencoded').textContent='80 × 3,000 → '+a.encoded.join(' × ')+'　·　编码器第 '+(a.encodedIndex+1)+' 行的前 8 个数　'+a.encodedSample.join('  ');
  $('.rmeta').textContent='Whisper 多语版 base，温度 0，中文转写，无时间戳，无台词提示。控制标记编号 '+a.init.join('、')+'。图中展示最前面 '+a.mel[0].length+' 列，省略末尾大段补零。横轴每格 10 毫秒，纵轴 80 个频带，正反两图共用颜色范围。网络输入为全长 3,000 列。每列采用 400 点 Hann 窗，计算频点幅度的平方，乘以 Mel 滤波器组，取以 10 为底的对数，最低截到最大值减 8，最后加 4 再除以 4。';
  plot();decode()
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if('rclip'in b.dataset)choose(+b.dataset.rclip);
  if('rstep'in b.dataset){i=+b.dataset.rstep;alt=0;decode()}
  if('rcandidate'in b.dataset){alt=+b.dataset.rcandidate;decode()}
 });choose(0)
 }
})();
