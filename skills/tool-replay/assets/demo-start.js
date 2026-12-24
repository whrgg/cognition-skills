function mountCaseInline(host,r){
 const media=M.items.filter(x=>x.id===r.id);
 if(r.inline?.source)inlineNote(host,r.inline.source);
 const shots=media.filter(x=>x.type==='image');
 if(shots.length){
  const thumbs=document.createElement('div');thumbs.className='thumbs';
  for(const a of shots){
   const b=document.createElement('button'),pic=document.createElement('img'),txt=document.createElement('span');
   pic.src=a.src;pic.alt=a.label;pic.loading='lazy';txt.textContent=a.label+' · 放大';b.dataset.img=a.key;b.append(pic,txt);thumbs.append(b)
  }
  host.append(thumbs)
 }
 const audio=media.filter(x=>x.type==='audio');
 audio.forEach(a=>{
  const n=document.createElement('div');host.append(n);
  if(a.plot&&a.src.startsWith('data:audio/mpeg;')){
   window.attachWavePlayer(n,{src:a.src,label:a.label,start:a.start,duration:0});
   n.querySelector('.iw-head span').textContent='附带的 MP3 · 图表为本次复算'
  }else{
   const label=document.createElement('label'),player=document.createElement('audio');
   label.textContent=a.label;player.controls=true;player.preload='none';player.src=a.src;label.append(player);n.append(label)
  }
 });
 if(AUDIO_DEMO?.id===r.id)placeExperiment(host,AUDIO_DEMO,RECOGNITION,{context:r.inline?.experiment||'本次补做的声音实验，使用随本条提供的切片。原始回传见上方。'});
 if(VIDEO&&r.frame!=null){
  const block=foldAt(host,'核对这一条对应的画面 · 第 '+r.frame+' 帧');
  let video;
  block.parentElement.addEventListener('toggle',()=>{
   if(video||!block.parentElement.open)return;
   video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';
   const b=atob(VIDEO),bytes=Uint8Array.from(b,c=>c.charCodeAt(0));
   video.src=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
   const time=inlineNote(block,'');
   video.addEventListener('loadedmetadata',()=>{video.currentTime=(r.frame+.15)/T.fps});
   video.addEventListener('timeupdate',()=>{const f=Math.min(T.total-1,Math.floor(video.currentTime*T.fps+.000001)),cue=T.cues.find(c=>c.start<=f&&f<c.end);
    time.textContent='成片预览　'+f+' 帧　·　'+video.currentTime.toFixed(3)+' 秒　'+(cue?cue.text:'')});
   block.prepend(video)
  })
 }
}
