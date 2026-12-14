/* ============================================================
   DARKWATER — deployment config
   ------------------------------------------------------------
   DW_PUBLIC_URL : 초대 링크의 기준 주소.
     웹(https://…)으로 열면 그 origin/pathname을 그대로 쓰고,
     APK(capacitor:// 또는 http://localhost)처럼 외부에서 열 수 없는
     주소면 이 값을 쓴다. 저장소 이름이 바뀌면 이 한 줄만 고치면 된다.
     (또는 주소에 ?public=https://…/repo/ 로 덮어쓸 수 있다)
   ============================================================ */
window.DW_PUBLIC_URL = 'https://dexserver.github.io/darkwater-mobile/';

/* MQTT 브로커를 강제로 지정하고 싶을 때 (기본값은 coop.js의 BROKERS 목록) */
window.DW_MQTT_URL = '';

/* PWA 서비스 워커 — https(또는 localhost)에서만 등록된다 */
(function(){
  if(!('serviceWorker' in navigator)) return;
  const https = location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1';
  if(!https) return;
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  });
})();
