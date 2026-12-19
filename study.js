'use strict';
// The recording language belongs to the file. The study language belongs to the learner.
const Study=(()=>{
 const targets=['ar','en','ru'];
 const source=s=>s?.metadata.version===2?s.metadata.source:'ar';
 const text=l=>l.text??l.ar;
 function options(s){
  if(!s)return targets;
  if(source(s)!=='ar')return [source(s)];
  return targets; // Version 1 validates both translations on every line.
 }
 function target(s,preferred){
  const valid=options(s);
  return valid.includes(preferred)?preferred:valid[0];
 }
 function fields(s,l,lang){
  const original=source(s)===lang;
  const entry=s.study?.[lang]?.entries?.[l.key];
  const lesson=original?text(l):s.translations[l.key][lang];
  const arabic=original?s.translations[l.key].ar:text(l);
  // Older packages may carry English respellings in either field. Keep them intact on export.
  const reading=lang==='ru'?(entry?.reading||s.pronunciation?.[l.key]?.ar||''):'';
  return {lesson,arabic,entry,reading,original};
 }
 function matches(a,b){
  return a.metadata.id===b.metadata.id&&source(a)===source(b)&&a.lyrics.length===b.lyrics.length&&
   a.lyrics.every((l,i)=>{
    const n=b.lyrics[i];
    return n.key===l.key&&text(n)===text(l)&&targets.every(c=>a.translations[l.key]?.[c]===b.translations[n.key]?.[c]);
   });
 }
 function merge(a,b){
  return {...a,study:{...a.study,...b.study},metadata:{...a.metadata,
   ...(b.metadata.artistAr?{artistAr:b.metadata.artistAr}:{}),
   ...(b.metadata.artistEn&&!a.metadata.artistEn?{artistEn:b.metadata.artistEn}:{}),
   ...(b.metadata.nameEn&&!a.metadata.nameEn?{nameEn:b.metadata.nameEn}:{})},
   lyrics:a.lyrics.map((l,i)=>b.lyrics[i].sectionAr?{...l,sectionAr:b.lyrics[i].sectionAr}:l)};
 }
 return {target,source,text,fields,options,matches,merge};
})();

// Only local system voices may receive the text. A packaged MP3 is the offline fallback.
function createReaderVoice(win,player,notify,missing){
 let synth;
 let current=null,clipURL=null;
 function stop(){
  const item=current;
  if(!item)return;
  current=null;
  if(item.utterance){item.utterance.onend=item.utterance.onerror=null;synth.cancel()}
  if(clipURL){
   player.onended=player.onerror=null;player.pause();player.removeAttribute('src');player.load();
   URL.revokeObjectURL(clipURL);clipURL=null;
  }
  notify();
 }
 function start(item){
  stop();
  current=item;
  const finish=()=>{if(current===item)stop()};
  const failed=()=>{if(current===item){stop();missing()}};
  const recorded=()=>{
   if(current!==item||clipURL)return;
   if(!item.voice){failed();return}
   try{
    const bytes=Uint8Array.from(atob(item.voice),c=>c.charCodeAt(0));
    clipURL=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
    player.onended=finish;player.onerror=failed;
    player.src=clipURL;player.playbackRate=item.speed;player.preservesPitch=true;
    player.play().catch(failed);
   }catch{failed()}
  };
  notify();
  if(item.preferPack&&item.voice){recorded();return}
  try{
   synth=win.speechSynthesis;
   const voices=(synth?.getVoices()||[]).filter(v=>v.localService===true&&v.lang.toLowerCase().split(/[-_]/)[0]===item.lang);
   const v=voices.find(v=>v.lang.toLowerCase()===(item.lang==='en'?'en-us':'ru-ru'))||voices[0];
   if(!v||!win.SpeechSynthesisUtterance){recorded();return}
   const speech=new win.SpeechSynthesisUtterance(item.text);
   item.utterance=speech;speech.voice=v;speech.lang=v.lang;speech.rate=item.speed;
   speech.onend=finish;speech.onerror=()=>{speech.onend=null;recorded()};
   synth.speak(speech);
  }catch{recorded()}
 }
 return {stop,start,get active(){return current}};
}

const readingGuides={
 en:[
 ['p / b','park · bark','أغلق الشفتين ثم أطلق هواءً خفيفًا في أول park. في bark يبدأ الصوت باهتزاز الحنجرة. جرّب وضع يدك أمام فمك.'],
 ['v / f','very · ferry','المس الشفة السفلى بالأسنان العليا. أضف اهتزازًا في very، واكتفِ بمرور الهواء في ferry.'],
 ['th','think · this','ضع طرف اللسان بين الأسنان برفق. مرّر الهواء في think، وأضف اهتزاز الحنجرة في this.'],
 ['i / ee','ship · sheep','في ship استرخِ وافتح الفم قليلًا. في sheep ارفع اللسان أكثر وأطِل الصوت. يختلف شكل الفم أيضًا.'],
 ['a / e','bad · bed','افتح الفم أكثر عند نطق bad. قارنها مع bed مع إبقاء اللسان في مقدمة الفم.'],
 ['-ed','worked · lived · wanted','قارن النهاية المهموسة في worked بالنهاية المجهورة في lived. بعد t أو d تضيف النهاية مقطعًا قصيرًا كما في wanted.'],
 ['-s','hopes · dreams · wishes','قارن بين نهاية hopes المهموسة ونهاية dreams المجهورة. في wishes تضيف النهاية مقطعًا كاملًا.'],
 ['ə','about · to','الحركة الأولى في about قصيرة ومحايدة. قد تسمع حركة شبيهة بها في to عندما لا تكون الكلمة منبورة.'],
 ['I’d · I’ve','I’d go · I’ve gone','في المثال الأول اختُصرت I would إلى I’d. في الثاني اختُصرت I have إلى I’ve. ركّز على آخر صوت.'],
 ['Linking','hold on · slip up','إذا انتهت الكلمة بصامت وبدأت التالية بحركة، فجرّب وصل الصوتين كأنهما في كلمة واحدة.']
 ],
 ru:[
 ['ы / и','быть · бить','لنطق ы اسحب وسط اللسان قليلًا إلى الخلف. قبل и يلين الصامت في كثير من الكلمات.'],
 ['о / а','вода́ · во́ды','علامة ´ تدل على النبر. في вода́ يقترب صوت о الأول من الألف القصيرة. في во́ды تسمعه واضحًا.'],
 ['ь','брат · брать','العلامة اللينة لا تضيف مقطعًا. ارفع وسط اللسان نحو الحنك في نهاية брать.'],
 ['ш / щ','шёл · щи','قارن بين الشين المفخّمة في шёл والشين الأطول والألين في щи.']
 ]
};
