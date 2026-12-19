'use strict';
// Practice uses a separate player. All adjustments are in ms of the original recording.
const LineClips=(()=>{
 const controls={
  start:{min:-400,max:400,step:10,initial:-100},
  end:{min:-400,max:400,step:10,initial:-100},
  fade:{min:0,max:30,step:1,initial:5}
 };
 const original={start:0,end:0,fade:0};
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 function settings(saved){
  const next={};
  for(const [key,c] of Object.entries(controls)){
   const n=saved?.[key];
   next[key]=Number.isFinite(n)?clamp(Math.round(n/c.step)*c.step,c.min,c.max):c.initial;
  }
  return next;
 }
 function bounds(line,config,duration){
  const last=Number.isFinite(duration)&&duration>0?duration:Infinity;
  const min=Math.min(.06,line.end-line.start,last);
  const start=clamp(line.start+config.start/1000,0,last-min);
  const end=clamp(line.end+config.end/1000,start+min,last);
  return {start,end,fade:Math.min(config.fade/1000,(end-start)/2)};
 }

 // Decode just the current song. An in-memory PCM clip ends at the actual cut
 // even on busy frames, and the media element keeps its pitch at slower speeds.
 function cut(buffer,part){
  const rate=buffer.sampleRate,channels=Math.min(buffer.numberOfChannels,2);
  // Keep half-frame ties consistent when both edges move by the same amount.
  const frame=t=>Math.round(Math.round(t*1e6)*rate/1e6);
  const first=frame(part.start);
  const count=Math.min(buffer.length,frame(part.end))-first;
  const fade=Math.min(Math.floor(count/2),Math.round(part.fade*rate));
  if(count<1||count>rate*30||!channels)return null;
  const stride=channels*2,bytes=count*stride;
  const data=new ArrayBuffer(44+bytes),view=new DataView(data);
  const word=(i,n)=>view.setUint16(i,n,true);
  const size=(i,n)=>view.setUint32(i,n,true);
  const tag=(i,s)=>{for(let j=0;j<s.length;j++)view.setUint8(i+j,s.charCodeAt(j))};
  tag(0,'RIFF');size(4,bytes+36);tag(8,'WAVE');tag(12,'fmt ');size(16,16);
  word(20,1);word(22,channels);size(24,rate);size(28,rate*stride);
  word(32,stride);word(34,16);tag(36,'data');size(40,bytes);
  for(let ch=0;ch<channels;ch++){
   const samples=buffer.getChannelData(ch);
   for(let i=0,offset=44+ch*2;i<count;i++,offset+=stride){
    const scale=fade?Math.min(fade,i,count-1-i)/fade:1;
    const value=Math.round(samples[first+i]*32768*scale);
    view.setInt16(offset,clamp(value,-32768,32767),true);
   }
  }
  return new Blob([data],{type:'audio/wav'});
 }
 return {settings,controls,original,bounds,cut};
})();

function createPracticePlayer(media,notify,done,failed){
 let source=null,decoded=null,clipURL='',state=null,repeatTimer=null,raf=0,decodeJob=0;
 let availability='empty';
 function load(blob,duration){
  if(source===blob||(blob&&(!Number.isFinite(duration)||duration<=0)))return;
  source=blob;decoded=null;
  const job=++decodeJob;
  availability=blob?'seek':'empty';
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  // Bound memory use for very long recordings. The seek fallback also works
  // immediately while a newly selected recording is still decoding.
  if(!blob||!Offline||duration>330||blob.size>25*1024*1024)return;
  availability='loading';
  (async()=>{
   try{
    const bytes=await blob.arrayBuffer();
    if(job!==decodeJob)return;
    const ctx=new Offline(2,1,44100);
    const buffer=await ctx.decodeAudioData(bytes);
    if(job!==decodeJob)return;
    if(Math.abs(buffer.duration-duration)<0.25)decoded=buffer;
   }catch{/* An unreliably decoded recording can still play by seeking. */}
   if(job===decodeJob){availability=decoded?'ready':'seek';notify()}
  })();
 }
 function position(){
  if(!state)return null;
  if(repeatTimer!==null)return state.end;
  return Math.min(state.end,Math.max(state.start,(state.sliced?state.start:0)+media.currentTime));
 }
 function playing(){return !!state&&(!media.paused||repeatTimer!==null)}
 function clear(){
  state=null;clearTimeout(repeatTimer);repeatTimer=null;
  cancelAnimationFrame(raf);
  media.pause();media.removeAttribute('src');media.load();
  if(clipURL){URL.revokeObjectURL(clipURL);clipURL=''}
 }
 function stop(){
  if(!state)return;
  const old=state,time=position();
  clear();done(old,time,false);
 }
 function error(item){
  if(state!==item)return;
  clear();failed(item);
 }
 function resume(){
  const item=state;
  if(!item||repeatTimer!==null)return;
  media.defaultPlaybackRate=media.playbackRate=item.speed;
  media.preservesPitch=true;
  media.play().catch(e=>{if(e.name!=='AbortError')error(item)});
  notify();
 }
 function restart(){
  if(!state)return;
  media.currentTime=state.sliced?0:state.start;
  resume();
 }
 function scheduleRepeat(item){
  clearTimeout(repeatTimer);
  const remaining=Math.max(0,item.gap*1000-(performance.now()-item.waitStart));
  repeatTimer=setTimeout(()=>{
   repeatTimer=null;
   if(state===item)restart();
  },remaining);
 }
 function setGap(seconds){
  if(!state||state.preview||state.gap===seconds)return;
  state.gap=seconds;
  // Changing the pause mid-wait counts the time already spent waiting.
  if(repeatTimer!==null)scheduleRepeat(state);
 }
 function finish(){
  if(!state||repeatTimer!==null)return;
  const item=state;
  media.pause();cancelAnimationFrame(raf);
  item.completed++;
  if(--item.remaining>0){
   item.waitStart=performance.now();
   scheduleRepeat(item);
   notify();
  }else{
   clear();done(item,item.end,true);
  }
 }
 function update(){
  if(!state||repeatTimer!==null)return;
  if(!state.sliced&&!media.seeking&&media.currentTime>=state.end-.008){finish();return}
  notify();
 }
 function tick(){
  cancelAnimationFrame(raf);update();
  if(state&&!media.paused)raf=requestAnimationFrame(tick);
 }
 media.addEventListener('play',tick);
 media.addEventListener('loadedmetadata',()=>{
  if(state&&!state.sliced&&Math.abs(media.currentTime-state.start)>.25)media.currentTime=state.start;
 });
 media.addEventListener('pause',notify);
 media.addEventListener('timeupdate',update);
 media.addEventListener('ended',()=>{if(media.ended)finish()});
 function start(item,trackURL){
  if(state)clear();
  const clip=decoded?LineClips.cut(decoded,item):null;
  if(clip)clipURL=URL.createObjectURL(clip);
  state={...item,sliced:!!clip,completed:0};
  media.src=clipURL||trackURL;
  if(!clip)media.currentTime=item.start;
  resume();
 }
 function plays(total){
  if(!state||state.preview)return;
  // Count passes already completed. Never cut the current pass short.
  const waiting=repeatTimer!==null;
  state.remaining=Math.max(waiting?0:1,total-state.completed);
  if(!state.remaining){
   const item=state;
   clear();done(item,item.end,true);
  }else notify();
 }
 function speed(value){
  if(state){state.speed=value;media.defaultPlaybackRate=media.playbackRate=value}
 }
 return {load,start,stop,speed,plays,setGap,position,playing,get active(){return state},get availability(){return availability}};
}
