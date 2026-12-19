'use strict';
// Deliberately limited to iCloud Drive. No proxy, stored links, accounts or background work.
const Drive=(()=>{
 const resolveURL='https://ckdatabasews.icloud.com/database/1/com.apple.cloudkit/production/public/records/resolve';
 const limit=80*1024*1024;
 function parsed(input){
  let url;
  try{url=new URL(input.trim())}catch{return null}
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port?url:null;
 }
 function asset(url){
  return url&&/^(?:[a-z0-9-]+\.)+icloud-content\.com$/i.test(url.hostname);
 }
 function parse(input){
  if(!input||input.length>8192)return null;
  const url=parsed(input);
  if(!url)return null;
  if(asset(url))return {url};
  if(!['www.icloud.com','icloud.com'].includes(url.hostname))return null;
  const m=url.pathname.match(/^\/(?:iclouddrive|drive)\/([A-Za-z0-9_-]{10,100})\/?$/);
  return m?{url,id:m[1]}:null;
 }
 async function request(url,signal,max,init={}){
  let res;
  try{
   res=await fetch(url,{...init,signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  }catch(e){
   if(signal.aborted)throw e;
   throw Error(ui(url===resolveURL?'driveLookupFailed':'driveTransferFailed'));
  }
  if([401,403,404,410].includes(res.status))throw Error(ui('driveShareRestricted'));
  if(!res.ok||!res.body)throw Error(ui('driveUnavailable'));
  if(Number(res.headers.get('Content-Length'))>max){await res.body.cancel();throw Error(ui('size'))}
  const reader=res.body.getReader(),pieces=[];let total=0;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>max)throw Error(ui('size'));
    pieces.push(value);
   }
  }finally{await reader.cancel().catch(()=>{})}
  return new Blob(pieces);
 }
 async function download(link,signal,progress){
  let url=link.url;
  if(link.id){
   progress(ui('driveFinding'));
   const record=await request(resolveURL,signal,2*1024*1024,{
    method:'POST',body:JSON.stringify({shortGUIDs:[{value:link.id,shouldFetchRootRecord:true}]})
   });
   const result=JSON.parse(await record.text()).results?.[0];
   if(result?.serverErrorCode)throw Error(ui('driveShareRestricted'));
   if(result?.rootRecord&&!result.rootRecord.fields?.fileContent)throw Error(ui('driveFolder'));
   const content=result?.rootRecord?.fields?.fileContent?.value;
   if(content?.size>limit)throw Error(ui('size'));
   url=parsed(content?.downloadURL||'');
  }
  if(!asset(url))throw Error(ui('driveUnavailable'));
  progress(ui('driveDownloading'));
  const zip=await request(url.href,signal,limit);
  const bytes=new Uint8Array(await zip.slice(0,4).arrayBuffer());
  if(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error(ui('driveNotZip'));
  return zip;
 }
 return {parse,download};
})();
