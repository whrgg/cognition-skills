const inlineLabs=new Map();
function inlinePause(outer){
 for(const [node,api] of inlineLabs)if(!outer||outer.contains(node))api.pause()
}
function deepBlock(r){
 const d=r.deep;
 if(!d)return '';
 return '<details class="tech-detail"><summary>展开命令解释<span>'+esc(d.question)+'</span></summary><dl>'+
 [['input','输入'],['process','处理'],['output','结果'],['check','验证'],['limit','局限']].filter(([k])=>d[k]).map(([k,s])=>'<div><dt>'+s+'</dt><dd>'+esc(d[k])+'</dd></div>').join('')+'</dl></details>'
}
function inlinePair(r){
 const spec=r.inline||{},first=spec.command||r.request,answer=spec.response||packet(r);
 const name=typeof recon!=='undefined'&&recon?['处理依据','可核对结果']:['调用参数','工具回传'];
 function half(out,short,full){
  const v=out?1:0,diff=full&&short!==full,notes=out?r.deep?.output:r.explain||r.deep?.input;
  return '<section class="callbox '+(out?'callret':'callreq')+'"><div class="callbar"><b>'+name[v]+'</b>'+
   (diff?'<button class="cmode" data-mode="short" aria-pressed="true">'+(out?'关键字段':'参数还原')+'</button>':'')+
   '<button class="cmode" data-mode="raw" aria-pressed="'+!diff+'">原文</button>'+
   (notes?'<button class="cmode" data-mode="note" aria-pressed="false">中文</button>':'')+
   '<button data-copy="'+r.id+'" data-out="'+v+'" aria-label="复制脱敏原文">'+icon('copy')+'复制原文</button></div>'+
   (diff?'<pre data-choice="short">'+esc(short)+'</pre>':'')+'<pre data-choice="raw" '+(diff?'hidden':'')+'>'+esc(full)+'</pre>'+
   (notes?'<p data-choice="note" hidden>'+esc(notes)+'</p>':'')+
   (!out?deepBlock(r):'<div class="inlineResult"></div>')+'</section>'
 }
 return (first?half(false,first,r.request):deepBlock(r))+half(true,answer,packet(r))
}
function inlineNote(elm,txt,kind='ilabel'){
 const note=document.createElement('div'); note.className=kind;note.textContent=txt;elm.append(note);return note
}
function foldAt(elm,label,open=false){
 const fold=document.createElement('details'),head=document.createElement('summary'),child=document.createElement('div');
 fold.className='callfold';head.textContent=label;fold.open=open;fold.append(head,child);elm.append(fold);
 fold.addEventListener('toggle',()=>{if(!fold.open){inlinePause(fold);fold.querySelectorAll('audio,video').forEach(el=>el.pause())}});
 return child
}
function placeExperiment(parent,data,report,options={}){
 const node=options.fold?foldAt(parent,options.fold):document.createElement('div');
 if(!options.fold)parent.append(node);
 if(options.context)inlineNote(node,options.context,'ibelow');
 const lab=document.createElement('div');node.append(lab);
 const api=window.mountAudioLab(lab,data);inlineLabs.set(lab,api);
 lab.addEventListener('click',e=>{
  if(e.target.closest('button')){document.querySelectorAll('audio,video').forEach(a=>a.pause());for(const [k,v] of inlineLabs)if(k!==lab)v.pause()}
 },true);
 if(report){
  const det=foldAt(node,options.asrTitle||'补做识别 · 展开模型输入、正反转写和每一步文字候选',options.asrOpen||false);
  const host=document.createElement('div');det.append(host);
  window.showRecognition(host,report,options.hook||{});
  const entry=parent.closest('.entry');
  if(entry){
   const link=document.createElement('button');link.type='button';link.className='ireturn';
   link.textContent='#'+pad(entry.dataset.num)+'　回到本条请求 ↑';
   link.onclick=()=>{scrollToEl(entry);entry.querySelector('summary').focus({preventScroll:true})};
   det.append(link)
  }
 }
 return api
}
function mountInline(n,r){
 const host=n.querySelector('.inlineResult');
 if(!host||host.dataset.mounted)return;
 host.dataset.mounted='1';
 if(typeof projectProof==='function')projectProof(host,r);
 if(typeof mountCaseInline==='function')mountCaseInline(host,r);
 for(const [j,[code,first,last,title,desc]] of chains.entries()){
  if(r.id!==first&&r.id!==last)continue;
  const from=E[first-1],to=E[last-1],name=title?'　'+title:'';
  const list=foldAt(host,'追踪 '+code+name+'　·　#'+pad(first)+' 发起 → #'+pad(last)+' 回读');
  list.parentElement.dataset.job=j;
  if(desc)inlineNote(list,desc,'ibelow');
  const parts=[[first,'先收到任务号',packet(from)],[last,'带同一编号查询',to.request||'请求未保留'],[last,'这一次的结果',packet(to)]];
  for(const [id,label,value] of parts){
   const div=document.createElement('div');div.className='ijob';
   div.innerHTML='<button data-jump="'+id+'">#'+pad(id)+'　'+label+' ↗</button><pre>'+esc(value)+'</pre>';
   list.append(div)
  }
 }
 const bar=n.querySelector('.detail>.links');
 if(bar){const b=document.createElement('button');b.type='button';b.textContent='收起 #'+pad(r.id)+' ↑';b.className='shutcall';b.onclick=()=>{n.open=false;scrollToEl(n);n.querySelector('summary').focus({preventScroll:true})};bar.append(b)}
 if(r.inline?.next)inlineNote(n.querySelector('.callret').parentElement.querySelector('.receipt')||host,r.inline.next,'inext')
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-mode]');if(!b)return;
 const box=b.closest('.callbox');
 box.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x===b));
 box.querySelectorAll('[data-choice]').forEach(x=>x.hidden=x.dataset.choice!==b.dataset.mode);
});
document.addEventListener('toggle',e=>{
 const n=e.target;if(n.matches?.('.entry')&&!n.open)inlinePause(n)
},true);

document.addEventListener('click',e=>{
 const b=e.target.closest('[data-chain]');if(!b)return;
 const j=+b.dataset.chain,cur=b.closest('.entry'),id=cur?+cur.dataset.num:chains[j][1];
 if(tourN>=0)endTour();
 jump(id);
 const detail=el('e'+id).querySelector('[data-job="'+j+'"]');
 if(detail){detail.open=true;scrollToEl(detail);detail.querySelector('summary').focus({preventScroll:true})}
});
