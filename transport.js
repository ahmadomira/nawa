'use strict';
// Own the requested time until the full track has actually started there.
// A paused or loading media element may still report its previous position.
function createSongTimeline(media,refresh,failed){
 let target=null,tries=0,starting=false;
 function reset(){target=null;tries=0;starting=false}
 function duration(){return Number.isFinite(media.duration)&&media.duration>0?media.duration:0}
 function position(){return target??(media.currentTime||0)}
 function write(){
  if(target===null||media.readyState===0)return;
  if(duration())target=Math.min(target,duration());
  if(Math.abs(media.currentTime-target)<.001&&!media.seeking)return;
  tries++;
  try{media.currentTime=target}catch{/* Try again after the track has loaded. */}
 }
 function seek(seconds){
  if(!Number.isFinite(seconds))return;
  target=Math.max(0,seconds);tries=0;
  write();
 }
 function check(e){
  if(e.type==='playing')starting=false;
  if(target===null||media.readyState===0||media.seeking)return;
  const delta=media.currentTime-target;
  if(delta>=-.04&&delta<(media.paused ? .04 : .5)){
   if(!media.paused&&!starting)reset();
  }else if(tries<4)write();
  else if(!media.paused&&!starting){
   // Do not play from zero if a browser refuses a seek.
   media.pause();tries=0;failed();
  }
  refresh();
 }
 function preparePlay(){
  if((media.ended&&target===null)||(duration()&&position()>=duration()))seek(0);
  else if(target===null&&media.currentTime>0)seek(media.currentTime);
  starting=true;
  if(target!==null&&!media.seeking)write();
 }
 for(const event of ['loadedmetadata','canplay','playing','seeked','timeupdate'])media.addEventListener(event,check);
 media.addEventListener('ended',()=>{if(media.ended)reset()});
 return {reset,duration,position,seek,preparePlay};
}

// Give an entire touch gesture to the user. Music progress events must never
// move the thumb under a finger. Keep native input for keyboards and VoiceOver.
function bindTimeline(range,begin,preview,commit){
 let pointer=null;
 const valueAt=e=>{
  const rect=range.getBoundingClientRect(),radius=10;
  const f=(e.clientX-rect.left-radius)/Math.max(1,rect.width-2*radius);
  return Math.min(1,Math.max(0,f))*Number(range.max);
 };
 range.onpointerdown=e=>{
  if(range.disabled||pointer!==null||e.isPrimary===false||e.button>0)return;
  try{range.setPointerCapture(e.pointerId)}catch{return}
  e.preventDefault();
  pointer=e.pointerId;
  begin();preview(valueAt(e));
 };
 range.onpointermove=e=>{if(pointer===e.pointerId)preview(valueAt(e))};
 range.onpointerup=e=>{
  if(pointer!==e.pointerId)return;
  preview(valueAt(e));pointer=null;commit();
 };
 range.onpointercancel=range.onlostpointercapture=e=>{
  if(pointer!==e.pointerId)return;
  pointer=null;commit();
 };
 range.oninput=()=>{
  if(pointer!==null||range.disabled)return;
  const time=Number(range.value);
  begin();preview(time);commit();
 };
}
