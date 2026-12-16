const CACHE_NAME = 'jtube-shell-v2';

const AD_BLOCK_PATTERNS = [
  { regex: /doubleclick\.net/i, kind: 'ad', detail: 'Blocked DoubleClick Ad' },
  { regex: /googlesyndication\.com/i, kind: 'ad', detail: 'Blocked Google Syndication Ad' },
  { regex: /googleadservices\.com/i, kind: 'ad', detail: 'Blocked Google AdServices' },
  { regex: /imasdk\.googleapis\.com/i, kind: 'ad', detail: 'Blocked IMA Video Ad SDK' },
  { regex: /s0\.2mdn\.net/i, kind: 'ad', detail: 'Blocked 2MDN Ad Creative' },
  { regex: /fundingchoicesmessages\.google\.com/i, kind: 'ad', detail: 'Blocked Ad Nag' },
  { regex: /youtube\.com\/pagead/i, kind: 'ad', detail: 'Blocked YouTube PageAd' },
  { regex: /youtube\.com\/get_midroll_info/i, kind: 'ad', detail: 'Blocked Mid-Roll Ad Probe' },
  { regex: /youtube\.com\/api\/stats\/ads/i, kind: 'ad', detail: 'Blocked YouTube Ad Telemetry' },
  { regex: /youtube\.com\/api\/stats\/atr/i, kind: 'tracker', detail: 'Blocked Attribution Ping' },
  { regex: /youtube\.com\/ptracking/i, kind: 'tracker', detail: 'Blocked YouTube Tracking' },
  { regex: /youtube\.com\/api\/stats\/qoe/i, kind: 'tracker', detail: 'Blocked QoE Telemetry' },
  { regex: /youtubei\/v1\/log_event/i, kind: 'tracker', detail: 'Blocked Event Telemetry' },
  { regex: /googlevideo\.com\/.*(?:&oad=|&adformat=)/i, kind: 'ad', detail: 'Blocked Video Ad Manifest' },
  { regex: /google-analytics\.com|googletagmanager\.com/i, kind: 'tracker', detail: 'Blocked Analytics Tracker' },
  { regex: /jnn-pa\.googleapis\.com/i, kind: 'tracker', detail: 'Blocked BotGuard Telemetry' },
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['./', './index.html', './manifest.webmanifest', './icons/jtube-icon.svg'])
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function notifyBlocked(kind, detail) {
  const clients = await self.clients.matchAll({ type: 'window' });
  for (const client of clients) {
    client.postMessage({ type: 'JTUBE_AD_BLOCKED', kind, detail });
  }
}

self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  for (const rule of AD_BLOCK_PATTERNS) {
    if (rule.regex.test(url)) {
      event.respondWith(
        (async () => {
          void notifyBlocked(rule.kind, rule.detail);
          return new Response('', { status: 204, statusText: 'Blocked by JTube Shield' });
        })()
      );
      return;
    }
  }

  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(url);
  if (reqUrl.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
