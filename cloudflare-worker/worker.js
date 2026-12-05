const ALLOWED_ORIGINS = new Set([
  'https://touchphonego-art.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
]);

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FLASH_MODEL_RE = /^gemini-\d+(?:\.\d+)?-flash(?:-lite|-preview|-\d{3})*$/;

const MAX_BODY_BYTES = 600 * 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 35;
const LEADERBOARD_KEY = 'leaderboard:v1';
const MAX_BOARD_PLAYERS = 200;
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

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clampInt(val, min, max, fallback = 0) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sortLeaderboard(players) {
  return players.sort(
    (a, b) =>
      (b.lifetimeStars - a.lifetimeStars) ||
      (b.accuracy - a.accuracy) ||
      (b.bestCombo - a.bestCombo) ||
      (b.stars - a.stars)
  );
}

function toPublicLeaderboard(players) {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    stars: p.stars,
    lifetimeStars: p.lifetimeStars,
    accuracy: p.accuracy,
    bestCombo: p.bestCombo,
    streakDays: p.streakDays,
    trophies: p.trophies,
    rankIcon: p.rankIcon,
    rankTitle: p.rankTitle,
    updatedAt: p.updatedAt
  }));
}

async function handleGetLeaderboard(request, env, allowedOrigin) {
  if (!allowedOrigin) {
    return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
  }
  if (!env.SMARTVOCAB_KV) {
    return jsonResponse({ ok: false, kvConfigured: false, players: [] }, 200, allowedOrigin);
  }

  let board = null;
  try {
    board = await env.SMARTVOCAB_KV.get(LEADERBOARD_KEY, 'json');
  } catch (_) {
    return jsonResponse({ error: 'Failed to read leaderboard' }, 500, allowedOrigin);
  }

  const players = sortLeaderboard(Array.isArray(board?.players) ? board.players : []);
  return jsonResponse({
    ok: true,
    kvConfigured: true,
    updatedAt: board?.updatedAt || null,
    players: toPublicLeaderboard(players)
  }, 200, allowedOrigin);
}

async function handlePostLeaderboard(request, env, allowedOrigin, clientIp) {
  if (!allowedOrigin) {
    return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
  }
  if (!checkRateLimit(clientIp)) {
    return jsonResponse({ error: 'Too many requests, please wait a minute' }, 429, allowedOrigin);
  }
  if (!env.SMARTVOCAB_KV) {
    return jsonResponse({ ok: false, kvConfigured: false, error: 'SMARTVOCAB_KV is not bound' }, 503, allowedOrigin);
  }

  let body;
  try {
    const raw = await request.text();
    if (!raw || raw.length > 8192) {
      return jsonResponse({ error: 'Invalid leaderboard payload size' }, 400, allowedOrigin);
    }
    body = JSON.parse(raw);
  } catch (_) {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, allowedOrigin);
  }

  const playerId = String(body?.playerId || '').trim();
  const token = String(body?.token || '').trim();
  const name = String(body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  const avatar = String(body?.avatar || '🦁').trim().slice(0, 8) || '🦁';

  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(playerId) || token.length < 8 || !name) {
    return jsonResponse({ error: 'Missing or invalid player credentials' }, 400, allowedOrigin);
  }

  const tokenHash = await sha256Hex(`${playerId}:${token}`);
  const nowMs = Date.now();
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);

  let board = { updatedAt: nowMs, players: [] };
  try {
    const stored = await env.SMARTVOCAB_KV.get(LEADERBOARD_KEY, 'json');
    if (stored && Array.isArray(stored.players)) {
      board.players = stored.players;
    }
  } catch (_) {}

  const idx = board.players.findIndex((p) => p.id === playerId);
  const existing = idx >= 0 ? board.players[idx] : null;

  if (existing && existing.tokenHash !== tokenHash) {
    return jsonResponse({ error: 'Invalid player token' }, 403, allowedOrigin);
  }

  let lifetimeStars = clampInt(body?.lifetimeStars, 0, 50000, 0);
  let stars = clampInt(body?.stars, 0, 50000, 0);
  if (stars > lifetimeStars) stars = lifetimeStars;

  if (existing) {
    const delta = lifetimeStars - (existing.lifetimeStars || 0);
    if (delta > 50) {
      return jsonResponse({ error: 'Score increment exceeded anti-cheat limit' }, 400, allowedOrigin);
    }
    if (delta > 0 && existing.lastSyncAt && (nowMs - existing.lastSyncAt) < 1200) {
      return jsonResponse({ error: 'Syncing score too fast' }, 429, allowedOrigin);
    }
  } else if (lifetimeStars > 200) {
    // Prevent forged initial leaderboard injection above legacy migration threshold
    lifetimeStars = 200;
    stars = Math.min(stars, 200);
  }

  const updatedRecord = {
    id: playerId,
    tokenHash,
    name,
    avatar,
    stars,
    lifetimeStars,
    accuracy: clampInt(body?.accuracy, 0, 100, 100),
    bestCombo: clampInt(body?.bestCombo, 0, 50000, 0),
    streakDays: clampInt(body?.streakDays, 0, 3650, 0),
    trophies: clampInt(body?.trophies, 0, 8, 0),
    rankIcon: String(body?.rankIcon || '🌱').slice(0, 8),
    rankTitle: String(body?.rankTitle || 'นักเรียนรู้มือใหม่').slice(0, 40),
    updatedAt: todayStr,
    lastSyncAt: nowMs
  };

  const unchanged = existing &&
    existing.name === updatedRecord.name &&
    existing.avatar === updatedRecord.avatar &&
    existing.stars === updatedRecord.stars &&
    existing.lifetimeStars === updatedRecord.lifetimeStars &&
    existing.accuracy === updatedRecord.accuracy &&
    existing.bestCombo === updatedRecord.bestCombo &&
    existing.streakDays === updatedRecord.streakDays &&
    existing.trophies === updatedRecord.trophies;

  if (!unchanged) {
    if (idx >= 0) board.players[idx] = updatedRecord;
    else board.players.push(updatedRecord);

    sortLeaderboard(board.players);
    if (board.players.length > MAX_BOARD_PLAYERS) {
      board.players = board.players.slice(0, MAX_BOARD_PLAYERS);
    }
    board.updatedAt = nowMs;
    await env.SMARTVOCAB_KV.put(LEADERBOARD_KEY, JSON.stringify(board));
  } else {
    sortLeaderboard(board.players);
  }

  const rank = board.players.findIndex((p) => p.id === playerId) + 1;
  return jsonResponse({
    ok: true,
    kvConfigured: true,
    rank: rank > 0 ? rank : null,
    updatedAt: board.updatedAt,
    players: toPublicLeaderboard(board.players)
  }, 200, allowedOrigin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedOrigin = getAllowedOrigin(request, env);
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';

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
        hasApiKey: Boolean(env.GEMINI_API_KEY),
        hasLeaderboardKv: Boolean(env.SMARTVOCAB_KV)
      }, 200, allowedOrigin || '*');
    }

    // Global Online Leaderboard endpoints
    if (url.pathname === '/leaderboard') {
      if (request.method === 'GET') {
        return handleGetLeaderboard(request, env, allowedOrigin);
      }
      if (request.method === 'POST') {
        return handlePostLeaderboard(request, env, allowedOrigin, clientIp);
      }
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }

    if (!allowedOrigin) {
      return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
    }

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
