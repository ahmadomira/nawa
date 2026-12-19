// Fixed song format. Only read expected root entries, never write paths to disk.
'use strict';
const Archive=(()=>{
 const parts=['metadata','lyrics','translations','pronunciation','notes','study'];
 const utf=new TextEncoder(),read=new TextDecoder('utf-8',{fatal:true});
 const table=Uint32Array.from({length:256},(_,c)=>{
  for(let n=0;n<8;n++)c=(c>>>1)^((c&1)?0xedb88320:0);return c;
 });
 function crc(data){let c=-1;for(let i=0;i<data.length;i++)c=(c>>>8)^table[(c^data[i])&255];return (~c)>>>0}
 function assert(ok,msg=ui('invalid')){if(!ok)throw new Error(msg)}
 const id=v=>typeof v==='string'&&/^[\w-]{1,70}$/.test(v)&&!Object.hasOwn(Object.prototype,v);
 const str=(s,max=500)=>typeof s==='string'&&s.trim()&&s.length<=max;
 function validate(song){
  const {metadata:m,lyrics:lines,translations:t,pronunciation:p,notes}=song;
  const legacy=m?.version===1;
  assert((legacy||(m?.version===2&&['en','ru'].includes(m.source)))&&id(m.id)&&str(m.title,128)&&str(m.artist,128),ui('version'));
  if(!legacy){
   assert(m.name==null||str(m.name,128),ui('version'));
   song.pronunciation??={};song.notes??={};
  }
  const study=song.study;
  if(study!==undefined){
   assert(study&&typeof study==='object'&&!Array.isArray(study),ui('badNotes'));
   for(const [lang,guide] of Object.entries(study)){
    assert(['en','ru'].includes(lang)&&(legacy||lang===m.source)&&guide&&typeof guide.entries==='object'&&guide.entries,ui('badNotes'));
    if(guide.summary!=null)assert(str(guide.summary,6000),ui('badNotes'));
    for(const [key,e] of Object.entries(guide.entries)){
     assert(id(key)&&e&&typeof e==='object'&&(!e.phrase||str(e.phrase))&&(!e.ar||str(e.ar,4000))&&(!e.reading||str(e.reading,1000)),ui('badNotes'));
     if(e.voice!=null)assert(str(e.voice,300000)&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.voice)&&e.voice.length%4===0,ui('badNotes'));
    }
   }
  }
  if(legacy)assert([m.name,m.title,m.artist,m.dialect].every(v=>str(v,128))&&str(m.summary?.ru,6000)&&str(m.summary.en,6000),ui('version'));
  assert(Array.isArray(lines)&&lines.length&&lines.length<=1000&&t&&(!legacy||(p&&notes)));
  let prev=-1;
  for(const l of lines){
   const k=l.key;
   if(l.sectionAr!=null)assert(typeof l.sectionAr==='string'&&l.sectionAr.length<=100,ui('missing'));
   if(!legacy){
    assert(id(k)&&str(l.text)&&str(t[k]?.ar)&&(!l.section||str(l.section,100)),ui('missing'));
    if(p?.[k]?.ar!=null)assert(str(p[k].ar,1000),ui('missing'));
   }else assert(id(k)&&!Object.hasOwn(l,'text')&&str(l.ar)&&typeof l.section==='string'&&l.section.length<=100&&str(t[k]?.ru)&&str(t[k].en)&&str(p[k]?.cyr)&&str(p[k].lat),ui('missing'));
   if(legacy&&l.note)assert(id(l.note)&&str(notes[l.note]?.phrase)&&str(notes[l.note].ru,4000)&&str(notes[l.note].en,4000),ui('badNotes'));
   if(l.start===null&&l.end===null)continue;
   assert(Number.isFinite(l.start)&&Number.isFinite(l.end)&&l.start>=prev&&l.start>=0&&l.end-l.start>=.06&&l.end<36000,ui('badTiming'));
   prev=l.end;
  }
  return song;
 }
 async function inflate(b,size){
  const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out=new Uint8Array(size);let offset=0;
  try{while(true){const {value,done}=await stream.read();if(done)break;assert(offset+value.length<=size);out.set(value,offset);offset+=value.length}}
  finally{await stream.cancel().catch(()=>{})}
  assert(offset===size);return out;
 }
 async function decode(file,allowCollection){
  assert(file.size<=80*1024*1024,ui('size'));
  const raw=await file.arrayBuffer(),bytes=new Uint8Array(raw),d=new DataView(raw);
  const u=i=>d.getUint16(i,true),v=i=>d.getUint32(i,true);
  let end=bytes.length-22;
  while(end>=0&&end>=bytes.length-65557&&v(end)!==0x06054b50)end--;
  assert(end>=0&&v(end)===0x06054b50&&u(end+10)<=100&&u(end+4)===0);
  let pos=v(end+16);const song={},seen=new Set(),nested=[];let total=0;
  for(let i=0;i<u(end+10);i++){
   assert(v(pos)===0x02014b50);
   const name=read.decode(bytes.subarray(pos+46,pos+46+u(pos+28)));
   const size=v(pos+24),packed=v(pos+20),mode=u(pos+10),hash=v(pos+16),off=v(pos+42),flag=u(pos+8);
   pos+=46+u(pos+28)+u(pos+30)+u(pos+32);
   // A collection holds intact Nawa ZIP files, optionally under a top-level folder.
   if(name.split('/').some(s=>s.startsWith('.')||s==='__MACOSX'))continue;
   const child=/^(?:[^/\\]+\/)?[^/\\]+\.zip$/i.test(name);
   if(child)assert(allowCollection&&nested.length<40,ui('collectionError'));
   const audio=name==='audio.mp3',key=name.replace(/\.json$/,'');
   if(!child&&!audio&&(!name.endsWith('.json')||!parts.includes(key)))continue;
   total+=size;
   assert(total<=80*1024*1024,ui('size'));
   assert(!seen.has(name)&&!(flag&1)&&[0,8].includes(mode)&&size>0&&size<=(child?80:audio?75:2)*1024*1024&&v(off)===0x04034b50);
   seen.add(name);
   const begin=off+30+u(off+26)+u(off+28);assert(begin+packed<=end);
   let data=bytes.subarray(begin,begin+packed);
   if(mode===8)data=await inflate(data,size);
   assert(data.length===size&&crc(data)===hash,ui('corrupt'));
   if(child)nested.push(new Blob([data],{type:'application/zip'}));
   else if(audio)song.audio=new Blob([data],{type:'audio/mpeg'});
   else song[key]=JSON.parse(read.decode(data));
  }
  if(!nested.length)return [validate(song)];
  assert(!Object.keys(song).length,ui('collectionError'));
  const all=[],ids=new Set();
  for(const archive of nested){
   const item=await unpack(archive);
   assert(!ids.has(item.metadata.id),ui('collectionError'));
   ids.add(item.metadata.id);all.push(item);
  }
  return all;
 }
 async function unpack(file){return (await decode(file,false))[0]}
 async function unpackMany(file){return decode(file,true)}
 async function pack(song){
  validate(song);
  const all=[],dir=[];let offset=0;
  for(const k of [...parts.filter(key=>song[key]!=null),...(song.audio?['audio']:[])]){
   const n=utf.encode(k==='audio'?'audio.mp3':k+'.json');
   const b=k==='audio'?new Uint8Array(await song.audio.arrayBuffer()):utf.encode(JSON.stringify(song[k],null,2));
   const h=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
   h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(12,33,true);
   h.setUint32(14,crc(b),true);h.setUint32(18,b.length,true);h.setUint32(22,b.length,true);h.setUint16(26,n.length,true);
   c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);
   new Uint8Array(c.buffer).set(new Uint8Array(h.buffer,4),6);c.setUint32(42,offset,true);
   all.push(h,n,b);dir.push(c,n);offset+=30+n.length+b.length;
  }
  const last=new DataView(new ArrayBuffer(22));
  last.setUint32(0,0x06054b50,true);last.setUint16(8,dir.length/2,true);last.setUint16(10,dir.length/2,true);
  last.setUint32(12,dir.reduce((a,b)=>a+b.byteLength,0),true);last.setUint32(16,offset,true);
  return new Blob([...all,...dir,last],{type:'application/zip'});
 }
 return {unpack,unpackMany,pack,validate};
})();
