'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const audio=$('#sound'),dialog=$('#sheet');
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(a,title,inner,cl='circle',attrs='')=>`<button type="button" class="${cl}" data-action="${html(a)}" title="${html(title)}" aria-label="${html(title)}" ${attrs}>${inner}</button>`;
const fold=(k,t,i,c)=>button(k,t,icon(i),c);
const standalone=location.protocol==='file:'||!!window.privateLibrary;
const storeName='nawa:v1:'+location.pathname.replace(/index\.html$/,'');
const defaults={ui:'ru',study:'ar',enView:'translated',ruView:'translated',voice:'device',language:'ru',pron:'cyr',mode:'listen',speed:'1',loops:'1',gap:'2',theme:'auto',follow:'yes',marks:{},last:'',positions:{}};
let prefs={...defaults};
try{Object.assign(prefs,JSON.parse(localStorage.getItem(storeName)||'{}'))}catch{}
prefs.clipSettings=LineClips.settings(prefs.clipSettings);
prefs.clipBySong=Object.fromEntries(Object.entries(prefs.clipBySong||{}).map(([id,c])=>[id,LineClips.settings(c)]));
let songs=[],song=null,db=null,page='text',filter=false,url='',toastTimer,marked=-1,frame,editing=null,offline=false;
const interfaceLanguages={ru:'Русский',en:'English',ar:'العربية'};
if(!['ar','en','ru'].includes(prefs.study))prefs.study='ar';
for(const key of ['enView','ruView'])if(!['guided','translated','solo','recall','hear'].includes(prefs[key]))prefs[key]='translated';
let langs,scripts;
function applyLanguage(){
 if(!Object.hasOwn(interfaceLanguages,prefs.ui))prefs.ui='ru';
 document.documentElement.lang=prefs.ui;document.documentElement.dir=prefs.ui==='ar'?'rtl':'ltr';
 document.title='Nawa · '+ui('title');
 langs={ru:'Русский',en:'English',both:ui('bothLanguages'),off:ui('hide')};
 scripts={cyr:ui('cyr'),lat:ui('lat'),both:ui('bothScripts'),off:ui('hide')};
}
function interfaceSwitch(){
 return Object.keys(interfaceLanguages).filter(k=>k!==prefs.ui).map(k=>button('switchUI:'+k,interfaceLanguages[k],interfaceLanguages[k],'switchUI','lang="'+k+'"')).join('');
}
const speedLabel=v=>(prefs.ui==='ru'?v.replace('.',','):v)+'×';
const displayName=m=>prefs.ui==='ar'?m.nameAr||m.title:prefs.ui==='en'?m.nameEn||m.name||m.title:m.name||m.title;
const artist=m=>prefs.ui==='ar'?m.artistAr||m.artistEn||m.artist:prefs.ui==='en'&&m.artistEn||m.artist;
const dialect=m=>m.version===2?languageName(m.source):localLabel(m.dialect,m.dialectEn);
applyLanguage();
const lines=()=>song?.lyrics||[];
const currentId=()=>song?.metadata.id;
function toast(message){let box=$('#notice');box.textContent=message;box.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.hidden=true,3700)}
function remember(){try{localStorage.setItem(storeName,JSON.stringify(prefs))}catch{}}
function dbOpen(){return new Promise((ok,fail)=>{
 const req=indexedDB.open(storeName,1);
 req.onupgradeneeded=()=>req.result.createObjectStore('songs',{keyPath:'metadata.id'});
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
})}
function dbOp(method,data){return new Promise((ok,fail)=>{
 if(!db)return ok();
 const tx=db.transaction('songs',method==='getAll'?'readonly':'readwrite');
 const r=tx.objectStore('songs')[method](data);
 tx.oncomplete=()=>ok(r.result);tx.onabort=()=>fail(tx.error);
})}
async function put(s){
 await dbOp('put',s);
 let i=songs.findIndex(x=>x.metadata.id===s.metadata.id);
 if(i===-1)songs.push(s);else songs[i]=s;
}
function applyTheme(){
 document.documentElement.dataset.theme=prefs.theme==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):prefs.theme;
}
function privacy(){
 const state=!db?ui('noStorage'):standalone?ui('local'):offline?ui('offline'):ui('preparing');
 return button('help',ui('storage'),icon('lock',15)+'<span>'+state+'</span>'+icon('right',14),'privacy')
}
function library(){
 return `<div class="railTitle"><h2>${ui('songs')}</h2><span>${songs.length}</span></div>
 ${songs.map((s,i)=>{const m=s.metadata;return button('song:'+i,displayName(m),
 `<span class="album">${landscape(m.art,true)}</span><span class="label"><strong>${html(displayName(m))}</strong><small>${html(artist(m))}</small></span>${s===song?icon('sync',19):''}`,'entry'+(s===song?' selected':''))}).join('')}
 ${button('import',ui('add'),icon('plus',18)+ui('add'),'add')}${driveButton()}
 <div class="spacer"></div>${privacy()}`
}
function rail(){
 $('#rail').innerHTML=`<div class="brand">${logo()}<div class="spacer"></div>${interfaceSwitch()}${fold('settings',ui('settings'),'sliders')}</div>`+library();
 $('#mobile').innerHTML=button('library',ui('songs'),logo()+icon('down',17),'brandbtn')+'<div class="spacer"></div>'+interfaceSwitch()+fold('settings',ui('settings'),'sliders');
}

const languageName=code=>ui('study'+code.toUpperCase());
const course=()=>Study.target(song,prefs.study);
const sourceLang=()=>Study.source(song);
const supportsReading=()=>!!song&&course()!=='ar'&&lines().some(l=>Study.fields(song,l,course()).reading);
const learningMode=()=>{
 const value=prefs[course()+'View'];
 return value==='guided'&&!supportsReading()?'translated':value;
};
function coursePicker(){
 const choices=Study.options(song);
 if(choices.length===1)return '<span class="fixedCourse">'+html(ui('studyOnly',languageName(choices[0])))+'</span>';
 return picker('study',ui('study'),Object.fromEntries(choices.map(k=>[k,languageName(k)])));
}
function studyModes(){
 const options={};
 if(supportsReading())options.guided=ui('guided');
 options.translated=ui('translated');
 options.solo=ui('only',languageName(course()));
 options.hear=ui('hearOnly');
 options.recall=ui('recall');
 return options;
}
function voiceButton(i){
 const title=ui('speech',languageName(course()));
 const active=spoken.active?.index===i;
 return button('say:'+i,active?ui('clipStop'):title,icon(active?'pause':'volume',18),
  'say'+(active?' lit':''),'aria-pressed="'+active+'"');
}
function updateVoice(){
 for(const el of $$('button.say')){
  const active=spoken.active?.index===Number(el.dataset.action.split(':')[1]);
  el.classList.toggle('lit',active);
  el.setAttribute('aria-pressed',String(active));el.innerHTML=icon(active?'pause':'volume',18);
  el.title=active?ui('clipStop'):ui('speech',languageName(course()));
  el.setAttribute('aria-label',el.title);
 }
}
function say(i){
 if(spoken.active?.index===i){spoken.stop();return}
 const lang=course(),l=lines()[i];
 if(lang==='ar'||!l)return;
 const data=Study.fields(song,l,lang);
 stop();
 spoken.start({index:i,text:data.lesson,lang,voice:data.entry?.voice,preferPack:prefs.voice==='included',speed:+prefs.speed});
}
function explainText(entry){return '<p lang="ar" dir="rtl">'+html(entry.ar)+'</p>'}
function studyLine(l,i){
 const lang=course(),mode=learningMode(),data=Study.fields(song,l,lang);
 const {lesson,arabic,entry,reading,original}=data;
 const timed=song.audio&&l.start!=null;
 const number=timed?icon('play',16,true):String(i+1).padStart(2,'0');
 const audioButton=button('line:'+i,(timed?ui('listenLine'):ui('openLine'))+(i+1),number,'number '+(timed?'listen':''));
 const bookmark=button('save:'+i,ui('saveLine')+(i+1),icon('saved',18,isSaved(i)), 'circle save '+(isSaved(i)?'lit':''),'aria-pressed="'+!!isSaved(i)+'"');
 const lessonText='<div class="targetText" lang="'+lang+'" dir="ltr">'+html(lesson)+'</div>';
 const familiar='<div class="nativeText" lang="ar" dir="rtl">'+html(arabic)+'</div>';
 const guide=reading?'<div dir="rtl" lang="ar" class="helpReading">'+html(reading)+'</div>':'';
 const hidden=['recall','hear','solo'].includes(mode);
 let main,extra='';
 switch(mode){
  case 'recall':main=familiar;extra=lessonText;break;
  case 'hear':main='';extra=lessonText+familiar;break;
  case 'solo':main=lessonText;extra=familiar;break;
  default:main=original?lessonText+(mode==='guided'?guide:'')+familiar:familiar+lessonText+(mode==='guided'?guide:'');
 }
 const revealLabel=ui(mode==='recall'?'answer':mode==='solo'?'meaning':'revealLine');
 const reveal=hidden?button('uncover:'+i,revealLabel,icon('down',15)+revealLabel,'uncover','aria-expanded="false" aria-controls="hiddenLine'+i+'"'):'';
 const note=entry?.ar?button('explain:'+i,ui('explain')+(i+1),icon('book',15)+'<bdi dir="ltr" lang="'+lang+'">'+html(entry.phrase||ui('notes'))+'</bdi>'+icon('down',13),'explain','aria-expanded="false"'):'';
 const actions='<div class="studyActions">'+note+(reading&&mode!=='guided'?button('read:'+i,ui('showReading'),ui('showReading'),'readAid','aria-expanded="false"'):'')+'</div>';
 const aids=actions+(reading&&mode!=='guided'?'<div class="soundAid" hidden>'+guide+'</div>':'');
 return `<article id="line${i}" data-i="${i}" class="line studyLine${i===marked?' current':''}">
 <div class="verse"><div class="listenStack">${song.audio?audioButton:''}${voiceButton(i)}</div><div class="words">${main}
 ${hidden?reveal+'<div class="answerRow" id="hiddenLine'+i+'" hidden>'+extra+aids+'</div>':aids}
 </div>${bookmark}</div>
 ${entry?.ar?'<div class="comment" hidden>'+explainText(entry)+'</div>':''}</article>`;
}
function studyPage(){
 const lang=course(),pack=song.study?.[lang],seen=new Set();
 if(page==='sounds'){
  const desc=lang==='en'?'الكتابة العربية تقريبية. نستخدم پ لصوت p، وڤ لصوت v، وگ لصوت g في go. استمع إلى السطر قبل قراءة الحروف، ثم جرّب تقليد الإيقاع. يتغيّر نطق بعض الكلمات في الغناء.':'استمع إلى النبرة وطول المقاطع قبل أن تقرأ. إذا ظهر رمز ´ فهو يدلّ على موضع النبر.';
  return '<section class="summary"><h2>'+ui('guide')+'</h2><p dir="rtl" lang="ar">'+desc+'</p><p>'+ui('voiceHelp')+'</p></section>'+
   readingGuides[lang].map(([key,examples,help])=>'<section class="detail lessonDetail"><h2 dir="ltr">'+html(key)+'</h2><bdi lang="'+lang+'" dir="ltr">'+html(examples)+'</bdi><p dir="rtl" lang="ar">'+html(help)+'</p></section>').join('');
 }
 const intro=pack?.summary?'<p lang="ar" dir="rtl">'+html(pack.summary)+'</p>':'';
 return '<section class="summary"><h2>'+ui('phrase')+'</h2>'+intro+'<p>'+ui('studyHints')+'</p></section>'+
 lines().map((l,i)=>{
  if(seen.has(l.key))return '';
  seen.add(l.key);
  const {entry,lesson,arabic}=Study.fields(song,l,lang);
  const jump=button('jump:'+i,ui('jump')+(i+1),ui('lineNo')+(i+1)+icon('right',14),'jump');
  return `<section class="detail lessonDetail"><div>${jump}${voiceButton(i)}</div><bdi lang="${lang}" dir="ltr">${html(entry?.phrase||lesson)}</bdi>
  ${entry?.ar?explainText(entry):'<p lang="ar" dir="rtl">'+html(arabic)+'</p>'}</section>`;
 }).join('');
}
function studySettings(){
 const courses=Object.fromEntries(Study.options(song).map(k=>[k,languageName(k)]));
 const selector=Object.keys(courses).length===1?'<small>'+ui('studyOnly',languageName(course()))+'</small>':group('study',ui('study'),courses);
 let result=selector+'<small>'+ui('learnHelp')+'</small>';
 if(course()==='ar')return result;
 return result+'<h3>'+ui('reading')+'</h3><div class="levels studyModes">'+
  Object.entries(studyModes()).map(([k,label])=>button('pref:'+course()+'View:'+k,label,label,'level'+(learningMode()===k?' chosen':''),'aria-pressed="'+(learningMode()===k)+'"')).join('')+
  '</div><small>'+ui('voiceHelp')+'</small>'+
  (song?.study?.[course()]&&lines().some(l=>song.study[course()].entries[l.key]?.voice)?
    group('voice',ui('spokenVoice'),{device:ui('device'),included:ui('included')}):'');
}


function lead(){
 if(!song){
  $('#hero').innerHTML=`<div class="welcome"><div class="cover">${landscape('dunes',true)}</div><h1>${ui('title')}</h1>
   <p>${ui('welcome')}</p><div class="chooseCourse">${coursePicker()}</div>
   ${button('import',ui('open'),icon('folder')+ui('chooseZip'),'primary')}
   <small>${ui('source')}</small>${driveButton()}
   ${button('help',ui('setup'),ui('install'),'link')}</div>`;
  return;
 }
 const m=song.metadata;
 $('#hero').innerHTML=`<div class="banner ${m.art==='night'?'night':''}">${landscape(m.art)}<div class="heading">
 <div class="over">${html(dialect(m))}</div>
 <h1>${html(displayName(m))}</h1><div class="sub">${html(artist(m))} ${displayName(m)===m.title?'':'<span>·</span> <bdi dir="auto">'+html(m.title)+'</bdi>'}</div>
 </div>${button('manage',ui('manage'),icon('more',22),'circle manage')}</div>`
}
function picker(k,label,values,value=prefs[k]){
 return `<label class="picker"><span>${label}</span><b>${html(value==="off"?label+ui('offSuffix'):values[value])}</b>${icon('down',14)}<select aria-label="${label}" data-pref="${k}">${Object.entries(values).map(([v,n])=>`<option value="${v}" ${value===v?'selected':''}>${n}</option>`).join('')}</select></label>`
}
function controls(){
 $('#switch').innerHTML=!song?'':`<div class="navrow">${Object.entries({text:ui('lyrics'),notes:ui(course()==='ar'?'notes':'phrase'),sounds:ui('sounds')}).map(([key,title])=>button('page:'+key,title,title,'tab '+(page===key?'on':''),'aria-pressed="'+(page===key)+'"')).join('')}
  <div class="spacer"></div>
  ${page==='text'?button('filter',ui('savedLines'),icon('saved',19,filter),'circle '+(filter?'lit':''),'aria-pressed="'+filter+'"'):''}</div>
  <div class="options">${coursePicker()}
  ${course()==='ar'?(page==='text'?picker('pron',ui('reading'),scripts):'')+picker('language',ui('translation'),langs):
   page==='text'?picker(course()+'View',ui('studyMode'),studyModes(),learningMode()):''}<div class="spacer"></div>
  ${page==='text'&&!song.audio?button('attach',ui('attach'),icon('plus',15)+'MP3','attach'):''}</div>`;
}
function bi(obj){
 return (prefs.language!=='en'?'<p lang="ru">'+html(obj.ru)+'</p>':'')+(['both','en'].includes(prefs.language)?'<p lang="en">'+html(obj.en)+'</p>':'')
}
function arText(ar){
 return [...ar].map(c=>{const n=sounds.findIndex(item=>item[0]===c);return n<0?html(c):`<span class="hot" data-action="sound:${n}">${c}</span>`}).join('')
}
function layer(obj,key,options,hiddenLabel,cls){
 const opt=prefs[key];
 const fragment=Object.keys(options).slice(0,2).filter(k=>opt==='both'||opt===k||(opt==='off'&&k===(key==='pron'?'cyr':'ru'))).map(k=>`<span class="${cls} ${k}" lang="${k==='lat'?'ar-Latn':k==='cyr'?'ar-Cyrl':k}">${html(obj[k])}</span>`).join('');
 return opt==='off'?button('reveal',hiddenLabel,`<span>${hiddenLabel}</span><span hidden>${fragment}</span>`,'reveal'):fragment;
}
function isSaved(i){return prefs.marks[currentId()]?.includes(i)}
function lineHTML(l,i){
 if(course()!=='ar')return studyLine(l,i);
 const markedText=!!isSaved(i),note=song.notes[l.note],timed=song.audio&&l.start!=null;
 const handle=timed?icon('play',16,true):String(i+1).padStart(2,'0');
 return `<article id="line${i}" data-i="${i}" class="line${i===marked?' current':''}">
 <div class="verse">
 ${button('line:'+i,(timed?ui('listenLine'):ui('openLine'))+(i+1),handle,'number '+(timed?'listen':''))}
 <div class="words"><div class="arabic" dir="rtl" lang="ar">${arText(l.ar)}</div>
 ${layer(song.pronunciation[l.key],'pron',scripts,ui('reading'),'phon')}
 ${layer(song.translations[l.key],'language',langs,ui('translation'),'trans')}
 ${note?button('explain:'+i,ui('explain')+(i+1),icon('book',15)+'<bdi dir="rtl" lang="ar">'+html(note.phrase)+'</bdi>'+icon('down',12),'explain','aria-expanded="false"'):''}
 </div>
 ${button('save:'+i,ui('saveLine')+(i+1),icon('saved',18,markedText),'circle save '+(markedText?'lit':''),'aria-pressed="'+markedText+'"')}</div>
 ${note?`<div class="comment" hidden>${bi(note)}</div>`:''}</article>`
}
function renderContent(){
 const box=$('#content');box.innerHTML='';if(!song)return;
 if(page==='text'){
  let out=filter?'<h3>'+ui('saved')+'</h3>':'',count=0;
  if(course()!=='ar'&&!filter)out+='<div class="listenKey">'+(song.audio?icon('play',13,true)+html(ui('originalTrack',languageName(sourceLang())))+'<i></i>':'')+icon('volume',16)+html(ui('speech',languageName(course())))+'</div>';
  lines().forEach((l,i)=>{
   if(filter&&!isSaved(i))return;
   const heading=prefs.ui==='ar'&&l.sectionAr||localLabel(l.section||'',l.sectionEn);
   if(!filter&&heading)out+='<h3>'+html(heading)+'</h3>';
   out+=lineHTML(l,i);count++;
  });
  box.innerHTML=count?out:'<div class="empty">'+ui('saveHint')+'<br>'+button('filter',ui('showAll'),ui('all'),'link')+'</div>';
 }else if(course()!=='ar'){box.innerHTML=studyPage()}else if(page==='notes'){
  const seen=new Set();
  box.innerHTML='<section class="summary"><h2>'+ui('about')+'</h2>'+bi(song.metadata.summary)+'</section>'+lines().map((l,i)=>{
   if(!l.note||seen.has(l.note))return '';
   seen.add(l.note);const n=song.notes[l.note];
   return `<section class="detail">${button('jump:'+i,ui('jump')+(i+1),ui('lineNo')+(i+1)+icon('right',14),'jump')}<bdi lang="ar" dir="rtl">${html(n.phrase)}</bdi>${bi(n)}</section>`
  }).join('')
 }else{
  box.innerHTML=`<section class="summary"><h2>${ui('guide')}</h2>${bi({
    ru:'В кириллице ударение отмечено знаком ´, длина гласной знаком ː. В латинице длинные гласные отмечены чертой (ā, ī, ū, ē, ō). Двойной согласный задержите чуть дольше. Нажмите на подчёркнутую букву в тексте, чтобы открыть подсказку.',
    en:'Cyrillic marks stress with ´ and vowel length with ː. A bar marks long vowels in Latin script (ā, ī, ū, ē, ō). Hold doubled consonants a little longer. Tap an underlined Arabic letter for help.'})}
    <strong>${html(dialect(song.metadata))}</strong>${song.metadata.verified===true?'':bi({ru:'Предварительное чтение по тексту. Произношение в песне может отличаться.',en:'The guide is based on the written lyrics. The sung pronunciation may differ.'})}</section>
   <div class="soundlist">${sounds.map((a,i)=>button('sound:'+i,a[0]+' · '+a[1],`<b lang="ar">${a[0]}</b><span>${a[0]==='ه'?ui('breath'):a[2]} · ${a[1]}</span>${icon('right',16)}`,'sounditem')).join('')}</div>`
 }
}
function draw(){applyTheme();rail();lead();controls();renderContent();player()}
function showSheet(title,body){
 dialog.innerHTML=`<div class="sheethead"><h2 id="sheetTitle">${html(title)}</h2>${fold('close',ui('close'),'close')}</div><div class="sheetbody">${body}</div>`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function soundDetail(i){
 const a=sounds[i],index=lines().findIndex(l=>l.ar.includes(a[0]));
 const custom=song.metadata.sounds?.[a[0]];
 showSheet(ui('pronunciation'),`<div class="letter"><b lang="ar">${a[0]}</b><strong>${a[0]==='ه'?ui('breath'):a[2]} · ${a[1]}</strong><bdi dir="rtl" lang="ar">${a[5]}</bdi></div>${bi({ru:a[3],en:a[4]})}
 ${custom?'<h3>'+html(dialect(song.metadata))+'</h3>'+bi(custom):''}
 ${index>=0?`<h3>${ui('inSong')}</h3><div lang="ar" dir="rtl" class="arabic">${html(lines()[index].ar)}</div>${button('example:'+index,ui('example'),song.audio&&lines()[index].start!=null?icon('play',15,true)+ui('playExample'):ui('goTo'),'primary')}`:''}`);
}
function group(key,title,choices){
 return `<div class="field"><strong>${title}</strong><div class="seg" role="group" aria-label="${title}">${Object.entries(choices).sort((a,b)=>key==='speed'?Number(a[0])-Number(b[0]):0).map(([v,label])=>button('pref:'+key+':'+v,label,label,prefs[key]===v?'chosen':'','aria-pressed="'+(prefs[key]===v)+'"'+(key==='ui'?' lang="'+v+'"':''))).join('')}</div></div>`;
}
let tuning=null;
const ms=(n)=>String(n).replace('-','−')+' '+ui('ms');
function calibration(scope='song'){
 return scope==='song'&&song&&prefs.clipBySong[currentId()]||prefs.clipSettings;
}
function calibrationButton(){
 const c=calibration();
 return button('calibrate',ui('calibrate'),icon('sliders',17)+'<strong>'+ui('calibrate')+'</strong><span>'+ms(c.start)+' / '+ms(c.end)+'</span>'+icon('right',16),'calibrationLink')
}
function adjustment(k){
 const c=LineClips.controls[k],id='offset-'+k,label=ui('clip'+k);
 return `<div class="adjustment">
  <div class="adjustLabel"><label for="${id}">${label}</label><output id="${id}-value" for="${id}"></output></div>
  <div class="adjustBar">
   ${button('adjust:'+k+':-1',ui('decrease',label),'−','stepper','id="'+id+'-minus"')}
   <input type="range" id="${id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${calibration(tuning.scope)[k]}">
   ${button('adjust:'+k+':1',ui('increase',label),'+','stepper','id="'+id+'-plus"')}
  </div></div>`;
}
function refreshAdjustments(){
 const scoped=tuning.scope==='song',config=calibration(tuning.scope);
 if(song){
  for(const scope of ['song','default']){
   const el=$('#scope-'+scope);
   el.classList.toggle('chosen',scope===tuning.scope);
   el.setAttribute('aria-pressed',String(scope===tuning.scope));
  }
  const info=$('#scopeInfo'),message=scoped?ui(prefs.clipBySong[currentId()]?'songCustom':'songInherits',displayName(song.metadata)):ui('scopeHelp');
  if(info.textContent!==message)info.textContent=message;
 }
 const reset=$('#resetCalibration'),title=ui(scoped?'useDefaults':'clipReset');
 reset.textContent=title;reset.title=title;reset.setAttribute('aria-label',title);
 reset.disabled=scoped&&!prefs.clipBySong[currentId()];
 for(const [k,c] of Object.entries(LineClips.controls)){
  const id='#offset-'+k, n=config[k],label=(n>0&&k!=='fade'?'+':'')+ms(n);
  $(id).value=n;$(id).setAttribute('aria-valuetext',label);$(id+'-value').textContent=label;
  $(id+'-minus').disabled=n===c.min;$(id+'-plus').disabled=n===c.max;
 }
}
function setAdjustment(k,value){
 if(practice.active?.preview)practice.stop();
 const config=LineClips.settings(k?{...calibration(tuning.scope),[k]:value}:null);
 if(tuning.scope==='song'){
  if(k)prefs.clipBySong[currentId()]=config;
  else delete prefs.clipBySong[currentId()];
 }else prefs.clipSettings=config;
 remember();refreshAdjustments();showComparison();
}
function comparisonState(){
 if(!tuning||!tuning.ids.length)return;
 const active=practice.active;
 for(const key of ['original','adjusted']){
  const b=$('#compare-'+key),playing=active?.preview===key;
  if(!b||b.dataset.playing===String(playing))continue;
  b.dataset.playing=playing;
  const title=playing?ui('clipStop'):ui('clip'+key);
  b.innerHTML=icon(playing?'pause':'play',16,true)+title;
  b.title=title;b.setAttribute('aria-label',title);
 }
 const message=$('#previewHint');
 if(message){
  const hint=tuning.error||(practice.availability==='loading'?ui('clipLoading'):
   practice.availability==='seek'||(active?.preview&&!active.sliced)?ui('clipFallback'):'');
  if(message.textContent!==hint)message.textContent=hint;
 }
}
function showComparison(){
 if(!tuning||!tuning.ids.length)return;
 const {ids,which}=tuning;
 const i=ids[which];
 tuning.error='';
 $('#clipArabic').textContent=Study.text(lines()[i]);
 $('#clipNumber').textContent=ui('lineNo')+(i+1)+ui('of')+lines().length;
 $('#clipPrev').disabled=which===0;$('#clipNext').disabled=which===ids.length-1;
 comparisonState();
}
function openCalibration(){
 const ids=[];
 if(song?.audio)lines().forEach((l,i)=>{if(l.start!=null)ids.push(i)});
 const selected=marked>=0?marked:prefs.positions[currentId()];
 tuning={ids,which:Math.max(0,ids.indexOf(selected)),y:dialog.scrollTop,scope:song?'song':'default'};
 showSheet(ui('calibrate'),`<div class="calibration">
  ${song?`<div class="calibrationScope"><div class="seg" role="group" aria-label="${ui('scope')}">
   ${['song','default'].map(k=>button('scope:'+k,ui('scope'+k),ui('scope'+k),'','id="scope-'+k+'"')).join('')}
  </div><small id="scopeInfo" aria-live="polite"></small></div>`:''}
  <small>${ui('clipHint')}</small>
  ${Object.keys(LineClips.controls).map(adjustment).join('')}
  ${!ids.length?'<small>'+ui('clipNoSong')+'</small>':`<div class="compare">
    <div class="compareNav">${button('clipMove:-1',ui('prev'),icon('prev',19),'circle','id="clipPrev"')}
    <strong id="clipNumber"></strong>${button('clipMove:1',ui('next'),icon('next',19),'circle','id="clipNext"')}</div>
    <div id="clipArabic" lang="${sourceLang()}" dir="auto"></div>
    <div class="compareActions">${['original','adjusted'].map(k=>button('compare:'+k,ui('clip'+k),ui('clip'+k),'comparePlay','id="compare-'+k+'"')).join('')}</div>
    <small role="status" id="previewHint"></small></div>`}
  <div class="calibrationFoot">${button('clipReset',ui('clipReset'),ui('clipReset'),'link','id="resetCalibration"')}${button('clipBack',ui('clipBack'),ui('clipBack'),'link')}</div>
 </div>`);
 for(const k of Object.keys(LineClips.controls))$('#offset-'+k).oninput=e=>setAdjustment(k,+e.target.value);
 refreshAdjustments();showComparison();
}
function leaveCalibration(){
 if(practice.active?.preview)practice.stop();
 tuning=null;
}
function compare(key){
 if(!tuning||!tuning.ids.length)return;
 const again=practice.active?.preview===key;
 if(again){practice.stop();return}
 const i=tuning.ids[tuning.which];
 tuning.error='';
 if(practice.active?.preview)practice.stop();
 else if(practice.active||!audio.paused)stop();
 startLine(i,key);
}

const gapChoices=()=>({'0':ui('none'),'2':ui('twoSec'),'4':ui('fourSec'),'6':ui('sixSec')});
function settings(){
 const y=dialog.open?dialog.scrollTop:0;
 showSheet(ui('settings'),`${group('ui',ui('interface'),interfaceLanguages)}
 ${studySettings()}
 ${course()==='ar'?`<h3>${ui('reading')}</h3>
 <div class="levels">${[ui('guided'),ui('translated'),ui('solo')].map((l,i)=>button('level:'+i,l,l,'level'+(prefs.pron===['cyr','off','off'][i]&&prefs.language===['ru','ru','off'][i]?' chosen':''))).join('')}</div>
 ${group('pron',ui('pronunciation'),scripts)}${group('language',ui('translation'),langs)}
 <small>${ui('hint')}</small>`:''}
 <h3>${ui('player')}</h3>${group('mode',ui('onTap'),{learn:ui('oneLine'),listen:ui('continue')})}
 ${calibrationButton()}
 ${group('speed',ui('speed'),{'0.75':speedLabel('0.75'),'0.9':speedLabel('0.9'),'1':speedLabel('1')})}
 ${group('loops',ui('repeats'),{'1':ui('once'),'3':ui('three'),inf:ui('repeat')})}
 ${group('gap',ui('gap'),gapChoices())}
 ${group('follow',ui('follow'),{yes:ui('on'),no:ui('off')})}
 <h3>${ui('view')}</h3>${group('theme',ui('theme'),{auto:ui('system'),light:ui('light'),dark:ui('dark')})}
 ${button('help',ui('setup'),icon('info',17)+ui('setup'),'link')}`);
 dialog.scrollTop=y;
}
function manage(){
 const count=lines().filter(l=>l.start!=null).length;
 showSheet(displayName(song.metadata),`<p>${ui('lineCount',lines().length)} · ${song.audio?ui('withAudio'):ui('noAudio')} · ${ui('synced',count)}</p>
 ${button('attach',ui('chooseTrack'),icon('music')+(song.audio?ui('replace'):ui('attach')),'listbtn')}
 ${song.audio?button('align',ui('sync'),icon('sync')+ui('align'),'listbtn'):''}
 ${button('export',ui('saveZip'),icon('download')+ui('export'),'listbtn')}
 <small>${ui('exportHint')}</small>
 ${button('remove',ui('delete'),icon('trash')+ui('remove'),'listbtn danger')}`);
}
function help(){
 showSheet(ui('setup'),`<h3>${ui('iphone')}</h3><p>${ui('iphoneHelp')}</p>
 <h3>${ui('songs')}</h3><p>${ui('addHelp')}</p>${standalone?'':'<p>'+ui('driveHelp')+'</p>'}
 <h3>${ui('listening')}</h3><p>${ui('listenHelp')}</p>
 <h3>${ui('offlineHeading')}</h3><p>${standalone?ui('localHelp'):offline?ui('cached'):ui('onlineHelp')}</p>
 <p>${db?ui('deviceHelp'):ui('sessionHelp')} ${ui('privacy')}</p>
 ${button('import',ui('add'),icon('plus')+ui('add'),'primary')}`);
}
function clock(t=0,fine=false){
 if(!isFinite(t))t=0;
 const cs=Math.round(t*100);
 return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+(fine?'.'+String(cs%100).padStart(2,'0'):'')
}
function focusLine(i,follow=false){
 if(i===marked&&!follow)return;
 $('.current')?.classList.remove('current');marked=i;
 const el=$('#line'+i);
 if(el){el.classList.add('current');if(follow&&page==='text')el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 if(i>=0&&song&&prefs.positions[currentId()]!==i){prefs.positions[currentId()]=i;remember()}
}
// The dock always shows absolute time in the song, including during practice.
let scrub=null;
const spoken=createReaderVoice(window,$('#spoken'),updateVoice,()=>toast(ui('needsVoice')));
const timeline=createSongTimeline(audio,refreshPlayer,()=>toast(ui('seekError')));
const practice=createPracticePlayer($('#clip'),()=>{
 refreshPlayer();comparisonState();
},(item,where)=>{
 if(!item.preview)timeline.seek(where);
 refreshPlayer();comparisonState();
},item=>{
 if(item.preview&&tuning)tuning.error=ui('playError');
 else toast(ui('playError'));
 refreshPlayer();comparisonState();
});
const playCount=()=>prefs.loops==='inf'?Infinity:Number(prefs.loops);
function songPosition(){
 if(scrub)return scrub.time;
 return practice.active&&!practice.active.preview?practice.position():timeline.position();
}
function lineAt(time){return lines().findIndex(l=>l.start!=null&&time>=l.start&&time<l.end)}
function beginSeek(){
 scrub={time:songPosition(),resume:!audio.paused||linePlaying()};
 stop();
}
function previewSeek(time){
 scrub.time=time;refreshPlayer();
}
function commitSeek(){
 if(!scrub)return;
 const {time,resume}=scrub;
 scrub=null;
 timeline.seek(time);
 const i=lineAt(time);
 focusLine(i,i>=0&&prefs.follow==='yes');
 if(resume&&(!timeline.duration()||time<timeline.duration()))startAudio();
 refreshPlayer();
}
function startLine(i,preview=null){
 spoken.stop();
 if(timeline.duration()&&lines()[i].start>=timeline.duration()){
  if(preview&&tuning){tuning.error=ui('badTime');comparisonState()}
  else toast(ui('badTime'));
  return;
 }
 const config=preview==='original'?LineClips.original:calibration(preview?tuning.scope:'song');
 const part=LineClips.bounds(lines()[i],config,audio.duration);
 practice.start({...part,index:i,preview,speed:+prefs.speed,gap:+prefs.gap,
  remaining:preview?1:playCount()},url);
}
function stop(){
 spoken.stop();practice.stop();
 audio.pause();cancelAnimationFrame(frame);refreshPlayer();
}
function linePlaying(){return !practice.active?.preview&&practice.playing()}
function resetTrack(){
 scrub=null;stop();timeline.reset();practice.load(null);if(url){URL.revokeObjectURL(url);url=''}
 audio.removeAttribute('src');audio.load();
 if(song?.audio){url=URL.createObjectURL(song.audio);audio.src=url;audio.preservesPitch=true;audio.playbackRate=Number(prefs.speed)}
}
function choose(s,restore=false){
 if(tuning)leaveCalibration();
 if(dialog.open)dialog.close();
 song=s;page='text';filter=false;marked=-1;prefs.last=currentId()||'';remember();
 resetTrack();draw();window.scrollTo(0,0);
 const index=prefs.positions[currentId()];
 if(restore&&index>0&&lines()[index]){focusLine(index);$('#line'+index)?.scrollIntoView({block:'center'})}
}
function repeatControls(){
 if(prefs.mode!=='learn')return '';
 function buttons(action,label,selected,choices){
  return `<div class="repeatGroup"><span>${label}</span>
   <div class="seg" role="group" aria-label="${label}">
   ${choices.map(([value,text,title])=>button(action+':'+value,title,text,selected===value?'chosen':'',
    'id="'+action+'-'+value+'" aria-pressed="'+(selected===value)+'"')).join('')}
   </div></div>`;
 }
 const counts=[['1','1',ui('once')],['3','3',ui('three')],['inf','∞',ui('repeat')]];
 const gaps=Object.entries(gapChoices()).map(([value,title])=>[value,value==='0'?ui('zeroSec'):title,title]);
 return `<div class="repeatRow">${buttons('plays',ui('repeats'),prefs.loops,counts)}
  ${buttons('gap',ui('gap'),prefs.gap,gaps)}</div>`;
}
function refreshRepeats(key){
 const gap=key==='gap';
 for(const value of gap?Object.keys(gapChoices()):['1','3','inf']){
  const b=$('#'+(gap?'gap':'plays')+'-'+value);
  if(!b)continue;
  b.classList.toggle('chosen',prefs[key]===value);
  b.setAttribute('aria-pressed',String(prefs[key]===value));
 }
}
function player(){
 const dock=$('#dock');dock.hidden=!song?.audio;
 if(dock.hidden){dock.innerHTML='';return}
 dock.innerHTML=`<div class="deck">
 <div class="timeline"><time id="elapsed"></time><input type="range" min="0" max="1" step=".01" value="0" aria-label="${ui('position')}" id="seek"><time id="duration"></time></div>
 <div class="transport">
 ${button('mode',ui('mode'),icon(prefs.mode==='listen'?'music':'repeat',16)+(prefs.mode==='listen'?ui('song'):ui('line')),'mode')}
 ${fold('prev',ui('prev'),'prev')}
 ${button('play',ui('play'),icon('play',22,true),'bigplay','id="toggle"')}
 ${fold('next',ui('next'),'next')}
 ${button('speed',ui('changeSpeed'),speedLabel(prefs.speed),'rate')}
 </div>${repeatControls()}</div>`;
 bindTimeline($('#seek'),beginSeek,previewSeek,commitSeek);
 refreshPlayer()
}
let activeButton;
function updateRowButton(){
 const candidate=marked>=0&&song?.audio?$('#line'+marked+' .listen'):null;
 const next=candidate&&(!audio.paused||linePlaying())?candidate:null;
 if(activeButton===next)return;
 if(activeButton){
  activeButton.innerHTML=icon('play',16,true);
  activeButton.setAttribute('aria-label',activeButton.title)
 }
 activeButton=next;
 if(next){next.innerHTML=icon('pause',16,true);next.setAttribute('aria-label',ui('stopLine')+(marked+1))}
}
function refreshPlayer(){
 updateRowButton();
 if(!$('#toggle'))return;
 const paused=scrub?!scrub.resume:audio.paused&&!linePlaying(),b=$('#toggle');
 if(b.dataset.paused!==String(paused)){b.dataset.paused=paused;b.innerHTML=icon(paused?'play':'pause',22,true);b.title=paused?ui('playSong'):ui('pause');b.setAttribute('aria-label',b.title)}
 const d=timeline.duration()||lines().findLast(l=>l.end!=null)?.end||0;
 const t=songPosition(),bar=$('#seek');
 $('#elapsed').textContent=clock(t);$('#duration').textContent=d?clock(d):'–:––';
 bar.disabled=!d;
 if(!scrub)bar.max=d||1;
 bar.value=t;bar.style.setProperty('--pos',Math.min(100,t/(Number(bar.max)||1)*100)+'%');
 bar.setAttribute('aria-valuetext',clock(t));
}
function startAudio(){
 spoken.stop();
 if(!editing)timeline.preparePlay();
 audio.playbackRate=+prefs.speed;
 audio.play().catch(e=>{if(e.name!=='AbortError'){stop();toast(ui('playError'))}});
}
function tick(){
 cancelAnimationFrame(frame);
 if(editing){syncDisplay();if(editing.testEnd!=null&&audio.currentTime>=editing.testEnd){audio.pause();editing.testEnd=null}}
 else if(!scrub&&!practice.active&&!audio.seeking&&audio.duration){
  const i=lineAt(timeline.position());
  if(i!==marked)focusLine(i,prefs.follow==='yes');
 }
 refreshPlayer();
 if(!audio.paused)frame=requestAnimationFrame(tick);
}
audio.addEventListener('play',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);refreshPlayer()});
audio.addEventListener('pause',()=>{refreshPlayer();if(editing)syncDisplay()});
audio.addEventListener('timeupdate',()=>{if(editing)syncDisplay();else if(!practice.active)refreshPlayer()});
audio.addEventListener('seeked',refreshPlayer);
audio.addEventListener('ended',refreshPlayer);
function preparePractice(event){
 const media=event.target;
 if(song?.audio&&media.src===url)practice.load(song.audio,media.duration);
}
audio.addEventListener('durationchange',preparePractice);
$('#clip').addEventListener('loadedmetadata',preparePractice);
audio.addEventListener('loadedmetadata',event=>{
 preparePractice(event);
 refreshPlayer();if(editing)syncDisplay()
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(practice.active||editing||spoken.active))stop()});
function playLine(i,single=prefs.mode==='learn',scroll=false){
 const l=lines()[i];if(!l)return;
 if(!song.audio&&course()!=='ar'){say(i);return}
 if(!song.audio){focusLine(i);showSheet(ui('lineNo')+(i+1),`<div lang="ar" dir="rtl" class="arabic">${html(l.ar)}</div>
  <p class="phon">${html(song.pronunciation[l.key].cyr)}<br>${html(song.pronunciation[l.key].lat)}</p>
  ${bi(song.translations[l.key])}
  <small>${ui('noTrack')}</small>${button('attach',ui('attach'),icon('music',16)+ui('attach'),'primary')}`);return}
 if(l.start==null){align(i);return}
 if(timeline.duration()&&l.start>=timeline.duration()){toast(ui('badTime'));return}
 stop();focusLine(i,scroll);
 if(single){startLine(i);return}
 timeline.seek(l.start);startAudio()
}
function move(delta){
 const i=marked<0?lines().findLastIndex(l=>l.start!=null&&l.start<=songPosition()):marked;
 let j=i+delta;
 while(j>=0&&j<lines().length&&(lines()[j].start==null||(filter&&!isSaved(j))))j+=delta;
 if(!lines().some(l=>l.start!=null)){align(0);return}
 if(j>=0&&j<lines().length)playLine(j,undefined,true);else toast(ui('noOther'))
}
function checkTrack(blob){
 return new Promise((ok,fail)=>{
  const probe=new Audio(),src=URL.createObjectURL(blob);
  function clean(){clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null;probe.removeAttribute('src');URL.revokeObjectURL(src)}
  function bad(){clean();fail(new Error(ui('badMp3')))}
  const timer=setTimeout(bad,15000);
  probe.onloadedmetadata=()=>{const t=probe.duration;if(!(t>0&&Number.isFinite(t)))return bad();clean();ok(t)};
  probe.onerror=bad;probe.preload='metadata';probe.src=src;
 })
}
async function attach(file){
 const target=song;
 if(!file)return;
 if(!/\.mp3$/i.test(file.name)||file.size>75*1024*1024)throw Error(ui('needMp3'));
 const blob=file.slice(0,file.size,'audio/mpeg'),duration=await checkTrack(blob);
 if(target!==song)return;
 const had=!!target.audio;
 if(had&&!confirm(ui('confirmAudio')))return;
 const updated={...target,audio:blob};
 if(had){
  updated.lyrics=lines().map(l=>({...l,start:null,end:null}));
  updated.metadata={...target.metadata,verified:false};
 }
 if(updated.lyrics.some(l=>l.end>duration+.1))throw Error(ui('tooShort'));
 await put(updated);choose(updated);
 if(!updated.lyrics.some(l=>l.start!=null))align(0);else toast(ui('addedAudio'))
}
// A collection is validated and committed as one unit. No share links enter storage.
async function prepareSongs(file,signal){
 const batch=await Archive.unpackMany(file);
 for(const next of batch){
  if(signal?.aborted)return [];
  if(next.audio){
   const duration=await checkTrack(next.audio);
   if(next.lyrics.some(l=>l.end>duration+.1))throw Error(ui('tooLong'));
  }
 }
 if(signal?.aborted)return [];
 const updates=new Set(batch.filter(next=>{
  const other=songs.find(s=>s.metadata.id===next.metadata.id);
  return other?.audio&&next.study&&Study.matches(other,next)&&JSON.stringify(other.study)!==JSON.stringify(next.study);
 }));
 const titles=[...updates].map(s=>displayName(s.metadata)).join(' · ');
 const keep=updates.size&&confirm(ui('keepStudy',titles));
 return batch.flatMap(next=>{
  const other=songs.find(s=>s.metadata.id===next.metadata.id);
  if(!other)return [next];
  if(updates.has(next))return keep?[Study.merge(other,next)]:[];
  return confirm(ui('confirmReplace',displayName(other.metadata)))?[next]:[];
 });
}
async function saveSongs(batch){
 if(!batch.length)return;
 if(db)await new Promise((ok,fail)=>{
  const tx=db.transaction('songs','readwrite');
  tx.oncomplete=()=>ok();
  tx.onabort=()=>fail(tx.error||Error(ui('storageError')));
  try{for(const next of batch)tx.objectStore('songs').put(next)}
  catch(e){tx.abort();fail(e)}
 });
 for(const next of batch){
  const i=songs.findIndex(s=>s.metadata.id===next.metadata.id);
  if(i===-1)songs.push(next);else songs[i]=next;
 }
}
function imported(batch){
 if(!batch.length)return;
 choose(batch[0]);
 try{navigator.storage?.persist?.().catch(()=>{})}catch{}
 toast(db?ui('driveSaved',batch.length):ui('session'));
}
async function importFiles(list){
 const added=[],errors=[];
 for(const file of list){
  try{
   const batch=await prepareSongs(file);
   await saveSongs(batch);added.push(...batch);
  }catch(e){errors.push(file.name+' · '+(e.name==='Error'?e.message:ui('needZip')))}
 }
 imported(added);
 if(errors.length)showSheet(ui('badImport'),errors.map(e=>'<p>'+html(e)+'</p>').join(''));
}
let driveRequest;
function cancelDrive(){
 if(driveRequest){driveRequest.abort();driveRequest=null}
 const input=$('#driveURL');
 if(input)input.value='';
 $('#driveOpen')?.removeAttribute('href');
}
function driveButton(){
 return standalone?'':button('drive',ui('driveLink'),icon('link',17)+ui('driveLink'),'link driveLink')
}
function drivePanel(){
 showSheet(ui('driveTitle'),`<div class="drivePanel">
 <p>${ui('driveIntro')}</p>
 <label class="driveField">${ui('driveTitle')}<input type="url" id="driveURL" dir="ltr" inputmode="url" maxlength="8192" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.icloud.com/iclouddrive/…"></label>
 ${button('downloadLink',ui('driveGo'),icon('download',18)+ui('driveGo'),'primary','id="driveGo"')}
 <div id="driveStatus" role="status" aria-live="polite"></div>
 <a id="driveOpen" hidden target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${ui('driveOpen')}</a>
 <small>${ui('driveTip')}</small>
 ${button('import',ui('driveFiles'),icon('folder')+ui('driveFiles'),'listbtn')}
 </div>`);
 const input=$('#driveURL');
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#driveGo').click()}};
 input.oninput=()=>{
  const link=Drive.parse(input.value),open=$('#driveOpen');
  open.hidden=!link?.id;
  if(link?.id)open.href=link.url.href;else open.removeAttribute('href');
  $('#driveStatus').textContent='';
 };
 input.focus();
}
async function importLink(){
 if(driveRequest)return;
 const input=$('#driveURL'),go=$('#driveGo'),status=$('#driveStatus');
 function progress(text){status.textContent=text;delete status.dataset.error}
 function error(text){status.textContent=text;status.dataset.error=''}
 const link=Drive.parse(input.value);
 if(!link){error(ui('driveBad'));return}
 if(!db){error(ui('sessionHelp'));return}
 const request=new AbortController();
 driveRequest=request;go.disabled=true;input.readOnly=true;
 const timer=setTimeout(()=>request.abort(),60000);
 let downloaded=false;
 try{
  const blob=await Drive.download(link,request.signal,progress);
  clearTimeout(timer);
  if(request.signal.aborted)return;
  downloaded=true;progress(ui('driveChecking'));
  const batch=await prepareSongs(blob,request.signal);
  if(request.signal.aborted)return;
  if(!batch.length){dismiss();return}
  progress(ui('driveSaving'));
  await saveSongs(batch);
  if(driveRequest===request){cancelDrive();imported(batch)}
  else rail();
 }catch(e){
  if(driveRequest!==request)return;
  if(request.signal.aborted)error(ui('driveTimeout'));
  else if(e.name==='Error')error(e.message);
  else if(e.name==='QuotaExceededError')error(ui('storageError'));
  else error(ui(downloaded?'needZip':'driveUnavailable'));
 }finally{
  clearTimeout(timer);
  if(driveRequest===request)driveRequest=null;
  go.disabled=false;input.readOnly=false;
 }
}
async function exportSong(){
 const target=song,b=await Archive.pack(target);
 const link=document.createElement('a');link.download=target.metadata.id+'.zip';link.href=URL.createObjectURL(b);
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
// Edit times per occurrence. Draft edits never touch the stored song until Save.
function align(i=0){
 stop();timeline.reset();
 editing={draft:lines().map(l=>({...l})),index:i,testEnd:null};
 showSheet(ui('sync'),`<div class="sync">
 <small>${ui('timingHelp')}</small>
 <div class="syncRow">${fold('earlier',ui('back'),'prev')}<select id="where" aria-label="${ui('lineNumber')}">${lines().map((_,n)=>'<option value="'+n+'">'+ui('lineNo')+(n+1)+ui('of')+lines().length+'</option>').join('')}</select>${fold('later',ui('forward'),'next')}</div>
 <div class="${sourceLang()==='ar'?'arabic':'targetText'}" id="cue" dir="auto" lang="${sourceLang()}"></div>
 <div class="syncRow">${fold('rewind',ui('rewind'),'prev')}<button data-action="preview" id="preview" class="primary">${ui('play')}</button><time id="now"></time></div>
 <input id="pos" type="range" max="1" step="0.01" value="0" aria-label="${ui('seek')}">
 <div class="grid2"><button data-action="in" class="level">${ui('start')}</button><button data-action="out" class="level">${ui('end')}</button>
 <input type="number" step=".001" min="0" id="start" inputmode="decimal" placeholder="${ui('startSec')}" aria-label="${ui('startSec')}">
 <input type="number" step=".001" min="0" id="end" inputmode="decimal" placeholder="${ui('endSec')}" aria-label="${ui('endSec')}">
 <button data-action="test" class="level">${ui('test')}</button><button data-action="clear" class="level">${ui('clear')}</button></div>
 <div id="issue" role="status"></div>
 <button data-action="commit" class="primary">${ui('commit')}</button>
 </div>`);
 $('#pos').oninput=e=>{editing.testEnd=null;audio.currentTime=+e.target.value;syncDisplay()};
 $('#where').onchange=e=>showCue(+e.target.value,true);
 for(const k of ['start','end'])$('#'+k).oninput=e=>{editing.draft[editing.index][k]=e.target.value===''?null:+e.target.value;$('#issue').textContent=''};
 showCue(i,true)
}
function showCue(i,seek=false){
 const d=editing.draft,l=d[i];if(!l)return;
 editing.index=i;editing.testEnd=null;
 $('#cue').textContent=Study.text(l);$('#where').value=i;$('#issue').textContent='';
 $('#start').value=l.start??'';$('#end').value=l.end??'';
 if(seek){audio.pause();audio.currentTime=l.start??d[i-1]?.end??0}
 syncDisplay()
}
function syncDisplay(){
 if(!editing||!$('#pos'))return;
 $('#preview').textContent=audio.paused?ui('play'):ui('pause');$('#now').textContent=clock(audio.currentTime,true);
 $('#pos').max=audio.duration||1;$('#pos').value=audio.currentTime;
}
async function syncAction(a){
 const {draft:d,index:i}=editing,l=d[i],t=+audio.currentTime.toFixed(2),warn=s=>$('#issue').textContent=s;
 if(a==='earlier'||a==='later')showCue(i+(a==='later'?1:-1),true);
 if(a==='preview'){editing.testEnd=null;if(audio.paused)startAudio();else audio.pause()}
 if(a==='rewind'){editing.testEnd=null;audio.currentTime=Math.max(t-2,0);syncDisplay()}
 if(a==='clear'){l.start=l.end=null;showCue(i)}
 if(a==='in'){l.start=t;if(l.end<=t)l.end=null;showCue(i)}
 if(a==='out'){
  if(l.start==null||t-l.start<.06)return warn(ui('startFirst'));
  l.end=t;showCue(Math.min(i+1,d.length-1));if(i===d.length-1)audio.pause()
 }
 if(a==='test'){
  if(l.start==null||l.end==null||l.end<=l.start)return warn(ui('bothTimes'));
  editing.testEnd=l.end;audio.currentTime=l.start;startAudio()
 }
 if(a==='commit'){
  let prev=0;
  for(let n=0;n<d.length;n++){
   const {start,end}=d[n];if(start==null&&end==null)continue;
   if(start==null||end==null||start<prev||end-start<.06||end>audio.duration+.02){
    showCue(n,true);return warn(ui('overlap'))
   }
   prev=end;
  }
  const updated=Archive.validate({...song,lyrics:d});
  await put(updated);song=updated;quitEdit();dialog.close();draw();toast(db?ui('savedTime'):ui('saveTime'))
 }
}
function quitEdit(){if(editing){editing=null;stop()}}
function dismiss(){
 if(tuning)leaveCalibration();
 if(document.querySelector('#driveURL'))cancelDrive();
 if(editing&&JSON.stringify(editing.draft)!==JSON.stringify(lines())&&!confirm(ui('discard')))return;
 quitEdit();dialog.close()
}
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientY<dialog.getBoundingClientRect().top)dismiss()});
function changePref(k,v){
 const continueLine=k==='mode'&&v==='listen'&&linePlaying();
 if(k==='mode'&&v==='listen'&&practice.active)practice.stop();
 prefs[k]=v;remember();applyTheme();
 if(k==='loops')practice.plays(playCount());
 if(k==='gap')practice.setGap(+v);
 if(k==='loops'||k==='gap')refreshRepeats(k);
 if(continueLine)startAudio();
 if(['study','enView','ruView'].includes(k)){
   spoken.stop();
   const anchor=$$('.line').find(l=>l.getBoundingClientRect().bottom>166);
   const y=anchor?.getBoundingClientRect().top;
   if(k==='study'&&page!=='text'){page='text';window.scrollTo(0,0)}
   lead();controls();renderContent();updateRowButton();
   if(anchor&&window.scrollY>0)window.scrollBy(0,$('#'+anchor.id).getBoundingClientRect().top-y);
 }
 if(k==='ui'){
   // Keep playback, expanded notes, temporary hints and the reading position intact.
   const anchor=$$('#content > article, #content > section').find(el=>el.getBoundingClientRect().bottom>155);
   const y=anchor?.getBoundingClientRect().top, index=anchor&&[...$('#content').children].indexOf(anchor);
   const expanded=$$('.explain[aria-expanded=true]').map(el=>el.dataset.action);
   const reveals=$$('.uncover[aria-expanded=true],.readAid[aria-expanded=true]').map(el=>el.dataset.action);
   const hints=$$('.reveal').map(el=>el.firstElementChild.hidden);
   $('#notice').hidden=true;
   applyLanguage();draw();
   for(const action of reveals){const b=$('[data-action="'+action+'"]');if(b)b.click()}
   for(const action of expanded){
     const b=$('[data-action="'+action+'"]');
     if(b){b.setAttribute('aria-expanded','true');b.closest('.line').querySelector('.comment').hidden=false}
   }
   $$('.reveal').forEach((el,i)=>{if(hints[i]){el.firstElementChild.hidden=true;el.lastElementChild.hidden=false}});
   if(anchor&&window.scrollY>0&&$('#content').children[index])window.scrollBy(0,$('#content').children[index].getBoundingClientRect().top-y);
   return
 }
 if(['pron','language','level'].includes(k)){
   const anchor=$$('.line').find(l=>l.getBoundingClientRect().top>140),y=anchor?.getBoundingClientRect().top;
   controls();renderContent();
   if(anchor)window.scrollBy(0,$('#'+anchor.id).getBoundingClientRect().top-y);
 }
 if(k==='speed'){audio.playbackRate=+v;practice.speed(+v);if(spoken.active)$('#spoken').playbackRate=+v}
 if(['speed','mode'].includes(k))player();
}
function goTo(i){
 dialog.close();page='text';filter=false;controls();renderContent();focusLine(i,true)
}
async function handle(source,action){
 const [a,v,val]=action.split(':'),i=+v;
 if(a==='close'){dismiss();return}
 if(editing){await syncAction(a);return}
 switch(a){
  case 'library':showSheet(ui('library'),library());break;
  case 'settings':settings();break;
  case 'calibrate':openCalibration();break;
  case 'clipBack':{
   const y=tuning.y;leaveCalibration();settings();dialog.scrollTop=y;break
  }
  case 'scope':
   if(practice.active?.preview)practice.stop();
   tuning.scope=v;refreshAdjustments();showComparison();break;
  case 'adjust':setAdjustment(v,calibration(tuning.scope)[v]+Number(val)*LineClips.controls[v].step);break;
  case 'clipReset':setAdjustment();break;
  case 'clipMove':
   if(practice.active?.preview)practice.stop();
   tuning.which=Math.max(0,Math.min(tuning.ids.length-1,tuning.which+i));showComparison();break;
  case 'compare':compare(v);break;
  case 'switchUI':{
    const parent=source.parentElement;
    changePref('ui',v);
    $('#'+(parent.id==='mobile'?'mobile':'rail')+' .switchUI')?.focus({preventScroll:true});
    break
  }
  case 'pref':changePref(v,val);settings();
   if(v==='ui')dialog.querySelector('[data-action="pref:ui:'+val+'"]')?.focus({preventScroll:true});
   break;
  case 'level':prefs.pron=i===0?'cyr':'off';prefs.language=i===2?'off':'ru';changePref('level',i);settings();break;
  case 'help':help();break;
  case 'drive':drivePanel();break;
  case 'downloadLink':await importLink();break;
  case 'import':cancelDrive();dialog.close();$('#imports').click();break;
  case 'attach':dialog.close();stop();$('#track').click();break;
  case 'align':align();break;
  case 'export':await exportSong();break;
  case 'manage':manage();break;
  case 'song':choose(songs[i],true);break;
  case 'page':page=v;controls();renderContent();window.scrollTo(0,0);break;
  case 'jump':goTo(i);break;
  case 'sound':soundDetail(i);break;
  case 'example':goTo(i);if(song.audio&&lines()[i].start!=null)playLine(i,true);break;
  case 'filter':filter=!filter;controls();renderContent();window.scrollTo(0,0);break;
  case 'line':if(marked===i&&(!audio.paused||linePlaying()))stop();else playLine(i);break;
  case 'say':say(i);break;
  case 'read':case 'uncover':{
   const row=$('#line'+i),el=row.querySelector(a==='read'?'.soundAid':'.answerRow');
   el.hidden=!el.hidden;source.setAttribute('aria-expanded',!el.hidden);
   if(a==='uncover'&&el.hidden){
    const note=row.querySelector('.comment');
    if(note){note.hidden=true;row.querySelector('.explain').setAttribute('aria-expanded','false')}
   }
   break
  }
  case 'reveal':for(const child of source.children)child.hidden=!child.hidden;break;
  case 'explain':{
    const panel=$('#line'+i+' .comment');panel.hidden=!panel.hidden;source.setAttribute('aria-expanded',!panel.hidden);break
  }
  case 'save':{
    const marks=new Set(prefs.marks[currentId()]||[]);
    if(marks.has(i))marks.delete(i);else marks.add(i);
    prefs.marks[currentId()]=[...marks];remember();
    if(filter)renderContent();else{source.innerHTML=icon('saved',18,marks.has(i));source.classList.toggle('lit',marks.has(i));source.setAttribute('aria-pressed',marks.has(i))}
    break
  }
  case 'remove':{
    if(!confirm(ui('confirmRemove',displayName(song.metadata))))break;
    await dbOp('delete',currentId());
    delete prefs.marks[currentId()];delete prefs.positions[currentId()];delete prefs.clipBySong[currentId()];
    songs=songs.filter(s=>s!==song);choose(songs[0]||null);break
  }
  case 'mode':changePref('mode',prefs.mode==='listen'?'learn':'listen');toast(prefs.mode==='listen'?ui('continueToast'):ui('lineToast'));break;
  case 'plays':changePref('loops',v);break;
  case 'gap':changePref('gap',v);break;
  case 'speed':changePref('speed',({'1':'0.75','0.75':'0.9','0.9':'1'})[prefs.speed]);break;
  case 'prev':move(-1);break;
  case 'next':move(1);break;
  case 'play':
   if(linePlaying()||!audio.paused)stop();
   else {practice.stop();startAudio()}
   break
 }
}
function report(e){console.error(e);if(dialog.open&&$('#issue'))$('#issue').textContent=e.message;else toast(e.name==='Error'?e.message:ui('storageError'))}
document.addEventListener('click',e=>{
 const hit=e.target.closest('[data-action]');
 if(hit){handle(hit,hit.dataset.action).catch(report);return}
 const row=e.target.closest('.line');if(row&&!window.getSelection()?.toString()){
   const i=+row.dataset.i;
   if(course()!=='ar'&&learningMode()==='hear'&&sourceLang()==='ar')say(i);
   else if(song.audio||course()!=='ar')playLine(i);
   else{focusLine(i);const hint=row.querySelector('.explain');if(hint)hint.click()}
 }
});
document.addEventListener('change',e=>{
 const f=e.target;if(f.dataset.pref)changePref(f.dataset.pref,f.value);
 if(f.id==='imports'){importFiles(Array.from(f.files)).catch(report);f.value=''}
 if(f.id==='track'){attach(f.files[0]).catch(report);f.value=''}
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
async function boot(){
 applyTheme();
 try{db=await dbOpen();songs=(await dbOp('getAll')).map(Archive.validate)}catch{db=null;toast(ui('tempError'))}
 if(window.privateLibrary&&(!prefs.seededCourses||!db)){
  for(const s of window.privateLibrary){
   const id=s.metadata.id,other=songs.find(x=>x.metadata.id===id);
   if(other){
    if(s.study&&!other.study&&Study.matches(other,s))await put(Study.merge(other,s));
    continue
   }
   const seed=s.metadata.seed;
   if(db&&prefs.seeded&&(!seed||prefs[seed]))continue;
   if(s.b64){const binary=atob(s.b64);s.audio=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:'audio/mpeg'});delete s.b64}
   await put(Archive.validate(s));
  }
  if(db){prefs.seeded=true;prefs.seededCourses=true}
 }
 choose(songs.find(s=>s.metadata.id===prefs.last)||songs[0]||null,true);
 if(!standalone&&'serviceWorker' in navigator){
  try{
   await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
   await navigator.serviceWorker.ready;offline=true;rail()
  }catch{toast(ui('offlineError'))}
 }
}
boot().catch(report);
