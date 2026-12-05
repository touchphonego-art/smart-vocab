const ALLOWED_ORIGINS = new Set([
  'https://touchphonego-art.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
]);

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FLASH_MODEL_RE = /^gemini-\d+(?:\.\d+)?-flash(?:-lite|-preview|-\d{3})*$/;

const MAX_BODY_BYTES = 600 * 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const ipBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  if (ipBuckets.size > 2000) {
    for (const [k, entry] of ipBuckets.entries()) {
      if (now >= entry.resetAt) ipBuckets.delete(k);
    }
  }
  const existing = ipBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;

  if (env.EXTRA_ALLOWED_ORIGIN) {
    const extras = String(env.EXTRA_ALLOWED_ORIGIN)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extras.includes(origin)) return origin;
  }
  return null;
}

function jsonResponse(data, status = 200, corsOrigin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(corsOrigin ? { 'Access-Control-Allow-Origin': corsOrigin } : {}),
      'Vary': 'Origin'
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedOrigin = getAllowedOrigin(request, env);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      if (!allowedOrigin) {
        return new Response('Forbidden Origin', { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': allowedOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }

    // Simple health check when opening Worker URL in browser
    if (request.method === 'GET' && url.pathname === '/') {
      return jsonResponse({
        ok: true,
        service: 'SmartVocab Gemini Proxy',
        hasApiKey: Boolean(env.GEMINI_API_KEY)
      }, 200, allowedOrigin || '*');
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }

    if (!allowedOrigin) {
      return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return jsonResponse({ error: 'Too many requests, please wait a minute' }, 429, allowedOrigin);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: 'GEMINI_API_KEY secret is not configured in Cloudflare Worker' }, 500, allowedOrigin);
    }

    let rawBody = '';
    try {
      rawBody = await request.text();
    } catch (_) {
      return jsonResponse({ error: 'Unable to read request body' }, 400, allowedOrigin);
    }

    if (!rawBody || rawBody.length > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'Payload missing or too large' }, 413, allowedOrigin);
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch (_) {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, allowedOrigin);
    }

    const model = typeof body?.model === 'string' && FLASH_MODEL_RE.test(body.model)
      ? body.model
      : DEFAULT_MODEL;
    const contents = Array.isArray(body?.contents) ? body.contents : null;
    if (!contents || contents.length === 0) {
      return jsonResponse({ error: 'Missing contents array' }, 400, allowedOrigin);
    }

    const upstreamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstreamPayload = {
      contents,
      ...(body?.generationConfig ? { generationConfig: body.generationConfig } : {})
    };

    try {
      const upstreamRes = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY
        },
        body: JSON.stringify(upstreamPayload)
      });

      const upstreamText = await upstreamRes.text();
      return new Response(upstreamText, {
        status: upstreamRes.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': allowedOrigin,
          'Vary': 'Origin'
        }
      });
    } catch (_) {
      return jsonResponse({ error: 'Failed to reach Google Gemini API' }, 502, allowedOrigin);
    }
  }
};
