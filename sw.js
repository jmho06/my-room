/* 오프라인 저장: 앱 파일은 인터넷이 되면 새 버전, 3D 라이브러리는 저장본을 우선 사용 */
var CACHE = "room-v1";
var CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/";
var APP = ["./", "index.html", "app.js", "model.js", "furniture.js"].map(function (p) { return new URL(p, self.location).href; });
var LIBS = [CDN + "build/three.module.js", CDN + "examples/jsm/controls/OrbitControls.js", CDN + "examples/jsm/geometries/RoundedBoxGeometry.js"];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(APP.concat(LIBS));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("room-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var url = event.request.url.split("?")[0];
  if (event.request.method !== "GET") return;
  if (LIBS.indexOf(url) >= 0) {
    event.respondWith(caches.match(url).then(function (hit) { return hit || fetch(event.request); }));
  } else if (APP.indexOf(url) >= 0) {
    event.respondWith(fetch(url, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      var copy = res.clone();
      caches.open(CACHE).then(function (cache) { cache.put(url, copy); });
      return res;
    }).catch(function () { return caches.match(url); }));
  }
});
