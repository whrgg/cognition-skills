'use strict';
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q)), el=s=>document.getElementById(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), pad=(i,n=2)=>String(i).padStart(n,'0');
const paths={
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v6M12 7v.4',
 download:'M4 15v5h16v-5M12 3v12M7 10l5 5 5-5',
 play:'M6 3.5v17l14-8.5Z',
 fork:'M5 3v12q0 4 4 4h11m-4-4 4 4-4 4M5 12q0-6 6-6h8m-4-4 4 4-4 4',
 video:'M3 5h18v14H3z M10 9l5 3-5 3Z',
 folder:'M3 5h6l2 2h10v12H3ZM3 10h18',
 search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5.5 5.5 5',
 unfold:'M6 8l6-6 6 6M6 16l6 6 6-6',prev:'M5 5v14M19 5 9 12l10 7Z',
 next:'M19 5v14M5 5l10 7-10 7Z',chev:'m6 9 6 6 6-6',
 copy:'M9 9h12v12H9z M15 6V3H3v12h3',close:'M5 5l14 14M5 19 19 5',
 pause:'M8 5v14 M16 5v14',user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 arrow:'M4 12h16M14 6l6 6-6 6',file:'M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6m-6 4h4'
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='pause'?4:1.85)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
$$('i[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
const E=P.calls,scope=P.scope,groups=P.groups,rel=P.related_calls,kinds=[...new Set(E.map(x=>x.kind))],filenames=Object.keys(F),recon=P.mode==='steps',chains=P.chains;
const labels=recon?['依据','可核对的结果']:['发出请求','工具回传'];
let tab='log',filter='全部',selFile=0,toastTimer;
function toast(t){clearTimeout(toastTimer);el('toast').textContent=t;el('toast').classList.add('up');toastTimer=setTimeout(()=>el('toast').classList.remove('up'),2400)}
function save(name,content,mime){
 const href=URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'})),a=document.createElement('a');
 a.download=name;a.href=href;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),25000);
}
async function copy(str){
 try{await navigator.clipboard.writeText(str);toast('已复制节选')}catch{
 const tx=document.createElement('textarea');document.body.append(tx);tx.style='position:fixed;left:-100vw';tx.value=str;tx.select();
 try{toast(document.execCommand('copy')?'已复制节选':'请选择文本手动复制')}catch{toast('请选择文本手动复制')}tx.remove();
 }}
function scrollToEl(node){node.scrollIntoView({block:'start',behavior:'instant'})}
function pauseAll(except){inlinePause();$$('video,audio').forEach(a=>{if(a!==except&&!a.paused)a.pause()})}
document.addEventListener('play',e=>pauseAll(e.target),true);
function view(key,scroll=true){
 if(key!==tab)pauseAll();
 tab=key;
 $$('[data-view]').forEach(a=>a.hidden=a.dataset.view!==key);
 $$('.tabs button').forEach(a=>{const on=a.dataset.tab===key;a.classList.toggle('active',on);a.setAttribute('aria-pressed',String(on))});
 if(tab==='sync')initMovie();
 if(scroll)window.scrollTo(0,0);
 if(key==='log')activeSection()
}
const twoTime=s=>s?s.slice(11,19):'';
const spanTime=r=>{const s=(Date.parse(r.end)-Date.parse(r.start))/1000;return !Number.isFinite(s)||s<0?'':s>=60?Math.floor(s/60)+'分'+(s%60).toFixed(1)+'秒':s.toFixed(s<1?2:1)+' 秒'};
function groupTime(a,b){return a&&b?twoTime(a)+' – '+twoTime(b):''}
function mediaText(r){return [r.images?'图像 × '+r.images:'',r.audios?'音频 × '+r.audios:''].filter(Boolean).join(' · ')}
function packet(r){
 return [r.result,mediaText(r),r.meta].filter(Boolean).join('\n\n')||(recon?'只保留了制作依据。':'未提供返回文本。')
}
function box(r,out){
 const data=out?packet(r):r.request;
 return '<div class="rawbox '+(out?'reply':'')+'"><div class="rawbar"><i>'+(out?'←':'→')+'</i><b>'+(labels[+out])+'</b><small>已整理</small><button data-copy="'+r.id+'" data-out="'+Number(out)+'">'+icon('copy')+'复制</button></div><pre>'+esc(data)+'</pre></div>'
}
function tags(r){
 const issues=r.status==='异常';
 return '<span class="tag c'+kinds.indexOf(r.kind)%5+(issues?' red':'')+'">'+(issues?'异常':esc(r.kind))+'</span>'
}
function detail(r){
 const i=r.id,links=rel.filter(a=>a.includes(i)).map(a=>a[0]===i?a[1]:a[0]);
 let txt='<div class="route"><strong>'+esc(recon?'工程依据':P.actor)+'</strong> → <code>'+esc(r.tool)+'</code>'+(r.tool===r.name?'':'<span> / </span>'+esc(r.name))+'<small>'+groupTime(r.start,r.end)+'</small></div><p>'+esc(r.explain)+'</p>'+inlinePair(r);
 if(r.conclusion)txt+='<div class="receipt">'+esc(r.conclusion)+'</div>';
 txt+='<div class="links">';
 if(VIDEO&&r.frame!=null)txt+='<button data-seek="'+r.frame+'">查看第 '+r.frame+' 帧 ↗</button>';
 if(filenames.includes(r.file))txt+='<button data-file="'+filenames.indexOf(r.file)+'">查看 '+esc(r.file)+' ↗</button>';
 chains.forEach((ch,j)=>{if(ch[1]===i||ch[2]===i)txt+='<button data-chain="'+j+'">追踪 '+esc(ch[0])+' ↗</button>'});
 for(const x of links)txt+='<button data-jump="'+x+'">'+(x<i?'← 来源':'接着看')+' #'+pad(x)+' '+esc(E[x-1].name)+(x>i?' →':'')+'</button>';
 if(!links.includes(i+1)&&i<E.length)txt+='<button data-jump="'+(i+1)+'">下一条 #'+pad(i+1)+' →</button>';
 return txt+'</div>'
}
function row(r){
 const next=chains.find(c=>c[1]===r.id);
 const status=next?'<span class="pending resolved">'+(['等待','未回传','未知'].includes(E[next[2]-1].status)?'后续见':'结果见')+' #'+pad(next[2])+'</span>':(['等待','未回传','未知'].includes(r.status)?'<span class="pending">'+(r.status==='等待'?'待回读':r.status)+'</span>':'');
 return '<details class="entry" id="e'+r.id+'" data-num="'+r.id+'"><summary><span class="eid">#'+pad(r.id)+'</span>'+tags(r)+'<span class="etitle">'+esc(r.title)+status+'</span><span class="spacer"></span><span class="timer">'+esc(spanTime(r))+'</span><time class="stamp">'+twoTime(r.start)+'</time><span class="chev">'+icon('chev')+'</span></summary><div class="detail"></div></details>'
}
const promptBox='<div class="prompt"><span class="who">'+icon('user')+'任务</span><b>'+esc(P.user_request)+'</b></div>';
function matchType(r,t){return t==='全部'||r.kind===t||r.status===t}
const searchIndex=E.map(r=>('#'+pad(r.id)+' '+Object.values(r).concat(Object.values(r.deep||{}),Object.values(r.inline||{})).join(' ')).toLowerCase());
const entries=()=>$$('.entry:not([hidden])');
function buildLog(){
 el('sections').innerHTML=groups.map(([a,b,t],i)=>'<button data-sec="'+i+'"><span class="snum">'+pad(i+1)+'</span>'+esc(t)+'<small>'+(b-a+1)+'</small></button>').join('');
 el('filters').innerHTML=['全部',...kinds,...['异常','等待','未回传'].filter(t=>E.some(r=>r.status===t))].map(t=>'<button data-filter="'+esc(t)+'" class="'+(t==='异常'?'bad':'')+'">'+(t==='等待'?'异步发起':esc(t))+' <small>'+E.filter(r=>matchType(r,t)).length+'</small></button>').join('')+'<span class="dim" id="total" aria-live="polite"></span>';
 el('list').innerHTML=groups.map(([a,b,t],i)=>'<section class="group" id="g'+i+'"><div class="grouphead"><b>'+pad(i+1)+'</b><h2>'+esc(t)+'</h2><time>'+groupTime(E[a-1].start,E[b-1].end)+'</time></div>'+(i===0?promptBox:'')+E.slice(a-1,b).map(row).join('')+'</section>').join('')+'<div hidden class="empty">没有符合条件的通讯记录。<br><button class="textbtn" data-reset>清空筛选</button></div>';
 $$('.entry').forEach(n=>n.addEventListener('toggle',()=>{
  if(n.open)fill(n);else n.querySelectorAll('audio,video').forEach(a=>a.pause());
  expandState();
 }));
 const first=AUDIO_DEMO?.id||M.items.find(a=>a.plot)?.id||1;el('e'+first).open=true;fill(el('e'+first));applyFilter()
}
function fill(n){const d=n.querySelector('.detail');if(!d.childElementCount){const r=E[+n.dataset.num-1];d.innerHTML=detail(r);mountInline(n,r)}}
function applyFilter(){
 const q=el('query').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
 for(const r of E){const n=el('e'+r.id);n.hidden=!(matchType(r,filter)&&q.every(s=>searchIndex[r.id-1].includes(s)));if(n.hidden){inlinePause(n);n.querySelectorAll('audio,video').forEach(a=>a.pause())}}
 $$('.group').forEach((g,i)=>{const m=g.querySelectorAll('.entry:not([hidden])').length;g.hidden=!m;const b=$('[data-sec="'+i+'"]');b.disabled=!m;b.querySelector('small').textContent=m});
 $('.prompt').hidden=!P.user_request||!!q.length||filter!=='全部';
 $$('[data-filter]').forEach(b=>{const on=b.dataset.filter===filter;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
 const m=entries().length;
 el('total').textContent=m+' / '+E.length+' 条';$('.empty').hidden=!!m;el('expand').disabled=!m;expandState();activeSection();
}
function expandState(){const nodes=entries();$('#expand span').textContent=nodes.length&&nodes.every(n=>n.open)?'收起全部':'展开全部'}
function reset(){el('query').value='';filter='全部';applyFilter()}
function activeSection(){
 if(tab!=='log')return;
 const g=$$('.group:not([hidden])'),line=$('.top').offsetHeight+Math.min(innerHeight*.27,200);
 const a=window.innerHeight+window.scrollY>document.documentElement.scrollHeight-5?g.at(-1):g.filter(s=>s.getBoundingClientRect().top<=line).at(-1)||g[0];
 $$('[data-sec]').forEach((b,i)=>b.classList.toggle('active',a?.id==='g'+i));
}
function jump(id){
 pauseAll();view('log',false);
 const n=el('e'+id);if(n.hidden)reset();fill(n);n.open=true;scrollToEl(n);activeSection();
 n.querySelector('summary').focus({preventScroll:true});
}
el('query').oninput=applyFilter;
el('expand').onclick=()=>{const all=entries(),willOpen=all.some(n=>!n.open);for(const n of all){if(willOpen)fill(n);n.open=willOpen}expandState()};
el('topBtn').onclick=()=>window.scrollTo({top:0,behavior:'instant'});
window.addEventListener('scroll',activeSection,{passive:true});
el('export').onclick=()=>save('制作回放_'+E.length+'条.json',JSON.stringify(P,null,2),'application/json');
function chooseFile(i){
 selFile=i;const k=filenames[i];el('fileinfo').textContent=k+'　·　'+F[k].trimEnd().split('\n').length+' 行';
 el('source').textContent=F[k];el('source').scrollTop=0;el('source').scrollLeft=0;
 $$('#filesNav button').forEach((n,j)=>n.classList.toggle('filesel',i===j));
}
el('filesNav').innerHTML=filenames.map((k,i)=>'<button data-file="'+i+'" title="'+esc(k)+'">'+icon('file')+esc(k)+'</button>').join('');
el('savefile').onclick=()=>{const k=filenames[selFile];save(k.split('/').pop(),(k.endsWith('.srt')?'\ufeff':'')+F[k],'text/plain')};
function popup(title,body){
 pauseAll();
 el('inner').innerHTML='<div class="dialoghead"><b id="popTitle">'+esc(title)+'</b><button aria-label="关闭" data-close>'+icon('close')+'</button></div>'+body;
 el('modal').setAttribute('aria-labelledby','popTitle');el('modal').showModal();el('modal').scrollTop=0;
}
el('about').onclick=()=>popup('记录范围','<div class="popup"><p>'+esc(P.scope)+'</p><p>'+esc(P.disclosure)+'</p><p>导出 JSON 包含整理后的记录、解释和关联关系。媒体与工程附件只保留在网页里。</p><button class="soft" data-tab="files">查看工程与来源 ↗</button></div>');
$$('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
 if(b.hasAttribute('data-close')){b.closest('dialog').close();return}
 if('jump'in d||'tab'in d||'file'in d||'seek'in d)$$('dialog[open]').forEach(a=>a.close());
 if('tab'in d)view(d.tab);
 if('jump'in d)jump(+d.jump);
 if('sec'in d){const node=el('g'+d.sec);scrollToEl(node);activeSection()}
 if('filter'in d){filter=d.filter;applyFilter()}
 if('reset'in d)reset();
 if('copy'in d){const r=E[+d.copy-1];copy(+d.out?packet(r):r.request)}
 if('img'in d){const a=M.items[+d.img];popup(a.label,'<img class="fullshot" alt="'+esc(a.label)+'" src="'+a.src+'">')}
 if('file'in d){if(tab!=='files')view('files');chooseFile(+d.file);if(!b.closest('#filesNav')){const btn=$('#filesNav .filesel');el('filesNav').scrollLeft=btn.offsetLeft-18;scrollToEl($('.filebox'))}}
 if('watch'in d){view('sync');seek(+d.watch,true)}
 if('seek'in d){if(tab!=='sync')view('sync');seek(+d.seek);if(!b.closest('.examples'))scrollToEl($('.studio'))}
});
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey||e.target.matches('input,textarea,select,video,audio'))return;
 if(el('modal').open)return;
 if(e.key==='/'){e.preventDefault();if(tab!=='log')view('log');el('query').focus();scrollToEl($('.toolstrip'))}
 if(tab==='sync'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();seek(currentFrame+(e.key==='ArrowRight'?1:-1))}
});
function initCanvas(canvas,h){
 const w=Math.max(1,Math.floor(canvas.parentElement.getBoundingClientRect().width-(canvas.id==='strip'?2:0))),dpr=Math.min(3,window.devicePixelRatio||1);
 const rw=Math.round(w*dpr),rh=Math.round(h*dpr);
 if(canvas.width!==rw||canvas.height!==rh){canvas.width=rw;canvas.height=rh;canvas.style.width=w+'px';canvas.style.height=h+'px'}
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);return {w,h,c};
}
