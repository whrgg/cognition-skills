function mount(){
 const errors=E.filter(x=>x.status==='异常'),unit=recon?' 个制作步骤':' 次工具调用';
 el('headline').textContent=P.title;el('stat').textContent=E.length+unit;
 el('intro').textContent=P.intro;el('timeNote').textContent=P.timezone?'时间按 '+P.timezone+' 显示。单条用时从发出算到收到这次回传。':'按资料顺序排列，未提供的时间留空。';
 el('byline').textContent=(recon?'工程复盘':P.actor+'  /  工具通讯')+(E[0].start?'  /  '+E[0].start.slice(0,10):'');
 el('hint').textContent=recon?'根据现有文件整理制作步骤。这里没有原始通讯记录，点开每步可以查看依据。':'展开记录可以核对请求和回传。'+(chains.length?'共 '+chains.length+' 组任务号能关联到后续查询。':'')+'文字已整理，详见记录范围。';
 if(recon){$('.tabs [data-tab="log"]').textContent='制作步骤';el('startTour').textContent='逐步讲解';$('.eyebrow small').textContent='步骤数';el('query').placeholder='搜索步骤、依据或结果'}
 if(errors.length){el('errorDemo').hidden=false;el('errorDemo').dataset.jump=errors[0].id}
 if(chains.length){el('trackJob').hidden=false;el('trackJob').dataset.chain=chains.length-1}
 if(M.cover){
  el('cover').src=M.cover;$('.poster').hidden=false;el('overview').hidden=true;
  if(VIDEO)$('.onfilm').textContent=tc(T.total,false);
  else{const b=$('.poster');delete b.dataset.watch;b.setAttribute('aria-label','放大封面');$('.onfilm').textContent='查看大图';$('.filmplay').hidden=true;b.onclick=()=>popup(P.title,'<img class="fullshot" alt="封面" src="'+M.cover+'">')}
 }else{
  const tally=kinds.map(k=>[k,E.filter(r=>k===r.kind).length]).sort((a,b)=>b[1]-a[1]);
  const summary=tally.length>5?[...tally.slice(0,4),['其他',tally.slice(4).reduce((acc,k)=>acc+k[1],0)]]:tally;
  el('overview').innerHTML=summary.map(([k,n])=>'<div><strong>'+n+'</strong><span>'+esc(k)+'</span><i style="width:'+Math.max(5,40*n/tally[0][1])+'%"></i><b>'+Math.round(n/E.length*100)+'%</b></div>').join('');
 }
 $$('[data-tab="sync"]').forEach(e=>e.hidden=!VIDEO);
 if(VIDEO){
  el('duration').textContent='内嵌预览 · '+(T.total/T.fps).toFixed(2)+' 秒 · '+T.total+' 帧';
  el('fps').textContent='画面与数据  /  '+Number(T.fps.toFixed(3))+' FPS';
  el('videoExamples').innerHTML=linked.map(r=>'<button data-seek="'+r.frame+'">'+esc(r.marker||r.name)+' · '+tc(r.frame,false)+'</button>').join('');
  el('waveHint').textContent='拖动时间轴定位，左右方向键逐帧查看。'+(T.lands.length?'橙色标记为工程事件。':'');
  if(T.width&&T.height)mv.style.aspectRatio=T.width+'/'+T.height;
  if(!T.hasAudio)muteSwitch.hidden=true;
  if(!M.cover){const b=document.createElement('button');b.className='soft';b.dataset.watch=0;b.innerHTML=icon('play')+'播放成片';$('.buttons').append(b)}
 }
 const stats=[[E.length,recon?'步骤':'调用'],[groups.length,'阶段'],[errors.length,'异常'],[chains.length,'异步关联']];
 if(VIDEO){stats[2]=[T.total,'视频帧数'];stats[3]=[T.cues.length,'字幕条数']}
 el('counts').innerHTML=stats.map(([n,k])=>'<div><strong>'+n+'</strong>'+k+'</div>').join('');
 el('provenance').innerHTML='<h3>记录依据</h3>'+[P.scope,P.disclosure,...P.notes].map(s=>'<p>'+esc(s)+'</p>').join('')+'<p class="dim">导出的 JSON 只含文字记录和关联信息，图片、声音、预览与工程附件单独内嵌在网页中。</p>';
 $('footer span').textContent=P.title+' · 制作回放';
 if(!filenames.length){$('.filebox').hidden=true;$('.sidebottom [data-tab="files"]').innerHTML=icon('folder')+'数据与来源';$('[data-view="files"] h2').textContent='数据与来源'}
 else chooseFile(0);
 const target=AUDIO_DEMO?.id||M.items.find(a=>a.plot)?.id;
 if(target){
  const link=document.createElement('button');link.className='soft';link.dataset.jump=target;link.textContent='听声音、看声谱　#'+pad(target);$('.buttons').prepend(link)
 }
 buildLog();view('log',false);
}
mount();

