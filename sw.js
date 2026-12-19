const root = self.registration.scope;
const prefix='nawa:'+root+':', cacheName=prefix+'1.5.1';
const files=['./','index.html','app.js','study.js','lines.js','transport.js','locale.js','icloud.js','style.css','design.js','archive.js','icon-192.png','icon-180.png','icon-512.png','manifest.webmanifest'].map(path=>new URL(path,root).href);
self.addEventListener('install', e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(files.map(u=>new Request(u,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName) await caches.delete(name);
  await clients.claim();
})()));
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET')return;
  const url = new URL(e.request.url);
  url.hash=url.search='';
  if(!files.includes(url.href))return;
  e.respondWith(caches.open(cacheName).then(async c=>await c.match(url.href)||fetch(e.request)));
});
