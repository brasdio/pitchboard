/* Pitchboard no telemóvel: guarda a app para abrir sem rede e vai buscar as imagens (/_blob/…) ao repositório privado do GitHub. */
/* versão 3: a página vem direto do GitHub, sem esperar pela cópia em cache do GitHub Pages */
const BLOBS='pb-blobs',SHELL='pb-shell-v3';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('pb-shell')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
function creds(){return new Promise(res=>{const r=indexedDB.open('pitchboard-gh',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');
 r.onsuccess=()=>{try{const q=r.result.transaction('kv').objectStore('kv').get('creds');q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)}catch{res(null)}};r.onerror=()=>res(null)})}
function sniff(u){const h=u.subarray(0,12),t=new TextDecoder().decode(u.subarray(0,200)).trimStart();
 if(h[0]===0x89&&h[1]===0x50)return'image/png';if(h[0]===0xff&&h[1]===0xd8)return'image/jpeg';if(h[0]===0x47&&h[1]===0x49)return'image/gif';
 if(h[0]===0x52&&h[1]===0x49&&h[8]===0x57)return'image/webp';if(/^(<\?xml|<svg)/i.test(t))return'image/svg+xml';
 if(h[0]===0x77&&h[1]===0x4f&&h[2]===0x46&&h[3]===0x32)return'font/woff2';if(h[0]===0x77&&h[1]===0x4f&&h[2]===0x46)return'font/woff';if(h[0]===0x4f&&h[1]===0x54)return'font/otf';return'application/octet-stream'}
async function blob(id){
 id=id.replace(/[^A-Za-z0-9_-]/g,'');const key=new Request(self.location.origin+'/_blob/'+id),c=await caches.open(BLOBS),hit=await c.match(key);if(hit)return hit;
 const cr=await creds();if(!cr)return new Response('',{status:404});
 const r=await fetch('https://api.github.com/repos/'+cr.repo+'/contents/blobs/'+id,{headers:{Authorization:'Bearer '+cr.token,Accept:'application/vnd.github.raw','X-GitHub-Api-Version':'2022-11-28'}});
 if(!r.ok)return new Response('',{status:r.status});
 const u=new Uint8Array(await r.arrayBuffer()),res=new Response(u,{headers:{'Content-Type':sniff(u),'Cache-Control':'max-age=31536000'}});
 await c.put(key,res.clone());return res}
async function fresh(req,scope){
 try{const owner=self.location.hostname.split('.')[0],repo=scope.split('/').filter(Boolean)[0]||(owner+'.github.io'),cr=await creds();
  const h={Accept:'application/vnd.github.raw','X-GitHub-Api-Version':'2022-11-28'};if(cr&&cr.token)h.Authorization='Bearer '+cr.token;
  const r=await fetch('https://api.github.com/repos/'+owner+'/'+repo+'/contents/index.html?ref=main&t='+Date.now(),{headers:h,cache:'no-store'});
  if(r.ok){const res=new Response(await r.arrayBuffer(),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});caches.open(SHELL).then(x=>x.put(scope,res.clone()));return res}
 }catch{}
 return fetch(req,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(SHELL).then(x=>x.put(req,c))}return r}).catch(()=>caches.match(req).then(m=>m||caches.match(scope)))}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 if(u.pathname.startsWith('/_blob/')){e.respondWith(blob(u.pathname.slice(7)));return}
 const scope=new URL(self.registration.scope).pathname;if(!u.pathname.startsWith(scope))return;
 if(u.pathname===scope||u.pathname===scope+'index.html'){e.respondWith(fresh(e.request,scope));return}
 e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(SHELL).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request).then(m=>m||caches.match(scope))));
});
