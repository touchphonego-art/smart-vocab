const CACHE_NAME = 'smartvocab-v16';
const FONT_CACHE_NAME = 'smartvocab-fonts-v1';
const AUDIO_CACHE_NAME = 'smartvocab-audio-v1';
const OCR_CACHE_NAME = 'smartvocab-ocr-v1';
const GOOGLE_FONTS_CSS_URL = 'https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Mali:wght@400;600;700&family=Prompt:wght@400;600;700&family=Sarabun:wght@400;600;700;800&display=swap';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

function isFontOrigin(origin) {
  return origin === 'https://fonts.googleapis.com' || origin === 'https://fonts.gstatic.com';
}

function isOcrOrigin(origin) {
  return origin === 'https://cdn.jsdelivr.net' || origin === 'https://tessdata.projectnaptha.com';
}

async function prewarmGoogleFonts() {
  try {
    const fontCache = await caches.open(FONT_CACHE_NAME);
    const cssRes = await fetch(GOOGLE_FONTS_CSS_URL);
    if (!cssRes || !cssRes.ok) return;
    await fontCache.put(GOOGLE_FONTS_CSS_URL, cssRes.clone());

    const cssText = await cssRes.text();
    const urls = [...new Set([...cssText.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]))];
    await Promise.allSettled(
      urls.map(async (u) => {
        const existing = await fontCache.match(u);
        if (existing) return;
        const r = await fetch(u);
        if (r && (r.ok || r.type === 'opaque')) {
          await fontCache.put(u, r);
        }
      })
    );
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => prewarmGoogleFonts())
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== FONT_CACHE_NAME && k !== AUDIO_CACHE_NAME && k !== OCR_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Cache-first + background refresh for Google Fonts
  if (isFontOrigin(url.origin)) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) {
          if (url.origin === 'https://fonts.googleapis.com') {
            fetch(event.request)
              .then((res) => {
                if (res && (res.ok || res.type === 'opaque')) cache.put(event.request, res);
              })
              .catch(() => {});
          }
          return cached;
        }
        const res = await fetch(event.request);
        if (res && (res.ok || res.type === 'opaque')) {
          await cache.put(event.request, res.clone());
        }
        return res;
      })
    );
    return;
  }

  // Cache-first on demand for Tesseract.js script, WASM core, and language traineddata
  if (isOcrOrigin(url.origin)) {
    event.respondWith(
      caches.open(OCR_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res && res.ok) {
          await cache.put(event.request, res.clone());
        }
        return res;
      })
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // Cache-first on demand for pre-generated MP3 audio files
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      caches.open(AUDIO_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res && res.status === 200) {
          await cache.put(event.request, res.clone());
        }
        return res;
      })
    );
    return;
  }

  // Network-first with cache fallback for core app files
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
