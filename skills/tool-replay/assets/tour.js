const itinerary=typeof P!=='undefined'?P.tour:[2,3,4,5,6,7,12,13,15,17,23,26,32,34,41,46,51,52,53,56,58,61,63];
let tourN=-1,tourAuto=false,tourTimer=0;
const guide=el('guide');
function scheduleTour(){
 clearTimeout(tourTimer);
 if(tourAuto&&tourN<itinerary.length-1)tourTimer=setTimeout(()=>moveTour(1),16000);
 else tourAuto=false;
 el('tourAuto').textContent=tourAuto?'暂停':'自动';
 el('tourAuto').setAttribute('aria-pressed',tourAuto)
}
function endTour(){tourAuto=false;clearTimeout(tourTimer);tourN=-1;guide.hidden=true;document.body.classList.remove('walk');$$('.walk-current').forEach(n=>n.classList.remove('walk-current'))}
function showStep(n){
 if(n<0||n>=itinerary.length){endTour();return}
 pauseAll();tourN=n;const id=itinerary[n],r=E[id-1];
 guide.hidden=false;document.body.classList.add('walk');$$('.walk-current').forEach(n=>n.classList.remove('walk-current'));
 const here=el('e'+id);here.classList.add('walk-current');jump(id);
 el('tourPos').textContent=(n+1)+' / '+itinerary.length;
 el('tourTitle').textContent='#'+pad(id)+'　'+r.title;
 el('tourNext').textContent=n===itinerary.length-1?'结束':'下一条 →';
 el('tourPrev').disabled=n===0;
 el('tourLine').style.width=(100*(n+1)/itinerary.length)+'%';
 scheduleTour()
}
function moveTour(inc){showStep(tourN+inc)}
el('tour').onclick=()=>{reset();tourAuto=false;showStep(0)};
el('tourPrev').onclick=()=>moveTour(-1);
el('tourNext').onclick=()=>moveTour(1);
el('tourAuto').onclick=()=>{tourAuto=!tourAuto;scheduleTour()};
el('tourStop').onclick=endTour;
document.addEventListener('click',e=>{
 if(tourN<0||guide.contains(e.target))return;
 if(e.target.closest('[data-jump],[data-sec],[data-tab],[data-file],[data-watch],[data-seek],[data-filter],#expand,#query')){endTour();return}
 if(tourAuto&&e.target.closest('button,summary,input,select,audio,video,canvas')){tourAuto=false;scheduleTour()}
},true);
document.addEventListener('keydown',e=>{
 if(tourN<0||el('modal').open||e.target.closest('input,textarea,select,audio,video'))return;
 if(e.key==='Escape')endTour();
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();moveTour(e.key==='ArrowRight'?1:-1)}
});
