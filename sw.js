/* TOFS PWA 서비스워커 — 앱 화면은 네트워크 우선(항상 최신), 오프라인이면 캐시로 열림.
   데이터 통신(Supabase)은 건드리지 않음.
   2026-09-10: 앱 본체(./ 또는 index.html)만 index.html 캐시로 다룬다. recover.html 같은 다른 페이지는
   네트워크로만 열고, 그 응답을 index.html 캐시에 덮어쓰지 않는다. */
const CACHE='tofs-v2';
/* 서류 그림 · 엑셀 도구 — 한 번 받으면 기기에 담아 두고 그것을 쓴다(인터넷이 끊기거나 그 서버가 멈춰도 된다). 앱의 TOOLS 줄과 같아야 한다 */
const TOOLS=['https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js','https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'])));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin&&!TOOLS.includes(u.href))return; /* Supabase 등 외부 요청은 그대로 통과 */
  const isApp=u.pathname.endsWith('/')||u.pathname.endsWith('/index.html');
  if(e.request.mode==='navigate'||isApp){
    if(!isApp)return; /* recover.html 등 다른 페이지는 브라우저가 그냥 네트워크로 연다 */
    /* 3초 안에 답이 시작되지 않으면 기기에 있는 앱으로 연다(늦게라도 받으면 다음에 켤 때 쓴다). 오류 응답(404·503)은 저장하지도, 보여 주지도 않는다.
       status<400: 앱 주소를 옮겼을 때의 넘김(301 — 여기서는 0으로 보인다)은 그대로 따라간다 */
    const old=()=>caches.match('./index.html'),net=fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put('./index.html',cp)));}return r;});
    e.waitUntil(net.catch(()=>{}));
    if(e.request.mode!=='navigate'){e.respondWith(net);return;}   /* 새 판 확인(?ver)에 기기 사본으로 답하면 옛 판을 보고 「최신」이라 한다 */
    e.respondWith(Promise.race([net,new Promise(r=>setTimeout(r,3000))]).then(r=>r&&r.status<400?r:old().then(hit=>hit||net)).catch(old));
    return;
  }
  /* 주소로 다시 부른다 — 화면이 부른 그대로면 바깥 서버의 답이 오류인지 알 수 없다. 오류를 담으면 그 기기에서 영영 못 쓴다 */
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(u.href).then(r=>{if(r.ok){const cp=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,cp)));}return r;})));
});
