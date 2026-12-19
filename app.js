'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const audio=$('#sound'),dialog=$('#sheet');
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(a,title,inner,cl='circle',attrs='')=>`<button type="button" class="${cl}" data-action="${html(a)}" title="${html(title)}" aria-label="${html(title)}" ${attrs}>${inner}</button>`;
const fold=(k,t,i,c)=>button(k,t,icon(i),c);
const standalone=location.protocol==='file:'||!!window.privateLibrary;
const storeName='nawa:v1:'+location.pathname.replace(/index\.html$/,'');
const defaults={language:'ru',pron:'cyr',mode:'learn',speed:'1',loops:'1',gap:'2',theme:'auto',follow:'yes',marks:{},last:'',positions:{}};
let prefs={...defaults};
try{Object.assign(prefs,JSON.parse(localStorage.getItem(storeName)||'{}'))}catch{}
let finishedLine=false;
let songs=[],song=null,db=null,page='text',filter=false,url='',toastTimer,marked=-1,segment=null,gapTimer,frame,editing=null,offline=false;
const langs={ru:'Русский',en:'English',both:'Оба',off:'Скрыть'},scripts={cyr:'Кириллица',lat:'Латиница',both:'Обе',off:'Скрыть'};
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
 const state=!db?'Без постоянного хранилища':standalone?'Локальная версия':offline?'Доступно офлайн':'Подготовка офлайн';
 return button('help','Хранение и установка',icon('lock',15)+'<span>'+state+'</span>'+icon('right',14),'privacy')
}
function library(){
 return `<div class="railTitle"><h2>Мои песни</h2><span>${songs.length}</span></div>
 ${songs.map((s,i)=>{const m=s.metadata;return button('song:'+i,m.name,
 `<span class="album">${landscape(m.art,true)}</span><span class="label"><strong>${html(m.name)}</strong><small>${html(m.artist)}</small></span>${s===song?icon('sync',19):''}`,'entry'+(s===song?' selected':''))}).join('')}
 ${button('import','Добавить песню',icon('plus',18)+'Добавить песню','add')}
 <div class="spacer"></div>${privacy()}`
}
function rail(){
 $('#rail').innerHTML=`<div class="brand">${logo()}${fold('settings','Настройки','sliders')}</div>`+library();
 $('#mobile').innerHTML=button('library','Мои песни',logo()+icon('down',17),'brandbtn')+fold('settings','Настройки','sliders');
}
function lead(){
 if(!song){
  $('#hero').innerHTML=`<div class="welcome"><div class="cover">${landscape('dunes',true)}</div><h1>Арабский в песнях</h1>
   <p>Откройте первую песню, чтобы читать по-арабски, слушать по строчкам и разбираться в словах.</p>
   ${button('import','Открыть пакет песни',icon('folder')+'Выбрать ZIP-файл','primary')}
   <small>Из «Файлов» или iCloud Drive</small>
   ${button('help','Установка и хранение','Как установить на iPhone?','link')}</div>`;
  return;
 }
 const m=song.metadata;
 $('#hero').innerHTML=`<div class="banner ${m.art==='night'?'night':''}">${landscape(m.art)}<div class="heading">
 <div class="over">${html(m.dialect)}</div>
 <h1>${html(m.name)}</h1><div class="sub">${html(m.artist)} <span>·</span> <bdi lang="ar" dir="rtl">${html(m.title)}</bdi></div>
 </div>${button('manage','Управление песней',icon('more',22),'circle manage')}</div>`
}
function picker(k,label,values){
 return `<label class="picker"><span>${label}</span><b>${html(prefs[k]==="off"?label+" выкл.":values[prefs[k]])}</b>${icon('down',14)}<select aria-label="${label}" data-pref="${k}">${Object.entries(values).map(([v,n])=>`<option value="${v}" ${prefs[k]===v?'selected':''}>${n}</option>`).join('')}</select></label>`
}
function controls(){
 $('#switch').innerHTML=!song?'':`<div class="navrow">${Object.entries({text:'Текст',notes:'Разбор',sounds:'Звуки'}).map(([key,title])=>button('page:'+key,title,title,'tab '+(page===key?'on':''),'aria-pressed="'+(page===key)+'"')).join('')}
  <div class="spacer"></div>
  ${page==='text'?button('filter','Избранные строки',icon('saved',19,filter),'circle '+(filter?'lit':''),'aria-pressed="'+filter+'"'):''}</div>
  <div class="options">${page==='text'?picker('pron','Чтение',scripts):''}${picker('language','Перевод',langs)}<div class="spacer"></div>
  ${page==='text'&&!song.audio?button('attach','Добавить MP3',icon('plus',15)+'MP3','attach'):''}</div>`;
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
 const markedText=!!isSaved(i),note=song.notes[l.note],timed=song.audio&&l.start!=null;
 const handle=timed?icon('play',16,true):String(i+1).padStart(2,'0');
 return `<article id="line${i}" data-i="${i}" class="line${i===marked?' current':''}">
 <div class="verse">
 ${button('line:'+i,(timed?'Слушать строку ':'Открыть строку ')+(i+1),handle,'number '+(timed?'listen':''))}
 <div class="words"><div class="arabic" dir="rtl" lang="ar">${arText(l.ar)}</div>
 ${layer(song.pronunciation[l.key],'pron',scripts,'Чтение','phon')}
 ${layer(song.translations[l.key],'language',langs,'Перевод','trans')}
 ${note?button('explain:'+i,'Пояснение к строке '+(i+1),icon('book',15)+'<bdi dir="rtl" lang="ar">'+html(note.phrase)+'</bdi>'+icon('down',12),'explain','aria-expanded="false"'):''}
 </div>
 ${button('save:'+i,'В избранное · '+(i+1),icon('saved',18,markedText),'circle save '+(markedText?'lit':''),'aria-pressed="'+markedText+'"')}</div>
 ${note?`<div class="comment" hidden>${bi(note)}</div>`:''}</article>`
}
function renderContent(){
 const box=$('#content');box.innerHTML='';if(!song)return;
 if(page==='text'){
  let out=filter?'<h3>Избранное</h3>':'',count=0;
  lines().forEach((l,i)=>{
   if(filter&&!isSaved(i))return;
   if(!filter&&l.section)out+='<h3>'+html(l.section)+'</h3>';
   out+=lineHTML(l,i);count++;
  });
  box.innerHTML=count?out:'<div class="empty">Сохраняйте строки с помощью значка закладки.<br>'+button('filter','Показать все строки','Все строки','link')+'</div>';
 }else if(page==='notes'){
  const seen=new Set();
  box.innerHTML='<section class="summary"><h2>О песне</h2>'+bi(song.metadata.summary)+'</section>'+lines().map((l,i)=>{
   if(!l.note||seen.has(l.note))return '';
   seen.add(l.note);const n=song.notes[l.note];
   return `<section class="detail">${button('jump:'+i,'К строке '+(i+1),'Строка '+(i+1)+icon('right',14),'jump')}<bdi lang="ar" dir="rtl">${html(n.phrase)}</bdi>${bi(n)}</section>`
  }).join('')
 }else{
  box.innerHTML=`<section class="summary"><h2>Как читать</h2>${bi({
    ru:'В кириллице ударение отмечено знаком ´, длина гласной знаком ː. В латинице длинные гласные отмечены чертой (ā, ī, ū, ē, ō). Двойной согласный задержите чуть дольше. Нажмите на подчёркнутую букву в тексте, чтобы открыть подсказку.',
    en:'Cyrillic marks stress with ´ and vowel length with ː. A bar marks long vowels in Latin script (ā, ī, ū, ē, ō). Hold doubled consonants a little longer. Tap a dotted Arabic letter for help.'})}
    <strong>${html(song.metadata.dialect)}</strong>${song.metadata.verified===true?'':bi({ru:'Предварительное чтение по тексту. Произношение в песне может отличаться.',en:'The guide is based on the written lyrics. The sung pronunciation may differ.'})}</section>
   <div class="soundlist">${sounds.map((a,i)=>button('sound:'+i,a[0]+' · '+a[1],`<b lang="ar">${a[0]}</b><span>${a[2]} · ${a[1]}</span>${icon('right',16)}`,'sounditem')).join('')}</div>`
 }
}
function draw(){applyTheme();rail();lead();controls();renderContent();player()}
function showSheet(title,body){
 dialog.innerHTML=`<div class="sheethead"><h2 id="sheetTitle">${html(title)}</h2>${fold('close','Закрыть','close')}</div><div class="sheetbody">${body}</div>`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function soundDetail(i){
 const a=sounds[i],index=lines().findIndex(l=>l.ar.includes(a[0]));
 const custom=song.metadata.sounds?.[a[0]];
 showSheet('Произношение',`<div class="letter"><b lang="ar">${a[0]}</b><strong>${a[2]} · ${a[1]}</strong><bdi dir="rtl" lang="ar">${a[5]}</bdi></div>${bi({ru:a[3],en:a[4]})}
 ${custom?'<h3>'+html(song.metadata.dialect)+'</h3>'+bi(custom):''}
 ${index>=0?`<h3>В этой песне</h3><div lang="ar" dir="rtl" class="arabic">${html(lines()[index].ar)}</div>${button('example:'+index,'Пример из песни',song.audio&&lines()[index].start!=null?icon('play',15,true)+'Слушать пример':'Перейти к строке','primary')}`:''}`);
}
function group(key,title,choices){
 return `<div class="field"><strong>${title}</strong><div class="seg">${Object.entries(choices).sort((a,b)=>key==='speed'?Number(a[0])-Number(b[0]):0).map(([v,label])=>button('pref:'+key+':'+v,label,label,prefs[key]===v?'chosen':'','aria-pressed="'+(prefs[key]===v)+'"')).join('')}</div></div>`;
}
function settings(){
 const y=dialog.open?dialog.scrollTop:0;
 showSheet('Настройки',`<h3>Чтение</h3>
 <div class="levels">${['С опорой','С переводом','Самостоятельно'].map((l,i)=>button('level:'+i,l,l,'level'+(prefs.pron===['cyr','off','off'][i]&&prefs.language===['ru','ru','off'][i]?' chosen':''))).join('')}</div>
 ${group('pron','Произношение',scripts)}${group('language','Перевод',langs)}
 <small>Коснитесь скрытой подсказки, чтобы показать её для одной строки.</small>
 <h3>Плеер</h3>${group('mode','Нажатие на строку',{learn:'Одна строка',listen:'Слушать дальше'})}
 ${group('speed','Скорость',{'0.75':'0,75×','0.9':'0,9×','1':'1×'})}
 ${group('loops','Повторы одной строки',{'1':'Один','3':'Три',inf:'Без конца'})}
 ${group('gap','Пауза между повторами',{'0':'Нет','2':'2 с','4':'4 с','6':'6 с'})}
 ${group('follow','Прокрутка за музыкой',{yes:'Вкл.',no:'Выкл.'})}
 <h3>Вид</h3>${group('theme','Оформление',{auto:'Системное',light:'Светлое',dark:'Тёмное'})}
 ${button('help','Установка и хранение',icon('info',17)+'Установка и хранение','link')}`);
 dialog.scrollTop=y;
}
function manage(){
 const count=lines().filter(l=>l.start!=null).length;
 showSheet(song.metadata.name,`<p>${lines().length} строк · ${song.audio?'С аудио':'Без аудио'} · Синхронизировано ${count}</p>
 ${button('attach','Выбрать запись',icon('music')+(song.audio?'Заменить запись':'Добавить MP3'),'listbtn')}
 ${song.audio?button('align','Синхронизация',icon('sync')+'Синхронизация строк','listbtn'):''}
 ${button('export','Сохранить ZIP',icon('download')+'Сохранить пакет песни','listbtn')}
 <small>Архив содержит текст, переводы, произношение, разбор и добавленную запись. Сохраните копию в iCloud Drive.</small>
 ${button('remove','Удалить песню',icon('trash')+'Удалить с устройства','listbtn danger')}`);
}
function help(){
 showSheet('Установка и хранение',`<h3>На iPhone</h3><p>Откройте сайт в Safari. В меню «Поделиться» выберите «На экран Домой» и включите «Открывать как веб-приложение». Запустите Nawa с нового значка, пока есть интернет.</p>
 <h3>Мои песни</h3><p>Нажмите «Добавить песню» и выберите ZIP-пакет Nawa в «Файлах». Распаковывать его не нужно. Нажмите ••• на обложке для добавления записи и синхронизации.</p>
 <h3>Прослушивание</h3><p>Кнопка ▶ возле строки проигрывает её отдельно. Внизу переключитесь со «Строки» на «Песню», чтобы слушать дальше. Коснитесь подчёркнутой буквы для разбора звука.</p>
 <h3>Офлайн</h3><p>${standalone?'Это отдельная локальная копия. Установка через Safari доступна в веб-версии.':offline?'Интерфейс сохранён на устройстве.':'Для первого запуска нужно подключение к интернету. Дождитесь статуса «Доступно офлайн».'}</p>
 <p>${db?'Импортированные песни хранятся на этом устройстве.':'Хранилище недоступно. Изменения останутся только до закрытия страницы.'} Nawa не загружает песни на сервер и не синхронизирует их автоматически. Сохраните резервные копии в iCloud Drive на случай очистки хранилища.</p>
 ${button('import','Добавить песню',icon('plus')+'Добавить песню','primary')}`);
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
function stop(){
 finishedLine=false;segment=null;clearTimeout(gapTimer);gapTimer=null;
 audio.pause();cancelAnimationFrame(frame);refreshPlayer();
}
function resetTrack(){
 stop();if(url){URL.revokeObjectURL(url);url=''}
 audio.removeAttribute('src');audio.load();
 if(song?.audio){url=URL.createObjectURL(song.audio);audio.src=url;audio.preservesPitch=true;audio.playbackRate=Number(prefs.speed)}
}
function choose(s,restore=false){
 if(dialog.open)dialog.close();
 song=s;page='text';filter=false;marked=-1;prefs.last=currentId()||'';remember();
 resetTrack();draw();window.scrollTo(0,0);
 const index=prefs.positions[currentId()];
 if(restore&&index>0&&lines()[index]){focusLine(index);$('#line'+index)?.scrollIntoView({block:'center'})}
}
function player(){
 const dock=$('#dock');dock.hidden=!song?.audio;
 if(dock.hidden){dock.innerHTML='';return}
 dock.innerHTML=`<div class="deck">
 <div class="timeline"><time id="elapsed"></time><input type="range" min="0" max="1" step=".01" value="0" aria-label="Позиция" id="seek"><time id="duration"></time></div>
 <div class="transport">
 ${button('mode','Режим воспроизведения',icon(prefs.mode==='listen'?'music':'repeat',16)+(prefs.mode==='listen'?'Песня':'Строка'),'mode')}
 ${fold('prev','Предыдущая строка','prev')}
 ${button('play','Слушать',icon('play',22,true),'bigplay','id="toggle"')}
 ${fold('next','Следующая строка','next')}
 ${button('speed','Изменить скорость',prefs.speed.replace('.',',')+'×','rate')}
 </div></div>`;
 $('#seek').oninput=e=>{finishedLine=false;segment=null;clearTimeout(gapTimer);gapTimer=null;audio.currentTime=+e.target.value;refreshPlayer()};
 refreshPlayer()
}
let activeButton;
function updateRowButton(){
 const candidate=marked>=0&&song?.audio?$('#line'+marked+' .listen'):null;
 const next=candidate&&(!audio.paused||gapTimer)?candidate:null;
 if(activeButton===next)return;
 if(activeButton){
  activeButton.innerHTML=icon('play',16,true);
  activeButton.setAttribute('aria-label',activeButton.title)
 }
 activeButton=next;
 if(next){next.innerHTML=icon('pause',16,true);next.setAttribute('aria-label','Остановить строку '+(marked+1))}
}
function refreshPlayer(){
 updateRowButton();
 if(!$('#toggle'))return;
 const paused=audio.paused&&!gapTimer,b=$('#toggle');
 if(b.dataset.paused!==String(paused)){b.dataset.paused=paused;b.innerHTML=icon(paused?'play':'pause',22,true);b.setAttribute('aria-label',paused?'Слушать':'Пауза');b.title=paused?'Слушать':'Пауза'}
 const d=audio.duration||1, t=audio.currentTime;
 $('#elapsed').textContent=clock(t);$('#duration').textContent=clock(audio.duration);
 $('#seek').max=d;$('#seek').value=t;$('#seek').style.setProperty('--pos',(t/d*100)+'%')
}
function startAudio(){
 audio.playbackRate=+prefs.speed;
 audio.play().catch(e=>{if(e.name!=='AbortError'){stop();toast('Не удалось воспроизвести запись. Проверьте MP3.')}});
}
function finishSegment(){
 if(!segment||gapTimer)return;
 audio.pause();cancelAnimationFrame(frame);
 if(--segment.remaining>0){
  gapTimer=setTimeout(()=>{gapTimer=null;if(segment){audio.currentTime=segment.start;startAudio()}},Number(prefs.gap)*1000);
 }else{segment=null;finishedLine=true}
 refreshPlayer()
}
function tick(){
 cancelAnimationFrame(frame);
 if(editing){syncDisplay();if(editing.testEnd!=null&&audio.currentTime>=editing.testEnd){audio.pause();editing.testEnd=null}}
 else if(segment){
  if(!audio.seeking&&audio.currentTime>=segment.end-.008){finishSegment();return}
 }else if(!audio.seeking&&audio.duration){
  const t=audio.currentTime;
  const i=lines().findIndex(l=>l.start!=null&&t>=l.start&&t<l.end);
  if(i!==marked)focusLine(i,prefs.follow==='yes');
 }
 refreshPlayer();
 if(!audio.paused)frame=requestAnimationFrame(tick);
}
audio.addEventListener('play',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);refreshPlayer()});
audio.addEventListener('pause',()=>{refreshPlayer();if(editing)syncDisplay()});
audio.addEventListener('timeupdate',()=>{if(segment&&!gapTimer&&!audio.seeking&&audio.currentTime>=segment.end-.008)finishSegment();if(editing)syncDisplay()});
audio.addEventListener('ended',()=>{if(segment)finishSegment();else refreshPlayer()});
audio.addEventListener('loadedmetadata',()=>{refreshPlayer();if(editing)syncDisplay()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(segment||editing))stop()});
function playLine(i,single=prefs.mode==='learn',scroll=false){
 const l=lines()[i];if(!l)return;
 if(!song.audio){focusLine(i);showSheet('Строка '+(i+1),`<div lang="ar" dir="rtl" class="arabic">${html(l.ar)}</div>
  <p class="phon">${html(song.pronunciation[l.key].cyr)}<br>${html(song.pronunciation[l.key].lat)}</p>
  ${bi(song.translations[l.key])}
  <small>Для прослушивания этой строки добавьте запись и отметьте её начало и конец.</small>${button('attach','Добавить MP3',icon('music',16)+'Добавить MP3','primary')}`);return}
 if(l.start==null){align(i);return}
 if(l.start>=audio.duration){toast('Метка за пределами записи. Проверьте синхронизацию.');return}
 stop();focusLine(i,scroll);
 if(single)segment={start:l.start,end:l.end,remaining:prefs.loops==='inf'?Infinity:+prefs.loops};
 audio.currentTime=l.start;startAudio()
}
function move(delta){
 const i=marked<0?lines().findLastIndex(l=>l.start!=null&&l.start<=audio.currentTime):marked;
 let j=i+delta;
 while(j>=0&&j<lines().length&&(lines()[j].start==null||(filter&&!isSaved(j))))j+=delta;
 if(!lines().some(l=>l.start!=null)){align(0);return}
 if(j>=0&&j<lines().length)playLine(j,undefined,true);else toast('Нет другой размеченной строки.')
}
function checkTrack(blob){
 return new Promise((ok,fail)=>{
  const probe=new Audio(),src=URL.createObjectURL(blob);
  function clean(){clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null;probe.removeAttribute('src');URL.revokeObjectURL(src)}
  function bad(){clean();fail(new Error('Не удалось прочитать MP3.'))}
  const timer=setTimeout(bad,15000);
  probe.onloadedmetadata=()=>{const t=probe.duration;if(!(t>0&&Number.isFinite(t)))return bad();clean();ok(t)};
  probe.onerror=bad;probe.preload='metadata';probe.src=src;
 })
}
async function attach(file){
 const target=song;
 if(!file)return;
 if(!/\.mp3$/i.test(file.name)||file.size>75*1024*1024)throw Error('Нужен файл MP3 до 75 МБ.');
 const blob=file.slice(0,file.size,'audio/mpeg'),duration=await checkTrack(blob);
 if(target!==song)return;
 const had=!!target.audio;
 if(had&&!confirm('Заменить запись и сбросить метки времени?'))return;
 const updated={...target,audio:blob};
 if(had){
  updated.lyrics=lines().map(l=>({...l,start:null,end:null}));
  updated.metadata={...target.metadata,verified:false};
 }
 if(updated.lyrics.some(l=>l.end>duration+.1))throw Error('Запись короче разметки.');
 await put(updated);choose(updated);
 if(!updated.lyrics.some(l=>l.start!=null))align(0);else toast('Запись добавлена')
}
async function importFiles(list){
 let last,errors=[];
 for(const file of list){
  try{
   const next=await Archive.unpack(file);
   const other=songs.find(s=>s.metadata.id===next.metadata.id);
   if(other&&!confirm('Заменить «'+other.metadata.name+'» вместе с записью и разметкой?'))continue;
   if(next.audio){const duration=await checkTrack(next.audio);if(next.lyrics.some(l=>l.end>duration+.1))throw Error('Разметка длиннее записи.')}
   await put(next);last=next;
  }catch(e){errors.push(file.name+' · '+(e.name==='Error'?e.message:'Нужен ZIP-пакет Nawa.'))}
 }
 if(last){choose(last);try{navigator.storage?.persist?.().catch(()=>{})}catch{}}
 if(errors.length)showSheet('Не удалось открыть',errors.map(e=>'<p>'+html(e)+'</p>').join(''));
 else if(last)toast(db?'Песни добавлены':'Открыто только на время сеанса')
}
async function exportSong(){
 const target=song,b=await Archive.pack(target);
 const link=document.createElement('a');link.download=target.metadata.id+'.zip';link.href=URL.createObjectURL(b);
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
// Edit times per occurrence. Draft edits never touch the stored song until Save.
function align(i=0){
 stop();
 editing={draft:lines().map(l=>({...l})),index:i,testEnd:null};
 showSheet('Синхронизация',`<div class="sync">
 <small>Нажимайте «Начало» в момент вступления и «Конец» после последнего слога. Следующая строка откроется сама.</small>
 <div class="syncRow">${fold('earlier','Назад','prev')}<select id="where" aria-label="Номер строки">${lines().map((_,n)=>'<option value="'+n+'">Строка '+(n+1)+' из '+lines().length+'</option>').join('')}</select>${fold('later','Вперёд','next')}</div>
 <div class="arabic" id="cue" dir="rtl" lang="ar"></div>
 <div class="syncRow">${fold('rewind','Назад на 2 секунды','prev')}<button data-action="preview" id="preview" class="primary">Слушать</button><time id="now"></time></div>
 <input id="pos" type="range" max="1" step="0.01" value="0" aria-label="Место в записи">
 <div class="grid2"><button data-action="in" class="level">Начало</button><button data-action="out" class="level">Конец →</button>
 <input type="number" step=".001" min="0" id="start" inputmode="decimal" placeholder="Начало, с" aria-label="Начало, с">
 <input type="number" step=".001" min="0" id="end" inputmode="decimal" placeholder="Конец, с" aria-label="Конец, с">
 <button data-action="test" class="level">Проверить</button><button data-action="clear" class="level">Сбросить</button></div>
 <div id="issue" role="status"></div>
 <button data-action="commit" class="primary">Сохранить разметку</button>
 </div>`);
 $('#pos').oninput=e=>{editing.testEnd=null;audio.currentTime=+e.target.value;syncDisplay()};
 $('#where').onchange=e=>showCue(+e.target.value,true);
 for(const k of ['start','end'])$('#'+k).oninput=e=>{editing.draft[editing.index][k]=e.target.value===''?null:+e.target.value;$('#issue').textContent=''};
 showCue(i,true)
}
function showCue(i,seek=false){
 const d=editing.draft,l=d[i];if(!l)return;
 editing.index=i;editing.testEnd=null;
 $('#cue').textContent=l.ar;$('#where').value=i;$('#issue').textContent='';
 $('#start').value=l.start??'';$('#end').value=l.end??'';
 if(seek){audio.pause();audio.currentTime=l.start??d[i-1]?.end??0}
 syncDisplay()
}
function syncDisplay(){
 if(!editing||!$('#pos'))return;
 $('#preview').textContent=audio.paused?'Слушать':'Пауза';$('#now').textContent=clock(audio.currentTime,true);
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
  if(l.start==null||t-l.start<.06)return warn('Сначала отметьте начало строки.');
  l.end=t;showCue(Math.min(i+1,d.length-1));if(i===d.length-1)audio.pause()
 }
 if(a==='test'){
  if(l.start==null||l.end==null||l.end<=l.start)return warn('Проверьте обе метки.');
  editing.testEnd=l.end;audio.currentTime=l.start;startAudio()
 }
 if(a==='commit'){
  let prev=0;
  for(let n=0;n<d.length;n++){
   const {start,end}=d[n];if(start==null&&end==null)continue;
   if(start==null||end==null||start<prev||end-start<.06||end>audio.duration+.02){
    showCue(n,true);return warn('Проверьте начало, конец и пересечения с предыдущей строкой.')
   }
   prev=end;
  }
  const updated=Archive.validate({...song,lyrics:d});
  await put(updated);song=updated;quitEdit();dialog.close();draw();toast(db?'Разметка сохранена':'Скачайте архив, чтобы сохранить разметку')
 }
}
function quitEdit(){if(editing){editing=null;stop()}}
function dismiss(){
 if(editing&&JSON.stringify(editing.draft)!==JSON.stringify(lines())&&!confirm('Закрыть без сохранения разметки?'))return;
 quitEdit();dialog.close()
}
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientY<dialog.getBoundingClientRect().top)dismiss()});
function changePref(k,v){
 if(['mode','loops','gap'].includes(k))stop();
 prefs[k]=v;remember();applyTheme();
 if(['pron','language','level'].includes(k)){
   const anchor=$$('.line').find(l=>l.getBoundingClientRect().top>140),y=anchor?.getBoundingClientRect().top;
   controls();renderContent();
   if(anchor)window.scrollBy(0,$('#'+anchor.id).getBoundingClientRect().top-y);
 }
 if(k==='speed')audio.playbackRate=+v;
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
  case 'library':showSheet('Библиотека',library());break;
  case 'settings':settings();break;
  case 'pref':changePref(v,val);settings();break;
  case 'level':prefs.pron=i===0?'cyr':'off';prefs.language=i===2?'off':'ru';changePref('level',i);settings();break;
  case 'help':help();break;
  case 'import':dialog.close();$('#imports').click();break;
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
  case 'line':if(marked===i&&(!audio.paused||gapTimer))stop();else playLine(i);break;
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
    if(!confirm('Удалить «'+song.metadata.name+'» с устройства? Файл в iCloud останется.'))break;
    await dbOp('delete',currentId());
    delete prefs.marks[currentId()];delete prefs.positions[currentId()];
    songs=songs.filter(s=>s!==song);choose(songs[0]||null);break
  }
  case 'mode':changePref('mode',prefs.mode==='listen'?'learn':'listen');toast(prefs.mode==='listen'?'Нажатие продолжит песню':'Нажатие сыграет одну строку');break;
  case 'speed':changePref('speed',({'1':'0.75','0.75':'0.9','0.9':'1'})[prefs.speed]);break;
  case 'prev':move(-1);break;
  case 'next':move(1);break;
  case 'play':
   if(gapTimer){stop();break}
   if(!audio.paused){audio.pause();break}
   if(finishedLine&&prefs.mode==='learn'&&marked>=0&&lines()[marked]?.start!=null)playLine(marked);
   else startAudio();break
 }
}
function report(e){console.error(e);if(dialog.open&&$('#issue'))$('#issue').textContent=e.message;else toast(e.name==='Error'?e.message:'Не удалось сохранить данные. Проверьте свободное место.')}
document.addEventListener('click',e=>{
 const hit=e.target.closest('[data-action]');
 if(hit){handle(hit,hit.dataset.action).catch(report);return}
 const row=e.target.closest('.line');if(row&&!window.getSelection()?.toString()){
   const i=+row.dataset.i;
   if(song.audio)playLine(i);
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
 try{db=await dbOpen();songs=(await dbOp('getAll')).map(Archive.validate)}catch{db=null;toast('Доступно только на время сеанса.')}
 if(window.privateLibrary&&(!prefs.seeded||!db)){
  for(const s of window.privateLibrary)if(!songs.some(x=>x.metadata.id===s.metadata.id)){
   if(s.b64){const binary=atob(s.b64);s.audio=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:'audio/mpeg'});delete s.b64}
   await put(Archive.validate(s));
  }
  if(db)prefs.seeded=true;
 }
 choose(songs.find(s=>s.metadata.id===prefs.last)||songs[0]||null,true);
 if(!standalone&&'serviceWorker' in navigator){
  try{
   await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
   await navigator.serviceWorker.ready;offline=true;rail()
  }catch{toast('Не удалось подготовить офлайн-режим. Откройте настройки.')}
 }
}
boot().catch(report);
