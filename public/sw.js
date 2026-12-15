const CACHE='fast-up-shell-1.1.0-cfd57d83a0ca';
const FILES=['/','/index.html','/tokens.css','/components.css','/icons.js','/chips.js','/inter-latin.woff2','/app.js','/offline.js','/storage.js','/journal.js','/domain.js','/icon.svg','/logo-mark.svg','/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 // Keep each installed shell version coherent, including its imported modules.
 if(FILES.includes(url.pathname))event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.pathname))||fetch(event.request)));
 else if(event.request.mode==='navigate'&&!url.pathname.startsWith('/m/'))event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match('/'))));
});
// Activate updates only after the UI verifies that the user has no unsent records.
self.addEventListener('message',event=>{if(event.data==='ACTIVATE_UPDATE')self.skipWaiting();});
