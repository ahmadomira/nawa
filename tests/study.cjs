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
test('an original in either language uses the corresponding reading and preserves repeated lines',async()=>{
 for(const lang of ['en','ru']){
  const text=fixture.translations.a[lang];
  const s={metadata:{version:2,source:lang,id:'sample',title:'Test',artist:'Test'},
    lyrics:[{key:'a',text,start:1,end:2},{key:'a',text,start:4,end:5}],
    translations:{a:{ar:'نعم'}},study:{[lang]:{entries:{a:{reading:'test',ar:'شرح'}}}}};
  const item=await Archive.unpack(await Archive.pack(s));
  assert.equal(Study.target(item,'ar'),lang);
  assert.equal(Study.fields(item,item.lyrics[1],lang).lesson,text);
  assert.equal(Study.fields(item,item.lyrics[0],lang).reading,'test');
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
