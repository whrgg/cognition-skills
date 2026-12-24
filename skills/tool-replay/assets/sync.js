function findRecent(arr,f,key='start'){
 let l=0,h=arr.length;while(l<h){const m=(l+h)>>1;if(arr[m][key]<=f)l=m+1;else h=m}return l-1
}
function region(f){
 const i=findRecent(T.rows,f),r=T.rows[i],ci=findRecent(T.cues,f),s=T.cues[ci];
 const row=r&&f<r.end?r:null,cue=s&&f<s.end?s:null;
 const chapter=chapters[findRecent(chapters,f)];
 return {i,row,ci,cue,chapter}
}
function segment(f,row,cue){
 const {c,w}=initCanvas(el('strip'),112),left=60,right=w-22;
 let a=row?.start??Math.max(0,f-Math.round(T.fps*5)),b=row?.end??Math.min(T.total,f+Math.ceil(T.fps*5));
 if(!row&&cue){a=Math.min(a,cue.start);b=Math.max(b,cue.end)}
 const X=k=>left+Math.max(0,Math.min(1,(k-a)/(b-a)))*(right-left);
 c.font='12px "Microsoft YaHei",sans-serif';c.textBaseline='middle';c.textAlign='left';
 ['字音','字幕',T.cuts.length?'画面':'区间'].forEach((s,i)=>{c.fillStyle='#60738e';c.fillText(s,18,20+26*i);c.fillStyle='#eef2f8';c.fillRect(left,12+i*26,right-left,16)});
 function bar(x,y,pos,color){if(x>=b||y<=a)return;c.fillStyle=color;c.fillRect(X(x),pos,Math.max(1,X(y)-X(x)-1),16)}
 const order=row?.chars||[];
 order.forEach((k,j)=>bar(k,order[j+1]??row.speechEnd??b,12,f>=k&&f<(order[j+1]??row.speechEnd??b)?'#224ed8':'#97b7ff'));
 const start=Math.max(0,findRecent(T.cues,a));
 for(let i=start;i<T.cues.length&&T.cues[i].start<b;i++){const q=T.cues[i];bar(q.start,q.end,38,q===cue?'#13866c':'#84d1c3')}
 const pts=[a,...T.cuts.filter(k=>k>a&&k<b),b];
 pts.slice(0,-1).forEach((k,j)=>bar(k,pts[j+1],64,k<=f&&f<pts[j+1]?'#c88332':'#f3c88f'));
 c.fillStyle='#62718b';c.font='11px Consolas,monospace';c.fillText(a+' F',left,98);c.textAlign='right';c.fillText((b-1)+' F',right,98);
 const pt=X(f+.5);c.fillStyle='#1a2b47';c.fillRect(pt-1,6,2,79);c.beginPath();c.arc(pt,6,3,0,2*Math.PI);c.fill()
}
const byFrame=[...linked].sort((a,b)=>a.frame-b.frame);
function drawFrame(f,force=false){
 if(!force&&f===currentFrame&&lastN>=0)return;
 currentFrame=f;slider.value=f;lastN=f;
 const {i,row,ci,cue,chapter}=region(f);
 const charStarts=row?.chars||[],pos=charStarts.filter(n=>n<=f).length-1;
 el('tc').textContent=tc(f)+' · '+f+' F';
 el('lineno').textContent=row?'时间轴 #'+(row.n??i)+' · '+row.start+' – '+(row.end-1)+' 帧':'第 '+f+' 帧 · '+tc(f);
 el('caption').textContent=cue?.text||(T.cues.length?'（当前无字幕）':row?.say||'视频画面');
 el('srtid').textContent=cue?'字幕第 '+(ci+1)+' 条　'+tc(cue.start)+' – '+tc(cue.end):T.cues.length?'该帧在字幕区间之外。':'没有独立字幕数据。';
 el('chapter').textContent=chapter?.title||row?.ch?.[0]||'预览';
 const info=[];
 if(row?.say)info.push(['配音原句',row.say]);
 if(pos>=0&&f<(row.speechEnd??row.end)){
  const chars=(row.say||'').replace(/[^\u4e00-\u9fff]/g,'');
  info.push(['字音起点',(chars.length===charStarts.length?'「'+chars[pos]+'」 · ':'')+charStarts[pos]+' 帧'])
 }
 if(row?.key)info.push(['时间轴素材代号',row.key]);
 if(row?.stamp!=null)info.push(['事件帧',row.stamp]);
 if(!info.length)info.push(['预览帧率',Number(T.fps.toFixed(3))+' fps'],['视频总长',tc(T.total)]);
 const target=byFrame[findRecent(byFrame,f,'frame')];
 if(target)info.push(['最近的标记',target.marker||target.title]);
 el('frameInfo').innerHTML=info.map(([k,v])=>'<div class="kv"><span>'+k+'</span><b>'+esc(v)+'</b></div>').join('');
 el('rowcode').textContent=JSON.stringify({row,cue,chapter,frame:f},null,2);
 $$('#chapterGrid button').forEach((b,j)=>b.classList.toggle('active',chapters[j]===chapter));
 $$('#videoExamples button').forEach((b,j)=>b.classList.toggle('active',target===linked[j]));
 el('videoLinks').innerHTML=target?'<button data-jump="'+target.id+'">回看 #'+pad(target.id)+' '+esc(target.title)+' ↗</button>':'';
 if(target&&el('lab').dataset.id!==String(target.id)){
  el('lab').dataset.id=String(target.id);
  el('lab').innerHTML='<div><p><b>'+esc(target.title)+'</b></p><p>'+esc(target.explain)+'</p><pre class="labpre">'+esc(packet(target))+'</pre></div><div><p>'+esc(target.conclusion)+'</p><div class="links"><button data-seek="'+target.frame+'">定位第 '+target.frame+' 帧 ↗</button><button data-jump="'+target.id+'">看完整记录 ↗</button></div></div>'
 }
 $('.wordlab').hidden=!target;
 waveform(f);segment(f,row,cue)
}
const observer=new ResizeObserver(()=>{if(tab==='sync'&&movieReady)drawFrame(currentFrame,true)});
observer.observe($('.deck'));observer.observe($('.inspector'));

