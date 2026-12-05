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
const ADMIN_RATE_MAX_REQUESTS = 15;
const LEADERBOARD_KEY = 'leaderboard:v1';
const GRANTS_KEY = 'grants:v1';
const GIFTS_KEY = 'gifts:v1';
const MAX_BOARD_PLAYERS = 200;
const MAX_GRANTS = 300;
const MAX_GIFT_CODES = 200;
const ipBuckets = new Map();
const adminIpBuckets = new Map();

function checkBucketRateLimit(buckets, ip, maxRequests) {
  const now = Date.now();
  if (buckets.size > 2000) {
    for (const [k, entry] of buckets.entries()) {
      if (now >= entry.resetAt) buckets.delete(k);
    }
  }
  const existing = buckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    buckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

function checkRateLimit(ip) {
  return checkBucketRateLimit(ipBuckets, ip, RATE_MAX_REQUESTS);
}

function checkAdminRateLimit(ip) {
  return checkBucketRateLimit(adminIpBuckets, ip, ADMIN_RATE_MAX_REQUESTS);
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

async function readKvJson(env, key, fallback) {
  try {
    const val = await env.SMARTVOCAB_KV.get(key, 'json');
    if (val !== null && val !== undefined) return val;
  } catch (_) {}
  return fallback;
}

async function parseJsonBody(request, allowedOrigin, maxBytes = 8192) {
  try {
    const raw = await request.text();
    if (!raw || raw.length > maxBytes) {
      return { errorRes: jsonResponse({ error: 'Invalid payload size' }, 400, allowedOrigin) };
    }
    return { body: JSON.parse(raw) };
  } catch (_) {
    return { errorRes: jsonResponse({ error: 'Invalid JSON body' }, 400, allowedOrigin) };
  }
}

async function verifyAdminRequest(request, env, allowedOrigin, clientIp) {
  if (!allowedOrigin) {
    return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
  }
  if (!checkAdminRateLimit(clientIp)) {
    return jsonResponse({ error: 'Too many admin attempts, please wait a minute' }, 429, allowedOrigin);
  }
  if (!env.SMARTVOCAB_KV) {
    return jsonResponse({ error: 'SMARTVOCAB_KV is not bound' }, 503, allowedOrigin);
  }
  if (!env.ADMIN_SECRET) {
    return jsonResponse({ error: 'ADMIN_SECRET secret is not configured in Cloudflare Worker' }, 503, allowedOrigin);
  }
  const provided = String(request.headers.get('x-admin-secret') || '').trim();
  if (!provided) {
    return jsonResponse({ error: 'กรุณากรอกรหัสลับผู้พัฒนา (ADMIN_SECRET)' }, 401, allowedOrigin);
  }
  const [a, b] = await Promise.all([
    sha256Hex(provided),
    sha256Hex(String(env.ADMIN_SECRET).trim())
  ]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  if (diff !== 0) {
    return jsonResponse({ error: 'รหัสลับผู้พัฒนาไม่ถูกต้อง' }, 403, allowedOrigin);
  }
  return null;
}

function generateGiftCodeString() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `SV-${suffix}`;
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

  const parsed = await parseJsonBody(request, allowedOrigin, 8192);
  if (parsed.errorRes) return parsed.errorRes;
  const body = parsed.body;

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

  const storedBoard = await readKvJson(env, LEADERBOARD_KEY, { updatedAt: nowMs, players: [] });
  const board = {
    updatedAt: storedBoard?.updatedAt || nowMs,
    players: Array.isArray(storedBoard?.players) ? storedBoard.players : []
  };

  const idx = board.players.findIndex((p) => p.id === playerId);
  const existing = idx >= 0 ? board.players[idx] : null;

  if (existing && existing.tokenHash !== tokenHash) {
    return jsonResponse({ error: 'Invalid player token' }, 403, allowedOrigin);
  }

  const storedGrants = await readKvJson(env, GRANTS_KEY, []);
  const grants = Array.isArray(storedGrants) ? storedGrants : [];
  const rawAckIds = Array.isArray(body?.ackGrantIds)
    ? body.ackGrantIds.slice(0, 50).map((s) => String(s || ''))
    : [];
  const ackSet = new Set(rawAckIds.filter(Boolean));
  let ackedBonusAmount = 0;
  const ackedIds = [];
  if (ackSet.size > 0) {
    for (const g of grants) {
      if (g && g.playerId === playerId && ackSet.has(g.id)) {
        ackedBonusAmount += clampInt(g.amount, 1, 5000, 0);
        ackedIds.push(g.id);
      }
    }
  }

  let lifetimeStars = clampInt(body?.lifetimeStars, 0, 100000, 0);
  let stars = clampInt(body?.stars, 0, 100000, 0);
  if (stars > lifetimeStars) stars = lifetimeStars;

  if (existing) {
    const delta = lifetimeStars - (existing.lifetimeStars || 0);
    const maxAllowedDelta = 50 + ackedBonusAmount;
    if (delta > maxAllowedDelta) {
      return jsonResponse({ error: 'Score increment exceeded anti-cheat limit' }, 400, allowedOrigin);
    }
    if (delta > 0 && ackedBonusAmount === 0 && existing.lastSyncAt && (nowMs - existing.lastSyncAt) < 1200) {
      return jsonResponse({ error: 'Syncing score too fast' }, 429, allowedOrigin);
    }
  } else if (lifetimeStars > 200 + ackedBonusAmount) {
    // Prevent forged initial leaderboard injection above legacy migration threshold
    lifetimeStars = 200 + ackedBonusAmount;
    stars = Math.min(stars, lifetimeStars);
  }

  let remainingGrants = grants;
  if (ackedIds.length > 0) {
    const ackedIdSet = new Set(ackedIds);
    remainingGrants = grants.filter((g) => g && !ackedIdSet.has(g.id));
    await env.SMARTVOCAB_KV.put(GRANTS_KEY, JSON.stringify(remainingGrants));
  }
  const pendingGrants = remainingGrants
    .filter((g) => g && g.playerId === playerId)
    .map((g) => ({
      id: g.id,
      amount: g.amount,
      note: g.note,
      source: g.source || 'admin',
      createdAt: g.createdAt
    }));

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
    pendingGrants,
    ackedIds,
    players: toPublicLeaderboard(board.players)
  }, 200, allowedOrigin);
}

async function handleRedeemGift(request, env, allowedOrigin, clientIp) {
  if (!allowedOrigin) {
    return jsonResponse({ error: 'Forbidden Origin' }, 403, '');
  }
  if (!checkRateLimit(clientIp)) {
    return jsonResponse({ error: 'Too many requests, please wait a minute' }, 429, allowedOrigin);
  }
  if (!env.SMARTVOCAB_KV) {
    return jsonResponse({ error: 'SMARTVOCAB_KV is not bound' }, 503, allowedOrigin);
  }

  const parsed = await parseJsonBody(request, allowedOrigin, 4096);
  if (parsed.errorRes) return parsed.errorRes;
  const body = parsed.body;

  const code = String(body?.code || '').trim().toUpperCase();
  const playerId = String(body?.playerId || '').trim();
  const token = String(body?.token || '').trim();
  const name = String(body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  const avatar = String(body?.avatar || '🦁').trim().slice(0, 8) || '🦁';

  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    return jsonResponse({ error: 'รูปแบบโค้ดไม่ถูกต้อง (ต้องเป็น A-Z, 0-9, -, _ ยาว 4–24 ตัว)' }, 400, allowedOrigin);
  }
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(playerId) || token.length < 8 || !name) {
    return jsonResponse({ error: 'ข้อมูลผู้เล่นไม่ถูกต้อง กรุณากรอกชื่อผู้เล่นก่อนรับโค้ดครับ' }, 400, allowedOrigin);
  }

  const tokenHash = await sha256Hex(`${playerId}:${token}`);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const todayStr = nowIso.slice(0, 10);

  const storedBoard = await readKvJson(env, LEADERBOARD_KEY, { updatedAt: nowMs, players: [] });
  const board = {
    updatedAt: storedBoard?.updatedAt || nowMs,
    players: Array.isArray(storedBoard?.players) ? storedBoard.players : []
  };
  const existing = board.players.find((p) => p.id === playerId);
  if (existing && existing.tokenHash !== tokenHash) {
    return jsonResponse({ error: 'ยืนยันตัวตนผู้เล่นไม่สำเร็จ' }, 403, allowedOrigin);
  }

  const storedGifts = await readKvJson(env, GIFTS_KEY, []);
  const gifts = Array.isArray(storedGifts) ? storedGifts : [];
  const gift = gifts.find((g) => g && g.code === code);
  if (!gift) {
    return jsonResponse({ error: `ไม่พบโค้ดรางวัล "${code}" ในระบบ` }, 404, allowedOrigin);
  }
  if (gift.active === false) {
    return jsonResponse({ error: `โค้ด "${code}" ถูกปิดใช้งานแล้ว` }, 400, allowedOrigin);
  }
  const usedBy = Array.isArray(gift.usedBy) ? gift.usedBy : [];
  if (usedBy.some((u) => u && u.playerId === playerId)) {
    return jsonResponse({ error: `คุณใช้โค้ด "${code}" รับดาวไปแล้วครับ` }, 409, allowedOrigin);
  }
  const maxUses = clampInt(gift.maxUses, 1, 1000, 1);
  if (usedBy.length >= maxUses) {
    return jsonResponse({ error: `โค้ด "${code}" ถูกใช้ครบ ${maxUses} สิทธิ์แล้วครับ` }, 409, allowedOrigin);
  }

  if (!existing) {
    board.players.push({
      id: playerId,
      tokenHash,
      name,
      avatar,
      stars: 0,
      lifetimeStars: 0,
      accuracy: 100,
      bestCombo: 0,
      streakDays: 0,
      trophies: 0,
      rankIcon: '🌱',
      rankTitle: 'นักเรียนรู้มือใหม่',
      updatedAt: todayStr,
      lastSyncAt: nowMs
    });
    sortLeaderboard(board.players);
    if (board.players.length > MAX_BOARD_PLAYERS) {
      board.players = board.players.slice(0, MAX_BOARD_PLAYERS);
    }
    board.updatedAt = nowMs;
    await env.SMARTVOCAB_KV.put(LEADERBOARD_KEY, JSON.stringify(board));
  }

  const starsAdded = clampInt(gift.stars, 1, 5000, 10);
  const grant = {
    id: `gf_${code}_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
    playerId,
    playerName: name,
    amount: starsAdded,
    note: `🎁 โค้ด ${code}${gift.note ? ': ' + gift.note : ''}`,
    source: 'gift',
    createdAt: nowIso
  };

  gift.usedBy = [...usedBy, { playerId, name, at: nowIso }].slice(0, 1000);
  await env.SMARTVOCAB_KV.put(GIFTS_KEY, JSON.stringify(gifts));

  const storedGrants = await readKvJson(env, GRANTS_KEY, []);
  const grants = Array.isArray(storedGrants) ? storedGrants : [];
  grants.push(grant);
  const trimmedGrants = grants.length > MAX_GRANTS ? grants.slice(-MAX_GRANTS) : grants;
  await env.SMARTVOCAB_KV.put(GRANTS_KEY, JSON.stringify(trimmedGrants));

  return jsonResponse({
    ok: true,
    code,
    amount: starsAdded,
    note: grant.note,
    grant
  }, 200, allowedOrigin);
}

async function handleAdminOverview(request, env, allowedOrigin, clientIp) {
  const errRes = await verifyAdminRequest(request, env, allowedOrigin, clientIp);
  if (errRes) return errRes;

  const [storedBoard, storedGrants, storedGifts] = await Promise.all([
    readKvJson(env, LEADERBOARD_KEY, { updatedAt: null, players: [] }),
    readKvJson(env, GRANTS_KEY, []),
    readKvJson(env, GIFTS_KEY, [])
  ]);

  const players = sortLeaderboard(Array.isArray(storedBoard?.players) ? storedBoard.players : []);
  const grants = Array.isArray(storedGrants) ? storedGrants : [];
  const gifts = Array.isArray(storedGifts) ? storedGifts : [];

  const pendingByPlayer = {};
  for (const g of grants) {
    if (g && g.playerId) {
      pendingByPlayer[g.playerId] = (pendingByPlayer[g.playerId] || 0) + clampInt(g.amount, 0, 5000, 0);
    }
  }

  return jsonResponse({
    ok: true,
    players: toPublicLeaderboard(players).map((p) => ({
      ...p,
      pendingBonusStars: pendingByPlayer[p.id] || 0
    })),
    grants: [...grants].reverse(),
    gifts
  }, 200, allowedOrigin);
}

async function handleAdminGrantStars(request, env, allowedOrigin, clientIp) {
  const errRes = await verifyAdminRequest(request, env, allowedOrigin, clientIp);
  if (errRes) return errRes;

  const parsed = await parseJsonBody(request, allowedOrigin, 4096);
  if (parsed.errorRes) return parsed.errorRes;
  const body = parsed.body;

  const playerId = String(body?.playerId || '').trim();
  const amount = Math.floor(Number(body?.amount));
  const note = String(body?.note || 'โบนัสพิเศษจากผู้พัฒนา').trim().slice(0, 60) || 'โบนัสพิเศษจากผู้พัฒนา';

  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(playerId)) {
    return jsonResponse({ error: 'รหัสผู้เล่นไม่ถูกต้อง' }, 400, allowedOrigin);
  }
  if (!Number.isFinite(amount) || amount < 1 || amount > 5000) {
    return jsonResponse({ error: 'จำนวนดาวต้องอยู่ระหว่าง 1–5,000 ดาว' }, 400, allowedOrigin);
  }

  const storedBoard = await readKvJson(env, LEADERBOARD_KEY, { players: [] });
  const players = Array.isArray(storedBoard?.players) ? storedBoard.players : [];
  const target = players.find((p) => p && p.id === playerId);
  if (!target) {
    return jsonResponse({ error: 'ไม่พบผู้เล่นนี้ในตารางออนไลน์ กรุณาให้ผู้เล่นเปิดแอปหรือกดรีเฟรช Leaderboard ก่อนครับ' }, 404, allowedOrigin);
  }

  const grant = {
    id: `gr_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
    playerId,
    playerName: target.name,
    amount,
    note,
    source: 'admin',
    createdAt: new Date().toISOString()
  };

  const storedGrants = await readKvJson(env, GRANTS_KEY, []);
  const grants = Array.isArray(storedGrants) ? storedGrants : [];
  grants.push(grant);
  const nextGrants = grants.length > MAX_GRANTS ? grants.slice(-MAX_GRANTS) : grants;
  await env.SMARTVOCAB_KV.put(GRANTS_KEY, JSON.stringify(nextGrants));

  return jsonResponse({
    ok: true,
    grant,
    grants: [...nextGrants].reverse()
  }, 200, allowedOrigin);
}

async function handleAdminRevokeGrant(request, env, allowedOrigin, clientIp) {
  const errRes = await verifyAdminRequest(request, env, allowedOrigin, clientIp);
  if (errRes) return errRes;

  const parsed = await parseJsonBody(request, allowedOrigin, 2048);
  if (parsed.errorRes) return parsed.errorRes;
  const grantId = String(parsed.body?.grantId || '').trim();
  if (!grantId) {
    return jsonResponse({ error: 'Missing grantId' }, 400, allowedOrigin);
  }

  const storedGrants = await readKvJson(env, GRANTS_KEY, []);
  const grants = Array.isArray(storedGrants) ? storedGrants : [];
  const nextGrants = grants.filter((g) => g && g.id !== grantId);
  if (nextGrants.length === grants.length) {
    return jsonResponse({ error: 'รายการนี้ถูกผู้เล่นรับไปแล้วหรือไม่พบในระบบ' }, 404, allowedOrigin);
  }

  await env.SMARTVOCAB_KV.put(GRANTS_KEY, JSON.stringify(nextGrants));
  return jsonResponse({ ok: true, grants: [...nextGrants].reverse() }, 200, allowedOrigin);
}

async function handleAdminGiftCodes(request, env, allowedOrigin, clientIp) {
  const errRes = await verifyAdminRequest(request, env, allowedOrigin, clientIp);
  if (errRes) return errRes;

  const parsed = await parseJsonBody(request, allowedOrigin, 4096);
  if (parsed.errorRes) return parsed.errorRes;
  const body = parsed.body;
  const action = String(body?.action || 'create');

  const storedGifts = await readKvJson(env, GIFTS_KEY, []);
  let gifts = Array.isArray(storedGifts) ? storedGifts : [];

  if (action === 'toggle') {
    const code = String(body?.code || '').trim().toUpperCase();
    const target = gifts.find((g) => g && g.code === code);
    if (!target) {
      return jsonResponse({ error: `ไม่พบโค้ด "${code}"` }, 404, allowedOrigin);
    }
    target.active = target.active === false;
    await env.SMARTVOCAB_KV.put(GIFTS_KEY, JSON.stringify(gifts));
    return jsonResponse({ ok: true, gift: target, gifts }, 200, allowedOrigin);
  }

  if (action === 'delete') {
    const code = String(body?.code || '').trim().toUpperCase();
    gifts = gifts.filter((g) => g && g.code !== code);
    await env.SMARTVOCAB_KV.put(GIFTS_KEY, JSON.stringify(gifts));
    return jsonResponse({ ok: true, gifts }, 200, allowedOrigin);
  }

  const rawCode = String(body?.code || '').trim().toUpperCase();
  const code = rawCode || generateGiftCodeString();
  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    return jsonResponse({ error: 'ชื่อโค้ดต้องเป็น A-Z, 0-9, -, _ ยาว 4–24 ตัวอักษร' }, 400, allowedOrigin);
  }
  if (gifts.some((g) => g && g.code === code)) {
    return jsonResponse({ error: `มีโค้ด "${code}" อยู่ในระบบแล้ว` }, 409, allowedOrigin);
  }

  const stars = Math.floor(Number(body?.stars));
  const maxUses = Math.floor(Number(body?.maxUses ?? 1));
  const note = String(body?.note || 'ของขวัญจากผู้พัฒนา').trim().slice(0, 60) || 'ของขวัญจากผู้พัฒนา';

  if (!Number.isFinite(stars) || stars < 1 || stars > 5000) {
    return jsonResponse({ error: 'จำนวนดาวต้องอยู่ระหว่าง 1–5,000 ดาว' }, 400, allowedOrigin);
  }
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 1000) {
    return jsonResponse({ error: 'จำนวนสิทธิ์ใช้โค้ดต้องอยู่ระหว่าง 1–1,000 ครั้ง' }, 400, allowedOrigin);
  }

  const gift = {
    code,
    stars,
    maxUses,
    usedBy: [],
    note,
    active: true,
    createdAt: new Date().toISOString()
  };

  gifts.unshift(gift);
  if (gifts.length > MAX_GIFT_CODES) {
    gifts = gifts.slice(0, MAX_GIFT_CODES);
  }
  await env.SMARTVOCAB_KV.put(GIFTS_KEY, JSON.stringify(gifts));

  return jsonResponse({ ok: true, gift, gifts }, 200, allowedOrigin);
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
          'Access-Control-Allow-Headers': 'Content-Type, x-admin-secret',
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
        hasLeaderboardKv: Boolean(env.SMARTVOCAB_KV),
        hasAdminSecret: Boolean(env.ADMIN_SECRET)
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

    // Player Gift Code redemption
    if (url.pathname === '/redeem-gift') {
      if (request.method === 'POST') {
        return handleRedeemGift(request, env, allowedOrigin, clientIp);
      }
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }

    // Developer / Admin bonus & gift management endpoints
    if (url.pathname === '/admin/overview') {
      if (request.method === 'GET') {
        return handleAdminOverview(request, env, allowedOrigin, clientIp);
      }
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }
    if (url.pathname === '/admin/grant-stars') {
      if (request.method === 'POST') {
        return handleAdminGrantStars(request, env, allowedOrigin, clientIp);
      }
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }
    if (url.pathname === '/admin/revoke-grant') {
      if (request.method === 'POST') {
        return handleAdminRevokeGrant(request, env, allowedOrigin, clientIp);
      }
      return jsonResponse({ error: 'Method Not Allowed' }, 405, allowedOrigin || '');
    }
    if (url.pathname === '/admin/gift-codes') {
      if (request.method === 'POST') {
        return handleAdminGiftCodes(request, env, allowedOrigin, clientIp);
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
