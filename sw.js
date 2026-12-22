// Service worker H&P COFFEE: ưu tiên mạng, có bản lưu để mở lại khi mất mạng
const V="hp-v2";
const CORE=["./","index.html","style.css","app.js","ui.js","manifest.json","icon-192.png","icon-512.png","logo.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);if(!(u.origin===location.origin||u.hostname==="cdn.jsdelivr.net"))return;
  e.respondWith(fetch(r).then(res=>{if(res&&res.status===200){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r).then(m=>m||caches.match("index.html"))))});
