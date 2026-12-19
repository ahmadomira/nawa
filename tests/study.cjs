// Run from the repository root with Node 22 or later. These fixtures contain no song data.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {Archive,Study,createReaderVoice}=Function("const ui=k=>k;\n"+fs.readFileSync('archive.js','utf8')+'\n'+fs.readFileSync('study.js','utf8')+'\nreturn {Archive,Study,createReaderVoice}')();
const fixture={
 metadata:{version:1,id:'sample',name:'A',artist:'Artist',dialect:'Language',title:'Title',summary:{ru:'B',en:'B'}},
 lyrics:[{key:'a',ar:'نعم',start:1,end:3,section:''}],translations:{a:{ru:'Да',en:'Yes'}},
 pronunciation:{a:{cyr:'C',lat:'L'}},notes:{}
};
test('existing archives and independent study targets',async()=>{
 const song=await Archive.unpack(await Archive.pack(structuredClone(fixture)));
 assert.deepEqual(song,fixture);
 for(const language of ['en','ru']){
  const line=Study.fields(song,song.lyrics[0],language);
  assert.equal(Study.target(song,language),language);
  assert.equal(line.arabic,'نعم');
  assert.equal(line.lesson,song.translations.a[language]);
 }
});
test('upgrading matching text retains local time and audio',()=>{
 const old=structuredClone(fixture),next=structuredClone(fixture);
 old.audio=new Blob(['fixture']);old.lyrics[0].end=2;
 next.study={en:{entries:{a:{ar:'شرح'}}}};
 assert(Study.matches(old,next));
 const newSong=Study.merge(old,next);
 assert.equal(newSong.lyrics[0].end,2);assert.equal(newSong.audio,old.audio);
 assert.equal(newSong.study.en.entries.a.ar,'شرح');
 next.translations.a.en='changed';
 assert(!Study.matches(old,next));
});
test('English lessons ignore both legacy reading fields and keep the voice, notes and original data',async()=>{
 const song=structuredClone(fixture);
 song.pronunciation.a.ar='fallback';
 song.study={en:{entries:{a:{ar:'شرح',reading:'hint',voice:'YQ=='}}},ru:{entries:{a:{reading:'Russian hint'}}}};
 const t=Study.fields(song,song.lyrics[0],'en');
 assert.equal(t.reading,'');
 assert.equal(t.entry.ar,'شرح');
 assert.equal(t.entry.voice,'YQ==');
 assert.equal(Study.fields(song,song.lyrics[0],'ru').reading,'Russian hint');
 assert.deepEqual(await Archive.unpack(await Archive.pack(song)),song);
 delete song.study.en.entries.a.reading;
 delete song.study.ru.entries.a.reading;
 assert.equal(Study.fields(song,song.lyrics[0],'en').reading,'');
 assert.equal(Study.fields(song,song.lyrics[0],'ru').reading,'fallback');
});
test('originals preserve repeated lines and only Russian shows reading hints',async()=>{
 for(const lang of ['en','ru']){
  const text=fixture.translations.a[lang];
  const s={metadata:{version:2,source:lang,id:'sample',title:'Test',artist:'Test'},
    lyrics:[{key:'a',text,start:1,end:2},{key:'a',text,start:4,end:5}],
    translations:{a:{ar:'نعم'}},study:{[lang]:{entries:{a:{reading:'test',ar:'شرح'}}}}};
  const item=await Archive.unpack(await Archive.pack(s));
  assert.equal(Study.target(item,'ar'),lang);
  assert.equal(Study.fields(item,item.lyrics[1],lang).lesson,text);
  assert.equal(Study.fields(item,item.lyrics[0],lang).reading,lang==='ru'?'test':'');
  assert.throws(()=>Archive.validate({...item,translations:{}}));
  assert.throws(()=>Archive.validate({...item,study:{[lang]:{entries:{a:{voice:'!!'}}}}}));
 }
});
test('never send a study line to a remote voice',()=>{
 const errors=[],spoken=[];
 const win={SpeechSynthesisUtterance:class {},speechSynthesis:{
  getVoices:()=>[{lang:'en-US',localService:false}],speak:voice=>spoken.push(voice),cancel(){}}};
 const reader=createReaderVoice(win,{},()=>{},()=>errors.push(true));
 reader.start({text:'Test',lang:'en',speed:1});
 assert.equal(spoken.length,0);assert.equal(errors.length,1);
 win.speechSynthesis.getVoices=()=>[{lang:'en-US',localService:true}];
 reader.start({text:'Test',lang:'en',speed:1});
 assert.equal(spoken.length,1);reader.stop();assert.equal(reader.active,null);
});
