const SHELL=["./","index.html","manifest.json","icon.png","icon-192.png"];
const PART=1<<20;
self.addEventListener("install",e=>{e.waitUntil(caches.open("app").then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener("activate",e=>e.waitUntil(clients.claim()));

async function serveAudio(req){
  const m=/(\d{3})\.mp3$/.exec(new URL(req.url).pathname);
  if(!m)return fetch(req);
  const origin=self.location.origin;
  const c=await caches.open("parts");
  const mr=await c.match(origin+"/__meta/"+m[1]);
  if(!mr)return fetch(req);
  const meta=await mr.json();
  const size=meta.size, count=Math.ceil(size/PART);
  let have=0;
  while(have<count&&await c.match(origin+"/__part/"+m[1]+"/"+have))have++;
  if(have===0)return fetch(req);
  const cachedEnd=Math.min(size,have*PART)-1;
  const rh=req.headers.get("range");
  let s=0,e=cachedEnd;
  if(rh){
    const mm=/bytes=(\d*)-(\d*)/.exec(rh);
    if(mm){
      if(mm[1]!=="")s=+mm[1];
      if(mm[2]!=="")e=Math.min(+mm[2],cachedEnd);
    }
  }
  if(s>cachedEnd||e<s)return fetch(req);
  const first=Math.floor(s/PART), last=Math.floor(e/PART);
  const chunks=[];
  for(let p=first;p<=last;p++){
    const r=await c.match(origin+"/__part/"+m[1]+"/"+p);
    chunks.push(await r.blob());
  }
  const base=first*PART;
  const blob=new Blob(chunks).slice(s-base,e-base+1);
  const headers={"Content-Type":"audio/mpeg","Accept-Ranges":"bytes","Content-Length":String(e-s+1)};
  if(rh)headers["Content-Range"]="bytes "+s+"-"+e+"/"+size;
  return new Response(blob,{status:rh?206:200,headers});
}

self.addEventListener("fetch",e=>{
  const r=e.request;
  if(r.method!=="GET")return;
  const u=new URL(r.url);
  if(u.pathname.endsWith(".mp3")){
    if(u.searchParams.has("dl"))return;
    e.respondWith(serveAudio(r).catch(()=>fetch(r)));
    return;
  }
  e.respondWith(fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open("app").then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r,{ignoreSearch:true})));
});
