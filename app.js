// ============================================================================
// SmartVocab Application Logic (Optimized for Stylus, Mobile & Desktop)
// ============================================================================

// --- Application State ---
let currentCategory = null;
let activeWords = [];
let activeTab = 'dictation';
let speechRate = 1.0;
let autoSpeak = true;
let repeatSpeak = false;
let speakMeaning = false;
let activeSpeakSession = 0;
let playbackStepTimer = null;
const mp3Audio = typeof Audio !== 'undefined' ? new Audio() : null;
if (mp3Audio) mp3Audio.preload = 'auto';
let dictationInputMode = 'pen'; // 'pen' | 'keyboard'

// Mode-specific state
let dictationWords = [];
let dictationIndex = 0;
let dictationScore = { correct: 0, wrong: 0 };
let currentDictationWord = null;
let dictationAdvanceTimer = null;
let autoRevealPen = true;
let autoOcrPen = true;
let penAutoRevealTimer = null;
let penAutoRevealInterval = null;
let penAnswerRevealed = false;
let penGradedThisQuestion = false;
let ocrRunToken = 0;
let tesseractLoadPromise = null;
const ocrWorkers = {};
let ocrActiveProgressHandler = null;
const DEFAULT_GEMINI_PROXY_URL = 'https://smartvocab-ai.touchphonego.workers.dev';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const LEGACY_GEMINI_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']);
let geminiProxyUrl = '';
let geminiApiKey = '';
let geminiModel = DEFAULT_GEMINI_MODEL;
let geminiMode = 'fallback'; // 'fallback' | 'always' | 'off'

function getActiveGeminiProxyUrl() {
  return (geminiProxyUrl || DEFAULT_GEMINI_PROXY_URL || '').trim();
}

function hasAnyGeminiConfig() {
  return Boolean(getActiveGeminiProxyUrl() || geminiApiKey);
}

function hasGeminiAccess() {
  return Boolean(hasAnyGeminiConfig() && geminiMode !== 'off');
}
let speakTimer = null;
let weakOnlyMode = false;

// Progress Tracking, Thai Baht Wallet (100 ดาว = 10 บาท) & Anti-Cheat Integrity
const STAR_TO_BAHT_RATE = 0.1; // 100 stars = 10 Baht
const DEFAULT_DAILY_STAR_CAP = 100;
const MIN_DAILY_STAR_CAP = 1;
const MAX_DAILY_STAR_CAP = 500;
const MIN_SOLVE_MS = 800;
const PROGRESS_STORAGE_KEY = 'smartvocab_progress_v1';
const PROGRESS_BACKUP_KEY = 'smartvocab_progress_backup_v1';
const PLAYERS_DB_KEY = 'smartvocab_players_v1';
const PLAYERS_DB_BACKUP_KEY = 'smartvocab_players_backup_v1';
const CUSTOM_VOCAB_STORAGE_KEY = 'smartvocab_custom_categories_v1';
const PARENT_UNLOCK_DURATION_MS = 15 * 60 * 1000;
let customCategories = [];
let playersDb = {
  activePlayerId: '',
  legacyMigrated: false,
  players: {},
  rivals: [],
  dbSig: ''
};
let selectedLoginAvatar = '🦁';
let statsModalTab = 'rewards';
let leaderboardScope = 'global'; // 'global' | 'local'
let cloudLeaderboardCache = [];
let cloudLeaderboardStatus = 'idle'; // 'idle' | 'loading' | 'online' | 'offline' | 'unconfigured'
let leaderboardSyncTimer = null;
let sessionAdminSecret = '';
let adminOverviewData = { players: [], grants: [], gifts: [] };
let pendingServerAckIds = [];
let lastCloudCheckAt = 0;
let tamperDetected = false;
let parentUnlockedUntil = 0;
let parentLockAction = null;
let parentLockChallenge = null;
let usedDictationGuideThisWord = false;
let dictationLoadedAt = 0;
let quizLoadedAt = 0;
let quizAnsweredThisQuestion = false;
let connectLoadedAt = 0;
let pictureLoadedAt = 0;

let userProgress = {
  mastered: {},
  wrongCounts: {},
  earnedToday: { date: '', byWord: {} },
  stats: {
    totalStars: 0,
    lifetimeStars: 0,
    redeemedStars: 0,
    starsToday: 0,
    lastActiveDate: '',
    highestDateSeen: '',
    streakDays: 0,
    ocrPasses: 0,
    bestCombo: 0,
    currentCombo: 0,
    totalCorrect: 0,
    totalWrong: 0
  },
  rewardLog: [],
  parentPinHash: '',
  dailyStarCap: DEFAULT_DAILY_STAR_CAP,
  claimedGrantIds: [],
  integritySig: ''
};

const TROPHY_MILESTONES = [
  { stars: 5, icon: '🌱', title: 'เมล็ดพันธุ์ขยัน', desc: 'สะสม 5 ดาว (฿0.50)', color: 'from-emerald-50 to-teal-50 border-emerald-300 text-emerald-900', praise: 'เริ่มต้นได้เยี่ยมเลย!' },
  { stars: 15, icon: '🐣', title: 'ลูกเจี๊ยบคนเก่ง', desc: 'สะสม 15 ดาว (฿1.50)', color: 'from-yellow-50 to-amber-50 border-amber-300 text-amber-900', praise: 'เริ่มอ่านเขียนคล่องแล้ว!' },
  { stars: 30, icon: '🥉', title: 'นักสืบคำศัพท์', desc: 'สะสม 30 ดาว (฿3.00)', color: 'from-orange-50 to-amber-50 border-orange-300 text-orange-900', praise: 'เหรียญทองแดงวิบวับ!' },
  { stars: 60, icon: '🥈', title: 'จอมเขียน ป.1', desc: 'สะสม 60 ดาว (฿6.00)', color: 'from-slate-50 to-blue-50 border-blue-300 text-blue-900', praise: 'ลายมือสวยระดับเหรียญเงิน!' },
  { stars: 100, icon: '🏆', title: 'แชมป์ 10 บาท!', desc: 'สะสม 100 ดาว (฿10.00)', color: 'from-amber-100 to-yellow-50 border-amber-400 text-amber-900', praise: 'ครบ 100 ดาว แลก 10 บาทได้แล้ว!' },
  { stars: 200, icon: '🚀', title: 'นักบินอวกาศสมองไว', desc: 'สะสม 200 ดาว (฿20.00)', color: 'from-indigo-50 to-purple-50 border-indigo-300 text-indigo-900', praise: 'พุ่งทะยานเก่งเกินต้าน!' },
  { stars: 350, icon: '🦄', title: 'ยูนิคอร์นอัจฉริยะ', desc: 'สะสม 350 ดาว (฿35.00)', color: 'from-pink-50 to-purple-50 border-pink-300 text-pink-900', praise: 'ระดับมหัศจรรย์ ป.1!' },
  { stars: 500, icon: '👑', title: 'ราชา/ราชินีคำศัพท์', desc: 'สะสม 500 ดาว (฿50.00)', color: 'from-amber-100 to-rose-100 border-amber-400 text-rose-900', praise: 'ตำนานความขยันตัวจริง!' }
];

const SPECIAL_BADGES = [
  { id: 'combo5', icon: '🎯', title: 'คอมโบ 5 ข้อติด', desc: 'ตอบถูกต่อเนื่อง 5 ข้อ', check: (p) => (p.stats.bestCombo || 0) >= 5 },
  { id: 'streak3', icon: '🔥', title: 'ไฟลุก 3 วันติด', desc: 'ฝึกต่อเนื่อง 3 วันขึ้นไป', check: (p) => (p.stats.streakDays || 0) >= 3 },
  { id: 'ocr5', icon: '✍️', title: 'มือทองเขียนสวย', desc: 'เขียนผ่าน OCR/AI 5 คำ', check: (p) => (p.stats.ocrPasses || 0) >= 5 },
  { id: 'vocab25', icon: '📚', title: 'คลังสมอง 25 คำ', desc: 'จำศัพท์ได้ 25 คำขึ้นไป', check: (p) => Object.keys(p.mastered || {}).length >= 25 }
];

let cardIndex = 0;
let cardFlipped = false;

let quizIndex = 0;
let quizScore = 0;
let quizQuestions = [];
let currentQuizWord = null;
let quizDirection = 'word_to_meaning'; // 'word_to_meaning' | 'meaning_to_word'

// Connect (โยงเส้น) state
let connectPairs = [];
let connectLeftItems = [];
let connectRightItems = [];
let connectLinks = []; // [{ leftId, rightId }]
let connectSelected = null; // { side: 'left'|'right', id: number }
let connectDragState = null;
let connectChecked = false;
let connectTotalScore = 0;

// Picture Fill (เติมคำใต้ภาพ) state
let pictureItems = [];
let pictureBank = [];
let pictureSlots = [null, null, null, null];
let pictureFocusedSlot = 0;
let pictureChecked = false;
let pictureScore = 0;

// Tile Matching state
let matchingCards = [];
let selectedMatching = [];
let matchedPairs = 0;

// Font Presets (P.1 Friendly Looped Fonts + Modern)
const FONT_PRESETS = {
  sarabun: "'Andika', 'Sarabun', sans-serif",
  mali: "'Andika', 'Mali', sans-serif",
  prompt: "'Prompt', sans-serif"
};
let currentFont = 'sarabun';

// Cached TTS Voices & Preference
let voiceGender = 'female'; // 'female' | 'male'
let selectedVoiceURI = 'auto';
let availableVoices = [];
const cachedVoices = {
  en: { female: null, male: null, any: null },
  th: { female: null, male: null, any: null }
};
const MALE_VOICE_RE = /niwat|pattara|david|mark|guy|ryan|george|daniel|alex|fred|aaron|james|rishi|andrew|brian|christopher|eric|roger|steffan|thomas|liam|william|male|\bman\b|iom|tpd|mtd/i;
const FEMALE_VOICE_RE = /premwadee|kanya|narisa|achara|zira|aria|jenny|samantha|victoria|karen|susan|hazel|libby|sonia|mia|ava|emma|michelle|clara|female|woman|sfg|tpf|iol/i;

// Inline SVG Icon Cache (avoids full-DOM lucide.createIcons() scans on re-renders)
const SPEAKER_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 pointer-events-none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const TABLE_SPEAKER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 pointer-events-none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

// --- Pure Utility Helpers ---
function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function indexCategoryWords(cat) {
  if (!cat || !Array.isArray(cat.words)) return;
  cat.words.forEach((w, idx) => {
    w._idStr = String(w.id !== undefined ? w.id : idx + 1);
    w._wordLower = (w.word || '').toLowerCase();
    w._pronLower = (w.pronunciation || '').toLowerCase();
    w._meaningLower = (w.meaning || '').toLowerCase();
  });
}

function getAllCategories() {
  const builtIn = (typeof VOCAB_DATA !== 'undefined' && VOCAB_DATA && Array.isArray(VOCAB_DATA.categories))
    ? VOCAB_DATA.categories
    : [];
  return [...builtIn, ...customCategories];
}

function prepareVocabIndex() {
  getAllCategories().forEach(indexCategoryWords);
}

function searchVocabWords(words, rawQuery) {
  const raw = (rawQuery || '').trim();
  const query = raw.toLowerCase();
  const cleanNum = raw.replace(/[^0-9]/g, '');
  const isPureNumber = /^[#№\s]*(?:no\.?|ลำดับที่?|ข้อที่?)?\s*(\d+)\s*$/i.test(raw);

  let results = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const orderStr = String(i + 1);
    const idStr = w._idStr || String(w.id !== undefined ? w.id : i + 1);

    if (!query) {
      results.push({ word: w, originalIndex: i, idStr });
      continue;
    }

    let matched = false;
    if (isPureNumber && cleanNum) {
      matched = idStr === cleanNum || orderStr === cleanNum || idStr.startsWith(cleanNum);
    } else {
      matched =
        (cleanNum && (idStr === cleanNum || orderStr === cleanNum)) ||
        idStr.includes(query) ||
        (w._wordLower || w.word.toLowerCase()).includes(query) ||
        (w._pronLower || '').includes(query) ||
        (w._meaningLower || w.meaning.toLowerCase()).includes(query);
    }

    if (matched) {
      results.push({ word: w, originalIndex: i, idStr });
    }
  }

  if (isPureNumber && cleanNum) {
    results.sort((a, b) => {
      if (a.idStr === cleanNum && b.idStr !== cleanNum) return -1;
      if (a.idStr !== cleanNum && b.idStr === cleanNum) return 1;
      return (a.word.id || 0) - (b.word.id || 0);
    });
  }

  return results;
}

// ============================================================================
// Two-Layer Handwriting Canvas Engine (O(1) Stroke Rendering & Non-Destructive Eraser)
// ============================================================================
const CanvasManager = {
  guideCanvas: null,
  guideCtx: null,
  canvas: null,
  ctx: null,
  drawing: false,
  activePointerId: null,
  strokes: [],
  currentStroke: null,
  color: '#1e293b',
  size: 4,
  isEraser: false,
  showGhostGuide: false,
  thaiColorGuide: true,
  dpr: 1,
  lastWidth: 0,
  lastHeight: 0,

  init() {
    this.guideCanvas = document.getElementById('guide-canvas');
    this.canvas = document.getElementById('handwriting-canvas');
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.guideCtx = this.guideCanvas ? this.guideCanvas.getContext('2d') : null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.resize(true);

    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
  },

  resize(force = false) {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width === 0 || height === 0) return;
    if (!force && width === this.lastWidth && height === this.lastHeight) return;

    this.lastWidth = width;
    this.lastHeight = height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    const setupLayer = (el, ctx) => {
      if (!el || !ctx) return;
      el.width = Math.round(width * this.dpr);
      el.height = Math.round(height * this.dpr);
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    };

    setupLayer(this.guideCanvas, this.guideCtx);
    setupLayer(this.canvas, this.ctx);

    this.redrawGuide();
    this.redrawInk();
  },

  getPointFromEvent(e, rect) {
    let pressure = e.pressure;
    if (pressure === 0 || pressure === undefined || Number.isNaN(pressure)) {
      pressure = 0.5;
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure
    };
  },

  onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    // Palm rejection: ignore secondary finger/palm touches while actively writing
    if (this.drawing && this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch (_) {}

    this.drawing = true;
    this.activePointerId = e.pointerId;
    cancelPenAutoReveal();
    const rect = this.canvas.getBoundingClientRect();
    const pt = this.getPointFromEvent(e, rect);
    this.currentStroke = {
      color: this.color,
      size: this.isEraser ? this.size * 5 : this.size,
      isEraser: this.isEraser,
      points: [pt]
    };
    this.strokes.push(this.currentStroke);
    this.drawDot(this.currentStroke, pt);
  },

  onPointerMove(e) {
    if (!this.drawing || !this.currentStroke || e.pointerId !== this.activePointerId) return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const sourceEvents = events.length > 0 ? events : [e];

    for (let i = 0; i < sourceEvents.length; i++) {
      const pt = this.getPointFromEvent(sourceEvents[i], rect);
      const pts = this.currentStroke.points;
      const prev = pts[pts.length - 1];
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.75) continue;
      pts.push(pt);
      this.drawSegment(this.currentStroke, pts.length - 1);
    }
  },

  onPointerUp(e) {
    if (!this.drawing || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) return;
    if (this.currentStroke && this.currentStroke.points.length >= 2) {
      const pts = this.currentStroke.points;
      const prev = pts[pts.length - 2];
      const last = pts[pts.length - 1];
      const ctx = this.ctx;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = this.currentStroke.isEraser ? 'destination-out' : 'source-over';
      ctx.strokeStyle = this.currentStroke.isEraser ? 'rgba(0,0,0,1)' : this.currentStroke.color;
      ctx.lineWidth = this.currentStroke.isEraser
        ? this.currentStroke.size
        : this.currentStroke.size * (0.5 + (last.pressure || 0.5) * 0.8);
      ctx.beginPath();
      ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
      ctx.restore();
    }
    this.drawing = false;
    this.activePointerId = null;
    this.currentStroke = null;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch (_) {}
    schedulePenAutoReveal();
  },

  drawDot(stroke, pt) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
    ctx.fillStyle = stroke.isEraser ? 'rgba(0,0,0,1)' : stroke.color;
    const radius = stroke.isEraser
      ? stroke.size / 2
      : Math.max(1, (stroke.size * (0.6 + pt.pressure * 0.8)) / 2);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },

  drawSegment(stroke, endIdx) {
    const pts = stroke.points;
    if (endIdx < 1) return;
    const ctx = this.ctx;
    const p1 = pts[endIdx - 1];
    const p2 = pts[endIdx];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.isEraser ? 'rgba(0,0,0,1)' : stroke.color;

    if (stroke.isEraser) {
      ctx.lineWidth = stroke.size;
    } else {
      ctx.lineWidth = stroke.size * (0.5 + (p2.pressure || 0.5) * 0.8);
    }

    ctx.beginPath();
    if (endIdx >= 2) {
      const p0 = pts[endIdx - 2];
      const startX = (p0.x + p1.x) / 2;
      const startY = (p0.y + p1.y) / 2;
      const endX = (p1.x + p2.x) / 2;
      const endY = (p1.y + p2.y) / 2;
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(p1.x, p1.y, endX, endY);
    } else {
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
    }
    ctx.stroke();
    ctx.restore();
  },

  undo() {
    if (this.strokes.length > 0) {
      this.strokes.pop();
      this.redrawInk();
      AudioEngine.click();
    }
  },

  clear() {
    this.strokes = [];
    this.redrawInk();
  },

  redrawGuide() {
    const ctx = this.guideCtx || this.ctx;
    if (!ctx || this.lastWidth === 0 || this.lastHeight === 0) return;
    const w = this.lastWidth;
    const h = this.lastHeight;

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Background paper texture
    ctx.fillStyle = '#fafbfc';
    ctx.fillRect(0, 0, w, h);

    const midY = h / 2;
    const lineSpacing = h * 0.22;
    const topY = midY - lineSpacing;
    const bottomY = midY + lineSpacing;

    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, topY);
    ctx.lineTo(w - 10, topY);
    ctx.stroke();

    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10, midY);
    ctx.lineTo(w - 10, midY);
    ctx.stroke();

    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, bottomY);
    ctx.lineTo(w - 10, bottomY);
    ctx.stroke();

    if (this.showGhostGuide && currentDictationWord) {
      const canvasFont = FONT_PRESETS[currentFont] || FONT_PRESETS.sarabun;
      ctx.font = `bold ${Math.round(h * 0.35)}px ${canvasFont}`;
      ctx.textBaseline = 'middle';

      if (currentCategory?.lang === 'th' && this.thaiColorGuide) {
        drawColorCodedThaiWord(ctx, currentDictationWord.word, w, h / 2);
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(99, 102, 241, 0.25)';
        ctx.fillText(currentDictationWord.word, w / 2, h / 2);
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.4)';
        ctx.lineWidth = 1;
        ctx.strokeText(currentDictationWord.word, w / 2, h / 2);
      }
    }

    ctx.restore();
    updateThaiColorLegend();
  },

  redrawInk() {
    if (!this.ctx || this.lastWidth === 0 || this.lastHeight === 0) return;
    this.ctx.clearRect(0, 0, this.lastWidth, this.lastHeight);

    for (let s = 0; s < this.strokes.length; s++) {
      const stroke = this.strokes[s];
      const pts = stroke.points;
      if (pts.length === 0) continue;
      if (pts.length === 1) {
        this.drawDot(stroke, pts[0]);
      } else {
        this.drawDot(stroke, pts[0]);
        for (let i = 1; i < pts.length; i++) {
          this.drawSegment(stroke, i);
        }
      }
    }
  },

  redraw() {
    this.redrawGuide();
    this.redrawInk();
  }
};

function setPenColor(color, btnEl) {
  CanvasManager.isEraser = false;
  CanvasManager.color = color;
  document.getElementById('eraser-btn')?.classList.remove('bg-amber-100', 'border-amber-300', 'text-amber-800');

  document.querySelectorAll('.pen-color-btn').forEach(btn => {
    btn.classList.remove('ring-slate-900', 'ring-blue-600', 'ring-rose-600', 'ring-emerald-600');
    btn.classList.add('ring-transparent');
  });
  const targetBtn = btnEl || (typeof event !== 'undefined' && event?.currentTarget);
  if (targetBtn) {
    targetBtn.classList.remove('ring-transparent');
    targetBtn.classList.add('ring-slate-900');
  }
  AudioEngine.click();
}

function setPenSize(size, btnEl) {
  CanvasManager.size = size;
  document.querySelectorAll('.pen-size-btn').forEach(btn => {
    btn.classList.remove('bg-blue-50', 'border-blue-300', 'text-blue-700');
    btn.classList.add('bg-white', 'text-slate-600');
  });
  const targetBtn = btnEl || (typeof event !== 'undefined' && event?.currentTarget);
  if (targetBtn) {
    targetBtn.classList.remove('bg-white', 'text-slate-600');
    targetBtn.classList.add('bg-blue-50', 'border-blue-300', 'text-blue-700');
  }
  AudioEngine.click();
}

function toggleEraser() {
  CanvasManager.isEraser = !CanvasManager.isEraser;
  const btn = document.getElementById('eraser-btn');
  btn?.classList.toggle('bg-amber-100', CanvasManager.isEraser);
  btn?.classList.toggle('border-amber-300', CanvasManager.isEraser);
  btn?.classList.toggle('text-amber-800', CanvasManager.isEraser);
  AudioEngine.click();
}

function drawColorCodedThaiWord(ctx, text, canvasWidth, y) {
  const TONE_RE = /[\u0E48-\u0E4C]/;
  const ABOVE_BELOW_VOWEL_RE = /[\u0E31\u0E34-\u0E3A\u0E47\u0E4D\u0E4E]/;
  const SPACING_VOWEL_RE = /[\u0E30\u0E32\u0E33\u0E40-\u0E44\u0E45]/;

  const COLOR_CONSONANT = 'rgba(79, 70, 229, 0.38)';
  const COLOR_VOWEL = 'rgba(5, 150, 105, 0.46)';
  const COLOR_TONE = 'rgba(225, 29, 72, 0.52)';

  const totalW = ctx.measureText(text).width;
  const startX = (canvasWidth - totalW) / 2;
  ctx.textAlign = 'left';

  // Group into spacing clusters (base char + combining marks) to avoid broken dotted circles
  const clusters = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isCombining = ABOVE_BELOW_VOWEL_RE.test(ch) || TONE_RE.test(ch);
    if (isCombining && clusters.length > 0) {
      clusters[clusters.length - 1].chars += ch;
    } else {
      clusters.push({ startIdx: i, chars: ch });
    }
  }

  clusters.forEach(cl => {
    const prefixW = ctx.measureText(text.slice(0, cl.startIdx)).width;
    const x = startX + prefixW;
    const str = cl.chars;
    const baseChar = str[0];

    if (str.length === 1) {
      ctx.fillStyle = SPACING_VOWEL_RE.test(baseChar) ? COLOR_VOWEL : COLOR_CONSONANT;
      ctx.fillText(baseChar, x, y);
      return;
    }

    // Paint cluster layers cleanly: Tone -> Above/Below Vowel -> Base Consonant
    let hasTone = false;
    let withoutTone = '';
    for (let k = 0; k < str.length; k++) {
      if (TONE_RE.test(str[k])) hasTone = true;
      else withoutTone += str[k];
    }

    if (hasTone) {
      ctx.fillStyle = COLOR_TONE;
      ctx.fillText(str, x, y);
    }
    if (withoutTone.length > 1) {
      ctx.fillStyle = COLOR_VOWEL;
      ctx.fillText(withoutTone, x, y);
    }
    ctx.fillStyle = SPACING_VOWEL_RE.test(baseChar) ? COLOR_VOWEL : COLOR_CONSONANT;
    ctx.fillText(baseChar, x, y);
  });
}

function toggleThaiColorGuide() {
  CanvasManager.thaiColorGuide = !CanvasManager.thaiColorGuide;
  updateThaiColorGuideBtnUI();
  if (!CanvasManager.showGhostGuide) {
    toggleGhostGuide();
  } else {
    CanvasManager.redrawGuide();
    AudioEngine.click();
  }
}

function updateThaiColorLegend() {
  const legend = document.getElementById('thai-color-legend');
  if (!legend) return;
  const visible = Boolean(currentCategory?.lang === 'th' && CanvasManager.showGhostGuide && CanvasManager.thaiColorGuide);
  legend.classList.toggle('hidden', !visible);
}

function updateThaiColorGuideBtnUI() {
  const btn = document.getElementById('thai-color-guide-btn');
  if (!btn) return;
  const isThai = currentCategory?.lang === 'th';
  btn.classList.toggle('hidden', !isThai);
  btn.classList.toggle('bg-purple-600', CanvasManager.thaiColorGuide);
  btn.classList.toggle('text-white', CanvasManager.thaiColorGuide);
  btn.classList.toggle('bg-purple-50', !CanvasManager.thaiColorGuide);
  btn.classList.toggle('text-purple-700', !CanvasManager.thaiColorGuide);
  updateThaiColorLegend();
}

function updateGhostGuideBtnUI() {
  const btn = document.getElementById('overlay-guide-btn');
  const text = document.getElementById('overlay-guide-text');
  if (!btn || !text) return;
  btn.classList.toggle('bg-indigo-600', CanvasManager.showGhostGuide);
  btn.classList.toggle('text-white', CanvasManager.showGhostGuide);
  btn.classList.toggle('bg-indigo-50', !CanvasManager.showGhostGuide);
  btn.classList.toggle('text-indigo-700', !CanvasManager.showGhostGuide);
  text.textContent = CanvasManager.showGhostGuide ? 'ซ่อนตัวอักษรเฉลย' : 'ทาบตัวอักษรเฉลย';
}

function toggleGhostGuide() {
  CanvasManager.showGhostGuide = !CanvasManager.showGhostGuide;
  if (CanvasManager.showGhostGuide && !penAnswerRevealed) {
    usedDictationGuideThisWord = true;
  }
  updateGhostGuideBtnUI();
  CanvasManager.redrawGuide();
  AudioEngine.click();
}

function cancelPenAutoReveal(updateUI = true) {
  clearTimeout(penAutoRevealTimer);
  clearInterval(penAutoRevealInterval);
  penAutoRevealTimer = null;
  penAutoRevealInterval = null;
  if (updateUI) updateAutoRevealPenUI();
}

function updateAutoRevealPenUI() {
  const btn = document.getElementById('pen-auto-reveal-btn');
  const label = document.getElementById('pen-auto-reveal-label');
  const ocrBtn = document.getElementById('pen-auto-ocr-btn');
  const ocrLabel = document.getElementById('pen-auto-ocr-label');
  const status = document.getElementById('pen-auto-reveal-status');

  if (btn && label) {
    label.textContent = autoRevealPen ? 'เปิด' : 'ปิด';
    if (autoRevealPen) {
      btn.classList.add('bg-amber-50', 'text-amber-800', 'border-amber-200');
      btn.classList.remove('bg-white', 'text-slate-600', 'border-slate-200');
    } else {
      btn.classList.remove('bg-amber-50', 'text-amber-800', 'border-amber-200');
      btn.classList.add('bg-white', 'text-slate-600', 'border-slate-200');
    }
  }

  if (ocrBtn && ocrLabel) {
    ocrLabel.textContent = autoOcrPen ? 'เปิด' : 'ปิด';
    if (autoOcrPen) {
      ocrBtn.classList.add('bg-teal-50', 'text-teal-800', 'border-teal-200');
      ocrBtn.classList.remove('bg-white', 'text-slate-600', 'border-slate-200');
    } else {
      ocrBtn.classList.remove('bg-teal-50', 'text-teal-800', 'border-teal-200');
      ocrBtn.classList.add('bg-white', 'text-slate-600', 'border-slate-200');
    }
  }

  if (status && !penAutoRevealInterval) {
    status.classList.remove('text-amber-700', 'font-bold');
    status.classList.add('text-slate-500');
    if (penGradedThisQuestion) {
      status.textContent = '🎉 ตรวจให้คะแนนเรียบร้อยแล้ว';
    } else if (penAnswerRevealed) {
      status.textContent = '✅ แสดงคำเฉลยแล้ว • ตรวจสอบและกดให้คะแนนด้านล่างได้';
    } else if (autoRevealPen) {
      if (hasGeminiAccess() && geminiMode === 'always' && autoOcrPen) {
        status.textContent = 'เขียนเสร็จแล้วหยุดปากกา 2.5 วิ ระบบจะเฉลยและให้ Gemini AI ตรวจลายมือให้อัตโนมัติ';
      } else if (hasGeminiAccess() && geminiMode === 'fallback' && autoOcrPen) {
        status.textContent = 'เขียนเสร็จแล้วหยุดปากกา 2.5 วิ (OCR ตรวจก่อน + มี Gemini AI สำรอง)';
      } else {
        status.textContent = autoOcrPen
          ? 'เขียนเสร็จแล้วหยุดปากกา 2.5 วิ ระบบจะเฉลยและอ่านลายมือให้คะแนนอัตโนมัติ'
          : 'เขียนเสร็จแล้วหยุดปากกา 2.5 วิ ระบบจะเฉลยให้อัตโนมัติ';
      }
    } else {
      status.textContent = 'ปิดเฉลยอัตโนมัติอยู่ • กดปุ่มแสดงคำเฉลยเมื่อพร้อม';
    }
  }
}

function toggleAutoOcrPen() {
  autoOcrPen = !autoOcrPen;
  if (!autoOcrPen) ocrRunToken++;
  try { localStorage.setItem('smartvocab_auto_ocr_pen', autoOcrPen ? '1' : '0'); } catch (_) {}
  updateAutoRevealPenUI();
  AudioEngine.click();
}

const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

function ensureTesseractLoaded() {
  if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
    return Promise.resolve(window.Tesseract);
  }
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TESSERACT_CDN_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Tesseract), { once: true });
      existing.addEventListener('error', () => {
        tesseractLoadPromise = null;
        reject(new Error('Tesseract load failed'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = TESSERACT_CDN_URL;
    script.async = true;
    const timer = setTimeout(() => {
      tesseractLoadPromise = null;
      reject(new Error('Tesseract load timeout'));
    }, 12000);

    script.onload = () => {
      clearTimeout(timer);
      if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
        resolve(window.Tesseract);
      } else {
        tesseractLoadPromise = null;
        reject(new Error('Tesseract missing after load'));
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      tesseractLoadPromise = null;
      reject(new Error('Tesseract load failed'));
    };
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

async function getOcrWorker(langCode, onProgress) {
  ocrActiveProgressHandler = onProgress || null;
  if (!ocrWorkers[langCode]) {
    ocrWorkers[langCode] = (async () => {
      const TesseractLib = await ensureTesseractLoaded();
      return TesseractLib.createWorker(langCode, 1, {
        logger: (m) => {
          if (typeof ocrActiveProgressHandler === 'function') {
            ocrActiveProgressHandler(m);
          }
        }
      });
    })().catch((err) => {
      delete ocrWorkers[langCode];
      throw err;
    });
  }
  return ocrWorkers[langCode];
}

function buildOcrInputDataUrl() {
  const src = CanvasManager.canvas;
  if (!src || src.width === 0 || src.height === 0) return null;
  const sctx = src.getContext('2d');
  const w = src.width;
  const h = src.height;
  const imgData = sctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (px[rowOffset + x * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cctx = cropCanvas.getContext('2d');
  cctx.drawImage(src, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

  // Convert any colored pen strokes into high-contrast black ink on transparent bg
  const cImg = cctx.getImageData(0, 0, cropW, cropH);
  const cpx = cImg.data;
  for (let i = 0; i < cpx.length; i += 4) {
    const a = cpx[i + 3];
    if (a > 24) {
      cpx[i] = 0;
      cpx[i + 1] = 0;
      cpx[i + 2] = 0;
      cpx[i + 3] = Math.min(255, Math.round(a * 1.4));
    } else {
      cpx[i + 3] = 0;
    }
  }
  cctx.putImageData(cImg, 0, 0);

  // Normalize height around ~110px with generous white quiet-zone padding for Tesseract LSTM
  const scale = Math.min(3.5, Math.max(0.55, 110 / Math.max(24, cropH), 160 / Math.max(24, cropW)));
  const scaledW = Math.min(840, Math.max(20, Math.round(cropW * scale)));
  const scaledH = Math.min(280, Math.max(20, Math.round(cropH * scale)));
  const pad = 42;

  const out = document.createElement('canvas');
  out.width = scaledW + pad * 2;
  out.height = scaledH + pad * 2;
  const octx = out.getContext('2d');
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(cropCanvas, pad, pad, scaledW, scaledH);

  return out.toDataURL('image/png');
}

function normalizeOcrText(str, lang) {
  let s = String(str || '').normalize('NFC').trim();
  s = s.replace(/[|¦_=*~`'".,!?;:()[\]{}<>/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  return lang === 'en' ? s.toLowerCase() : s.replace(/\s+/g, '');
}

function awardPenAutoCorrect(targetItem, titleText, detailText, mode = 'dictation_ocr') {
  if (penGradedThisQuestion || !targetItem) return;
  penGradedThisQuestion = true;
  const elapsedMs = Date.now() - (dictationLoadedAt || Date.now());
  const attempt = recordWordAttempt(targetItem, true, {
    mode,
    usedGuide: usedDictationGuideThisWord,
    elapsedMs
  });
  AudioEngine.correct();
  dictationScore.correct++;
  document.getElementById('dictation-correct-count').textContent = dictationScore.correct;

  document.getElementById('pen-self-grade-box')?.classList.add('hidden');
  document.getElementById('pen-self-grade-box')?.classList.remove('flex');
  document.getElementById('pen-reveal-btn')?.classList.add('hidden');
  updateAutoRevealPenUI();

  const rewardNotice = attempt.awarded
    ? '⭐ +1 ดาว (+฿0.10)'
    : `ฝึกซ้อมสำเร็จ (${getNoStarReasonThai(attempt.reason)})`;
  const cleanTitle = attempt.awarded
    ? titleText
    : titleText.replace('(+1 คะแนน)', '').trim();

  const feedback = document.getElementById('dictation-feedback');
  if (feedback) {
    feedback.className = 'p-4 rounded-2xl text-center bg-emerald-50 text-emerald-900 border border-emerald-200';
    feedback.innerHTML = `
      <div class="text-base sm:text-lg font-extrabold text-emerald-700 mb-1">${escapeHtml(cleanTitle)}</div>
      <div class="text-3xl font-extrabold text-emerald-900 my-1">${escapeHtml(targetItem.word)}</div>
      <div class="text-xs text-emerald-700 font-medium">${escapeHtml(detailText)} • คำอ่าน: [${escapeHtml(targetItem.pronunciation)}] • <span class="font-bold">${escapeHtml(rewardNotice)}</span></div>
      <div class="mt-3 flex items-center justify-center gap-2">
        <button type="button" onclick="nextDictationWord()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm">
          ไปคำต่อไปเลย →
        </button>
      </div>
    `;
  }

  clearTimeout(dictationAdvanceTimer);
  dictationAdvanceTimer = setTimeout(() => {
    if (activeTab === 'dictation' && dictationInputMode === 'pen' && currentDictationWord === targetItem) {
      nextDictationWord();
    }
  }, 2200);
}

function retryPenQuestion() {
  if (!currentDictationWord || penGradedThisQuestion) return;
  ocrRunToken++;
  cancelPenAutoReveal(false);
  penAnswerRevealed = false;
  usedDictationGuideThisWord = false;
  dictationLoadedAt = Date.now();
  clearTimeout(dictationAdvanceTimer);
  CanvasManager.showGhostGuide = false;
  CanvasManager.clear();
  CanvasManager.redrawGuide();
  updateGhostGuideBtnUI();

  const feedback = document.getElementById('dictation-feedback');
  if (feedback) {
    feedback.classList.add('hidden');
    feedback.className = 'hidden p-4 rounded-2xl text-center text-sm font-semibold transition';
  }
  document.getElementById('pen-reveal-btn')?.classList.remove('hidden');
  document.getElementById('pen-self-grade-box')?.classList.add('hidden');
  document.getElementById('pen-self-grade-box')?.classList.remove('flex');
  updateAutoRevealPenUI();
  AudioEngine.click();
}

function parseGeminiJson(rawText) {
  const cleaned = String(rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Invalid JSON from Gemini');
  }
}

async function describeGeminiHttpError(res) {
  let errMsg = '';
  try {
    const errJson = await res.json();
    errMsg = String(errJson?.error?.message || errJson?.error || '');
  } catch (_) {}
  if (res.status === 500 && errMsg.includes('GEMINI_API_KEY')) {
    return 'ยังไม่ได้ใส่ GEMINI_API_KEY ใน Cloudflare Worker Secret';
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return 'Proxy/API Key ไม่ถูกต้อง หรือ Origin ถูกปฏิเสธ';
  }
  if (res.status === 429) {
    return 'โควตา API ชั่วคราวเต็ม (429)';
  }
  return `HTTP ${res.status}`;
}

async function sendGeminiRequest({ model, payload, signal, overrideProxyUrl = '', overrideKey = '' }) {
  const proxyUrl = (overrideProxyUrl || getActiveGeminiProxyUrl()).trim();
  const key = (overrideKey || geminiApiKey).trim();
  const runOnce = (targetModel) => {
    if (proxyUrl) {
      return fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ model: targetModel, ...payload })
      });
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      signal,
      body: JSON.stringify(payload)
    });
  };

  let res = await runOnce(model);
  if (res.status === 404) {
    const fallbackModel = model === 'gemini-3.5-flash-lite' ? 'gemini-3.8-flash' : 'gemini-3.5-flash-lite';
    res = await runOnce(fallbackModel);
  }
  return res;
}

async function callGeminiHandwritingCheck(targetItem, lang, dataUrl, myToken, ocrNote = '') {
  const ocrResultEl = document.getElementById('pen-ocr-result');
  const statusEl = document.getElementById('pen-auto-reveal-status');
  const isStale = () => (
    myToken !== ocrRunToken ||
    penGradedThisQuestion ||
    activeTab !== 'dictation' ||
    dictationInputMode !== 'pen' ||
    currentDictationWord !== targetItem
  );

  if (!hasGeminiAccess() || isStale()) return;

  const targetWord = String(targetItem.word || '').trim();
  const base64Data = String(dataUrl || '').split(',')[1];
  if (!base64Data) return;

  if (statusEl) statusEl.textContent = '✨ กำลังส่งภาพลายมือให้ Gemini AI ตรวจสำรอง...';
  if (ocrResultEl) {
    ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800';
    ocrResultEl.textContent = ocrNote
      ? `${ocrNote} → ✨ กำลังให้ Gemini AI ช่วยตรวจสำรอง...`
      : '✨ กำลังให้ Gemini AI ตรวจลายมือของคุณ...';
  }

  const prompt = [
    `คุณคือคุณครู ป.1 ใจดี กำลังตรวจลายมือเขียนตามคำบอกของนักเรียน`,
    `คำเฉลยที่ถูกต้องคือ "${targetWord}" (${lang === 'th' ? 'ภาษาไทย' : 'ภาษาอังกฤษ'}, ความหมาย: "${targetItem.meaning || ''}")`,
    `จงอ่านลายมือในภาพแล้วตอบกลับเป็น JSON เท่านั้น ตามโครงสร้าง:`,
    `{"recognized":"ข้อความที่อ่านได้จากลายมือ","isCorrect":true,"feedbackThai":"คำชมหรือคำแนะนำสั้นๆ 1 ประโยคสำหรับเด็ก ป.1"}`,
    `กติกา: ภาษาอังกฤษไม่นับตัวพิมพ์เล็ก/ใหญ่ผิด ส่วนภาษาไทยตรวจพยัญชนะ สระ และวรรณยุกต์อย่างยุติธรรมเหมาะกับลายมือเด็ก ป.1`
  ].join('\n');

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = setTimeout(() => { try { controller?.abort(); } catch (_) {} }, 15000);

  try {
    const res = await sendGeminiRequest({
      model: geminiModel,
      signal: controller ? controller.signal : undefined,
      payload: {
        contents: [{
          parts: [
            { text: prompt },
            { inlineData: { mimeType: 'image/png', data: base64Data } }
          ]
        }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      }
    });
    clearTimeout(timeoutId);
    if (isStale()) return;

    if (!res.ok) {
      const errHint = await describeGeminiHttpError(res);
      updateAutoRevealPenUI();
      if (ocrResultEl) {
        ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800';
        ocrResultEl.textContent = `⚠️ Gemini AI สำรองขัดข้อง (${errHint}) • เทียบเฉลยแล้วกดให้คะแนนด้านล่างได้เลยครับ`;
      }
      return;
    }

    const json = await res.json();
    if (isStale()) return;

    const textPart = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = parseGeminiJson(textPart);
    const recognized = String(parsed?.recognized || '').trim();
    const feedbackThai = String(parsed?.feedbackThai || '').trim();
    const isCorrect = parsed?.isCorrect === true;

    if (isCorrect) {
      const detail = feedbackThai
        ? `AI อ่านได้: "${recognized || targetWord}" • ${feedbackThai}`
        : `AI อ่านได้: "${recognized || targetWord}"`;
      awardPenAutoCorrect(targetItem, '✨ ยอดเยี่ยม! Gemini AI ตรวจลายมือถูกต้อง (+1 คะแนน)', detail, 'dictation_ai');
    } else {
      updateAutoRevealPenUI();
      if (ocrResultEl) {
        ocrResultEl.className = 'mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex flex-col gap-2';
        ocrResultEl.innerHTML = `
          <div>✨ <b>Gemini AI อ่านได้:</b> "${escapeHtml(recognized || '?')}"${feedbackThai ? ` — ${escapeHtml(feedbackThai)}` : ''}</div>
          <div class="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onclick="retryPenQuestion()" class="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-bold transition">
              ✏️ ลบเขียนคำนี้ใหม่
            </button>
          </div>
        `;
      }
    }
  } catch (err) {
    clearTimeout(timeoutId);
    if (isStale()) return;
    updateAutoRevealPenUI();
    if (ocrResultEl) {
      ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-xs font-medium text-slate-600';
      const isAbort = err && err.name === 'AbortError';
      ocrResultEl.textContent = isAbort
        ? '⚠️ Gemini AI ใช้เวลานานเกินกำหนด • กดให้คะแนนด้านล่างได้เลยครับ'
        : '⚠️ เชื่อมต่อ Gemini AI ไม่ได้ (อาจออฟไลน์อยู่) • กดให้คะแนนด้านล่างได้เลยครับ';
    }
  }
}

async function runPenOcrCheck(targetItem, lang) {
  const hasInk = CanvasManager.strokes.some(s => !s.isEraser && s.points && s.points.length > 0);
  const ocrResultEl = document.getElementById('pen-ocr-result');
  const statusEl = document.getElementById('pen-auto-reveal-status');

  if (!hasInk || !targetItem) {
    if (ocrResultEl) ocrResultEl.textContent = 'ยังไม่มีลายมือบนกระดาน • กดให้คะแนนด้วยตนเองด้านล่างได้เลยครับ';
    return;
  }

  const dataUrl = buildOcrInputDataUrl();
  if (!dataUrl) {
    if (ocrResultEl) ocrResultEl.textContent = 'ยังไม่มีลายมือบนกระดาน • กดให้คะแนนด้วยตนเองด้านล่างได้เลยครับ';
    return;
  }

  const myToken = ++ocrRunToken;
  const hasBackup = hasGeminiAccess();
  if (hasBackup && geminiMode === 'always') {
    await callGeminiHandwritingCheck(targetItem, lang, dataUrl, myToken);
    return;
  }

  const langCode = lang === 'en' ? 'eng' : 'tha';
  const targetWord = String(targetItem.word || '').trim();

  if (ocrResultEl) {
    ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-white/80 border border-indigo-200/80 text-xs font-semibold text-indigo-700';
    ocrResultEl.textContent = '🔍 กำลังอ่านลายมือด้วยระบบ OCR ในเบราว์เซอร์...';
  }
  if (statusEl) {
    statusEl.textContent = '🔍 กำลังอ่านลายมือบนกระดาน...';
  }

  try {
    const isStale = () => (
      myToken !== ocrRunToken ||
      penGradedThisQuestion ||
      activeTab !== 'dictation' ||
      dictationInputMode !== 'pen' ||
      currentDictationWord !== targetItem
    );

    const onProgress = (m) => {
      if (isStale()) return;
      if (m && m.status && statusEl) {
        const pct = typeof m.progress === 'number' ? ` ${Math.round(m.progress * 100)}%` : '';
        if (m.status.includes('loading language')) {
          statusEl.textContent = `⏳ กำลังโหลดไฟล์ภาษา OCR (ครั้งแรก)${pct}...`;
          if (ocrResultEl) ocrResultEl.textContent = `⏳ กำลังเตรียมตัวอ่านลายมือ${pct}...`;
        } else if (m.status === 'recognizing text') {
          statusEl.textContent = `🔍 กำลังอ่านลายมือ${pct}...`;
        }
      }
    };

    const ocrTask = (async () => {
      const worker = await getOcrWorker(langCode, onProgress);
      if (isStale()) return null;
      const psm = /\s/.test(targetWord) ? '7' : '8';
      const params = { tessedit_pageseg_mode: psm };
      if (lang === 'en') {
        params.tessedit_char_whitelist = /[0-9]/.test(targetWord)
          ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 '-"
          : "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz '-";
      } else {
        params.tessedit_char_whitelist = '';
      }
      await worker.setParameters(params);
      return worker.recognize(dataUrl);
    })();

    const timeoutTask = new Promise((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 20000));
    const result = await Promise.race([ocrTask, timeoutTask]);
    if (!result || isStale()) return;

    const rawText = (result.data?.text || '').replace(/\s+/g, ' ').trim();
    const normOcr = normalizeOcrText(rawText, lang);
    const normTarget = normalizeOcrText(targetWord, lang);
    const isExactMatch = Boolean(
      normOcr &&
      normTarget &&
      (normOcr === normTarget || normOcr.replace(/\s+/g, '') === normTarget.replace(/\s+/g, ''))
    );

    if (isExactMatch) {
      awardPenAutoCorrect(targetItem, '🎉 ยอดเยี่ยม! OCR อ่านลายมือได้ตรงคำตอบ (+1 คะแนน)', `ระบบอ่านได้: "${rawText}"`, 'dictation_ocr');
    } else if (hasBackup) {
      const note = rawText ? `🔍 OCR อ่านได้ว่า "${rawText}"` : '🔍 OCR ยังอ่านลายมือไม่ชัด';
      await callGeminiHandwritingCheck(targetItem, lang, dataUrl, myToken, note);
    } else {
      updateAutoRevealPenUI();
      if (ocrResultEl) {
        ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800';
        ocrResultEl.textContent = rawText
          ? `🔍 OCR อ่านได้ว่า: "${rawText}" (ยังไม่มั่นใจพอตัดสินอัตโนมัติ — หากเขียนถูกตามเฉลย กด "เขียนถูกต้อง (+1)" ด้านล่างได้เลยครับ)`
          : '🔍 OCR ยังอ่านลายมือไม่ชัด • เทียบกับเฉลยด้านบนแล้วกดให้คะแนนด้านล่างได้เลยครับ';
      }
    }
  } catch (_) {
    if (myToken !== ocrRunToken || penGradedThisQuestion) return;
    if (hasBackup) {
      await callGeminiHandwritingCheck(targetItem, lang, dataUrl, myToken, '⚠️ OCR ไม่พร้อมใช้งาน');
      return;
    }
    updateAutoRevealPenUI();
    if (ocrResultEl) {
      ocrResultEl.className = 'mt-2 px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-xs font-medium text-slate-600';
      ocrResultEl.textContent = '⚠️ โหมด OCR ไม่พร้อมใช้งานขณะนี้ (อาจยังไม่ได้เชื่อมต่ออินเทอร์เน็ตครั้งแรก) • กดให้คะแนนด้านล่างได้เลยครับ';
    }
  }
}

function schedulePenAutoReveal() {
  cancelPenAutoReveal(false);
  if (!autoRevealPen || activeTab !== 'dictation' || dictationInputMode !== 'pen' || penAnswerRevealed || !currentDictationWord) {
    updateAutoRevealPenUI();
    return;
  }
  const hasInk = CanvasManager.strokes.some(s => !s.isEraser && s.points && s.points.length > 0);
  if (!hasInk) {
    updateAutoRevealPenUI();
    return;
  }

  const delayMs = 2500;
  const startedAt = Date.now();
  const status = document.getElementById('pen-auto-reveal-status');
  const renderCountdown = () => {
    if (!status) return;
    const remSec = Math.max(0.5, (delayMs - (Date.now() - startedAt)) / 1000);
    status.classList.remove('text-slate-500');
    status.classList.add('text-amber-700', 'font-bold');
    status.textContent = `⏳ หยุดเขียนแล้ว... เฉลยใน ${remSec.toFixed(1)} วิ (แตะเขียนต่อเพื่อยกเลิก)`;
  };

  renderCountdown();
  penAutoRevealInterval = setInterval(renderCountdown, 500);
  penAutoRevealTimer = setTimeout(() => {
    cancelPenAutoReveal(false);
    if (!penAnswerRevealed && activeTab === 'dictation' && dictationInputMode === 'pen' && currentDictationWord) {
      revealPenAnswer(true);
    }
  }, delayMs);
}

function toggleAutoRevealPen() {
  autoRevealPen = !autoRevealPen;
  try { localStorage.setItem('smartvocab_auto_reveal_pen', autoRevealPen ? '1' : '0'); } catch (_) {}
  if (autoRevealPen) {
    schedulePenAutoReveal();
  } else {
    cancelPenAutoReveal(true);
  }
  AudioEngine.click();
}

function undoStroke() {
  cancelPenAutoReveal(false);
  CanvasManager.undo();
  schedulePenAutoReveal();
}

function clearCanvas() {
  ocrRunToken++;
  cancelPenAutoReveal(false);
  CanvasManager.clear();
  updateAutoRevealPenUI();
  AudioEngine.click();
}

function setInputMode(mode) {
  ocrRunToken++;
  cancelPenAutoReveal();
  dictationInputMode = mode;
  const penBtn = document.getElementById('mode-pen-btn');
  const kbBtn = document.getElementById('mode-keyboard-btn');
  const penContainer = document.getElementById('pen-input-container');
  const kbContainer = document.getElementById('keyboard-input-container');

  if (mode === 'pen') {
    penBtn.classList.add('bg-white', 'text-blue-700', 'shadow-xs');
    penBtn.classList.remove('text-slate-600');
    kbBtn.classList.remove('bg-white', 'text-blue-700', 'shadow-xs');
    kbBtn.classList.add('text-slate-600');

    penContainer.classList.remove('hidden');
    penContainer.classList.add('flex');
    kbContainer.classList.add('hidden');
    kbContainer.classList.remove('flex');

    requestAnimationFrame(() => CanvasManager.resize());
  } else {
    kbBtn.classList.add('bg-white', 'text-blue-700', 'shadow-xs');
    kbBtn.classList.remove('text-slate-600');
    penBtn.classList.remove('bg-white', 'text-blue-700', 'shadow-xs');
    penBtn.classList.add('text-slate-600');

    kbContainer.classList.remove('hidden');
    kbContainer.classList.add('flex');
    penContainer.classList.add('hidden');
    penContainer.classList.remove('flex');

    document.getElementById('dictation-input')?.focus();
  }
  AudioEngine.click();
}

// ============================================================================
// Web Audio Synthesizer & Cached TTS
// ============================================================================
const AudioEngine = {
  ctx: null,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },
  playTone(freq, type, duration, startTime = 0) {
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime + startTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  },
  correct() {
    this.playTone(523.25, 'sine', 0.15, 0);
    this.playTone(659.25, 'sine', 0.25, 0.12);
    this.playTone(783.99, 'sine', 0.35, 0.24);
  },
  wrong() {
    this.playTone(250, 'sawtooth', 0.2, 0);
    this.playTone(200, 'sawtooth', 0.3, 0.15);
  },
  click() {
    this.playTone(800, 'sine', 0.05, 0);
  },
  confettiLoading: false,
  fireConfetti() {
    const opts = { particleCount: 80, spread: 70, origin: { y: 0.6 } };
    if (typeof confetti === 'function') {
      confetti(opts);
      return;
    }
    if (this.confettiLoading) return;
    this.confettiLoading = true;
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
    s.async = true;
    s.onload = () => {
      this.confettiLoading = false;
      if (typeof confetti === 'function') confetti(opts);
    };
    s.onerror = () => {
      this.confettiLoading = false;
    };
    document.head.appendChild(s);
  },
  celebrate() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => this.playTone(freq, 'triangle', 0.3, idx * 0.12));
    this.fireConfetti();
  }
};

function pickBestVoiceForGender(langVoices, targetGender) {
  if (!langVoices.length) return null;
  let bestVoice = null;
  let bestScore = -999;

  langVoices.forEach(v => {
    const name = v.name || '';
    const isMale = MALE_VOICE_RE.test(name);
    const isFemale = FEMALE_VOICE_RE.test(name);
    const isHighQuality = /natural|online|google/i.test(name);

    let score = isHighQuality ? 2 : 0;
    if (targetGender === 'male') {
      if (isMale && !isFemale) score += 10;
      else if (isFemale) score -= 5;
    } else {
      if (isFemale && !isMale) score += 10;
      else if (isMale) score -= 5;
    }
    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
    }
  });

  return bestVoice;
}

function refreshVoiceCache() {
  if (!('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return;

  availableVoices = voices;
  const enVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('en'));
  const thVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('th') || /thai|premwadee|niwat|kanya|pattara/i.test(v.name || ''));

  cachedVoices.en = {
    female: pickBestVoiceForGender(enVoices, 'female'),
    male: pickBestVoiceForGender(enVoices, 'male'),
    any: enVoices[0] || null
  };
  cachedVoices.th = {
    female: pickBestVoiceForGender(thVoices, 'female'),
    male: pickBestVoiceForGender(thVoices, 'male'),
    any: thVoices[0] || null
  };

  populateVoiceSelect();
}

function populateVoiceSelect() {
  const select = document.getElementById('voice-specific-select');
  if (!select) return;

  const lang = currentCategory?.lang || 'en';
  const langVoices = availableVoices.filter(v =>
    lang === 'th'
      ? (v.lang || '').toLowerCase().startsWith('th') || /thai|premwadee|niwat|kanya|pattara/i.test(v.name || '')
      : (v.lang || '').toLowerCase().startsWith('en')
  );

  const frag = document.createDocumentFragment();
  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.textContent = `🎙️ เสียง AI ชัดธรรมชาติ (${voiceGender === 'male' ? 'ผู้ชาย' : 'ผู้หญิง'})`;
  frag.appendChild(autoOpt);

  langVoices.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    const tag = MALE_VOICE_RE.test(v.name) ? '👨 ' : (FEMALE_VOICE_RE.test(v.name) ? '👩 ' : '');
    opt.textContent = `${tag}${v.name}`;
    frag.appendChild(opt);
  });

  select.innerHTML = '';
  select.appendChild(frag);
  const hasSelected = langVoices.some(v => v.voiceURI === selectedVoiceURI);
  select.value = hasSelected ? selectedVoiceURI : 'auto';
}

function updateVoiceGenderUI() {
  const femaleBtn = document.getElementById('voice-female-btn');
  const maleBtn = document.getElementById('voice-male-btn');
  if (!femaleBtn || !maleBtn) return;

  if (voiceGender === 'female') {
    femaleBtn.className = 'px-2.5 py-1 text-xs font-bold rounded-lg bg-white text-pink-600 shadow-xs transition flex items-center gap-1';
    maleBtn.className = 'px-2.5 py-1 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1';
  } else {
    maleBtn.className = 'px-2.5 py-1 text-xs font-bold rounded-lg bg-white text-blue-700 shadow-xs transition flex items-center gap-1';
    femaleBtn.className = 'px-2.5 py-1 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1';
  }
}

function setVoiceGender(gender) {
  voiceGender = gender === 'male' ? 'male' : 'female';
  selectedVoiceURI = 'auto';
  try {
    localStorage.setItem('smartvocab_voice_gender', voiceGender);
    localStorage.setItem('smartvocab_voice_uri', 'auto');
  } catch (_) {}

  updateVoiceGenderUI();
  populateVoiceSelect();
  updateSettingsSummary();
  AudioEngine.click();

  const lang = currentCategory?.lang || 'en';
  const sample = lang === 'th' ? (voiceGender === 'male' ? 'สวัสดีครับ' : 'สวัสดีค่ะ') : 'Hello';
  speakText(sample, lang, { part: 'sample' });
}

function onVoiceSelectChange() {
  const select = document.getElementById('voice-specific-select');
  if (!select) return;
  selectedVoiceURI = select.value;

  if (selectedVoiceURI !== 'auto') {
    const v = availableVoices.find(item => item.voiceURI === selectedVoiceURI);
    if (v) {
      if (MALE_VOICE_RE.test(v.name) && !FEMALE_VOICE_RE.test(v.name)) voiceGender = 'male';
      else if (FEMALE_VOICE_RE.test(v.name) && !MALE_VOICE_RE.test(v.name)) voiceGender = 'female';
      updateVoiceGenderUI();
    }
  }

  try {
    localStorage.setItem('smartvocab_voice_uri', selectedVoiceURI);
    localStorage.setItem('smartvocab_voice_gender', voiceGender);
  } catch (_) {}
  updateSettingsSummary();

  const lang = currentCategory?.lang || 'en';
  const sample = lang === 'th' ? (voiceGender === 'male' ? 'สวัสดีครับ' : 'สวัสดีค่ะ') : 'Hello';
  speakText(sample, lang, { part: 'sample' });
}

function resolveVoiceAndPitch(lang) {
  if (availableVoices.length === 0) refreshVoiceCache();
  const bucket = lang === 'en' ? cachedVoices.en : cachedVoices.th;

  if (selectedVoiceURI !== 'auto') {
    const exact = availableVoices.find(v => v.voiceURI === selectedVoiceURI);
    const matchesLang = exact && (
      lang === 'th'
        ? (exact.lang || '').toLowerCase().startsWith('th') || /thai|premwadee|niwat|kanya|pattara/i.test(exact.name || '')
        : (exact.lang || '').toLowerCase().startsWith('en')
    );
    if (matchesLang) {
      return { voice: exact, pitch: 1.0 };
    }
  }

  const preferred = voiceGender === 'male' ? bucket.male : bucket.female;
  const voice = preferred || bucket.any;

  // If browser has only a female voice for Thai/English when user chooses male (or vice versa),
  // shift pitch cleanly so the male/female voice distinction always works on every device.
  let pitch = 1.0;
  if (voice) {
    const isMaleVoice = MALE_VOICE_RE.test(voice.name || '') && !FEMALE_VOICE_RE.test(voice.name || '');
    const isFemaleVoice = FEMALE_VOICE_RE.test(voice.name || '');
    if (voiceGender === 'male' && !isMaleVoice) {
      pitch = 0.72;
    } else if (voiceGender === 'female' && isMaleVoice && !isFemaleVoice) {
      pitch = 1.25;
    }
  } else if (voiceGender === 'male') {
    pitch = 0.72;
  }

  return { voice, pitch };
}

function stopAllSpeech() {
  activeSpeakSession++;
  clearTimeout(playbackStepTimer);
  if (mp3Audio) {
    mp3Audio.onended = null;
    mp3Audio.onerror = null;
    mp3Audio.pause();
    try { mp3Audio.currentTime = 0; } catch (_) {}
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function waitSpeechDelay(ms, sessionId) {
  return new Promise((resolve) => {
    if (sessionId !== activeSpeakSession) return resolve();
    playbackStepTimer = setTimeout(resolve, ms);
  });
}

function playMp3Once(url, rate, sessionId) {
  return new Promise((resolve) => {
    if (!mp3Audio || sessionId !== activeSpeakSession) return resolve(false);
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      mp3Audio.onended = null;
      mp3Audio.onerror = null;
      resolve(ok);
    };
    mp3Audio.onended = () => finish(true);
    mp3Audio.onerror = () => finish(false);
    try {
      mp3Audio.src = url;
      mp3Audio.playbackRate = rate;
      mp3Audio.preservesPitch = true;
      const p = mp3Audio.play();
      if (p && typeof p.then === 'function') {
        p.catch(() => finish(false));
      }
    } catch (_) {
      finish(false);
    }
  });
}

function playWebSpeechOnce(text, lang, rate, sessionId) {
  return new Promise((resolve) => {
    if (sessionId !== activeSpeakSession || !('speechSynthesis' in window)) return resolve();
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      utterance.lang = lang === 'en' ? 'en-US' : 'th-TH';

      const { voice, pitch } = resolveVoiceAndPitch(lang);
      if (voice) utterance.voice = voice;
      utterance.pitch = pitch;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve();
      };
      const safetyTimer = setTimeout(finish, 8000);
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      resolve();
    }
  });
}

async function playSingleUtterance(text, lang, rate, wordObj, sessionId, part = 'word') {
  if (sessionId !== activeSpeakSession || !text) return;
  const isBuiltIn = currentCategory && !String(currentCategory.id).startsWith('custom_');
  if (isBuiltIn && selectedVoiceURI === 'auto') {
    let mp3Url = null;
    if (part === 'sample') {
      mp3Url = `audio/sample_${lang === 'en' ? 'en' : 'th'}_${voiceGender}.mp3`;
    } else if (wordObj && wordObj.id !== undefined) {
      mp3Url = part === 'meaning'
        ? `audio/${currentCategory.id}/${wordObj.id}_meaning_${voiceGender}.mp3`
        : `audio/${currentCategory.id}/${wordObj.id}_${voiceGender}.mp3`;
    }
    if (mp3Url) {
      const played = await playMp3Once(mp3Url, rate, sessionId);
      if (played || sessionId !== activeSpeakSession) return;
    }
  }
  await playWebSpeechOnce(text, lang, rate, sessionId);
}

async function speakText(text, lang, options = {}) {
  if (!text) return;
  stopAllSpeech();
  const mySession = activeSpeakSession;
  const wordObj = options.item || null;
  const meaningText = options.meaning || null;
  const mainPart = options.part || 'word';

  await playSingleUtterance(text, lang, speechRate, wordObj, mySession, mainPart);
  if (mySession !== activeSpeakSession) return;

  if (repeatSpeak) {
    await waitSpeechDelay(360, mySession);
    if (mySession !== activeSpeakSession) return;
    const slowRate = Math.min(0.8, Math.max(0.65, speechRate * 0.72));
    await playSingleUtterance(text, lang, slowRate, wordObj, mySession, mainPart);
    if (mySession !== activeSpeakSession) return;
  }

  if (speakMeaning && meaningText) {
    await waitSpeechDelay(340, mySession);
    if (mySession !== activeSpeakSession) return;
    await playSingleUtterance(meaningText, 'th', speechRate, wordObj, mySession, 'meaning');
  }
}

function scheduleSpeak(fn, delay = 250) {
  clearTimeout(speakTimer);
  speakTimer = setTimeout(fn, delay);
}

function toggleSpeechSpeed() {
  if (speechRate === 1.0) speechRate = 0.75;
  else if (speechRate === 0.75) speechRate = 1.25;
  else speechRate = 1.0;
  document.getElementById('speed-label').textContent = `${speechRate}x`;
  updateSettingsSummary();
  AudioEngine.click();
}

function toggleParentPanel(forceState) {
  const panel = document.getElementById('parent-panel');
  const btn = document.getElementById('parent-panel-btn');
  if (!panel || !btn) return;
  const shouldOpen = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  btn.classList.toggle('bg-indigo-600', shouldOpen);
  btn.classList.toggle('text-white', shouldOpen);
  btn.classList.toggle('border-indigo-600', shouldOpen);
  btn.classList.toggle('bg-slate-50', !shouldOpen);
  btn.classList.toggle('text-slate-700', !shouldOpen);
  btn.classList.toggle('border-slate-200', !shouldOpen);
  AudioEngine.click();
}

function updateSettingsSummary() {
  const el = document.getElementById('settings-summary-text');
  if (!el) return;
  const fontLabels = { sarabun: 'Sarabun', mali: 'Mali', prompt: 'Prompt' };
  const voiceLabel = voiceGender === 'male' ? 'เสียงผู้ชาย' : 'เสียงผู้หญิง';
  const extras = [];
  if (repeatSpeak) extras.push('อ่านซ้ำ 2 รอบ');
  if (speakMeaning) extras.push('อ่านคำแปลไทย');
  const extraText = extras.length > 0 ? ` • ${extras.join(' + ')}` : '';
  const aiSuffix = hasGeminiAccess()
    ? (getActiveGeminiProxyUrl() ? ' • 🌐 Proxy AI สำรอง' : ' • 🤖 Gemini สำรอง')
    : '';
  el.textContent = `${fontLabels[currentFont] || 'Sarabun'} • ${voiceLabel} • ${speechRate}x${extraText}${aiSuffix}`;
}

function showGeminiStatusMsg(text, tone = 'slate') {
  const el = document.getElementById('gemini-status-text');
  if (!el) return;
  el.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700', 'bg-amber-50', 'text-amber-800', 'bg-slate-100', 'text-slate-600');
  if (tone === 'emerald') el.classList.add('bg-emerald-50', 'text-emerald-700');
  else if (tone === 'rose') el.classList.add('bg-rose-50', 'text-rose-700');
  else if (tone === 'amber') el.classList.add('bg-amber-50', 'text-amber-800');
  else el.classList.add('bg-slate-100', 'text-slate-600');
  el.textContent = text;
}

function isValidProxyUrl(str) {
  if (!str) return false;
  try {
    const u = new URL(str);
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch (_) {
    return false;
  }
}

function updateGeminiUI() {
  const badge = document.getElementById('gemini-backup-badge');
  const clearBtn = document.getElementById('gemini-clear-btn');
  const proxyInput = document.getElementById('gemini-proxy-url-input');
  const keyInput = document.getElementById('gemini-api-key-input');
  const modelSel = document.getElementById('gemini-model-select');
  const modeSel = document.getElementById('gemini-mode-select');

  const activeProxy = getActiveGeminiProxyUrl();
  if (modelSel) modelSel.value = geminiModel;
  if (modeSel) modeSel.value = geminiMode;
  if (proxyInput) proxyInput.value = activeProxy;
  if (keyInput) keyInput.value = geminiApiKey ? '••••••••••••••••••••' : '';

  if (badge) {
    badge.classList.remove('bg-emerald-100', 'text-emerald-800', 'bg-slate-100', 'text-slate-600', 'bg-amber-100', 'text-amber-800');
    if (!hasAnyGeminiConfig()) {
      badge.classList.add('bg-slate-100', 'text-slate-600');
      badge.textContent = 'ยังไม่ตั้งค่า';
    } else if (geminiMode === 'off') {
      badge.classList.add('bg-amber-100', 'text-amber-800');
      badge.textContent = 'พักใช้งานชั่วคราว';
    } else {
      const via = activeProxy ? 'ผ่าน Proxy ' : '';
      badge.classList.add('bg-emerald-100', 'text-emerald-800');
      badge.textContent = geminiMode === 'always'
        ? `พร้อมใช้${via ? ' ' + via : ''}(AI ก่อนทุกข้อ)`
        : `พร้อมใช้${via ? ' ' + via : ''}(สำรองอัตโนมัติ)`;
    }
  }
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !(geminiProxyUrl || geminiApiKey));
  }
  updateAutoRevealPenUI();
  updateSettingsSummary();
}

function saveGeminiPreferences() {
  const modelSel = document.getElementById('gemini-model-select');
  const modeSel = document.getElementById('gemini-mode-select');
  if (modelSel) geminiModel = modelSel.value || DEFAULT_GEMINI_MODEL;
  if (modeSel) geminiMode = modeSel.value || 'fallback';
  try {
    localStorage.setItem('smartvocab_gemini_model', geminiModel);
    localStorage.setItem('smartvocab_gemini_mode', geminiMode);
  } catch (_) {}
  updateGeminiUI();
  AudioEngine.click();
}

function saveGeminiApiKey() {
  const proxyInput = document.getElementById('gemini-proxy-url-input');
  const keyInput = document.getElementById('gemini-api-key-input');
  const rawProxy = (proxyInput?.value || '').trim();
  const rawKey = (keyInput?.value || '').trim();

  if (rawProxy && !isValidProxyUrl(rawProxy)) {
    showGeminiStatusMsg('Proxy URL ต้องขึ้นต้นด้วย https:// (เช่น https://smartvocab-ai.xxx.workers.dev)', 'rose');
    return;
  }

  let updated = false;
  if (rawProxy !== geminiProxyUrl && !(rawProxy === DEFAULT_GEMINI_PROXY_URL && !geminiProxyUrl)) {
    geminiProxyUrl = rawProxy;
    try {
      if (geminiProxyUrl) localStorage.setItem('smartvocab_gemini_proxy_url', geminiProxyUrl);
      else localStorage.removeItem('smartvocab_gemini_proxy_url');
    } catch (_) {}
    updated = true;
  }

  if (rawKey && !rawKey.startsWith('••')) {
    geminiApiKey = rawKey;
    try { localStorage.setItem('smartvocab_gemini_api_key', geminiApiKey); } catch (_) {}
    updated = true;
  }

  if (!updated && !hasAnyGeminiConfig()) {
    showGeminiStatusMsg('กรุณาวาง Cloudflare Proxy URL หรือ Gemini API Key ก่อนบันทึกครับ', 'amber');
    return;
  }

  saveGeminiPreferences();
  updateGeminiUI();
  showGeminiStatusMsg(
    getActiveGeminiProxyUrl()
      ? '✅ บันทึก Cloudflare Proxy URL และตั้งค่าเรียบร้อยแล้ว'
      : '✅ บันทึก Gemini API Key ลงในเครื่องนี้เรียบร้อยแล้ว',
    'emerald'
  );
}

function clearGeminiApiKey() {
  geminiProxyUrl = '';
  geminiApiKey = '';
  try {
    localStorage.removeItem('smartvocab_gemini_proxy_url');
    localStorage.removeItem('smartvocab_gemini_api_key');
  } catch (_) {}
  updateGeminiUI();
  showGeminiStatusMsg('ล้างค่า Proxy URL และ API Key เรียบร้อยแล้ว', 'slate');
  AudioEngine.click();
}

async function testGeminiApiKey() {
  const proxyInput = document.getElementById('gemini-proxy-url-input');
  const keyInput = document.getElementById('gemini-api-key-input');
  const rawProxy = (proxyInput?.value || '').trim();
  const rawKey = (keyInput?.value || '').trim();

  if (rawProxy && !isValidProxyUrl(rawProxy)) {
    showGeminiStatusMsg('Proxy URL ต้องขึ้นต้นด้วย https:// ครับ', 'rose');
    return;
  }

  const proxyToTest = rawProxy || getActiveGeminiProxyUrl();
  const keyToTest = (rawKey && !rawKey.startsWith('••')) ? rawKey : geminiApiKey;
  if (!proxyToTest && !keyToTest) {
    showGeminiStatusMsg('กรุณาวาง Cloudflare Proxy URL หรือ Gemini API Key ก่อนทดสอบครับ', 'amber');
    return;
  }

  const modelSel = document.getElementById('gemini-model-select');
  const testModel = modelSel?.value || geminiModel || DEFAULT_GEMINI_MODEL;
  showGeminiStatusMsg(`⏳ กำลังทดสอบเชื่อมต่อ ${proxyToTest ? 'Proxy → ' : ''}${testModel}...`, 'slate');

  try {
    const res = await sendGeminiRequest({
      model: testModel,
      overrideProxyUrl: proxyToTest,
      overrideKey: keyToTest,
      payload: {
        contents: [{ parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 16 }
      }
    });
    if (res.ok) {
      if (rawProxy && rawProxy !== DEFAULT_GEMINI_PROXY_URL) {
        geminiProxyUrl = rawProxy;
        try { localStorage.setItem('smartvocab_gemini_proxy_url', geminiProxyUrl); } catch (_) {}
      }
      if (rawKey && !rawKey.startsWith('••')) {
        geminiApiKey = rawKey;
        try { localStorage.setItem('smartvocab_gemini_api_key', geminiApiKey); } catch (_) {}
      }
      geminiModel = testModel;
      try { localStorage.setItem('smartvocab_gemini_model', geminiModel); } catch (_) {}
      updateGeminiUI();
      showGeminiStatusMsg(`✅ เชื่อมต่อ${proxyToTest ? 'ผ่าน Proxy ' : ' '}${testModel} สำเร็จ! พร้อมใช้ตรวจลายมือสำรองแล้ว`, 'emerald');
    } else {
      const errHint = await describeGeminiHttpError(res);
      const tone = res.status === 429 || res.status >= 500 ? 'amber' : 'rose';
      showGeminiStatusMsg(`⚠️ ${errHint}`, tone);
    }
  } catch (_) {
    showGeminiStatusMsg('⚠️ เชื่อมต่อปลายทางไม่ได้ (ตรวจสอบ Proxy URL หรืออินเทอร์เน็ต)', 'amber');
  }
}

function updateRepeatAndMeaningUI() {
  const rBtn = document.getElementById('repeat-speak-btn');
  const rLabel = document.getElementById('repeat-speak-label');
  if (rBtn && rLabel) {
    rLabel.textContent = repeatSpeak ? 'เปิด' : 'ปิด';
    rBtn.classList.toggle('bg-indigo-50', repeatSpeak);
    rBtn.classList.toggle('text-indigo-700', repeatSpeak);
    rBtn.classList.toggle('border-indigo-200', repeatSpeak);
    rBtn.classList.toggle('bg-slate-50', !repeatSpeak);
    rBtn.classList.toggle('text-slate-700', !repeatSpeak);
    rBtn.classList.toggle('border-slate-200', !repeatSpeak);
  }

  const mBtn = document.getElementById('meaning-speak-btn');
  const mLabel = document.getElementById('meaning-speak-label');
  if (mBtn && mLabel) {
    mLabel.textContent = speakMeaning ? 'เปิด' : 'ปิด';
    mBtn.classList.toggle('bg-emerald-50', speakMeaning);
    mBtn.classList.toggle('text-emerald-700', speakMeaning);
    mBtn.classList.toggle('border-emerald-200', speakMeaning);
    mBtn.classList.toggle('bg-slate-50', !speakMeaning);
    mBtn.classList.toggle('text-slate-700', !speakMeaning);
    mBtn.classList.toggle('border-slate-200', !speakMeaning);
  }
}

function toggleRepeatSpeak() {
  repeatSpeak = !repeatSpeak;
  try { localStorage.setItem('smartvocab_repeat_speak', repeatSpeak ? '1' : '0'); } catch (_) {}
  updateRepeatAndMeaningUI();
  updateSettingsSummary();
  AudioEngine.click();
}

function toggleSpeakMeaning() {
  speakMeaning = !speakMeaning;
  try { localStorage.setItem('smartvocab_speak_meaning', speakMeaning ? '1' : '0'); } catch (_) {}
  updateRepeatAndMeaningUI();
  updateSettingsSummary();
  AudioEngine.click();
}

function toggleAutoSpeak() {
  autoSpeak = !autoSpeak;
  const label = document.getElementById('auto-speak-label');
  label.textContent = autoSpeak ? 'เปิด' : 'ปิด';
  label.parentElement.classList.toggle('bg-blue-50', autoSpeak);
  label.parentElement.classList.toggle('text-blue-700', autoSpeak);
  AudioEngine.click();
}

function applyFont(fontKey, playSound = false) {
  currentFont = FONT_PRESETS[fontKey] ? fontKey : 'sarabun';
  document.documentElement.dataset.font = currentFont;
  const select = document.getElementById('font-select');
  if (select) select.value = currentFont;
  try {
    localStorage.setItem('smartvocab_font', currentFont);
  } catch (_) {}

  CanvasManager.redrawGuide();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => CanvasManager.redrawGuide());
  }
  updateSettingsSummary();
  if (playSound) AudioEngine.click();
}

function onFontChange() {
  const select = document.getElementById('font-select');
  if (!select) return;
  applyFont(select.value, true);
}

// ============================================================================
// Initialization & Category / Range Filtering
// ============================================================================
window.addEventListener('DOMContentLoaded', () => {
  try {
    loadCustomCategories();
    prepareVocabIndex();
    loadUserProgress();
  } catch (_) {}

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    const savedFont = localStorage.getItem('smartvocab_font');
    applyFont(savedFont || 'sarabun', false);
    const savedGender = localStorage.getItem('smartvocab_voice_gender');
    const savedUri = localStorage.getItem('smartvocab_voice_uri');
    if (savedGender === 'male' || savedGender === 'female') voiceGender = savedGender;
    if (savedUri) selectedVoiceURI = savedUri;
    repeatSpeak = localStorage.getItem('smartvocab_repeat_speak') === '1';
    speakMeaning = localStorage.getItem('smartvocab_speak_meaning') === '1';
    const savedAutoReveal = localStorage.getItem('smartvocab_auto_reveal_pen');
    if (savedAutoReveal !== null) autoRevealPen = savedAutoReveal === '1';
    const savedAutoOcr = localStorage.getItem('smartvocab_auto_ocr_pen');
    if (savedAutoOcr !== null) autoOcrPen = savedAutoOcr === '1';
    geminiProxyUrl = localStorage.getItem('smartvocab_gemini_proxy_url') || '';
    geminiApiKey = localStorage.getItem('smartvocab_gemini_api_key') || '';
    const savedGeminiModel = localStorage.getItem('smartvocab_gemini_model') || '';
    geminiModel = (!savedGeminiModel || LEGACY_GEMINI_MODELS.has(savedGeminiModel)) ? DEFAULT_GEMINI_MODEL : savedGeminiModel;
    geminiMode = localStorage.getItem('smartvocab_gemini_mode') || 'fallback';
  } catch (_) {
    applyFont('sarabun', false);
  }
  updateVoiceGenderUI();
  updateRepeatAndMeaningUI();
  updateGeminiUI();
  updateAutoRevealPenUI();
  updateSettingsSummary();

  if ('speechSynthesis' in window) {
    refreshVoiceCache();
    window.speechSynthesis.onvoiceschanged = refreshVoiceCache;
  }

  CanvasManager.init();
  initCategories();
  populateVoiceSelect();

  if (!playersDb.activePlayerId || !playersDb.players[playersDb.activePlayerId]) {
    openPlayerModal(true);
    fetchCloudLeaderboard();
  } else {
    syncActivePlayerToCloud(true);
    if (new URLSearchParams(location.search).get('admin') === '1') {
      setTimeout(() => openAdminModal(), 120);
    }
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#dictation-search-jump') && !e.target.closest('#dictation-jump-dropdown')) {
      hideDictationDropdown();
    }
  });

  window.addEventListener('resize', debounce(() => {
    if (activeTab === 'dictation' && dictationInputMode === 'pen') {
      CanvasManager.resize();
    } else if (activeTab === 'connect') {
      redrawConnectLines();
    }
  }, 80));
});

function initCategories(preferCatId = null) {
  const cats = getAllCategories();
  const select = document.getElementById('category-select');
  const frag = document.createDocumentFragment();
  cats.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.title;
    frag.appendChild(opt);
  });
  select.innerHTML = '';
  select.appendChild(frag);

  currentCategory = (preferCatId && cats.find(c => c.id === preferCatId)) || cats[0] || null;
  if (!currentCategory) return;
  select.value = currentCategory.id;
  populateRanges();
  updateThaiColorGuideBtnUI();
  applyFilters();
}

function onCategoryChange() {
  const catId = document.getElementById('category-select').value;
  currentCategory = getAllCategories().find(c => c.id === catId);
  weakOnlyMode = false;
  updateWeakModeButtonUI();
  updateThaiColorGuideBtnUI();
  populateRanges();
  populateVoiceSelect();
  applyFilters();
}

function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWordKey(item, catId = currentCategory?.id) {
  return `${catId || 'default'}:${item.id}`;
}

function formatBaht(stars) {
  return (Math.max(0, Number(stars) || 0) * STAR_TO_BAHT_RATE).toFixed(2);
}

function mixerHash(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function clampDailyStarCap(val) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return DEFAULT_DAILY_STAR_CAP;
  return Math.max(MIN_DAILY_STAR_CAP, Math.min(MAX_DAILY_STAR_CAP, n));
}

function getDailyStarCap(prog = userProgress) {
  const raw = prog?.dailyStarCap;
  if (raw === undefined || raw === null || raw === '') return DEFAULT_DAILY_STAR_CAP;
  return clampDailyStarCap(raw);
}

function computeProgressSignature(progressObj) {
  const s = progressObj.stats || {};
  const dailyCap = getDailyStarCap(progressObj);
  const sigObj = {
    t: Number(s.totalStars) || 0,
    l: Number(s.lifetimeStars) || 0,
    r: Number(s.redeemedStars) || 0,
    d: Number(s.starsToday) || 0,
    la: s.lastActiveDate || '',
    hd: s.highestDateSeen || '',
    st: Number(s.streakDays) || 0,
    oc: Number(s.ocrPasses) || 0,
    bc: Number(s.bestCombo) || 0,
    tc: Number(s.totalCorrect) || 0,
    tw: Number(s.totalWrong) || 0,
    p: progressObj.parentPinHash || '',
    e: progressObj.earnedToday || { date: '', byWord: {} }
  };
  if (dailyCap !== DEFAULT_DAILY_STAR_CAP) {
    sigObj.dc = dailyCap;
  }
  if (Array.isArray(progressObj.claimedGrantIds) && progressObj.claimedGrantIds.length > 0) {
    sigObj.cg = progressObj.claimedGrantIds;
  }
  const payload = JSON.stringify(sigObj);
  return `sv1_${mixerHash(payload, 0x811c9dc5)}_${mixerHash('smartvocab-guard:' + payload, 0x9e3779b1)}`;
}

function computePlayersDbSignature(db) {
  const playerSigs = Object.keys(db.players || {}).sort().map((id) => {
    const p = db.players[id];
    const sig = computeProgressSignature(p.progress || getDefaultProgress());
    return `${id}:${p.name}:${p.avatar}:${sig}`;
  });
  const rivalSigs = (db.rivals || []).map((r) => `${r.id}:${r.name}:${r.lifetimeStars}:${r.stars}:${r.accuracy}:${r.bestCombo}`);
  const raw = JSON.stringify({ act: db.activePlayerId || '', leg: Boolean(db.legacyMigrated), p: playerSigs, r: rivalSigs });
  return `svdb_${mixerHash(raw, 0x2f6e2b1)}_${mixerHash('sv-db:' + raw, 0x517cc1b7)}`;
}

function hashPinStr(pin) {
  return `pin_${mixerHash('sv-pin:' + String(pin || ''), 0x45d9f3b)}`;
}

function getDefaultProgress() {
  return {
    mastered: {},
    wrongCounts: {},
    earnedToday: { date: '', byWord: {} },
    stats: {
      totalStars: 0,
      lifetimeStars: 0,
      redeemedStars: 0,
      starsToday: 0,
      lastActiveDate: '',
      highestDateSeen: '',
      streakDays: 0,
      ocrPasses: 0,
      bestCombo: 0,
      currentCombo: 0,
      totalCorrect: 0,
      totalWrong: 0
    },
    rewardLog: [],
    parentPinHash: '',
    dailyStarCap: DEFAULT_DAILY_STAR_CAP,
    claimedGrantIds: [],
    integritySig: ''
  };
}

function hydrateVerifiedProgress(parsed) {
  const base = getDefaultProgress();
  const ps = parsed.stats || {};
  base.mastered = (parsed.mastered && typeof parsed.mastered === 'object') ? parsed.mastered : {};
  base.wrongCounts = (parsed.wrongCounts && typeof parsed.wrongCounts === 'object') ? parsed.wrongCounts : {};
  base.earnedToday = (parsed.earnedToday && typeof parsed.earnedToday === 'object')
    ? { date: String(parsed.earnedToday.date || ''), byWord: (parsed.earnedToday.byWord && typeof parsed.earnedToday.byWord === 'object') ? parsed.earnedToday.byWord : {} }
    : { date: '', byWord: {} };
  base.stats = {
    totalStars: Math.max(0, Math.floor(Number(ps.totalStars) || 0)),
    lifetimeStars: Math.max(0, Math.floor(Number(ps.lifetimeStars) || Number(ps.totalStars) || 0)),
    redeemedStars: Math.max(0, Math.floor(Number(ps.redeemedStars) || 0)),
    starsToday: Math.max(0, Math.floor(Number(ps.starsToday) || 0)),
    lastActiveDate: String(ps.lastActiveDate || ''),
    highestDateSeen: String(ps.highestDateSeen || ps.lastActiveDate || ''),
    streakDays: Math.max(0, Math.floor(Number(ps.streakDays) || 0)),
    ocrPasses: Math.max(0, Math.floor(Number(ps.ocrPasses) || 0)),
    bestCombo: Math.max(0, Math.floor(Number(ps.bestCombo) || 0)),
    currentCombo: Math.max(0, Math.floor(Number(ps.currentCombo) || 0)),
    totalCorrect: Math.max(0, Math.floor(Number(ps.totalCorrect) || 0)),
    totalWrong: Math.max(0, Math.floor(Number(ps.totalWrong) || 0))
  };
  base.rewardLog = Array.isArray(parsed.rewardLog) ? parsed.rewardLog.slice(0, 25) : [];
  base.parentPinHash = String(parsed.parentPinHash || '');
  base.dailyStarCap = parsed.dailyStarCap !== undefined && parsed.dailyStarCap !== null && parsed.dailyStarCap !== ''
    ? clampDailyStarCap(parsed.dailyStarCap)
    : DEFAULT_DAILY_STAR_CAP;
  base.claimedGrantIds = Array.isArray(parsed.claimedGrantIds)
    ? parsed.claimedGrantIds.slice(-100).map(s => String(s || '')).filter(Boolean)
    : [];
  base.integritySig = String(parsed.integritySig || '');
  return base;
}

function normalizeDateAndDailyState(prog) {
  const today = getTodayDateStr();
  const cap = getDailyStarCap(prog);
  if (prog.stats.highestDateSeen && today < prog.stats.highestDateSeen) {
    prog.stats.starsToday = cap;
  } else {
    prog.stats.highestDateSeen = today;
  }
  if (prog.stats.lastActiveDate && prog.stats.lastActiveDate !== today) {
    prog.stats.starsToday = 0;
  }
  if (prog.earnedToday.date !== today) {
    prog.earnedToday = { date: today, byWord: {} };
  }
}

function tryReadVerifiedLegacyProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const c = hydrateVerifiedProgress(parsed);
    if (c.integritySig) {
      if (c.integritySig === computeProgressSignature(c)) return c;
      tamperDetected = true;
      return null;
    }
    if (c.stats.totalStars <= 200) return c;
    tamperDetected = true;
  } catch (_) {}
  return null;
}

function generatePlayerToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID().replace(/-/g, '')}${Math.random().toString(36).slice(2, 8)}`;
  }
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 8)}`;
}

function savePlayersDb() {
  try {
    if (playersDb.activePlayerId && playersDb.players[playersDb.activePlayerId]) {
      const act = playersDb.players[playersDb.activePlayerId];
      if (!act.playerToken) act.playerToken = generatePlayerToken();
      userProgress.integritySig = computeProgressSignature(userProgress);
      act.progress = hydrateVerifiedProgress(userProgress);
      act.progress.integritySig = userProgress.integritySig;
    }
    playersDb.dbSig = computePlayersDbSignature(playersDb);
    const jsonStr = JSON.stringify(playersDb);
    localStorage.setItem(PLAYERS_DB_KEY, jsonStr);
    localStorage.setItem(PLAYERS_DB_BACKUP_KEY, jsonStr);
  } catch (_) {}
}

function loadUserProgress() {
  tamperDetected = false;
  let db = null;

  const parseDbCandidate = (rawStr) => {
    if (!rawStr) return null;
    const parsed = JSON.parse(rawStr);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.players !== 'object') return null;
    const hydratedPlayers = {};
    for (const id of Object.keys(parsed.players)) {
      const p = parsed.players[id];
      if (!p || !p.name) continue;
      hydratedPlayers[id] = {
        id: String(p.id || id),
        name: String(p.name).slice(0, 20),
        avatar: String(p.avatar || '🦁'),
        playerToken: String(p.playerToken || generatePlayerToken()),
        createdAt: String(p.createdAt || getTodayDateStr()),
        progress: hydrateVerifiedProgress(p.progress || {})
      };
    }
    return {
      activePlayerId: String(parsed.activePlayerId || ''),
      legacyMigrated: Boolean(parsed.legacyMigrated),
      players: hydratedPlayers,
      rivals: Array.isArray(parsed.rivals) ? parsed.rivals.slice(0, 40) : [],
      dbSig: String(parsed.dbSig || '')
    };
  };

  try {
    const rawDb = localStorage.getItem(PLAYERS_DB_KEY);
    if (rawDb) {
      const cand = parseDbCandidate(rawDb);
      if (cand && cand.dbSig === computePlayersDbSignature(cand)) {
        db = cand;
      } else if (cand) {
        tamperDetected = true;
      }
    }
  } catch (_) {}

  if (!db && tamperDetected) {
    try {
      const backupRaw = localStorage.getItem(PLAYERS_DB_BACKUP_KEY);
      if (backupRaw) {
        const bc = parseDbCandidate(backupRaw);
        if (bc && bc.dbSig === computePlayersDbSignature(bc)) {
          db = bc;
        }
      }
    } catch (_) {}
  }

  playersDb = db || { activePlayerId: '', legacyMigrated: false, players: {}, rivals: [], dbSig: '' };

  if (playersDb.activePlayerId && playersDb.players[playersDb.activePlayerId]) {
    userProgress = hydrateVerifiedProgress(playersDb.players[playersDb.activePlayerId].progress);
  } else {
    const legacy = tryReadVerifiedLegacyProgress();
    userProgress = legacy || getDefaultProgress();
  }

  if (tamperDetected) {
    userProgress.rewardLog.unshift({
      ts: getTodayDateStr(),
      badge: '🚨 ป้องกันโกง',
      text: 'ตรวจพบการดัดแปลงข้อมูลคะแนน ระบบกู้คืนยอดที่ถูกต้องแล้ว'
    });
    userProgress.rewardLog = userProgress.rewardLog.slice(0, 25);
  }

  normalizeDateAndDailyState(userProgress);
  saveUserProgress();
  updatePlayerHeaderUI();
  updateStarBadgeUI();
}

function saveUserProgress() {
  try {
    userProgress.integritySig = computeProgressSignature(userProgress);
    const serialized = JSON.stringify(userProgress);
    localStorage.setItem(PROGRESS_STORAGE_KEY, serialized);
    localStorage.setItem(PROGRESS_BACKUP_KEY, serialized);
    savePlayersDb();
    updateLeaderboardRankBadge();
  } catch (_) {}
}

function updatePlayerHeaderUI() {
  const p = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;
  const avEl = document.getElementById('player-badge-avatar');
  const nameEl = document.getElementById('player-badge-name');
  if (avEl) avEl.textContent = p ? p.avatar : '🦁';
  if (nameEl) nameEl.textContent = p ? p.name : 'ตั้งชื่อ';
  updateLeaderboardRankBadge();
}

function isPlayerModalOpen() {
  const modal = document.getElementById('player-login-modal');
  return Boolean(modal && !modal.classList.contains('hidden'));
}

function selectLoginAvatar(avatar, btnEl) {
  selectedLoginAvatar = avatar;
  document.querySelectorAll('.avatar-opt').forEach(b => {
    b.classList.remove('border-indigo-500', 'bg-indigo-50');
    b.classList.add('border-slate-200', 'bg-slate-50');
  });
  if (btnEl) {
    btnEl.classList.remove('border-slate-200', 'bg-slate-50');
    btnEl.classList.add('border-indigo-500', 'bg-indigo-50');
  }
  AudioEngine.click();
}

function openPlayerModal(required = false) {
  const modal = document.getElementById('player-login-modal');
  const closeBtn = document.getElementById('player-modal-close-btn');
  const savedSection = document.getElementById('saved-players-section');
  const savedList = document.getElementById('saved-players-list');
  const errEl = document.getElementById('player-login-error');
  const inputEl = document.getElementById('player-name-input');
  if (!modal) return;

  if (errEl) errEl.classList.add('hidden');
  if (inputEl) inputEl.value = '';
  const hasActive = Boolean(playersDb.activePlayerId && playersDb.players[playersDb.activePlayerId]);
  if (closeBtn) closeBtn.classList.toggle('hidden', required || !hasActive);

  const playerIds = Object.keys(playersDb.players || {});
  if (savedSection && savedList) {
    if (playerIds.length > 0) {
      savedSection.classList.remove('hidden');
      savedList.innerHTML = playerIds.map(id => {
        const pl = playersDb.players[id];
        const isCur = id === playersDb.activePlayerId;
        const lifeStars = pl.progress?.stats?.lifetimeStars || 0;
        return `
          <button type="button" onclick="switchPlayerProfile('${escapeHtml(id)}')" class="px-3 py-1.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition ${
            isCur
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200'
          }">
            <span>${escapeHtml(pl.avatar)}</span>
            <span>${escapeHtml(pl.name)}</span>
            <span class="opacity-80 text-[11px]">(⭐${lifeStars})</span>
          </button>
        `;
      }).join('');
    } else {
      savedSection.classList.add('hidden');
      savedList.innerHTML = '';
    }
  }

  modal.classList.remove('hidden');
  setTimeout(() => inputEl?.focus(), 60);
}

function closePlayerModal() {
  if (!playersDb.activePlayerId || !playersDb.players[playersDb.activePlayerId]) return;
  document.getElementById('player-login-modal')?.classList.add('hidden');
}

function activatePlayerProfile(playerId) {
  const pl = playersDb.players[playerId];
  if (!pl) return;
  parentUnlockedUntil = 0;
  playersDb.activePlayerId = playerId;
  userProgress = hydrateVerifiedProgress(pl.progress);
  normalizeDateAndDailyState(userProgress);
  saveUserProgress();
  updatePlayerHeaderUI();
  updateStarBadgeUI();
  updateWeakModeButtonUI();
  updateProgressBadges();
  document.getElementById('player-login-modal')?.classList.add('hidden');
  refreshActiveTab();
  syncActivePlayerToCloud(true);
}

function switchPlayerProfile(playerId) {
  if (!playersDb.players[playerId]) return;
  saveUserProgress();
  activatePlayerProfile(playerId);
  const pl = playersDb.players[playerId];
  AudioEngine.click();
  showStarToast(`${pl.avatar} สลับมาเป็น "${pl.name}" แล้วครับ!`);
}

function submitPlayerLogin(e) {
  if (e) e.preventDefault();
  const inputEl = document.getElementById('player-name-input');
  const errEl = document.getElementById('player-login-error');
  const rawName = (inputEl?.value || '').trim().replace(/\s+/g, ' ');

  if (!rawName) {
    if (errEl) {
      errEl.textContent = 'กรุณาพิมพ์ชื่อเล่นของหนูก่อนเริ่มนะครับ';
      errEl.classList.remove('hidden');
    }
    return;
  }

  saveUserProgress();
  const existingId = Object.keys(playersDb.players).find(
    id => playersDb.players[id].name.toLowerCase() === rawName.toLowerCase()
  );

  if (existingId) {
    playersDb.players[existingId].avatar = selectedLoginAvatar || playersDb.players[existingId].avatar;
    activatePlayerProfile(existingId);
    AudioEngine.correct();
    showStarToast(`${playersDb.players[existingId].avatar} ยินดีต้อนรับกลับมา "${playersDb.players[existingId].name}"!`);
    return;
  }

  const newId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  let initialProgress = getDefaultProgress();

  if (!playersDb.legacyMigrated) {
    const legacy = tryReadVerifiedLegacyProgress();
    if (legacy && (legacy.stats.totalStars > 0 || Object.keys(legacy.mastered).length > 0)) {
      initialProgress = legacy;
    }
    playersDb.legacyMigrated = true;
  }

  playersDb.players[newId] = {
    id: newId,
    name: rawName.slice(0, 20),
    avatar: selectedLoginAvatar || '🦁',
    playerToken: generatePlayerToken(),
    createdAt: getTodayDateStr(),
    progress: initialProgress
  };

  activatePlayerProfile(newId);
  AudioEngine.celebrate();
  showStarToast(`🎉 ยินดีต้อนรับ "${rawName}" เข้าสู่ SmartVocab!`);
}

function getCurrentRank(lifetimeStars) {
  let rank = { icon: '🌱', title: 'นักเรียนรู้มือใหม่', stars: 0 };
  for (let i = 0; i < TROPHY_MILESTONES.length; i++) {
    if (lifetimeStars >= TROPHY_MILESTONES[i].stars) rank = TROPHY_MILESTONES[i];
  }
  return rank;
}

function appendRewardLog(badge, text) {
  userProgress.rewardLog = userProgress.rewardLog || [];
  const d = new Date();
  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  userProgress.rewardLog.unshift({ ts: `${getTodayDateStr()} ${timeStr}`, badge, text });
  userProgress.rewardLog = userProgress.rewardLog.slice(0, 25);
}

function addStar(points = 1, logInfo = null) {
  if (points <= 0) return;
  const stats = userProgress.stats;
  const today = getTodayDateStr();

  if (stats.lastActiveDate !== today) {
    if (stats.lastActiveDate) {
      const prev = new Date(`${stats.lastActiveDate}T00:00:00`);
      const cur = new Date(`${today}T00:00:00`);
      const diffDays = Math.round((cur - prev) / 86400000);
      stats.streakDays = diffDays === 1 ? (stats.streakDays || 0) + 1 : 1;
    } else {
      stats.streakDays = 1;
    }
    stats.starsToday = 0;
    stats.lastActiveDate = today;
  }
  if (!stats.highestDateSeen || today > stats.highestDateSeen) {
    stats.highestDateSeen = today;
  }

  const prevLifetime = stats.lifetimeStars || 0;
  stats.totalStars = (stats.totalStars || 0) + points;
  stats.lifetimeStars = prevLifetime + points;
  stats.starsToday = (stats.starsToday || 0) + points;

  if (logInfo) {
    appendRewardLog(logInfo.badge || '⭐ +1 ดาว', logInfo.text || 'ตอบถูกต้อง');
  }

  updateStarBadgeUI();

  const unlocked = TROPHY_MILESTONES.find(m => prevLifetime < m.stars && stats.lifetimeStars >= m.stars);
  if (unlocked) {
    AudioEngine.celebrate();
    showStarToast(`${unlocked.icon} ปลดล็อกถ้วยใหม่ "${unlocked.title}"! (${unlocked.desc})`);
  }
  scheduleCloudLeaderboardSync();
}

function deductStar(points = 1, logInfo = null) {
  if (points <= 0) return false;
  const stats = userProgress.stats;
  const hadStars = (stats.totalStars || 0) > 0;
  const prevTotal = stats.totalStars || 0;
  const actualDeduct = Math.min(prevTotal, points);

  stats.totalStars = Math.max(0, prevTotal - points);
  stats.starsToday = Math.max(0, (stats.starsToday || 0) - actualDeduct);
  const minLifetime = stats.redeemedStars || 0;
  stats.lifetimeStars = Math.max(minLifetime, (stats.lifetimeStars || 0) - actualDeduct);

  if (logInfo && actualDeduct > 0) {
    appendRewardLog(logInfo.badge || '💔 -1', logInfo.text || 'ตอบผิด (หักดาว)');
  }
  updateStarBadgeUI();
  scheduleCloudLeaderboardSync();
  return actualDeduct > 0 || hadStars;
}

function showStarToast(msg) {
  const toast = document.getElementById('star-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.add('hidden'), 4200);
}

function updateDailyStarCapUI() {
  const cap = getDailyStarCap();
  const badgeEl = document.getElementById('parent-daily-cap-badge');
  if (badgeEl) {
    badgeEl.textContent = `${cap} ดาว/วัน (สูงสุด ฿${formatBaht(cap)})`;
  }
  const modalCap = document.getElementById('modal-daily-cap');
  const btnCap = document.getElementById('modal-cap-btn-num');
  const ruleCap = document.getElementById('modal-cap-rule-num');
  if (modalCap) modalCap.textContent = cap;
  if (btnCap) btnCap.textContent = cap;
  if (ruleCap) ruleCap.textContent = cap;
}

function updateStarBadgeUI() {
  const stars = userProgress.stats.totalStars || 0;
  const el = document.getElementById('total-stars-num');
  const bahtEl = document.getElementById('total-baht-num');
  if (el) el.textContent = stars;
  if (bahtEl) bahtEl.textContent = formatBaht(stars);
  updateDailyStarCapUI();
}

function isParentUnlocked() {
  return Date.now() < parentUnlockedUntil;
}

function generateParentChallenge() {
  const a = 6 + Math.floor(Math.random() * 4); // 6..9
  const b = 6 + Math.floor(Math.random() * 4); // 6..9
  return { question: `${a} × ${b} = ?`, answer: String(a * b) };
}

function onParentLockInputChange() {
  if (parentLockAction?.mode !== 'set_daily_cap') return;
  const inputEl = document.getElementById('parent-lock-input');
  const hintEl = document.getElementById('parent-cap-baht-hint');
  if (!inputEl || !hintEl) return;
  const raw = (inputEl.value || '').trim();
  const num = Number(raw);
  if (/^\d+$/.test(raw) && num >= MIN_DAILY_STAR_CAP && num <= MAX_DAILY_STAR_CAP) {
    hintEl.textContent = `คิดเป็นเงินรางวัลสูงสุดวันละ ฿${formatBaht(num)}`;
    hintEl.className = 'text-[11px] font-semibold text-emerald-700 text-center';
  } else {
    hintEl.textContent = `กรอกตัวเลข ${MIN_DAILY_STAR_CAP}–${MAX_DAILY_STAR_CAP} ดาว`;
    hintEl.className = 'text-[11px] font-semibold text-amber-700 text-center';
  }
}

function selectDailyCapPreset(val) {
  const inputEl = document.getElementById('parent-lock-input');
  if (!inputEl) return;
  inputEl.value = String(clampDailyStarCap(val));
  document.getElementById('parent-lock-error')?.classList.add('hidden');
  onParentLockInputChange();
  AudioEngine.click();
}

function setFlexVisible(el, visible) {
  if (!el) return;
  if (visible) {
    el.classList.remove('hidden');
    el.classList.add('flex');
  } else {
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

function openParentLockModal(mode, onSuccess) {
  parentLockAction = { mode, onSuccess };
  const modal = document.getElementById('parent-lock-modal');
  const titleEl = document.getElementById('parent-lock-title');
  const descEl = document.getElementById('parent-lock-desc');
  const inputEl = document.getElementById('parent-lock-input');
  const errEl = document.getElementById('parent-lock-error');
  const presetsEl = document.getElementById('parent-cap-presets');
  const hintEl = document.getElementById('parent-cap-baht-hint');
  const applyAllWrap = document.getElementById('parent-cap-apply-all-wrap');
  const applyAllCb = document.getElementById('parent-cap-apply-all');
  const submitBtn = document.getElementById('parent-lock-submit-btn');
  if (!modal || !inputEl) return;

  const isCapMode = mode === 'set_daily_cap';
  const playerCount = Object.keys(playersDb.players || {}).length;

  errEl.classList.add('hidden');
  inputEl.value = '';
  inputEl.removeAttribute('min');
  inputEl.removeAttribute('max');

  setFlexVisible(presetsEl, isCapMode);
  if (hintEl) {
    if (isCapMode) hintEl.classList.remove('hidden');
    else hintEl.classList.add('hidden');
  }
  setFlexVisible(applyAllWrap, isCapMode && playerCount > 1);
  if (applyAllCb) applyAllCb.checked = false;

  if (isCapMode) {
    const pl = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;
    const pLabel = pl ? `"${pl.name}"` : 'ผู้เล่นคนนี้';
    titleEl.textContent = 'กำหนดลิมิตดาวสูงสุดต่อวัน';
    descEl.textContent = `ตั้งโควตาดาวสูงสุดต่อวันสำหรับ ${pLabel} (${MIN_DAILY_STAR_CAP}–${MAX_DAILY_STAR_CAP} ดาว • ค่าเริ่มต้น ${DEFAULT_DAILY_STAR_CAP})`;
    inputEl.type = 'number';
    inputEl.min = String(MIN_DAILY_STAR_CAP);
    inputEl.max = String(MAX_DAILY_STAR_CAP);
    inputEl.placeholder = `เช่น ${DEFAULT_DAILY_STAR_CAP}`;
    inputEl.value = String(getDailyStarCap());
    if (submitBtn) submitBtn.textContent = 'บันทึกลิมิต';
    onParentLockInputChange();
  } else if (mode === 'set_pin') {
    titleEl.textContent = 'ตั้งรหัส PIN ผู้ปกครอง (4 หลัก)';
    descEl.textContent = 'ตั้งรหัสตัวเลข 4 หลักสำหรับปลดล็อกแลกเงินรางวัลและรับรองคะแนน (เว้นว่างเพื่อใช้โจทย์คูณแทน)';
    inputEl.type = 'password';
    inputEl.placeholder = 'ใส่เลข 4 หลัก (เช่น 1234)';
    if (submitBtn) submitBtn.textContent = 'บันทึก PIN';
  } else if (userProgress.parentPinHash) {
    titleEl.textContent = 'ใส่รหัส PIN ผู้ปกครอง';
    descEl.textContent = 'กรอกรหัส PIN 4 หลักของผู้ปกครองเพื่อปลดล็อกโหมดผู้ปกครอง (15 นาที)';
    inputEl.type = 'password';
    inputEl.placeholder = 'รหัส PIN 4 หลัก';
    if (submitBtn) submitBtn.textContent = 'ยืนยันปลดล็อก';
  } else {
    parentLockChallenge = generateParentChallenge();
    titleEl.textContent = 'ยืนยันสิทธิ์ผู้ปกครอง';
    descEl.textContent = `ช่วยคิดเลขสำหรับผู้ใหญ่: ${parentLockChallenge.question} (ปลดล็อกได้นาน 15 นาที หรือตั้ง PIN ส่วนตัวภายหลังได้)`;
    inputEl.type = 'text';
    inputEl.placeholder = 'พิมพ์คำตอบตัวเลข...';
    if (submitBtn) submitBtn.textContent = 'ยืนยันปลดล็อก';
  }

  modal.classList.remove('hidden');
  setTimeout(() => {
    inputEl.focus();
    if (isCapMode && inputEl.select) inputEl.select();
  }, 40);
}

function closeParentLockModal() {
  document.getElementById('parent-lock-modal')?.classList.add('hidden');
  parentLockAction = null;
}

function submitParentLock(e) {
  if (e) e.preventDefault();
  const inputEl = document.getElementById('parent-lock-input');
  const errEl = document.getElementById('parent-lock-error');
  const val = (inputEl?.value || '').trim();

  if (parentLockAction?.mode === 'set_daily_cap') {
    const num = Number(val);
    if (!/^\d+$/.test(val) || num < MIN_DAILY_STAR_CAP || num > MAX_DAILY_STAR_CAP) {
      AudioEngine.wrong();
      errEl.textContent = `กรุณาใส่ตัวเลข ${MIN_DAILY_STAR_CAP} ถึง ${MAX_DAILY_STAR_CAP} ดาวครับ`;
      errEl.classList.remove('hidden');
      return;
    }
    const applyAll = Boolean(document.getElementById('parent-cap-apply-all')?.checked);
    const statsWasOpen = !document.getElementById('stats-modal')?.classList.contains('hidden');

    userProgress.dailyStarCap = num;
    appendRewardLog('⚙️ ลิมิต/วัน', `ผู้ปกครองปรับโควตาสูงสุด ${num} ดาว/วัน`);
    saveUserProgress();

    if (applyAll && playersDb.players) {
      Object.keys(playersDb.players).forEach((id) => {
        if (id === playersDb.activePlayerId) return;
        const p = playersDb.players[id];
        if (!p || !p.progress) return;
        p.progress.dailyStarCap = num;
        p.progress.integritySig = computeProgressSignature(p.progress);
      });
      savePlayersDb();
    }

    updateStarBadgeUI();
    closeParentLockModal();
    AudioEngine.correct();
    if (statsWasOpen) openStatsModal();
    showStarToast(`⭐ ตั้งลิมิตดาวเป็น ${num} ดาว/วัน (฿${formatBaht(num)})${applyAll ? ' สำหรับทุกผู้เล่นแล้ว' : ' แล้ว'}`);
    return;
  }

  if (parentLockAction?.mode === 'set_pin') {
    if (!val) {
      userProgress.parentPinHash = '';
      saveUserProgress();
      closeParentLockModal();
      showStarToast('เปลี่ยนกลับไปใช้โจทย์คูณผู้ปกครองแล้ว');
      openStatsModal();
      return;
    }
    if (!/^\d{4}$/.test(val)) {
      errEl.textContent = 'กรุณาใส่ตัวเลข 4 หลักพอดี (เช่น 2569)';
      errEl.classList.remove('hidden');
      return;
    }
    userProgress.parentPinHash = hashPinStr(val);
    parentUnlockedUntil = Date.now() + PARENT_UNLOCK_DURATION_MS;
    saveUserProgress();
    closeParentLockModal();
    AudioEngine.correct();
    showStarToast('🔑 ตั้งรหัส PIN ผู้ปกครองเรียบร้อยแล้ว');
    openStatsModal();
    return;
  }

  const ok = userProgress.parentPinHash
    ? hashPinStr(val) === userProgress.parentPinHash
    : (parentLockChallenge && val === parentLockChallenge.answer);

  if (!ok) {
    AudioEngine.wrong();
    errEl.textContent = userProgress.parentPinHash ? 'รหัส PIN ไม่ถูกต้องครับ' : 'คำตอบยังไม่ถูกต้อง ลองใหม่อีกครั้งครับ';
    errEl.classList.remove('hidden');
    return;
  }

  parentUnlockedUntil = Date.now() + PARENT_UNLOCK_DURATION_MS;
  const cb = parentLockAction?.onSuccess;
  closeParentLockModal();
  AudioEngine.correct();
  if (typeof cb === 'function') cb();
}

function requireParentUnlock(onSuccess) {
  if (isParentUnlocked()) {
    onSuccess();
    return;
  }
  openParentLockModal('unlock', onSuccess);
}

function toggleParentLockFromModal() {
  if (isParentUnlocked()) {
    parentUnlockedUntil = 0;
    AudioEngine.click();
    openStatsModal();
    showStarToast('🔒 ล็อกกลับเป็นโหมดเด็กเรียบร้อยแล้ว');
  } else {
    requireParentUnlock(() => {
      openStatsModal();
      showStarToast('🔓 ปลดล็อกโหมดผู้ปกครองแล้ว (15 นาที)');
    });
  }
}

function promptSetParentPin() {
  requireParentUnlock(() => {
    openParentLockModal('set_pin');
  });
}

function promptSetDailyStarCap() {
  requireParentUnlock(() => {
    openParentLockModal('set_daily_cap');
  });
}

function redeemStarsForBaht(starsToRedeem) {
  const avail = userProgress.stats.totalStars || 0;
  if (avail < starsToRedeem || starsToRedeem <= 0) return;
  requireParentUnlock(() => {
    const curAvail = userProgress.stats.totalStars || 0;
    if (curAvail < starsToRedeem) return;
    userProgress.stats.totalStars = curAvail - starsToRedeem;
    userProgress.stats.redeemedStars = (userProgress.stats.redeemedStars || 0) + starsToRedeem;
    const bahtStr = formatBaht(starsToRedeem);
    appendRewardLog('🎁 แลกเงินรางวัล', `ผู้ปกครองจ่าย ฿${bahtStr} (-${starsToRedeem} ดาว)`);
    saveUserProgress();
    updateStarBadgeUI();
    AudioEngine.celebrate();
    openStatsModal();
    syncActivePlayerToCloud(true);
    showStarToast(`🎁 แลกเงินรางวัล ฿${bahtStr} เรียบร้อย! (ถ้วยรางวัลทั้งหมดยังอยู่ครบ)`);
  });
}

function redeemAllAvailableBaht() {
  const avail = userProgress.stats.totalStars || 0;
  if (avail <= 0) return;
  redeemStarsForBaht(avail);
}

function celebrateTrophy(stars) {
  const m = TROPHY_MILESTONES.find(t => t.stars === stars);
  if (!m || (userProgress.stats.lifetimeStars || 0) < m.stars) return;
  AudioEngine.celebrate();
  showStarToast(`${m.icon} ${m.title}: ${m.praise}`);
}

function getAccuracyPercent(stats) {
  const c = stats?.totalCorrect || 0;
  const w = stats?.totalWrong || 0;
  return c + w === 0 ? 100 : Math.round((c / (c + w)) * 100);
}

function buildLeaderboardEntries() {
  if (leaderboardScope === 'global' && cloudLeaderboardCache.length > 0) {
    const activeId = playersDb.activePlayerId;
    return cloudLeaderboardCache.map((p) => {
      const lifetime = Math.max(p.stars || 0, p.lifetimeStars || 0);
      const rank = getCurrentRank(lifetime);
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar || '🦁',
        stars: p.stars || 0,
        lifetimeStars: lifetime,
        accuracy: p.accuracy ?? 100,
        bestCombo: p.bestCombo || 0,
        streakDays: p.streakDays || 0,
        trophies: p.trophies ?? TROPHY_MILESTONES.filter(m => lifetime >= m.stars).length,
        rankIcon: p.rankIcon || rank.icon,
        rankTitle: p.rankTitle || rank.title,
        isCurrent: p.id === activeId,
        isRival: false
      };
    });
  }

  const entries = [];
  const activeId = playersDb.activePlayerId;

  Object.keys(playersDb.players || {}).forEach((id) => {
    const pl = playersDb.players[id];
    const p = id === activeId ? userProgress : pl.progress;
    const s = p?.stats || {};
    const lifetime = Math.max(s.totalStars || 0, s.lifetimeStars || 0);
    const rank = getCurrentRank(lifetime);
    entries.push({
      id,
      name: pl.name,
      avatar: pl.avatar,
      stars: s.totalStars || 0,
      lifetimeStars: lifetime,
      accuracy: getAccuracyPercent(s),
      bestCombo: s.bestCombo || 0,
      streakDays: s.streakDays || 0,
      trophies: TROPHY_MILESTONES.filter(m => lifetime >= m.stars).length,
      rankIcon: rank.icon,
      rankTitle: rank.title,
      isCurrent: id === activeId,
      isRival: false
    });
  });

  (playersDb.rivals || []).forEach((r) => {
    const rank = getCurrentRank(r.lifetimeStars || 0);
    entries.push({
      id: r.id,
      name: r.name,
      avatar: r.avatar || '🦊',
      stars: r.stars || 0,
      lifetimeStars: r.lifetimeStars || 0,
      accuracy: r.accuracy ?? 100,
      bestCombo: r.bestCombo || 0,
      streakDays: r.streakDays || 0,
      trophies: TROPHY_MILESTONES.filter(m => (r.lifetimeStars || 0) >= m.stars).length,
      rankIcon: rank.icon,
      rankTitle: rank.title,
      isCurrent: false,
      isRival: true
    });
  });

  entries.sort((a, b) =>
    (b.lifetimeStars - a.lifetimeStars) ||
    (b.accuracy - a.accuracy) ||
    (b.bestCombo - a.bestCombo) ||
    (b.stars - a.stars)
  );
  return entries;
}

function getWorkerBaseUrl() {
  return (getActiveGeminiProxyUrl() || DEFAULT_GEMINI_PROXY_URL || '').replace(/\/+$/, '');
}

function getCloudLeaderboardUrl() {
  const base = getWorkerBaseUrl();
  return base ? `${base}/leaderboard` : '';
}

function updateLeaderboardSyncUI() {
  const el = document.getElementById('leaderboard-sync-status');
  const gBtn = document.getElementById('lb-scope-global-btn');
  const lBtn = document.getElementById('lb-scope-local-btn');

  if (gBtn && lBtn) {
    if (leaderboardScope === 'global') {
      gBtn.classList.add('bg-white', 'text-purple-800', 'shadow-xs');
      gBtn.classList.remove('text-slate-600');
      lBtn.classList.remove('bg-white', 'text-purple-800', 'shadow-xs');
      lBtn.classList.add('text-slate-600');
    } else {
      lBtn.classList.add('bg-white', 'text-purple-800', 'shadow-xs');
      lBtn.classList.remove('text-slate-600');
      gBtn.classList.remove('bg-white', 'text-purple-800', 'shadow-xs');
      gBtn.classList.add('text-slate-600');
    }
  }

  if (!el) return;
  if (leaderboardScope === 'local') {
    el.textContent = '📱 แสดงรายชื่อในเครื่องนี้และเพื่อนที่เพิ่มรหัสไว้';
  } else if (cloudLeaderboardStatus === 'loading') {
    el.textContent = '⏳ กำลังซิงก์อันดับออนไลน์จากทุกเครื่อง...';
  } else if (cloudLeaderboardStatus === 'online') {
    el.textContent = `🟢 ออนไลน์เรียลไทม์ • รวมผู้เล่นจากทุกเครื่อง (${cloudLeaderboardCache.length} คน)`;
  } else if (cloudLeaderboardStatus === 'unconfigured') {
    el.textContent = '🟡 Cloudflare KV ยังไม่ผูก • แสดงข้อมูลในเครื่องชั่วคราว';
  } else if (cloudLeaderboardStatus === 'offline') {
    el.textContent = '🟡 ออฟไลน์ • แสดงข้อมูลในเครื่องชั่วคราว';
  } else {
    el.textContent = '🌐 กระดานอันดับออนไลน์ทุกเครื่อง';
  }
}

async function fetchCloudLeaderboard() {
  lastCloudCheckAt = Date.now();
  const url = getCloudLeaderboardUrl();
  if (!url) {
    cloudLeaderboardStatus = 'unconfigured';
    updateLeaderboardSyncUI();
    return;
  }
  cloudLeaderboardStatus = 'loading';
  updateLeaderboardSyncUI();
  try {
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.kvConfigured === false) {
      cloudLeaderboardStatus = 'unconfigured';
    } else if (Array.isArray(data?.players)) {
      cloudLeaderboardCache = data.players;
      cloudLeaderboardStatus = 'online';
    }
  } catch (_) {
    cloudLeaderboardStatus = 'offline';
  }
  updateLeaderboardSyncUI();
  updateLeaderboardRankBadge();
  if (statsModalTab === 'leaderboard') renderLeaderboard();
}

function scheduleCloudLeaderboardSync() {
  clearTimeout(leaderboardSyncTimer);
  leaderboardSyncTimer = setTimeout(() => {
    syncActivePlayerToCloud(false);
  }, 1200);
}

function claimServerGrants(grantsList) {
  if (!Array.isArray(grantsList) || grantsList.length === 0) return [];
  const existingIds = new Set(Array.isArray(userProgress.claimedGrantIds) ? userProgress.claimedGrantIds : []);
  const newlyApplied = [];
  let totalAdded = 0;

  grantsList.forEach((g) => {
    if (!g || !g.id) return;
    const amt = Math.max(1, Math.min(5000, Math.floor(Number(g.amount) || 0)));
    if (amt <= 0) return;
    if (!pendingServerAckIds.includes(g.id)) {
      pendingServerAckIds.push(g.id);
    }
    if (existingIds.has(g.id)) return;
    existingIds.add(g.id);

    const prevLifetime = userProgress.stats.lifetimeStars || 0;
    userProgress.stats.totalStars = (userProgress.stats.totalStars || 0) + amt;
    userProgress.stats.lifetimeStars = prevLifetime + amt;
    totalAdded += amt;
    appendRewardLog(`⭐ +${amt}`, g.note || 'โบนัสพิเศษจากผู้พัฒนา');
    newlyApplied.push({ ...g, amount: amt, prevLifetime });
  });

  if (newlyApplied.length > 0) {
    userProgress.claimedGrantIds = Array.from(existingIds).slice(-100);
    saveUserProgress();
    updateStarBadgeUI();
    AudioEngine.celebrate();
    const lastNote = newlyApplied[newlyApplied.length - 1].note || 'โบนัสจากผู้พัฒนา';
    showStarToast(`🎉 ได้รับดาวพิเศษ +${totalAdded} ดาว! (${lastNote})`);
    if (!document.getElementById('stats-modal')?.classList.contains('hidden')) {
      openStatsModal(statsModalTab);
    }
  }
  return newlyApplied;
}

async function syncActivePlayerToCloud(forceRefresh = false, allowBonusFollowup = true) {
  lastCloudCheckAt = Date.now();
  const url = getCloudLeaderboardUrl();
  const pl = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;
  if (!url || !pl) {
    if (forceRefresh) await fetchCloudLeaderboard();
    return;
  }

  if (!pl.playerToken) {
    pl.playerToken = generatePlayerToken();
    savePlayersDb();
  }

  const s = userProgress.stats;
  const lifetime = Math.max(s.totalStars || 0, s.lifetimeStars || 0);
  const rank = getCurrentRank(lifetime);
  const payload = {
    playerId: pl.id,
    token: pl.playerToken,
    name: pl.name,
    avatar: pl.avatar,
    stars: s.totalStars || 0,
    lifetimeStars: lifetime,
    accuracy: getAccuracyPercent(s),
    bestCombo: s.bestCombo || 0,
    streakDays: s.streakDays || 0,
    trophies: TROPHY_MILESTONES.filter(m => lifetime >= m.stars).length,
    rankIcon: rank.icon,
    rankTitle: rank.title,
    ackGrantIds: pendingServerAckIds.slice(0, 50)
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (data?.kvConfigured === false) {
      cloudLeaderboardStatus = 'unconfigured';
    } else if (res.ok && Array.isArray(data?.players)) {
      cloudLeaderboardCache = data.players;
      cloudLeaderboardStatus = 'online';

      if (Array.isArray(data.ackedIds) && data.ackedIds.length > 0) {
        const ackSet = new Set(data.ackedIds);
        pendingServerAckIds = pendingServerAckIds.filter(id => !ackSet.has(id));
      }

      if (Array.isArray(data.pendingGrants) && data.pendingGrants.length > 0) {
        claimServerGrants(data.pendingGrants);
        if (allowBonusFollowup && pendingServerAckIds.length > 0) {
          await syncActivePlayerToCloud(false, false);
          return;
        }
      } else if (allowBonusFollowup && pendingServerAckIds.length > 0) {
        // Pending ack queued locally during sync; confirm once cleanly
        await syncActivePlayerToCloud(false, false);
        return;
      }
    } else if (forceRefresh) {
      await fetchCloudLeaderboard();
      return;
    }
  } catch (_) {
    cloudLeaderboardStatus = 'offline';
  }

  updateLeaderboardSyncUI();
  updateLeaderboardRankBadge();
  if (statsModalTab === 'leaderboard') renderLeaderboard();
}

function setStatusBannerEl(elId, msg, tone = 'slate') {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  el.textContent = msg;
  el.classList.remove('hidden', 'text-emerald-700', 'text-rose-600', 'text-slate-600', 'text-indigo-700');
  if (tone === 'emerald') el.classList.add('text-emerald-700');
  else if (tone === 'rose') el.classList.add('text-rose-600');
  else if (tone === 'indigo') el.classList.add('text-indigo-700');
  else el.classList.add('text-slate-600');
}

async function redeemDeveloperGiftCode() {
  const inputEl = document.getElementById('gift-code-input');
  const btn = document.getElementById('gift-code-submit-btn');
  const code = (inputEl?.value || '').trim().toUpperCase();
  const base = getWorkerBaseUrl();
  const pl = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;

  if (!code || !/^[A-Z0-9_-]{4,24}$/.test(code)) {
    AudioEngine.wrong();
    setStatusBannerEl('gift-code-status', '❌ กรุณากรอกโค้ด A-Z, 0-9, -, _ ยาว 4–24 ตัวอักษร', 'rose');
    return;
  }
  if (!base || !pl) {
    AudioEngine.wrong();
    setStatusBannerEl('gift-code-status', '❌ กรุณากรอกชื่อผู้เล่นก่อนรับโค้ดครับ', 'rose');
    return;
  }
  if (!pl.playerToken) {
    pl.playerToken = generatePlayerToken();
    savePlayersDb();
  }

  if (btn) btn.disabled = true;
  setStatusBannerEl('gift-code-status', '⏳ กำลังตรวจสอบโค้ดรางวัล...', 'indigo');

  try {
    const res = await fetch(`${base}/redeem-gift`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        playerId: pl.id,
        token: pl.playerToken,
        name: pl.name,
        avatar: pl.avatar
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.grant) {
      AudioEngine.wrong();
      setStatusBannerEl('gift-code-status', `❌ ${data?.error || `รับโค้ดไม่สำเร็จ (HTTP ${res.status})`}`, 'rose');
      return;
    }

    if (inputEl) inputEl.value = '';
    claimServerGrants([data.grant]);
    setStatusBannerEl('gift-code-status', `✅ รับโค้ด "${data.code}" สำเร็จ! ได้รับ +${data.amount} ดาว`, 'emerald');
    await syncActivePlayerToCloud(true, false);
  } catch (_) {
    AudioEngine.wrong();
    setStatusBannerEl('gift-code-status', '❌ เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', 'rose');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function adminFetchJson(path, options = {}) {
  const base = getWorkerBaseUrl();
  if (!base) throw new Error('ยังไม่ได้ตั้งค่า Cloudflare Worker URL');
  const headers = {
    'x-admin-secret': sessionAdminSecret,
    ...(options.body ? { 'Content-Type': 'application/json' } : {})
  };
  const res = await fetch(`${base}${path}`, {
    method: options.method || 'GET',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function updateAdminModalView() {
  const authBox = document.getElementById('admin-auth-box');
  const workspace = document.getElementById('admin-workspace');
  const loggedIn = Boolean(sessionAdminSecret);
  setFlexVisible(authBox, !loggedIn);
  setFlexVisible(workspace, loggedIn);
}

function openAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  setStatusBannerEl('admin-auth-error', '');
  setStatusBannerEl('admin-grant-status', '');
  setStatusBannerEl('admin-gift-status', '');
  modal.classList.remove('hidden');
  updateAdminModalView();
  if (sessionAdminSecret) {
    refreshAdminOverview();
  } else {
    setTimeout(() => document.getElementById('admin-secret-input')?.focus(), 50);
  }
  AudioEngine.click();
}

function closeAdminModal() {
  document.getElementById('admin-modal')?.classList.add('hidden');
}

function logoutAdminPanel() {
  sessionAdminSecret = '';
  adminOverviewData = { players: [], grants: [], gifts: [] };
  const secretInput = document.getElementById('admin-secret-input');
  if (secretInput) secretInput.value = '';
  updateAdminModalView();
  AudioEngine.click();
}

function switchAdminTab(tabName) {
  const isGrant = tabName !== 'gifts';
  const gBtn = document.getElementById('admin-tab-grant-btn');
  const fBtn = document.getElementById('admin-tab-gifts-btn');
  const gTab = document.getElementById('admin-tab-grant');
  const fTab = document.getElementById('admin-tab-gifts');

  setFlexVisible(gTab, isGrant);
  setFlexVisible(fTab, !isGrant);

  if (gBtn && fBtn) {
    if (isGrant) {
      gBtn.classList.add('bg-white', 'text-indigo-700', 'shadow-xs');
      gBtn.classList.remove('text-slate-600');
      fBtn.classList.remove('bg-white', 'text-indigo-700', 'shadow-xs');
      fBtn.classList.add('text-slate-600');
    } else {
      fBtn.classList.add('bg-white', 'text-indigo-700', 'shadow-xs');
      fBtn.classList.remove('text-slate-600');
      gBtn.classList.remove('bg-white', 'text-indigo-700', 'shadow-xs');
      gBtn.classList.add('text-slate-600');
    }
  }
  AudioEngine.click();
}

async function loginAdminPanel(e) {
  if (e) e.preventDefault();
  const inputEl = document.getElementById('admin-secret-input');
  const btn = document.getElementById('admin-login-btn');
  const secret = (inputEl?.value || '').trim();
  if (!secret) {
    setStatusBannerEl('admin-auth-error', '❌ กรุณากรอก ADMIN_SECRET ก่อนเข้าสู่ระบบ', 'rose');
    return;
  }

  if (btn) btn.disabled = true;
  setStatusBannerEl('admin-auth-error', '');
  sessionAdminSecret = secret;

  try {
    const data = await adminFetchJson('/admin/overview');
    adminOverviewData = {
      players: data.players || [],
      grants: data.grants || [],
      gifts: data.gifts || []
    };
    updateAdminModalView();
    renderAdminOverview();
    AudioEngine.correct();
  } catch (err) {
    sessionAdminSecret = '';
    updateAdminModalView();
    AudioEngine.wrong();
    setStatusBannerEl('admin-auth-error', `❌ ${err.message || 'ไม่สามารถยืนยันสิทธิ์ได้'}`, 'rose');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function refreshAdminOverview() {
  if (!sessionAdminSecret) return;
  try {
    const data = await adminFetchJson('/admin/overview');
    adminOverviewData = {
      players: data.players || [],
      grants: data.grants || [],
      gifts: data.gifts || []
    };
    renderAdminOverview();
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      logoutAdminPanel();
      setStatusBannerEl('admin-auth-error', `❌ ${err.message}`, 'rose');
    } else {
      setStatusBannerEl('admin-grant-status', `❌ ${err.message}`, 'rose');
    }
  }
}

function renderAdminOverview() {
  const selectEl = document.getElementById('admin-player-select');
  const grantsEl = document.getElementById('admin-grants-list');
  const giftsEl = document.getElementById('admin-gifts-list');
  const players = adminOverviewData.players || [];

  if (selectEl) {
    const prevVal = selectEl.value;
    if (players.length === 0) {
      selectEl.innerHTML = '<option value="">ยังไม่มีผู้เล่นในตารางออนไลน์ (ให้ผู้เล่นเปิดแอปก่อน)</option>';
    } else {
      selectEl.innerHTML = players.map(p => {
        const pendingTag = p.pendingBonusStars > 0 ? ` [รอรับ +${p.pendingBonusStars}⭐]` : '';
        return `<option value="${escapeHtml(p.id)}">${escapeHtml(p.avatar || '🦁')} ${escapeHtml(p.name)} — ⭐ ${p.stars} (รวม ${p.lifetimeStars})${pendingTag}</option>`;
      }).join('');
      if (prevVal && players.some(p => p.id === prevVal)) {
        selectEl.value = prevVal;
      } else if (playersDb.activePlayerId && players.some(p => p.id === playersDb.activePlayerId)) {
        selectEl.value = playersDb.activePlayerId;
      }
    }
  }

  if (grantsEl) {
    const grants = adminOverviewData.grants || [];
    grantsEl.innerHTML = grants.length === 0
      ? '<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-400">ยังไม่มีดาวโบนัสค้างรับ (ทุกรายการส่งเข้ากระเป๋าผู้เล่นแล้ว)</div>'
      : grants.map(g => `
          <div class="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${escapeHtml(g.playerName || g.playerId)} • <span class="text-amber-700">+${g.amount} ⭐</span></div>
              <div class="text-[11px] text-slate-500 truncate">${escapeHtml(g.note || '')}</div>
            </div>
            <button type="button" onclick="revokeAdminGrant('${escapeHtml(g.id)}')" class="px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 font-bold text-[11px] shrink-0 transition">
              ยกเลิก
            </button>
          </div>
        `).join('');
  }

  if (giftsEl) {
    const gifts = adminOverviewData.gifts || [];
    giftsEl.innerHTML = gifts.length === 0
      ? '<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-400">ยังไม่ได้สร้าง Gift Code</div>'
      : gifts.map(g => {
          const usedCount = Array.isArray(g.usedBy) ? g.usedBy.length : 0;
          const active = g.active !== false;
          const badge = !active
            ? '<span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">ปิดอยู่</span>'
            : (usedCount >= g.maxUses
              ? '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">ใช้ครบแล้ว</span>'
              : '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">ใช้งานได้</span>');
          return `
            <div class="p-2.5 rounded-xl bg-white border border-indigo-200/80 flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="tracking-wider font-extrabold text-indigo-800 text-xs">${escapeHtml(g.code)}</span>
                  <span class="text-amber-700 font-bold">+${g.stars} ⭐</span>
                  ${badge}
                  <span class="text-[11px] text-slate-500">(${usedCount}/${g.maxUses} คน)</span>
                </div>
                <div class="text-[11px] text-slate-500 truncate">${escapeHtml(g.note || '')}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="copyAdminGiftCode('${escapeHtml(g.code)}')" class="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition">📋 คัดลอก</button>
                <button type="button" onclick="toggleAdminGift('${escapeHtml(g.code)}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition">${active ? 'ปิด' : 'เปิด'}</button>
                <button type="button" onclick="deleteAdminGift('${escapeHtml(g.code)}')" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition">ลบ</button>
              </div>
            </div>
          `;
        }).join('');
  }
}

function setAdminGrantAmount(val) {
  const inputEl = document.getElementById('admin-grant-amount');
  if (inputEl) inputEl.value = String(val);
  AudioEngine.click();
}

async function submitAdminGrantStars() {
  const playerId = document.getElementById('admin-player-select')?.value || '';
  const amount = Math.floor(Number(document.getElementById('admin-grant-amount')?.value || 0));
  const note = (document.getElementById('admin-grant-note')?.value || '').trim() || 'โบนัสพิเศษจากผู้พัฒนา';
  const btn = document.getElementById('admin-grant-submit-btn');

  if (!playerId) {
    setStatusBannerEl('admin-grant-status', '❌ กรุณาเลือกผู้เล่นที่ต้องการเพิ่มดาว', 'rose');
    return;
  }
  if (!Number.isFinite(amount) || amount < 1 || amount > 5000) {
    setStatusBannerEl('admin-grant-status', '❌ กรุณาระบุจำนวนดาว 1–5,000 ดาว', 'rose');
    return;
  }

  if (btn) btn.disabled = true;
  setStatusBannerEl('admin-grant-status', '⏳ กำลังส่งดาวโบนัส...', 'indigo');

  try {
    const data = await adminFetchJson('/admin/grant-stars', {
      method: 'POST',
      body: { playerId, amount, note }
    });
    adminOverviewData.grants = data.grants || [];
    await refreshAdminOverview();
    AudioEngine.correct();
    setStatusBannerEl('admin-grant-status', `✅ เพิ่ม +${amount} ดาวให้ "${data.grant?.playerName || playerId}" เรียบร้อยแล้ว! (จะเข้ากระเป๋าทันทีเมื่อผู้เล่นซิงค์หรือเปิดเว็บ)`, 'emerald');
    if (playerId === playersDb.activePlayerId) {
      await syncActivePlayerToCloud(true, true);
      await refreshAdminOverview();
    }
  } catch (err) {
    AudioEngine.wrong();
    setStatusBannerEl('admin-grant-status', `❌ ${err.message}`, 'rose');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function revokeAdminGrant(grantId) {
  try {
    const data = await adminFetchJson('/admin/revoke-grant', {
      method: 'POST',
      body: { grantId }
    });
    adminOverviewData.grants = data.grants || [];
    await refreshAdminOverview();
    AudioEngine.click();
  } catch (err) {
    setStatusBannerEl('admin-grant-status', `❌ ${err.message}`, 'rose');
  }
}

async function submitAdminCreateGift() {
  const code = (document.getElementById('admin-gift-code')?.value || '').trim().toUpperCase();
  const stars = Math.floor(Number(document.getElementById('admin-gift-stars')?.value || 0));
  const maxUses = Math.floor(Number(document.getElementById('admin-gift-max-uses')?.value || 1));
  const note = (document.getElementById('admin-gift-note')?.value || '').trim() || 'ของขวัญจากผู้พัฒนา';
  const btn = document.getElementById('admin-gift-create-btn');

  if (code && !/^[A-Z0-9_-]{4,24}$/.test(code)) {
    setStatusBannerEl('admin-gift-status', '❌ ชื่อโค้ดต้องเป็น A-Z, 0-9, -, _ ยาว 4–24 ตัวอักษร', 'rose');
    return;
  }
  if (!Number.isFinite(stars) || stars < 1 || stars > 5000) {
    setStatusBannerEl('admin-gift-status', '❌ จำนวนดาวต้องอยู่ระหว่าง 1–5,000 ดาว', 'rose');
    return;
  }
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 1000) {
    setStatusBannerEl('admin-gift-status', '❌ จำนวนสิทธิ์ใช้โค้ดต้องอยู่ระหว่าง 1–1,000 คน', 'rose');
    return;
  }

  if (btn) btn.disabled = true;
  setStatusBannerEl('admin-gift-status', '⏳ กำลังสร้าง Gift Code...', 'indigo');

  try {
    const data = await adminFetchJson('/admin/gift-codes', {
      method: 'POST',
      body: { action: 'create', code, stars, maxUses, note }
    });
    adminOverviewData.gifts = data.gifts || [];
    const codeInput = document.getElementById('admin-gift-code');
    if (codeInput) codeInput.value = '';
    renderAdminOverview();
    AudioEngine.correct();
    setStatusBannerEl('admin-gift-status', `✅ สร้างโค้ด "${data.gift.code}" (+${data.gift.stars} ⭐ • ใช้ได้ ${data.gift.maxUses} คน) เรียบร้อย!`, 'emerald');
  } catch (err) {
    AudioEngine.wrong();
    setStatusBannerEl('admin-gift-status', `❌ ${err.message}`, 'rose');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function toggleAdminGift(code) {
  try {
    const data = await adminFetchJson('/admin/gift-codes', {
      method: 'POST',
      body: { action: 'toggle', code }
    });
    adminOverviewData.gifts = data.gifts || [];
    renderAdminOverview();
    AudioEngine.click();
  } catch (err) {
    setStatusBannerEl('admin-gift-status', `❌ ${err.message}`, 'rose');
  }
}

async function deleteAdminGift(code) {
  try {
    const data = await adminFetchJson('/admin/gift-codes', {
      method: 'POST',
      body: { action: 'delete', code }
    });
    adminOverviewData.gifts = data.gifts || [];
    renderAdminOverview();
    AudioEngine.click();
  } catch (err) {
    setStatusBannerEl('admin-gift-status', `❌ ${err.message}`, 'rose');
  }
}

function copyAdminGiftCode(code) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(code).catch(() => {});
  }
  showStarToast(`📋 คัดลอกโค้ด "${code}" แล้ว!`);
  AudioEngine.click();
}

function setLeaderboardScope(scope) {
  leaderboardScope = scope === 'local' ? 'local' : 'global';
  updateLeaderboardSyncUI();
  renderLeaderboard();
  if (leaderboardScope === 'global') {
    syncActivePlayerToCloud(true);
  }
  AudioEngine.click();
}

function refreshCloudLeaderboardManual() {
  AudioEngine.click();
  syncActivePlayerToCloud(true);
}

function updateLeaderboardRankBadge() {
  const el = document.getElementById('leaderboard-rank-num');
  if (!el) return;
  const list = buildLeaderboardEntries();
  const idx = list.findIndex(e => e.isCurrent);
  el.textContent = idx >= 0 ? `#${idx + 1}` : '#1';
}

function renderLeaderboard() {
  const container = document.getElementById('leaderboard-list');
  if (!container) return;
  updateLeaderboardSyncUI();
  const entries = buildLeaderboardEntries();
  if (entries.length === 0) {
    container.innerHTML = '<div class="p-4 text-center text-xs text-slate-400">ยังไม่มีข้อมูลผู้เล่น</div>';
    return;
  }

  container.innerHTML = entries.map((e, i) => {
    const pos = i + 1;
    const medal = pos === 1 ? '🥇' : (pos === 2 ? '🥈' : (pos === 3 ? '🥉' : `#${pos}`));
    const cardCls = e.isCurrent
      ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-300 ring-2 ring-indigo-200'
      : (pos === 1 ? 'bg-amber-50/70 border-amber-200' : 'bg-white border-slate-200');
    const removeBtn = e.isRival
      ? `<button type="button" onclick="removeRival('${escapeHtml(e.id)}')" class="ml-1 text-[10px] text-rose-500 hover:text-rose-700 font-bold" title="ลบเพื่อนคนนี้">✕</button>`
      : '';
    return `
      <div class="p-3 rounded-2xl border ${cardCls} flex items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 text-center font-black text-base shrink-0">${medal}</div>
          <div class="text-2xl shrink-0">${escapeHtml(e.avatar)}</div>
          <div class="min-w-0">
            <div class="text-xs sm:text-sm font-extrabold text-slate-800 flex items-center gap-1.5 flex-wrap">
              <span class="truncate">${escapeHtml(e.name)}</span>
              ${e.isCurrent ? '<span class="px-1.5 py-0.5 text-[10px] rounded-md bg-indigo-600 text-white font-bold">คุณ</span>' : ''}
              ${e.isRival ? '<span class="px-1.5 py-0.5 text-[10px] rounded-md bg-purple-100 text-purple-700 font-bold">เพื่อนต่างเครื่อง</span>' : ''}
              ${removeBtn}
            </div>
            <div class="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
              <span>${e.rankIcon} ${escapeHtml(e.rankTitle)}</span>
              <span>• แม่นยำ ${e.accuracy}%</span>
              <span>• 🏆 ${e.trophies}/8</span>
            </div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-sm sm:text-base font-black text-amber-700">⭐ ${e.lifetimeStars}</div>
          <div class="text-[11px] font-bold text-emerald-700">฿${formatBaht(e.stars)}</div>
        </div>
      </div>
    `;
  }).join('');
}

function removeRival(rivalId) {
  playersDb.rivals = (playersDb.rivals || []).filter(r => r.id !== rivalId);
  savePlayersDb();
  renderLeaderboard();
  updateLeaderboardRankBadge();
  AudioEngine.click();
}

function encodeUtf8Base64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeUtf8Base64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function signChallengePayload(jsonPayload) {
  return `${mixerHash('svrank1:' + jsonPayload, 0x811c9dc5)}${mixerHash('salt:' + jsonPayload, 0x517cc1b7)}`;
}

function showChallengeStatus(msg, isError = false) {
  const el = document.getElementById('challenge-status-text');
  if (!el) return;
  el.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700');
  el.classList.add(isError ? 'bg-rose-50' : 'bg-emerald-50', isError ? 'text-rose-700' : 'text-emerald-700');
  el.textContent = msg;
}

function copyMyChallengeCode() {
  const pl = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;
  if (!pl) return;
  const s = userProgress.stats;
  const payloadObj = {
    n: pl.name,
    a: pl.avatar,
    ls: Math.max(s.totalStars || 0, s.lifetimeStars || 0),
    st: s.totalStars || 0,
    ac: getAccuracyPercent(s),
    bc: s.bestCombo || 0,
    sd: s.streakDays || 0
  };
  const payloadStr = JSON.stringify(payloadObj);
  const code = `SVRANK1.${encodeUtf8Base64(payloadStr)}.${signChallengePayload(payloadStr)}`;
  const inputEl = document.getElementById('rival-challenge-input');
  if (inputEl) inputEl.value = code;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).catch(() => {});
  }
  AudioEngine.click();
  showChallengeStatus('📤 คัดลอกรหัสคะแนนของคุณแล้ว! ส่งให้เพื่อนวางเทียบอันดับได้เลย');
}

function importRivalChallengeCode() {
  const inputEl = document.getElementById('rival-challenge-input');
  const raw = (inputEl?.value || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3 || parts[0] !== 'SVRANK1') {
    showChallengeStatus('❌ รูปแบบรหัสไม่ถูกต้อง (ต้องขึ้นต้นด้วย SVRANK1.)', true);
    return;
  }

  let parsed = null;
  try {
    const payloadStr = decodeUtf8Base64(parts[1]);
    if (signChallengePayload(payloadStr) !== parts[2]) {
      showChallengeStatus('🚨 รหัสนี้ถูกแก้ไขหรือปลอมแปลง ไม่สามารถเพิ่มได้ครับ', true);
      return;
    }
    parsed = JSON.parse(payloadStr);
  } catch (_) {
    showChallengeStatus('❌ อ่านรหัสคะแนนไม่ได้', true);
    return;
  }

  const name = String(parsed?.n || '').trim().slice(0, 20);
  const lifetimeStars = Math.max(0, Math.min(50000, Math.floor(Number(parsed?.ls) || 0)));
  const stars = Math.max(0, Math.min(50000, Math.floor(Number(parsed?.st) || 0)));
  if (!name) {
    showChallengeStatus('❌ ไม่พบชื่อผู้เล่นในรหัสนี้', true);
    return;
  }

  const rivalId = `rival_${mixerHash(name.toLowerCase(), 0x1337)}`;
  const entry = {
    id: rivalId,
    name,
    avatar: String(parsed.a || '🦊'),
    lifetimeStars,
    stars,
    accuracy: Math.max(0, Math.min(100, Math.floor(Number(parsed.ac) || 100))),
    bestCombo: Math.max(0, Math.floor(Number(parsed.bc) || 0)),
    streakDays: Math.max(0, Math.floor(Number(parsed.sd) || 0)),
    updatedAt: getTodayDateStr()
  };

  playersDb.rivals = (playersDb.rivals || []).filter(r => r.id !== rivalId);
  playersDb.rivals.push(entry);
  savePlayersDb();
  if (inputEl) inputEl.value = '';
  renderLeaderboard();
  updateLeaderboardRankBadge();
  AudioEngine.correct();
  showChallengeStatus(`✅ เพิ่ม "${name}" (⭐ ${lifetimeStars}) เข้ากระดานอันดับเรียบร้อย!`);
}

function switchStatsModalTab(tab) {
  statsModalTab = tab === 'leaderboard' ? 'leaderboard' : 'rewards';
  const rView = document.getElementById('stats-view-rewards');
  const lView = document.getElementById('stats-view-leaderboard');
  const rBtn = document.getElementById('stats-tab-rewards-btn');
  const lBtn = document.getElementById('stats-tab-leaderboard-btn');

  if (statsModalTab === 'leaderboard') {
    rView?.classList.add('hidden');
    lView?.classList.remove('hidden');
    lBtn?.classList.add('bg-white', 'text-purple-800', 'shadow-xs');
    lBtn?.classList.remove('text-slate-600');
    rBtn?.classList.remove('bg-white', 'text-amber-800', 'shadow-xs');
    rBtn?.classList.add('text-slate-600');
    renderLeaderboard();
    syncActivePlayerToCloud(true);
  } else {
    lView?.classList.add('hidden');
    rView?.classList.remove('hidden');
    rBtn?.classList.add('bg-white', 'text-amber-800', 'shadow-xs');
    rBtn?.classList.remove('text-slate-600');
    lBtn?.classList.remove('bg-white', 'text-purple-800', 'shadow-xs');
    lBtn?.classList.add('text-slate-600');
  }
}

function openStatsModal(tab = statsModalTab) {
  const pl = playersDb.activePlayerId ? playersDb.players[playersDb.activePlayerId] : null;
  const hdr = document.getElementById('stats-modal-player-header');
  if (hdr) hdr.textContent = pl ? `${pl.avatar} ${pl.name} • คลังรางวัล & อันดับ` : 'คลังรางวัล & อันดับคะแนน';

  const today = getTodayDateStr();
  const s = userProgress.stats;
  const totalStars = s.totalStars || 0;
  const lifetime = Math.max(totalStars, s.lifetimeStars || 0);
  const todayStars = s.lastActiveDate === today ? (s.starsToday || 0) : 0;

  document.getElementById('modal-total-stars').textContent = totalStars;
  document.getElementById('modal-total-baht').textContent = `฿${formatBaht(totalStars)}`;
  document.getElementById('modal-today-stars').textContent = todayStars;
  updateDailyStarCapUI();
  document.getElementById('modal-streak-days').textContent = s.streakDays || 0;
  document.getElementById('modal-lifetime-stars').textContent = lifetime;
  document.getElementById('modal-redeemed-baht').textContent = `฿${formatBaht(s.redeemedStars || 0)}`;

  // Rank & Progress toward next trophy
  const rank = getCurrentRank(lifetime);
  document.getElementById('modal-rank-icon').textContent = rank.icon;
  document.getElementById('modal-rank-title').textContent = rank.title;
  const nextTrophy = TROPHY_MILESTONES.find(m => lifetime < m.stars);
  const prevTarget = rank.stars || 0;
  const barEl = document.getElementById('modal-trophy-progress-bar');
  const nextTextEl = document.getElementById('modal-next-trophy-text');
  if (nextTrophy) {
    const span = Math.max(1, nextTrophy.stars - prevTarget);
    const pct = Math.min(100, Math.max(4, Math.round(((lifetime - prevTarget) / span) * 100)));
    if (barEl) barEl.style.width = `${pct}%`;
    if (nextTextEl) nextTextEl.textContent = `อีก ${nextTrophy.stars - lifetime} ดาว จะได้ ${nextTrophy.icon} ${nextTrophy.title}!`;
  } else {
    if (barEl) barEl.style.width = '100%';
    if (nextTextEl) nextTextEl.textContent = '👑 สุดยอด! ปลดล็อกครบทุกถ้วยรางวัลแล้ว!';
  }

  const earnedCount = TROPHY_MILESTONES.filter(m => lifetime >= m.stars).length;
  const countBadge = document.getElementById('modal-trophy-count-badge');
  if (countBadge) countBadge.textContent = `${earnedCount} / ${TROPHY_MILESTONES.length} ถ้วย`;

  const grid = document.getElementById('trophies-grid');
  if (grid) {
    grid.innerHTML = TROPHY_MILESTONES.map(m => {
      const earned = lifetime >= m.stars;
      return `
        <button type="button" onclick="celebrateTrophy(${m.stars})" class="text-left p-3 rounded-2xl border bg-gradient-to-r ${earned ? `${m.color} shadow-xs hover:shadow-md cursor-pointer` : 'from-slate-50 to-slate-50 border-slate-200 text-slate-400 opacity-60 cursor-default'} flex items-center gap-2.5 transition">
          <span class="text-2xl shrink-0">${earned ? m.icon : '🔒'}</span>
          <div class="min-w-0 flex-1">
            <div class="font-bold truncate">${escapeHtml(m.title)}</div>
            <div class="text-[11px] truncate">${escapeHtml(m.desc)}</div>
          </div>
          ${earned ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-white/80 text-emerald-700 shrink-0">✓ ได้แล้ว</span>' : ''}
        </button>
      `;
    }).join('');
  }

  const badgeGrid = document.getElementById('special-badges-grid');
  if (badgeGrid) {
    badgeGrid.innerHTML = SPECIAL_BADGES.map(b => {
      const ok = b.check(userProgress);
      return `
        <div class="p-2.5 rounded-2xl border ${ok ? 'bg-indigo-50 border-indigo-200 text-indigo-900' : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'} flex items-center gap-2">
          <span class="text-xl shrink-0">${ok ? b.icon : '⬜'}</span>
          <div class="min-w-0">
            <div class="font-bold truncate">${escapeHtml(b.title)}</div>
            <div class="text-[10px] truncate">${escapeHtml(b.desc)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const cheatBadge = document.getElementById('anti-cheat-status-badge');
  if (cheatBadge) {
    cheatBadge.className = tamperDetected
      ? 'text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 flex items-center gap-1'
      : 'text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1';
    cheatBadge.textContent = tamperDetected
      ? '🚨 ตรวจพบการดัดแปลงข้อมูลจากภายนอก'
      : '🛡️ ระบบป้องกันโกง: ปกติ';
  }

  const lockBtn = document.getElementById('parent-lock-toggle-btn');
  if (lockBtn) {
    const unlocked = isParentUnlocked();
    lockBtn.textContent = unlocked ? '🔒 ล็อกกลับโหมดเด็ก' : '🔓 ปลดล็อกผู้ปกครอง';
    lockBtn.className = unlocked
      ? 'px-3 py-1 rounded-xl text-xs font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition'
      : 'px-3 py-1 rounded-xl text-xs font-bold border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 transition';
  }

  const r10Btn = document.getElementById('redeem-10baht-btn');
  const rAllBtn = document.getElementById('redeem-all-btn');
  if (r10Btn) r10Btn.disabled = totalStars < 100;
  if (rAllBtn) {
    rAllBtn.disabled = totalStars <= 0;
    rAllBtn.textContent = totalStars > 0 ? `แลกทั้งหมด (฿${formatBaht(totalStars)})` : 'แลกยอดทั้งหมด';
  }

  const logEl = document.getElementById('reward-audit-log');
  if (logEl) {
    const entries = userProgress.rewardLog || [];
    logEl.innerHTML = entries.length === 0
      ? '<div class="py-2 text-center text-slate-400">ยังไม่มีประวัติการได้รับดาว/แลกเงิน</div>'
      : entries.map(e => `
          <div class="py-1.5 flex items-center justify-between gap-2">
            <span class="truncate"><b class="text-slate-700">${escapeHtml(e.badge)}</b> ${escapeHtml(e.text)}</span>
            <span class="text-[10px] text-slate-400 shrink-0">${escapeHtml(e.ts)}</span>
          </div>
        `).join('');
  }

  document.getElementById('stats-modal')?.classList.remove('hidden');
  switchStatsModalTab(tab || 'rewards');
  AudioEngine.click();
  if (Date.now() - lastCloudCheckAt > 4000) {
    lastCloudCheckAt = Date.now();
    syncActivePlayerToCloud(false);
  }
}

function closeStatsModal() {
  document.getElementById('stats-modal')?.classList.add('hidden');
}

function getNoStarReasonThai(reason) {
  if (reason === 'used_guide') return 'โหมดทาบเฉลยไม่คิดดาว';
  if (reason === 'custom_category') return 'ชุดคำศัพท์สร้างเองไม่คิดดาวเงิน';
  if (reason === 'too_fast') return 'ตอบเร็วผิดปกติ (ต้องคิดอย่างน้อย 0.8 วิ)';
  if (reason === 'daily_cap') return `ครบโควตาสูงสุด ${getDailyStarCap()} ดาววันนี้แล้ว`;
  if (reason === 'word_done_today') return 'คำนี้ได้ดาวไปแล้ววันนี้ (สูงสุด 2 โหมด/วัน)';
  if (reason === 'no_ink') return 'ยังไม่มีลายมือจริงบนกระดาน';
  return 'โหมดฝึกซ้อม';
}

function recordWordAttempt(item, isCorrect, meta = {}) {
  if (!item || !currentCategory) return { awarded: false, reason: 'invalid' };
  const key = getWordKey(item);
  const mode = meta.mode || 'practice';
  const today = getTodayDateStr();

  if (userProgress.earnedToday.date !== today) {
    userProgress.earnedToday = { date: today, byWord: {} };
  }

  if (isCorrect) {
    userProgress.stats.totalCorrect = (userProgress.stats.totalCorrect || 0) + 1;
    userProgress.stats.currentCombo = (userProgress.stats.currentCombo || 0) + 1;
    if (userProgress.stats.currentCombo > (userProgress.stats.bestCombo || 0)) {
      userProgress.stats.bestCombo = userProgress.stats.currentCombo;
    }

    if (userProgress.wrongCounts[key]) {
      userProgress.wrongCounts[key]--;
      if (userProgress.wrongCounts[key] <= 0) {
        delete userProgress.wrongCounts[key];
      }
    }

    // Anti-cheat reward eligibility checks
    let denyReason = '';
    const isCustomCat = String(currentCategory.id).startsWith('custom_');
    const isClockTampered = Boolean(userProgress.stats.highestDateSeen && today < userProgress.stats.highestDateSeen);
    const todayStars = userProgress.stats.lastActiveDate === today ? (userProgress.stats.starsToday || 0) : 0;
    const dailyCap = getDailyStarCap();
    const earnedModes = Array.isArray(userProgress.earnedToday.byWord[key]) ? userProgress.earnedToday.byWord[key] : [];

    if (isCustomCat) denyReason = 'custom_category';
    else if (meta.usedGuide) denyReason = 'used_guide';
    else if (typeof meta.elapsedMs === 'number' && meta.elapsedMs < MIN_SOLVE_MS) denyReason = 'too_fast';
    else if (isClockTampered || todayStars >= dailyCap) denyReason = 'daily_cap';
    else if (earnedModes.includes(mode) || earnedModes.length >= 2) denyReason = 'word_done_today';

    let awarded = false;
    if (!denyReason) {
      earnedModes.push(mode);
      userProgress.earnedToday.byWord[key] = earnedModes;
      if (mode === 'dictation_ocr' || mode === 'dictation_ai') {
        userProgress.stats.ocrPasses = (userProgress.stats.ocrPasses || 0) + 1;
      }
      const modeNames = {
        dictation_ocr: 'เขียน(OCR)',
        dictation_ai: 'เขียน(AI)',
        dictation_kb: 'พิมพ์คำบอก',
        dictation_pen_parent: 'เขียน(ผู้ปกครอง)',
        quiz: 'ตัวเลือก',
        connect: 'โยงเส้น',
        picture: 'เติมภาพ'
      };
      addStar(1, {
        badge: '⭐ +1',
        text: `${modeNames[mode] || mode}: "${item.word}"`
      });
      awarded = true;
    }

    saveUserProgress();
    updateProgressBadges();
    return { awarded, deducted: false, reason: denyReason, combo: userProgress.stats.currentCombo };
  }

  userProgress.stats.currentCombo = 0;
  userProgress.stats.totalWrong = (userProgress.stats.totalWrong || 0) + 1;
  userProgress.wrongCounts[key] = (userProgress.wrongCounts[key] || 0) + 1;
  delete userProgress.mastered[key];

  let deducted = false;
  if (!String(currentCategory.id).startsWith('custom_')) {
    const modeNames = {
      dictation_kb: 'พิมพ์คำบอก',
      dictation_pen_parent: 'เขียนตามคำบอก',
      quiz: 'ตัวเลือก',
      connect: 'โยงเส้น',
      picture: 'เติมภาพ'
    };
    deducted = deductStar(1, {
      badge: '💔 -1',
      text: `${modeNames[mode] || mode}: "${item.word}"`
    });
  }

  saveUserProgress();
  updateProgressBadges();
  return { awarded: false, deducted, reason: 'wrong', combo: 0 };
}

function updateProgressBadges() {
  if (!currentCategory) return;
  let masteredCount = 0;
  let weakCount = 0;
  const words = currentCategory.words;
  for (let i = 0; i < words.length; i++) {
    const key = getWordKey(words[i]);
    if (userProgress.mastered[key]) masteredCount++;
    if (userProgress.wrongCounts[key] > 0) weakCount++;
  }

  const mEl = document.getElementById('mastered-count-num');
  const tEl = document.getElementById('mastered-total-num');
  const wEl = document.getElementById('weak-count-num');
  const weakBtn = document.getElementById('weak-review-btn');

  if (mEl) mEl.textContent = masteredCount;
  if (tEl) tEl.textContent = words.length;
  if (wEl) wEl.textContent = weakCount;
  if (weakBtn) weakBtn.disabled = weakCount === 0 && !weakOnlyMode;
}

function updateWeakModeButtonUI() {
  const btn = document.getElementById('weak-review-btn');
  if (!btn) return;
  btn.classList.toggle('bg-rose-600', weakOnlyMode);
  btn.classList.toggle('text-white', weakOnlyMode);
  btn.classList.toggle('border-rose-600', weakOnlyMode);
  btn.classList.toggle('bg-rose-50', !weakOnlyMode);
  btn.classList.toggle('text-rose-700', !weakOnlyMode);
  btn.classList.toggle('border-rose-200', !weakOnlyMode);
}

function toggleWeakWordsMode() {
  if (!currentCategory) return;
  const weakWords = currentCategory.words.filter(w => userProgress.wrongCounts[getWordKey(w)] > 0);
  if (!weakOnlyMode && weakWords.length === 0) return;

  weakOnlyMode = !weakOnlyMode;
  updateWeakModeButtonUI();
  AudioEngine.click();
  applyFilters();
}

function resetSavedProgress() {
  requireParentUnlock(() => {
    if (!confirm('ต้องการล้างสถิติ ดาวสะสม ถ้วยรางวัล และคำที่ตอบผิดทั้งหมดใช่หรือไม่?')) return;
    const keepPin = userProgress.parentPinHash || '';
    const keepCap = getDailyStarCap(userProgress);
    const keepClaimed = Array.isArray(userProgress.claimedGrantIds) ? userProgress.claimedGrantIds : [];
    userProgress = getDefaultProgress();
    userProgress.parentPinHash = keepPin;
    userProgress.dailyStarCap = keepCap;
    userProgress.claimedGrantIds = keepClaimed;
    weakOnlyMode = false;
    tamperDetected = false;
    saveUserProgress();
    updateStarBadgeUI();
    updateWeakModeButtonUI();
    applyFilters();
    AudioEngine.click();
  });
}

function populateRanges() {
  const rangeSelect = document.getElementById('range-select');
  const frag = document.createDocumentFragment();

  const total = currentCategory.words.length;
  const step = 25;

  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = `ทั้งหมด (${total} คำ)`;
  frag.appendChild(allOpt);

  if (total > step) {
    for (let i = 0; i < total; i += step) {
      const end = Math.min(i + step, total);
      const opt = document.createElement('option');
      opt.value = `${i}-${end}`;
      opt.textContent = `คำที่ ${i + 1} - ${end} (${end - i} คำ)`;
      frag.appendChild(opt);
    }
  }

  rangeSelect.innerHTML = '';
  rangeSelect.appendChild(frag);
}

function onRangeChange() {
  weakOnlyMode = false;
  updateWeakModeButtonUI();
  applyFilters();
}

function applyFilters() {
  if (weakOnlyMode && currentCategory) {
    const weakList = currentCategory.words.filter(w => userProgress.wrongCounts[getWordKey(w)] > 0);
    if (weakList.length > 0) {
      activeWords = weakList;
    } else {
      weakOnlyMode = false;
      updateWeakModeButtonUI();
    }
  }

  if (!weakOnlyMode) {
    const rangeVal = document.getElementById('range-select').value;
    if (rangeVal === 'all') {
      activeWords = [...currentCategory.words];
    } else {
      const [start, end] = rangeVal.split('-').map(Number);
      activeWords = currentCategory.words.slice(start, end);
    }
  }

  document.getElementById('current-count-num').textContent = activeWords.length;
  updateProgressBadges();
  refreshActiveTab();
  if (activeTab !== 'list') {
    renderTable();
  }
}

function switchTab(tab) {
  ocrRunToken++;
  cancelPenAutoReveal();
  clearTimeout(dictationAdvanceTimer);
  clearTimeout(speakTimer);
  stopAllSpeech();
  activeTab = tab;
  AudioEngine.click();

  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.classList.remove('bg-gradient-to-r', 'from-blue-600', 'to-indigo-600', 'text-white', 'shadow-md', 'shadow-blue-500/20');
    btn.classList.add('text-slate-600', 'hover:bg-slate-100');
  });

  const activeBtn = document.getElementById(`tab-${tab}`);
  if (activeBtn) {
    activeBtn.classList.remove('text-slate-600', 'hover:bg-slate-100');
    activeBtn.classList.add('bg-gradient-to-r', 'from-blue-600', 'to-indigo-600', 'text-white', 'shadow-md', 'shadow-blue-500/20');
  }

  document.querySelectorAll('.mode-content').forEach(el => el.classList.add('hidden'));
  document.getElementById(`content-${tab}`)?.classList.remove('hidden');

  refreshActiveTab();

  if (tab === 'connect') {
    requestAnimationFrame(() => redrawConnectLines());
  } else if (tab === 'dictation' && dictationInputMode === 'pen') {
    requestAnimationFrame(() => CanvasManager.resize());
  }
}

function refreshActiveTab() {
  if (activeTab === 'dictation') initDictation();
  else if (activeTab === 'flashcards') initFlashcards();
  else if (activeTab === 'quiz') initQuiz();
  else if (activeTab === 'connect') initConnectQuiz();
  else if (activeTab === 'picture') initPictureQuiz();
  else if (activeTab === 'matching') startMatchingGame();
  else if (activeTab === 'list') renderTable();
}

// ============================================================================
// MODE 1: เขียนตามคำบอก (Dictation)
// ============================================================================
function initDictation() {
  dictationWords = [...activeWords];
  dictationIndex = 0;
  dictationScore = { correct: 0, wrong: 0 };
  document.getElementById('dictation-correct-count').textContent = '0';
  document.getElementById('dictation-wrong-count').textContent = '0';
  document.getElementById('dictation-total').textContent = dictationWords.length;

  loadDictationQuestion();
}

function shuffleDictationWords() {
  if (activeWords.length === 0) return;
  dictationWords = shuffleArray(activeWords);
  dictationIndex = 0;
  AudioEngine.click();
  loadDictationQuestion();
}

function downloadHandwritingPNG() {
  if (!CanvasManager.canvas) return;
  const srcW = CanvasManager.canvas.width;
  const srcH = CanvasManager.canvas.height;
  if (!srcW || !srcH) return;

  const dpr = CanvasManager.dpr || 1;
  const headerH = Math.round(44 * dpr);
  const out = document.createElement('canvas');
  out.width = srcW;
  out.height = srcH + headerH;
  const octx = out.getContext('2d');

  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, out.width, out.height);

  // Header strip with prompt word/meaning
  octx.fillStyle = '#f8fafc';
  octx.fillRect(0, 0, out.width, headerH);
  octx.fillStyle = '#1e293b';
  octx.font = `bold ${Math.round(16 * dpr)}px ${FONT_PRESETS[currentFont] || FONT_PRESETS.sarabun}`;
  octx.textBaseline = 'middle';
  const wordLabel = currentDictationWord
    ? `SmartVocab • ${currentDictationWord.word} (${currentDictationWord.meaning})`
    : 'SmartVocab Handwriting';
  octx.fillText(wordLabel, Math.round(16 * dpr), headerH / 2);

  if (CanvasManager.guideCanvas) {
    octx.drawImage(CanvasManager.guideCanvas, 0, headerH);
  }
  octx.drawImage(CanvasManager.canvas, 0, headerH);

  const link = document.createElement('a');
  const safeName = (currentDictationWord?.word || 'handwriting').replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_');
  link.download = `SmartVocab-${safeName}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
  AudioEngine.click();
}

function hasMeaningfulCanvasInk() {
  let totalLen = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let inkStrokes = 0;

  for (let i = 0; i < CanvasManager.strokes.length; i++) {
    const s = CanvasManager.strokes[i];
    if (!s || s.isEraser || !Array.isArray(s.points) || s.points.length === 0) continue;
    inkStrokes++;
    for (let j = 0; j < s.points.length; j++) {
      const p = s.points[j];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (j > 0) {
        const prev = s.points[j - 1];
        totalLen += Math.hypot(p.x - prev.x, p.y - prev.y);
      }
    }
  }
  const span = inkStrokes > 0 ? ((maxX - minX) + (maxY - minY)) : 0;
  return inkStrokes >= 1 && totalLen >= 35 && span >= 16;
}

function loadDictationQuestion() {
  ocrRunToken++;
  cancelPenAutoReveal(false);
  penAnswerRevealed = false;
  penGradedThisQuestion = false;
  usedDictationGuideThisWord = false;
  dictationLoadedAt = Date.now();
  clearTimeout(dictationAdvanceTimer);
  if (dictationWords.length === 0) return;
  currentDictationWord = dictationWords[dictationIndex];

  document.getElementById('dictation-index').textContent = dictationIndex + 1;
  document.getElementById('dictation-progress-bar').style.width = `${((dictationIndex + 1) / dictationWords.length) * 100}%`;

  document.getElementById('dictation-hint-meaning').textContent = currentDictationWord.meaning;
  const extraHint = document.getElementById('dictation-extra-hint');
  extraHint.classList.add('hidden');
  extraHint.textContent = '';

  const input = document.getElementById('dictation-input');
  input.value = '';
  input.disabled = false;
  document.getElementById('dictation-submit-btn').classList.remove('hidden');
  document.getElementById('dictation-next-btn').classList.add('hidden');

  CanvasManager.showGhostGuide = false;
  CanvasManager.clear();
  CanvasManager.redrawGuide();
  updateGhostGuideBtnUI();

  document.getElementById('pen-reveal-btn').classList.remove('hidden');
  document.getElementById('pen-self-grade-box').classList.add('hidden');
  updateAutoRevealPenUI();

  const feedback = document.getElementById('dictation-feedback');
  feedback.classList.add('hidden');
  feedback.className = 'hidden p-4 rounded-2xl text-center text-sm font-semibold transition';

  if (dictationInputMode === 'pen') {
    requestAnimationFrame(() => CanvasManager.resize());
  }

  if (autoSpeak && !isPlayerModalOpen()) {
    scheduleSpeak(() => speakCurrentDictation(), 220);
  }
}

function speakCurrentDictation() {
  if (!currentDictationWord) return;
  speakText(currentDictationWord.word, currentCategory.lang, {
    item: currentDictationWord,
    meaning: currentDictationWord.meaning
  });
}

function showDictationDropdown() {
  const query = (document.getElementById('dictation-search-jump')?.value || '').trim();
  renderDictationDropdown(query);
}

function hideDictationDropdown() {
  document.getElementById('dictation-jump-dropdown')?.classList.add('hidden');
}

function clearDictationSearch() {
  const input = document.getElementById('dictation-search-jump');
  if (input) {
    input.value = '';
    document.getElementById('dictation-search-clear')?.classList.add('hidden');
    hideDictationDropdown();
  }
}

const debouncedDictationDropdown = debounce((val) => {
  renderDictationDropdown(val);
}, 90);

function onDictationSearchInput(val) {
  const clearBtn = document.getElementById('dictation-search-clear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !(val || '').trim());
  debouncedDictationDropdown(val);
}

function renderDictationDropdown(val) {
  const dropdown = document.getElementById('dictation-jump-dropdown');
  if (!dropdown) return;

  const matches = searchVocabWords(dictationWords, val);
  dropdown.innerHTML = '';

  if (matches.length === 0) {
    dropdown.innerHTML = '<div class="p-4 text-center text-xs text-slate-400">ไม่พบคำศัพท์ที่ตรงกัน</div>';
    dropdown.classList.remove('hidden');
    return;
  }

  const frag = document.createDocumentFragment();
  const limit = Math.min(matches.length, 30);

  for (let i = 0; i < limit; i++) {
    const { word, originalIndex, idStr } = matches[i];
    const item = document.createElement('div');
    const isCurrent = originalIndex === dictationIndex;
    item.dataset.wordIdx = originalIndex;
    item.className = `p-3 px-4 hover:bg-blue-50 cursor-pointer flex items-center justify-between text-xs sm:text-sm transition ${isCurrent ? 'bg-blue-50/80 font-bold text-blue-700' : 'text-slate-700'}`;
    item.innerHTML = `
      <div class="flex items-center gap-2.5">
        <span class="px-2 py-0.5 rounded-md ${isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'} font-bold text-xs">#${escapeHtml(idStr)}</span>
        <span class="font-bold text-slate-900">${escapeHtml(word.word)}</span>
        <span class="text-indigo-600 text-xs font-normal">${word.pronunciation ? `[${escapeHtml(word.pronunciation)}]` : ''}</span>
      </div>
      <div class="text-slate-500 text-xs truncate max-w-[150px] sm:max-w-[220px]">
        ${escapeHtml(word.meaning)}
      </div>
    `;
    item.onmousedown = () => jumpToDictationWord(originalIndex);
    frag.appendChild(item);
  }

  dropdown.appendChild(frag);
  dropdown.classList.remove('hidden');
}

function jumpToDictationWord(idx) {
  if (idx < 0 || idx >= dictationWords.length) return;
  dictationIndex = idx;
  hideDictationDropdown();
  const input = document.getElementById('dictation-search-jump');
  if (input) input.value = '';
  document.getElementById('dictation-search-clear')?.classList.add('hidden');
  loadDictationQuestion();
  AudioEngine.click();
}

function prevDictationWord() {
  if (dictationIndex > 0) {
    dictationIndex--;
    loadDictationQuestion();
    AudioEngine.click();
  }
}

function skipNextDictationWord() {
  if (dictationIndex < dictationWords.length - 1) {
    dictationIndex++;
    loadDictationQuestion();
    AudioEngine.click();
  }
}

function onDictationSearchKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const firstItem = document.querySelector('#dictation-jump-dropdown [data-word-idx]');
    if (firstItem) {
      jumpToDictationWord(Number(firstItem.dataset.wordIdx));
    }
  }
}

function showDictationHint() {
  if (!currentDictationWord) return;
  const hintEl = document.getElementById('dictation-extra-hint');
  const targetWord = currentDictationWord.word;

  let hintText = `คำอ่าน: [${currentDictationWord.pronunciation}]`;
  if (currentCategory.lang === 'en') {
    hintText += ` • ตัวแรก: "${targetWord[0].toUpperCase()}" (${targetWord.length} อักษร)`;
  } else {
    hintText += ` • ขึ้นต้นด้วย: "${targetWord[0]}"`;
  }

  hintEl.textContent = hintText;
  hintEl.classList.remove('hidden');
}

function revealPenAnswer(isAuto = false) {
  if (!currentDictationWord || penGradedThisQuestion) return;
  cancelPenAutoReveal(false);
  penAnswerRevealed = true;
  updateAutoRevealPenUI();
  AudioEngine.click();
  CanvasManager.showGhostGuide = true;
  CanvasManager.redrawGuide();
  updateGhostGuideBtnUI();

  const feedback = document.getElementById('dictation-feedback');
  feedback.classList.remove('hidden');
  feedback.className = 'p-4 rounded-2xl text-center text-base font-bold bg-indigo-50 text-indigo-900 border border-indigo-200';
  const revealTitle = isAuto ? '⚡ เฉลยอัตโนมัติ (เทียบกับลายมือของคุณ):' : 'เฉลยตัวสะกดที่ถูกต้อง:';
  feedback.innerHTML = `
    <div class="mb-1">${revealTitle}</div>
    <div class="text-3xl font-extrabold text-indigo-700 my-1">${escapeHtml(currentDictationWord.word)}</div>
    <div class="text-xs text-indigo-500 font-normal">คำอ่าน: [${escapeHtml(currentDictationWord.pronunciation)}] • เทียบกับลายมือของคุณบนกระดานด้านบน แล้วให้คะแนนตนเอง:</div>
    <div id="pen-ocr-result" class="${autoOcrPen ? '' : 'hidden'} mt-2 px-3 py-2 rounded-xl bg-white/80 border border-indigo-200/80 text-xs font-semibold text-indigo-700"></div>
  `;

  document.getElementById('pen-reveal-btn').classList.add('hidden');
  const gradeBox = document.getElementById('pen-self-grade-box');
  gradeBox.classList.remove('hidden');
  gradeBox.classList.add('flex');

  if (autoOcrPen) {
    runPenOcrCheck(currentDictationWord, currentCategory?.lang || 'en');
  }
}

function gradePenAnswer(isCorrect) {
  if (penGradedThisQuestion || !currentDictationWord) return;

  if (isCorrect) {
    if (!hasMeaningfulCanvasInk()) {
      showStarToast('✏️ ต้องเขียนลายมือบนกระดานก่อนตรวจ จึงจะให้ดาวได้ครับ');
      return;
    }
    requireParentUnlock(() => {
      if (penGradedThisQuestion || !currentDictationWord) return;
      penGradedThisQuestion = true;
      ocrRunToken++;
      clearTimeout(dictationAdvanceTimer);
      const attempt = recordWordAttempt(currentDictationWord, true, {
        mode: 'dictation_pen_parent',
        usedGuide: usedDictationGuideThisWord,
        elapsedMs: Date.now() - (dictationLoadedAt || Date.now())
      });
      AudioEngine.correct();
      dictationScore.correct++;
      document.getElementById('dictation-correct-count').textContent = dictationScore.correct;
      if (!attempt.awarded) {
        showStarToast(`บันทึกคะแนนแล้ว (${getNoStarReasonThai(attempt.reason)})`);
      }
      nextDictationWord();
    });
    return;
  }

  penGradedThisQuestion = true;
  ocrRunToken++;
  clearTimeout(dictationAdvanceTimer);
  const wrongAttempt = recordWordAttempt(currentDictationWord, false, { mode: 'dictation_pen_parent' });
  AudioEngine.wrong();
  dictationScore.wrong++;
  document.getElementById('dictation-wrong-count').textContent = dictationScore.wrong;
  if (wrongAttempt.deducted) {
    showStarToast(`💔 ตอบผิด -1 ดาว (-฿0.10) เหลือ ${userProgress.stats.totalStars} ดาว`);
  }
  nextDictationWord();
}

function submitDictation(e) {
  if (e) e.preventDefault();
  if (!currentDictationWord) return;

  const input = document.getElementById('dictation-input');
  if (input.disabled) return;
  const userAns = input.value.trim().toLowerCase();
  const targetAns = currentDictationWord.word.trim().toLowerCase();

  const feedback = document.getElementById('dictation-feedback');
  feedback.classList.remove('hidden');

  const isCorrect = userAns === targetAns;
  const attempt = recordWordAttempt(currentDictationWord, isCorrect, {
    mode: 'dictation_kb',
    elapsedMs: Date.now() - (dictationLoadedAt || Date.now())
  });

  if (isCorrect) {
    AudioEngine.correct();
    dictationScore.correct++;
    document.getElementById('dictation-correct-count').textContent = dictationScore.correct;

    const starBadge = attempt.awarded
      ? '⭐ +1 ดาว (+฿0.10)'
      : `(${getNoStarReasonThai(attempt.reason)})`;
    feedback.className = 'p-4 rounded-2xl text-center text-sm font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
    feedback.innerHTML = `🎉 ยอดเยี่ยมมาก! สะกดถูกต้อง: <span class="font-extrabold text-emerald-900 underline">${escapeHtml(currentDictationWord.word)}</span> <span class="ml-1 text-xs">${escapeHtml(starBadge)}</span>`;

    input.disabled = true;
    document.getElementById('dictation-submit-btn').classList.add('hidden');
    document.getElementById('dictation-next-btn').classList.remove('hidden');
    document.getElementById('dictation-next-btn').focus();

    clearTimeout(dictationAdvanceTimer);
    dictationAdvanceTimer = setTimeout(() => {
      if (activeTab === 'dictation' && !document.getElementById('dictation-next-btn').classList.contains('hidden')) {
        nextDictationWord();
      }
    }, 1500);
  } else {
    AudioEngine.wrong();
    dictationScore.wrong++;
    document.getElementById('dictation-wrong-count').textContent = dictationScore.wrong;

    const penaltyText = attempt.deducted
      ? `<div class="mt-1 text-xs font-bold text-rose-600">💔 ตอบผิด -1 ดาว (-฿0.10) • เหลือ ${userProgress.stats.totalStars} ดาว</div>`
      : '';
    feedback.className = 'p-4 rounded-2xl text-center text-sm font-semibold bg-rose-50 text-rose-700 border border-rose-200';
    feedback.innerHTML = `ยังไม่ถูกต้องครับ คำตอบที่ถูกต้องคือ: <span class="font-extrabold text-rose-900 underline text-base ml-1">${escapeHtml(currentDictationWord.word)}</span> (คำอ่าน: ${escapeHtml(currentDictationWord.pronunciation)})${penaltyText}`;

    input.disabled = true;
    document.getElementById('dictation-submit-btn').classList.add('hidden');
    document.getElementById('dictation-next-btn').classList.remove('hidden');
    document.getElementById('dictation-next-btn').focus();
  }
}

function nextDictationWord() {
  clearTimeout(dictationAdvanceTimer);
  dictationIndex++;
  if (dictationIndex >= dictationWords.length) {
    AudioEngine.celebrate();
    const feedback = document.getElementById('dictation-feedback');
    feedback.classList.remove('hidden');
    feedback.className = 'p-5 rounded-2xl text-center bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 text-blue-900';
    feedback.innerHTML = `
      <h4 class="text-xl font-bold mb-1">🎊 ยินดีด้วย! ทำแบบฝึกหัดครบชุดแล้ว</h4>
      <p class="text-sm">คะแนนที่ได้: ถูกต้อง ${dictationScore.correct} คำ / ผิด ${dictationScore.wrong} คำ</p>
      <button onclick="resetDictation()" class="mt-3 px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition">ฝึกซ้ำรอบใหม่</button>
    `;
    document.getElementById('dictation-submit-btn').classList.add('hidden');
    document.getElementById('dictation-next-btn').classList.add('hidden');
    document.getElementById('dictation-input').disabled = true;
    document.getElementById('pen-reveal-btn').classList.add('hidden');
    document.getElementById('pen-self-grade-box').classList.add('hidden');
  } else {
    loadDictationQuestion();
  }
}

function resetDictation() {
  initDictation();
}

// ============================================================================
// MODE 2: บัตรคำศัพท์ (Flashcards)
// ============================================================================
function initFlashcards() {
  cardIndex = 0;
  cardFlipped = false;
  document.getElementById('card-total').textContent = activeWords.length;
  loadCard();
}

function loadCard() {
  if (activeWords.length === 0) return;
  cardFlipped = false;
  document.getElementById('flashcard-inner').classList.remove('rotate-y-180');

  const wordObj = activeWords[cardIndex];
  document.getElementById('card-index').textContent = cardIndex + 1;
  document.getElementById('card-word').textContent = wordObj.word;
  document.getElementById('card-pronunciation').textContent = wordObj.pronunciation ? `[${wordObj.pronunciation}]` : '';
  document.getElementById('card-meaning').textContent = wordObj.meaning;

  if (autoSpeak) {
    scheduleSpeak(() => speakCurrentCard(), 220);
  }
}

function flipCard() {
  cardFlipped = !cardFlipped;
  AudioEngine.click();
  document.getElementById('flashcard-inner').classList.toggle('rotate-y-180', cardFlipped);
}

function speakCurrentCard() {
  if (!activeWords[cardIndex]) return;
  const item = activeWords[cardIndex];
  speakText(item.word, currentCategory.lang, {
    item,
    meaning: item.meaning
  });
}

function nextCard() {
  cardIndex = (cardIndex + 1) % activeWords.length;
  loadCard();
}

function prevCard() {
  cardIndex = (cardIndex - 1 + activeWords.length) % activeWords.length;
  loadCard();
}

function shuffleCards() {
  activeWords = shuffleArray(activeWords);
  cardIndex = 0;
  AudioEngine.click();
  loadCard();
}

function markCardMastered() {
  const item = activeWords[cardIndex];
  if (item && currentCategory) {
    const key = getWordKey(item);
    userProgress.mastered[key] = true;
    delete userProgress.wrongCounts[key];
    // Flashcard review records mastery only (anti-cheat: money stars are earned in tests/dictation)
    saveUserProgress();
    updateProgressBadges();
    if (activeTab !== 'list') renderTable();
  }
  AudioEngine.correct();
  nextCard();
}

// ============================================================================
// MODE 3: ข้อสอบตัวเลือก (Multiple Choice Quiz)
// ============================================================================
function setQuizDirection(dir) {
  quizDirection = dir;
  const w2mBtn = document.getElementById('quiz-dir-w2m');
  const m2wBtn = document.getElementById('quiz-dir-m2w');
  if (dir === 'word_to_meaning') {
    w2mBtn.className = 'flex-1 py-1.5 px-3 rounded-lg bg-white text-purple-700 shadow-xs transition';
    m2wBtn.className = 'flex-1 py-1.5 px-3 rounded-lg text-slate-500 hover:text-slate-700 transition';
  } else {
    m2wBtn.className = 'flex-1 py-1.5 px-3 rounded-lg bg-white text-purple-700 shadow-xs transition';
    w2mBtn.className = 'flex-1 py-1.5 px-3 rounded-lg text-slate-500 hover:text-slate-700 transition';
  }
  AudioEngine.click();
  initQuiz();
}

function initQuiz() {
  quizIndex = 0;
  quizScore = 0;
  document.getElementById('quiz-score').textContent = '0';

  const pool = shuffleArray(activeWords);
  quizQuestions = pool.slice(0, Math.min(15, pool.length));
  document.getElementById('quiz-total').textContent = quizQuestions.length;

  loadQuizQuestion();
}

function pickQuizDistractors(targetWord, count = 3) {
  const seenMeanings = new Set([targetWord.meaning]);
  const seenWords = new Set([targetWord._wordLower || targetWord.word.toLowerCase()]);
  const picked = [];

  const collectFrom = (pool) => {
    const shuffled = shuffleArray(pool);
    for (let i = 0; i < shuffled.length && picked.length < count; i++) {
      const w = shuffled[i];
      const lw = w._wordLower || w.word.toLowerCase();
      if (w.id !== targetWord.id && !seenMeanings.has(w.meaning) && !seenWords.has(lw)) {
        picked.push(w);
        seenMeanings.add(w.meaning);
        seenWords.add(lw);
      }
    }
  };

  collectFrom(activeWords);
  if (picked.length < count && currentCategory) {
    collectFrom(currentCategory.words);
  }
  if (picked.length < count) {
    getAllCategories().forEach(cat => {
      if (picked.length < count && cat.lang === currentCategory?.lang) {
        collectFrom(cat.words);
      }
    });
  }
  return picked;
}

function loadQuizQuestion() {
  if (quizQuestions.length === 0) return;
  quizAnsweredThisQuestion = false;
  quizLoadedAt = Date.now();
  currentQuizWord = quizQuestions[quizIndex];
  document.getElementById('quiz-index').textContent = quizIndex + 1;

  const promptLabel = document.getElementById('quiz-prompt-label');
  const qEl = document.getElementById('quiz-question');
  if (quizDirection === 'word_to_meaning') {
    promptLabel.textContent = 'เลือกความหมายของคำว่า';
    qEl.textContent = currentQuizWord.word;
  } else {
    promptLabel.textContent = 'คำศัพท์ใดตรงกับความหมายนี้';
    qEl.textContent = currentQuizWord.meaning;
  }

  document.getElementById('quiz-next-btn').classList.add('hidden');

  const distractors = pickQuizDistractors(currentQuizWord, 3);
  const options = shuffleArray([currentQuizWord, ...distractors]);

  const container = document.getElementById('quiz-options-container');
  const frag = document.createDocumentFragment();

  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt-btn p-4 rounded-2xl border-2 border-slate-200 hover:border-purple-500 hover:bg-purple-50/50 text-slate-800 font-bold text-sm sm:text-base text-left transition flex items-center justify-between shadow-xs gap-2';
    btn.dataset.wordId = opt.id;
    const labelText = quizDirection === 'word_to_meaning' ? opt.meaning : opt.word;
    btn.innerHTML = `
      <span>${escapeHtml(labelText)}</span>
      <span class="opt-icon w-6 h-6 shrink-0 rounded-full border border-slate-300 flex items-center justify-center text-xs font-semibold text-slate-400"></span>
    `;
    btn.onclick = () => selectQuizAnswer(opt, btn);
    frag.appendChild(btn);
  });

  container.innerHTML = '';
  container.appendChild(frag);

  if (autoSpeak) {
    scheduleSpeak(() => speakQuizWord(), 220);
  }
}

function speakQuizWord() {
  if (!currentQuizWord) return;
  speakText(currentQuizWord.word, currentCategory.lang, { item: currentQuizWord });
}

function selectQuizAnswer(chosenOpt, chosenBtn) {
  if (quizAnsweredThisQuestion || !currentQuizWord) return;
  quizAnsweredThisQuestion = true;
  const buttons = document.querySelectorAll('.quiz-opt-btn');
  buttons.forEach(btn => (btn.disabled = true));

  const isCorrect = chosenOpt.id === currentQuizWord.id;
  const attempt = recordWordAttempt(currentQuizWord, isCorrect, {
    mode: 'quiz',
    elapsedMs: Date.now() - (quizLoadedAt || Date.now())
  });

  if (isCorrect) {
    AudioEngine.correct();
    quizScore++;
    document.getElementById('quiz-score').textContent = quizScore;
    chosenBtn.classList.remove('border-slate-200', 'hover:border-purple-500');
    chosenBtn.classList.add('border-emerald-500', 'bg-emerald-50', 'text-emerald-800');
    const icon = chosenBtn.querySelector('.opt-icon');
    icon.textContent = '✓';
    icon.classList.add('bg-emerald-500', 'text-white', 'border-emerald-500');
  } else {
    AudioEngine.wrong();
    if (attempt.deducted) {
      showStarToast(`💔 ตอบผิด -1 ดาว (-฿0.10) เหลือ ${userProgress.stats.totalStars} ดาว`);
    }
    chosenBtn.classList.remove('border-slate-200', 'hover:border-purple-500');
    chosenBtn.classList.add('border-rose-500', 'bg-rose-50', 'text-rose-800');
    const chosenIcon = chosenBtn.querySelector('.opt-icon');
    chosenIcon.textContent = '✕';
    chosenIcon.classList.add('bg-rose-500', 'text-white', 'border-rose-500');

    const targetIdStr = String(currentQuizWord.id);
    buttons.forEach(btn => {
      if (btn.dataset.wordId === targetIdStr) {
        btn.classList.add('border-emerald-500', 'bg-emerald-50', 'text-emerald-800');
        const rightIcon = btn.querySelector('.opt-icon');
        rightIcon.textContent = '✓';
        rightIcon.classList.add('bg-emerald-500', 'text-white', 'border-emerald-500');
      }
    });
  }

  const nextBtn = document.getElementById('quiz-next-btn');
  nextBtn.classList.remove('hidden');
  nextBtn.focus();
}

function nextQuizQuestion() {
  quizIndex++;
  if (quizIndex >= quizQuestions.length) {
    AudioEngine.celebrate();
    document.getElementById('quiz-options-container').innerHTML = `
      <div class="col-span-full p-6 text-center bg-purple-50 rounded-2xl border border-purple-200">
        <h4 class="text-xl font-bold text-purple-900 mb-2">🎉 ยอดเยี่ยม! ทำแบบทดสอบครบแล้ว</h4>
        <p class="text-base text-purple-700 font-semibold mb-4">คะแนนของคุณ: ${quizScore} / ${quizQuestions.length}</p>
        <button onclick="initQuiz()" class="px-6 py-2.5 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 transition">
          ทำแบบทดสอบอีกครั้ง
        </button>
      </div>
    `;
    document.getElementById('quiz-next-btn').classList.add('hidden');
  } else {
    loadQuizQuestion();
  }
}

// ============================================================================
// MODE 4: ข้อสอบโยงเส้น (Line-Drawing Matching Exam)
// ============================================================================
const CONNECT_LINE_COLORS = ['#4f46e5', '#0284c7', '#9333ea', '#0d9488', '#d97706'];

function initConnectQuiz() {
  connectLinks = [];
  connectSelected = null;
  connectDragState = null;
  connectChecked = false;
  connectLoadedAt = Date.now();

  const shuffled = shuffleArray(activeWords);
  const picked = [];
  const seenMeanings = new Set();
  const seenWords = new Set();

  for (let i = 0; i < shuffled.length; i++) {
    const item = shuffled[i];
    const lw = item._wordLower || item.word.toLowerCase();
    if (!seenMeanings.has(item.meaning) && !seenWords.has(lw)) {
      picked.push(item);
      seenMeanings.add(item.meaning);
      seenWords.add(lw);
    }
    if (picked.length === 5) break;
  }

  connectPairs = picked;
  connectLeftItems = shuffleArray(picked);
  connectRightItems = shuffleArray(picked);

  document.getElementById('connect-total-count').textContent = connectPairs.length;
  document.getElementById('connect-linked-count').textContent = '0';

  const badge = document.getElementById('connect-score-badge');
  badge.classList.add('hidden');
  badge.textContent = '';

  const checkBtn = document.getElementById('connect-check-btn');
  checkBtn.classList.remove('hidden');
  checkBtn.disabled = true;
  document.getElementById('connect-next-btn').classList.add('hidden');

  renderConnectBoard();
}

function renderConnectBoard() {
  const leftCol = document.getElementById('connect-left-col');
  const rightCol = document.getElementById('connect-right-col');
  const leftFrag = document.createDocumentFragment();
  const rightFrag = document.createDocumentFragment();

  connectLeftItems.forEach((item, idx) => {
    const node = document.createElement('div');
    node.className = 'connect-node relative bg-white border-2 border-slate-200 hover:border-indigo-400 rounded-2xl p-3 sm:p-3.5 pr-6 flex items-center justify-between gap-2 shadow-xs cursor-pointer transition select-none';
    node.dataset.connectSide = 'left';
    node.dataset.connectId = item.id;
    node.dataset.colorIdx = idx;

    node.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <button type="button"
          class="connect-speak-btn w-7 h-7 shrink-0 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 flex items-center justify-center transition"
          title="ฟังเสียง">
          ${SPEAKER_ICON_SVG}
        </button>
        <span class="font-bold text-slate-800 text-sm sm:text-base truncate">${escapeHtml(item.word)}</span>
      </div>
      <span class="connect-dot absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border-4 border-indigo-400 shadow-xs transition"></span>
    `;

    const speakBtn = node.querySelector('.connect-speak-btn');
    speakBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    speakBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakText(item.word, currentCategory.lang, { item });
    });

    node.addEventListener('pointerdown', (e) => onConnectPointerDown(e, 'left', item.id));
    leftFrag.appendChild(node);
  });

  connectRightItems.forEach((item) => {
    const node = document.createElement('div');
    node.className = 'connect-node relative bg-white border-2 border-slate-200 hover:border-indigo-400 rounded-2xl p-3 sm:p-3.5 pl-6 flex items-center justify-between gap-2 shadow-xs cursor-pointer transition select-none';
    node.dataset.connectSide = 'right';
    node.dataset.connectId = item.id;
    node.innerHTML = `
      <span class="connect-dot absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border-4 border-slate-300 shadow-xs transition"></span>
      <span class="font-semibold text-slate-700 text-xs sm:text-sm leading-snug">${escapeHtml(item.meaning)}</span>
    `;
    node.addEventListener('pointerdown', (e) => onConnectPointerDown(e, 'right', item.id));
    rightFrag.appendChild(node);
  });

  leftCol.innerHTML = '';
  rightCol.innerHTML = '';
  leftCol.appendChild(leftFrag);
  rightCol.appendChild(rightFrag);

  updateConnectNodeStyles();
  requestAnimationFrame(() => redrawConnectLines());
}

function getConnectDotCenter(side, id, stageRect) {
  const stage = document.getElementById('connect-stage');
  const dot = stage?.querySelector(`[data-connect-side="${side}"][data-connect-id="${id}"] .connect-dot`);
  if (!stage || !dot) return null;
  const sRect = stageRect || stage.getBoundingClientRect();
  const dotRect = dot.getBoundingClientRect();
  return {
    x: dotRect.left + dotRect.width / 2 - sRect.left,
    y: dotRect.top + dotRect.height / 2 - sRect.top
  };
}

function makeBezierPath(x1, y1, x2, y2) {
  const dx = Math.max(Math.abs(x2 - x1) * 0.45, 36);
  const c1x = x1 <= x2 ? x1 + dx : x1 - dx;
  const c2x = x1 <= x2 ? x2 - dx : x2 + dx;
  return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
}

function onConnectPointerDown(e, side, id) {
  if (connectChecked) return;
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  e.preventDefault();

  const stage = document.getElementById('connect-stage');
  const stageRect = stage.getBoundingClientRect();
  const startPos = getConnectDotCenter(side, id, stageRect);
  if (!startPos) return;

  connectDragState = {
    side,
    id,
    startX: e.clientX,
    startY: e.clientY,
    dotX: startPos.x,
    dotY: startPos.y,
    stageRect,
    moved: false
  };

  window.addEventListener('pointermove', onConnectPointerMove);
  window.addEventListener('pointerup', onConnectPointerUp);
  window.addEventListener('pointercancel', onConnectPointerUp);
}

function onConnectPointerMove(e) {
  if (!connectDragState) return;
  if (!connectDragState.moved) {
    if (Math.hypot(e.clientX - connectDragState.startX, e.clientY - connectDragState.startY) < 8) {
      return;
    }
    connectDragState.moved = true;
  }

  const sRect = connectDragState.stageRect;
  redrawConnectLines({
    x1: connectDragState.dotX,
    y1: connectDragState.dotY,
    x2: e.clientX - sRect.left,
    y2: e.clientY - sRect.top
  });
}

function onConnectPointerUp(e) {
  window.removeEventListener('pointermove', onConnectPointerMove);
  window.removeEventListener('pointerup', onConnectPointerUp);
  window.removeEventListener('pointercancel', onConnectPointerUp);

  if (!connectDragState) return;
  const drag = connectDragState;
  connectDragState = null;

  if (drag.moved) {
    const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-connect-side]');
    if (targetEl) {
      const targetSide = targetEl.dataset.connectSide;
      const targetId = Number(targetEl.dataset.connectId);
      if (targetSide !== drag.side) {
        addConnectLink(
          drag.side === 'left' ? drag.id : targetId,
          drag.side === 'right' ? drag.id : targetId
        );
        connectSelected = null;
      }
    }
    redrawConnectLines();
    updateConnectNodeStyles();
  } else {
    handleConnectTap(drag.side, drag.id);
  }
}

function handleConnectTap(side, id) {
  AudioEngine.click();

  if (connectSelected && connectSelected.side !== side) {
    addConnectLink(
      side === 'left' ? id : connectSelected.id,
      side === 'right' ? id : connectSelected.id
    );
    connectSelected = null;
  } else if (connectSelected && connectSelected.side === side && connectSelected.id === id) {
    connectSelected = null;
  } else {
    const existingIdx = connectLinks.findIndex(l => (side === 'left' ? l.leftId === id : l.rightId === id));
    if (existingIdx !== -1 && !connectSelected) {
      connectLinks.splice(existingIdx, 1);
      updateConnectCountUI();
    }
    connectSelected = { side, id };
  }

  updateConnectNodeStyles();
  redrawConnectLines();
}

function addConnectLink(leftId, rightId) {
  AudioEngine.click();
  connectLinks = connectLinks.filter(l => l.leftId !== leftId && l.rightId !== rightId);
  connectLinks.push({ leftId, rightId });
  updateConnectCountUI();
}

function clearConnectLines() {
  if (connectChecked) {
    initConnectQuiz();
    return;
  }
  connectLinks = [];
  connectSelected = null;
  AudioEngine.click();
  updateConnectCountUI();
  updateConnectNodeStyles();
  redrawConnectLines();
}

function updateConnectCountUI() {
  document.getElementById('connect-linked-count').textContent = connectLinks.length;
  document.getElementById('connect-check-btn').disabled = connectLinks.length === 0;
}

function updateConnectNodeStyles() {
  const nodes = document.querySelectorAll('#connect-stage [data-connect-side]');
  nodes.forEach(node => {
    const side = node.dataset.connectSide;
    const id = Number(node.dataset.connectId);
    const dot = node.querySelector('.connect-dot');

    node.classList.remove(
      'border-indigo-500', 'bg-indigo-50/70', 'ring-2', 'ring-indigo-400',
      'border-emerald-500', 'bg-emerald-50', 'border-rose-500', 'bg-rose-50', 'border-slate-200', 'bg-indigo-50/40'
    );
    dot.classList.remove('border-indigo-600', 'bg-indigo-600', 'border-emerald-500', 'bg-emerald-500', 'border-rose-500', 'bg-rose-500', 'border-indigo-400', 'border-slate-300');

    const link = connectLinks.find(l => (side === 'left' ? l.leftId === id : l.rightId === id));
    const isSelected = connectSelected && connectSelected.side === side && connectSelected.id === id;

    if (connectChecked && link) {
      const ok = link.leftId === link.rightId;
      node.classList.add(ok ? 'border-emerald-500' : 'border-rose-500', ok ? 'bg-emerald-50' : 'bg-rose-50');
      dot.classList.add(ok ? 'border-emerald-500' : 'border-rose-500', ok ? 'bg-emerald-500' : 'bg-rose-500');
    } else if (connectChecked && !link) {
      node.classList.add('border-rose-500', 'bg-rose-50');
      dot.classList.add('border-rose-500');
    } else if (isSelected) {
      node.classList.add('border-indigo-500', 'bg-indigo-50/70', 'ring-2', 'ring-indigo-400');
      dot.classList.add('border-indigo-600', 'bg-indigo-600');
    } else if (link) {
      node.classList.add('border-indigo-500', 'bg-indigo-50/40');
      dot.classList.add('border-indigo-600', 'bg-indigo-600');
    } else {
      node.classList.add('border-slate-200');
      dot.classList.add(side === 'left' ? 'border-indigo-400' : 'border-slate-300');
    }
  });
}

function redrawConnectLines(previewLine = null) {
  const stage = document.getElementById('connect-stage');
  const svg = document.getElementById('connect-svg');
  if (!stage || !svg) return;

  const stageRect = stage.getBoundingClientRect();
  if (stageRect.width === 0) return;

  const svgNS = 'http://www.w3.org/2000/svg';
  const frag = document.createDocumentFragment();

  connectLinks.forEach((link, idx) => {
    const p1 = getConnectDotCenter('left', link.leftId, stageRect);
    const p2 = getConnectDotCenter('right', link.rightId, stageRect);
    if (!p1 || !p2) return;

    let stroke = CONNECT_LINE_COLORS[idx % CONNECT_LINE_COLORS.length];
    if (connectChecked) {
      stroke = link.leftId === link.rightId ? '#10b981' : '#f43f5e';
    }

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', makeBezierPath(p1.x, p1.y, p2.x, p2.y));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', '4');
    path.setAttribute('stroke-linecap', 'round');
    frag.appendChild(path);

    if (connectChecked) {
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const badgeCircle = document.createElementNS(svgNS, 'circle');
      badgeCircle.setAttribute('cx', midX);
      badgeCircle.setAttribute('cy', midY);
      badgeCircle.setAttribute('r', '11');
      badgeCircle.setAttribute('fill', stroke);
      frag.appendChild(badgeCircle);

      const label = document.createElementNS(svgNS, 'text');
      label.setAttribute('x', midX);
      label.setAttribute('y', midY + 4);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('fill', '#ffffff');
      label.setAttribute('font-size', '12');
      label.setAttribute('font-weight', 'bold');
      label.textContent = link.leftId === link.rightId ? '✓' : '✕';
      frag.appendChild(label);
    }
  });

  if (previewLine) {
    const preview = document.createElementNS(svgNS, 'path');
    preview.setAttribute('d', makeBezierPath(previewLine.x1, previewLine.y1, previewLine.x2, previewLine.y2));
    preview.setAttribute('fill', 'none');
    preview.setAttribute('stroke', '#6366f1');
    preview.setAttribute('stroke-width', '3.5');
    preview.setAttribute('stroke-linecap', 'round');
    frag.appendChild(preview);
  }

  svg.innerHTML = '';
  svg.appendChild(frag);
}

function checkConnectAnswers() {
  if (connectChecked || connectLinks.length === 0) return;
  connectChecked = true;
  connectSelected = null;

  let correctCount = 0;
  let earnedStars = 0;
  let lostStars = 0;
  const linkMap = new Map(connectLinks.map(l => [l.leftId, l.rightId]));
  const elapsedMs = Date.now() - (connectLoadedAt || Date.now());
  connectPairs.forEach(item => {
    const isOk = linkMap.get(item.id) === item.id;
    if (isOk) correctCount++;
    const res = recordWordAttempt(item, isOk, { mode: 'connect', elapsedMs });
    if (res.awarded) earnedStars++;
    if (res.deducted) lostStars++;
  });

  connectTotalScore += correctCount;
  document.getElementById('connect-total-score').textContent = connectTotalScore;

  const netText = (earnedStars > 0 || lostStars > 0)
    ? ` (${earnedStars > 0 ? `+${earnedStars}⭐` : ''}${earnedStars > 0 && lostStars > 0 ? ' / ' : ''}${lostStars > 0 ? `-${lostStars}⭐` : ''})`
    : '';
  const badge = document.getElementById('connect-score-badge');
  badge.classList.remove('hidden', 'bg-emerald-100', 'text-emerald-800', 'bg-amber-100', 'text-amber-800');
  if (correctCount === connectPairs.length) {
    badge.classList.add('bg-emerald-100', 'text-emerald-800');
    badge.textContent = `🎉 ถูกต้องทั้งหมด ${correctCount} / ${connectPairs.length} คู่!${netText}`;
    AudioEngine.celebrate();
  } else {
    badge.classList.add('bg-amber-100', 'text-amber-800');
    badge.textContent = `ได้ ${correctCount} / ${connectPairs.length} คู่${netText}`;
    if (correctCount > 0) AudioEngine.correct();
    else AudioEngine.wrong();
  }

  document.getElementById('connect-check-btn').classList.add('hidden');
  document.getElementById('connect-next-btn').classList.remove('hidden');

  updateConnectNodeStyles();
  redrawConnectLines();
}

// ============================================================================
// MODE 5: ข้อสอบเลือกคำมาเติมใต้ภาพ (Picture-Word Fill Exam)
// ============================================================================
const EMOJI_VISUALS = {
  'pencil': '✏️', 'pen': '🖊️', 'bag': '🎒', 'book': '📖', 'chair': '🪑',
  'ruler': '📏', 'map': '🗺️', 'marker': '🖍️', 'globe': '🌍', 'wastebasket': '🗑️',
  'poster': '🖼️', 'crayon': '🖍️', 'notebook': '📓', 'video game': '🎮', 'cd': '💿',
  'cell phone': '📱', 'computer': '💻', 'box': '📦', 'clock': '🕰️', 'sock': '🧦',
  'lock': '🔒', 'net': '🥅', 'jug': '🫗', 'rug': '🧶', 'fan': '🪭', 'van': '🚐',
  'can': '🥫', 'pan': '🍳', 'door': '🚪', 'toy': '🧸', 'cap': '🧢', 'hat': '👒',
  'mat': '🧘', 'coat': '🧥', 'yo-yo': '🪀', 'baseball': '⚾', 'kite': '🪁', 'car': '🚗',
  'robot': '🤖', 'bicycle': '🚲', 'puzzle': '🧩', 'doll': '🪆', 'bed': '🛏️',
  'picture': '🖼️', 'umbrella': '☂️', 'cup': '☕', 'tub': '🛁', 'pot': '🍲',
  'bird': '🐦', 'cat': '🐱', 'bat': '🦇', 'fox': '🦊', 'hen': '🐔', 'bug': '🐛',
  'cow': '🐄', 'goat': '🐐', 'duck': '🦆', 'tiger': '🐯', 'egg': '🥚', 'flower': '🌸',
  'tree': '🌳', 'cloud': '☁️', 'puddle': '💧', 'sunny': '☀️', 'rainy': '🌧️',
  'windy': '💨', 'cloudy': '⛅', 'snowy': '❄️', 'fish': '🐟', 'chicken': '🐓',
  'octopus': '🐙', 'dog': '🐶', 'rabbit': '🐰', 'frog': '🐸', 'turtle': '🐢',
  'monkey': '🐒', 'lion': '🦁', 'bear': '🐻', 'giraffe': '🦒', 'elephant': '🐘',
  'spider': '🕷️', 'snake': '🐍', 'kangaroo': '🦘',
  'peach': '🍑', 'apple': '🍎', 'banana': '🍌', 'soda': '🥤', 'milkshake': '🥤',
  'cookie': '🍪', 'sandwich': '🥪', 'salad': '🥗', 'pizza': '🍕', 'bread': '🍞',
  'rice': '🍚', 'milk': '🥛', 'cake': '🎂', 'ice cream': '🍦',
  'boy': '👦', 'girl': '👧', 'man': '👨', 'men': '👨‍👨‍👦', 'baby': '👶',
  'grandmother': '👵', 'grandfather': '👴', 'mother': '👩', 'father': '👨',
  'sister': '👧', 'brother': '👦', 'friend': '🧑‍🤝‍🧑', 'ball': '⚽',
  'walk': '🚶', 'read': '📖', 'write': '✍️', 'jump': '🤸', 'fly': '🦅',
  'eat': '🍽️', 'drink': '🥤', 'wash': '🧼', 'brush': '🪥', 'kick': '🦵',
  'bookshelf': '📚', 'dangerous': '⚠️', 'breakfast': '🍳', 'lunch': '🍱', 'dinner': '🍽️',
  'english': '🇬🇧', 'math': '➗', 'science': '🔬', 'exercise': '🏃', 'countryside': '🏞️',
  'living room': '🛋️', 'kitchen': '🍳', 'bathroom': '🚿', 'bedroom': '🛏️',
  'fridge': '🧊', 'bathtub': '🛁', 'sofa': '🛋️', 'garden': '🌷', 'nature': '🌿',
  'winter': '⛄', 'spring': '🌸', 'autumn': '🍂', 'summer': '☀️', 'children': '🧒',
  'forest': '🌲', 'open': '🔓', 'close': '🔒',
  'กา': '🐦‍⬛', 'ไก่': '🐔', 'ขา': '🦵', 'งู': '🐍', 'จมูก': '👃', 'ฉลาม': '🦈',
  'ช้าง': '🐘', 'เต่า': '🐢', 'ถุง': '🛍️', 'ทอง': '🪙', 'ธง': '🚩', 'ธูป': '🪔',
  'นอน': '😴', 'นม': '🥛', 'เนื้อ': '🥩', 'นก': '🐦', 'หน้า': '😊', 'น้ำ': '💧',
  'บิน': '🕊️', 'ใบบัว': '🪷', 'ปลา': '🐟', 'แปรง': '🪥', 'กระป๋อง': '🥫',
  'กระโปรง': '👗', 'กระทะ': '🍳', 'กางเกง': '👖', 'กีฬา': '🏅', 'ก้อนหิน': '🪨',
  'กุหลาบ': '🌹', 'กระเป๋า': '👜', 'กางร่ม': '☂️', 'ไข่เจียว': '🍳', 'ข้าวสวย': '🍚',
  'ครอบครัว': '👨‍👩‍👧‍👦', 'เครื่องบิน': '✈️', 'เจดีย์': '🛕', 'แจกัน': '🏺',
  'จิงโจ้': '🦘', 'จรวด': '🚀', 'ฉีดยา': '💉', 'ชาวนา': '🧑‍🌾', 'ดวงดาว': '⭐',
  'ดื่มนม': '🥛', 'ดินสอ': '✏️', 'ตำรวจ': '👮', 'ตุ๊กตา': '🧸', 'แตงโม': '🍉',
  'ถ้วยชาม': '🥣', 'ถุงผ้า': '🛍️', 'ทะเล': '🌊', 'ทหาร': '🪖', 'ทุ่งนา': '🌾',
  'ธงชาติ': '🇹🇭', 'นาฬิกา': '⏰', 'น้ำพริก': '🌶️', 'โบกมือ': '👋', 'ปิ่นโต': '🍱',
  'แปรงฟัน': '🪥', 'ปรบมือ': '👏', 'ผูกโบ': '🎀', 'ผู้หญิง': '👩', 'ผักบุ้ง': '🥬',
  'ฝนตก': '🌧️', 'พวงมาลัย': '💐', 'ฟุตบอล': '⚽', 'ภูเขา': '🏔️', 'ม้าโยก': '🐴',
  'แม่เหล็ก': '🧲', 'รีดผ้า': '👔', 'ร้องไห้': '😢', 'โรงเรียน': '🏫', 'รั้วบ้าน': '🏡',
  'รังผึ้ง': '🐝', 'รองเท้า': '👟', 'ร้องเพลง': '🎤', 'ล้างจาน': '🍽️', 'แลบลิ้น': '😛',
  'ลูกโป่ง': '🎈', 'วาดรูป': '🎨', 'แสงแดด': '☀️', 'สวัสดี': '🙏', 'หัวใจ': '❤️',
  'หนังสือ': '📚', 'หุ่นยนต์': '🤖', 'อาบน้ำ': '🚿', 'องุ่น': '🍇', 'ดอก': '🌸',
  'เด็ก': '🧒', 'เดิน': '🚶', 'ตา': '👁️', 'เตาไฟ': '🔥', 'กระดิ่ง': '🔔',
  'ทุเรียน': '🍈', 'มังคุด': '🟣', 'จิ้งจก': '🦎'
};

const COLOR_VISUALS = {
  'yellow': '#facc15', 'blue': '#2563eb', 'red': '#ef4444', 'green': '#22c55e',
  'purple': '#9333ea', 'orange': '#f97316', 'brown': '#92400e', 'pink': '#ec4899',
  'black': '#1e293b', 'white': '#ffffff', 'gray': '#94a3b8', 'สีเขียว': '#22c55e'
};

const NUMBER_VISUALS = {
  'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
  'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
  'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14, 'fifteen': 15,
  'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20,
  'เก้า': 9, 'เลขหนึ่ง': 1
};

const SHAPE_VISUALS = {
  'triangle': '<svg viewBox="0 0 100 100" class="w-20 h-20"><polygon points="50,12 88,84 12,84" fill="#6366f1" stroke="#312e81" stroke-width="4" stroke-linejoin="round"/></svg>',
  'square': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="16" y="16" width="68" height="68" rx="6" fill="#0ea5e9" stroke="#0c4a6e" stroke-width="4"/></svg>',
  'circle': '<svg viewBox="0 0 100 100" class="w-20 h-20"><circle cx="50" cy="50" r="36" fill="#f43f5e" stroke="#881337" stroke-width="4"/></svg>',
  'round': '<svg viewBox="0 0 100 100" class="w-20 h-20"><circle cx="50" cy="50" r="36" fill="#ec4899" stroke="#831843" stroke-width="4"/></svg>',
  'วงกลม': '<svg viewBox="0 0 100 100" class="w-20 h-20"><circle cx="50" cy="50" r="36" fill="#14b8a6" stroke="#134e4a" stroke-width="4"/></svg>',
  'star': '<svg viewBox="0 0 100 100" class="w-20 h-20"><polygon points="50,10 61,37 90,39 67,58 75,87 50,71 25,87 33,58 10,39 39,37" fill="#facc15" stroke="#a16207" stroke-width="4" stroke-linejoin="round"/></svg>',
  'heart': '<svg viewBox="0 0 100 100" class="w-20 h-20"><path d="M50 84 C20 62 12 44 12 31 C12 19 22 12 33 12 C42 12 48 18 50 23 C52 18 58 12 67 12 C78 12 88 19 88 31 C88 44 80 62 50 84 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="4"/></svg>',
  'oval': '<svg viewBox="0 0 100 100" class="w-20 h-20"><ellipse cx="50" cy="50" rx="40" ry="26" fill="#10b981" stroke="#064e3b" stroke-width="4"/></svg>',
  'rectangle': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="10" y="25" width="80" height="50" rx="5" fill="#f97316" stroke="#7c2d12" stroke-width="4"/></svg>',
  'diamond': '<svg viewBox="0 0 100 100" class="w-20 h-20"><polygon points="50,10 86,50 50,90 14,50" fill="#a855f7" stroke="#581c87" stroke-width="4" stroke-linejoin="round"/></svg>',
  'eraser': '<svg viewBox="0 0 100 100" class="w-20 h-20"><g transform="rotate(-18 50 50)"><rect x="18" y="32" width="44" height="36" rx="5" fill="#f472b6" stroke="#831843" stroke-width="3.5"/><rect x="52" y="32" width="30" height="36" rx="5" fill="#60a5fa" stroke="#1e3a8a" stroke-width="3.5"/></g></svg>',
  'desk': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="15" y="32" width="70" height="10" rx="3" fill="#d97706" stroke="#78350f" stroke-width="3"/><rect x="22" y="42" width="8" height="38" fill="#b45309" stroke="#78350f" stroke-width="2.5"/><rect x="70" y="42" width="8" height="38" fill="#b45309" stroke="#78350f" stroke-width="2.5"/><rect x="30" y="42" width="40" height="14" fill="#fbbf24" stroke="#78350f" stroke-width="2.5"/></svg>',
  'table': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="12" y="34" width="76" height="10" rx="4" fill="#a16207" stroke="#451a03" stroke-width="3"/><line x1="22" y1="44" x2="22" y2="80" stroke="#451a03" stroke-width="6" stroke-linecap="round"/><line x1="78" y1="44" x2="78" y2="80" stroke="#451a03" stroke-width="6" stroke-linecap="round"/></svg>',
  'board': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="10" y="20" width="80" height="54" rx="5" fill="#15803d" stroke="#854d0e" stroke-width="5"/><line x1="25" y1="74" x2="20" y2="88" stroke="#854d0e" stroke-width="4" stroke-linecap="round"/><line x1="75" y1="74" x2="80" y2="88" stroke="#854d0e" stroke-width="4" stroke-linecap="round"/></svg>',
  'pencil case': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="12" y="36" width="76" height="34" rx="10" fill="#38bdf8" stroke="#0369a1" stroke-width="4"/><line x1="14" y1="48" x2="86" y2="48" stroke="#0369a1" stroke-width="3"/><rect x="66" y="43" width="12" height="10" rx="3" fill="#facc15" stroke="#0369a1" stroke-width="2.5"/></svg>',
  'gate': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="12" y="22" width="10" height="60" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="3"/><rect x="78" y="22" width="10" height="60" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="3"/><rect x="22" y="34" width="56" height="38" fill="#cbd5e1" stroke="#475569" stroke-width="3"/><line x1="36" y1="34" x2="36" y2="72" stroke="#475569" stroke-width="3"/><line x1="50" y1="34" x2="50" y2="72" stroke="#475569" stroke-width="3"/><line x1="64" y1="34" x2="64" y2="72" stroke="#475569" stroke-width="3"/></svg>',
  'wardrobe': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="20" y="14" width="60" height="72" rx="4" fill="#d97706" stroke="#78350f" stroke-width="4"/><line x1="50" y1="14" x2="50" y2="86" stroke="#78350f" stroke-width="3"/><circle cx="43" cy="50" r="3" fill="#fef3c7"/><circle cx="57" cy="50" r="3" fill="#fef3c7"/></svg>',
  'top': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="46" y="14" width="8" height="16" rx="3" fill="#475569"/><polygon points="20,34 80,34 50,82" fill="#f43f5e" stroke="#881337" stroke-width="4" stroke-linejoin="round"/><line x1="29" y1="48" x2="71" y2="48" stroke="#fde047" stroke-width="5"/><line x1="50" y1="82" x2="50" y2="90" stroke="#334155" stroke-width="4" stroke-linecap="round"/></svg>',
  'dot': '<svg viewBox="0 0 100 100" class="w-20 h-20"><circle cx="50" cy="50" r="14" fill="#2563eb"/><circle cx="50" cy="50" r="28" fill="none" stroke="#bfdbfe" stroke-width="3"/></svg>',
  'กระดุม': '<svg viewBox="0 0 100 100" class="w-20 h-20"><circle cx="50" cy="50" r="34" fill="#f59e0b" stroke="#92400e" stroke-width="4"/><circle cx="50" cy="50" r="24" fill="none" stroke="#fef3c7" stroke-width="2.5"/><circle cx="42" cy="42" r="4" fill="#78350f"/><circle cx="58" cy="42" r="4" fill="#78350f"/><circle cx="42" cy="58" r="4" fill="#78350f"/><circle cx="58" cy="58" r="4" fill="#78350f"/></svg>',
  'ไม้เอก': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="16" y="16" width="68" height="68" rx="14" fill="#eff6ff" stroke="#3b82f6" stroke-width="4"/><text x="50" y="64" text-anchor="middle" font-size="48" font-weight="bold" fill="#1d4ed8">อ่</text></svg>',
  'ไม้โท': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="16" y="16" width="68" height="68" rx="14" fill="#f0fdf4" stroke="#22c55e" stroke-width="4"/><text x="50" y="64" text-anchor="middle" font-size="48" font-weight="bold" fill="#15803d">อ้</text></svg>',
  'ไม้ตรี': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="16" y="16" width="68" height="68" rx="14" fill="#fefce8" stroke="#eab308" stroke-width="4"/><text x="50" y="64" text-anchor="middle" font-size="48" font-weight="bold" fill="#a16207">อ๊</text></svg>',
  'ไม้จัตวา': '<svg viewBox="0 0 100 100" class="w-20 h-20"><rect x="16" y="16" width="68" height="68" rx="14" fill="#fdf2f8" stroke="#ec4899" stroke-width="4"/><text x="50" y="64" text-anchor="middle" font-size="48" font-weight="bold" fill="#be185d">อ๋</text></svg>'
};

function renderColorSwatch(hex) {
  const stroke = hex.toLowerCase() === '#ffffff' ? '#cbd5e1' : 'rgba(15,23,42,0.18)';
  return `<svg viewBox="0 0 100 100" class="w-20 h-20 drop-shadow-xs"><path d="M50 12 C68 32 82 48 82 64 C82 80 68 90 50 90 C32 90 18 80 18 64 C18 48 32 32 50 12 Z" fill="${hex}" stroke="${stroke}" stroke-width="4"/><path d="M36 58 C36 68 42 74 48 76" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="4" stroke-linecap="round"/></svg>`;
}

function getWordVisual(item) {
  const key = (item._wordLower || item.word || '').trim();
  if (key === 'orange') {
    return item.meaning && item.meaning.includes('สี')
      ? renderColorSwatch(COLOR_VISUALS.orange)
      : '<div class="text-6xl leading-none select-none">🍊</div>';
  }
  if (SHAPE_VISUALS[key]) return SHAPE_VISUALS[key];
  if (COLOR_VISUALS[key]) return renderColorSwatch(COLOR_VISUALS[key]);
  if (NUMBER_VISUALS[key] !== undefined) {
    const num = NUMBER_VISUALS[key];
    const dots = num > 0 && num <= 10
      ? `<div class="flex flex-wrap justify-center gap-1 mt-1 max-w-[90px]">${'<span class="w-2.5 h-2.5 rounded-full bg-teal-500"></span>'.repeat(num)}</div>`
      : '';
    return `<div class="flex flex-col items-center justify-center"><span class="text-4xl font-black text-teal-700 bg-teal-50 border-2 border-teal-200 px-4 py-1.5 rounded-2xl shadow-xs">${num}</span>${dots}</div>`;
  }
  if (EMOJI_VISUALS[key]) {
    return `<div class="text-6xl leading-none select-none">${EMOJI_VISUALS[key]}</div>`;
  }
  return null;
}

function initPictureQuiz() {
  pictureChecked = false;
  pictureFocusedSlot = 0;
  pictureLoadedAt = Date.now();

  const noteEl = document.getElementById('picture-pool-note');
  const resultEl = document.getElementById('picture-round-result');
  resultEl.classList.add('hidden');
  resultEl.textContent = '';

  const checkBtn = document.getElementById('picture-check-btn');
  checkBtn.classList.remove('hidden');
  checkBtn.disabled = true;
  document.getElementById('picture-next-btn').classList.add('hidden');

  let visualPool = activeWords.filter(w => getWordVisual(w) !== null);
  let usedFallback = false;

  if (visualPool.length < 4 && currentCategory) {
    usedFallback = true;
    const seenIds = new Set(visualPool.map(w => w.id));
    const extraFromCat = currentCategory.words.filter(w => !seenIds.has(w.id) && getWordVisual(w) !== null);
    visualPool = [...visualPool, ...extraFromCat];
  }

  noteEl.classList.toggle('hidden', !usedFallback);

  const shuffledTargets = shuffleArray(visualPool);
  const picked = [];
  const seenWordStr = new Set();

  for (let i = 0; i < shuffledTargets.length; i++) {
    const item = shuffledTargets[i];
    const lw = item._wordLower || item.word.toLowerCase();
    if (!seenWordStr.has(lw)) {
      picked.push(item);
      seenWordStr.add(lw);
    }
    if (picked.length === 4) break;
  }

  pictureItems = picked;
  pictureSlots = new Array(pictureItems.length).fill(null);

  const distractors = [];
  for (let i = 0; i < shuffledTargets.length; i++) {
    const item = shuffledTargets[i];
    const lw = item._wordLower || item.word.toLowerCase();
    if (!seenWordStr.has(lw)) {
      distractors.push(item);
      seenWordStr.add(lw);
    }
    if (distractors.length === 2) break;
  }

  pictureBank = shuffleArray([...pictureItems, ...distractors]).map((item, idx) => ({
    uid: `bank_${idx}_${item.id}`,
    id: item.id,
    word: item.word
  }));

  document.getElementById('picture-total-count').textContent = pictureItems.length;
  renderPictureQuiz();
}

function renderPictureQuiz() {
  const grid = document.getElementById('picture-cards-grid');
  const bankEl = document.getElementById('picture-word-bank');
  const gridFrag = document.createDocumentFragment();
  const bankFrag = document.createDocumentFragment();

  const bankByUid = new Map(pictureBank.map(b => [b.uid, b]));
  let filledCount = 0;

  pictureItems.forEach((item, slotIdx) => {
    const placedUid = pictureSlots[slotIdx];
    const placedChip = placedUid ? bankByUid.get(placedUid) : null;
    if (placedChip) filledCount++;

    const isFocused = !pictureChecked && pictureFocusedSlot === slotIdx;
    const isCorrect = pictureChecked && placedChip && placedChip.id === item.id;
    const isWrong = pictureChecked && (!placedChip || placedChip.id !== item.id);

    const card = document.createElement('div');
    card.className = `rounded-2xl border-2 p-3.5 flex flex-col gap-3 transition ${
      isCorrect ? 'border-emerald-500 bg-emerald-50/50' :
      isWrong ? 'border-rose-400 bg-rose-50/40' :
      isFocused ? 'border-teal-500 bg-teal-50/30 shadow-sm' :
      'border-slate-200 bg-white'
    }`;

    card.ondragover = (e) => {
      if (!pictureChecked) e.preventDefault();
    };
    card.ondrop = (e) => {
      if (pictureChecked) return;
      e.preventDefault();
      const uid = e.dataTransfer.getData('text/plain');
      if (uid) placeWordInSlot(uid, slotIdx);
    };

    const visualHtml = getWordVisual(item) || '<span class="text-4xl">🖼️</span>';
    const slotHtml = placedChip
      ? `
        <button type="button" onclick="onPictureSlotClick(${slotIdx})"
          class="w-full py-2.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-between gap-2 transition ${
            isCorrect ? 'bg-emerald-600 text-white' :
            isWrong ? 'bg-rose-600 text-white' :
            'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
          }">
          <span class="truncate mx-auto">${escapeHtml(placedChip.word)}</span>
          <span>${!pictureChecked || isWrong ? '✕' : '✓'}</span>
        </button>
      `
      : `
        <button type="button" onclick="onPictureSlotClick(${slotIdx})"
          class="w-full py-2.5 px-3 rounded-xl border-2 border-dashed text-xs font-semibold transition ${
            isFocused
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-slate-300 bg-slate-50 text-slate-400 hover:border-teal-400'
          }">
          ${isFocused ? 'กำลังเลือกช่องนี้ — แตะคำด้านล่าง' : 'แตะเลือกช่องนี้'}
        </button>
      `;

    const answerRevealHtml = pictureChecked
      ? `
        <div class="text-xs text-center pt-0.5 flex items-center justify-center gap-1.5 ${isCorrect ? 'text-emerald-700' : 'text-rose-700'} font-semibold">
          <span>${isWrong ? `เฉลย: <b>${escapeHtml(item.word)}</b>` : escapeHtml(item.meaning)}</span>
          <button type="button" class="pic-speak-btn p-1 rounded-lg bg-white/80 hover:bg-white text-blue-600 border border-slate-200 transition" title="ฟังเสียง">
            ${SPEAKER_ICON_SVG}
          </button>
        </div>
      `
      : '';

    card.innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-bold text-slate-400">
        <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">ภาพที่ ${slotIdx + 1}</span>
        ${isFocused ? '<span class="text-teal-600">● รอเติมคำ</span>' : ''}
      </div>
      <div class="h-28 sm:h-32 rounded-xl bg-gradient-to-br from-slate-50 to-teal-50/40 border border-slate-100 flex items-center justify-center p-2">
        ${visualHtml}
      </div>
      ${slotHtml}
      ${answerRevealHtml}
    `;

    const speakBtn = card.querySelector('.pic-speak-btn');
    if (speakBtn) {
      speakBtn.addEventListener('click', () => speakText(item.word, currentCategory.lang, { item, meaning: item.meaning }));
    }

    gridFrag.appendChild(card);
  });

  const usedUids = new Set(pictureSlots.filter(Boolean));
  pictureBank.forEach((chip) => {
    const isUsed = usedUids.has(chip.uid);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = isUsed || pictureChecked;
    btn.draggable = !isUsed && !pictureChecked;
    btn.className = `px-4 py-2.5 rounded-xl font-bold text-sm sm:text-base border-2 transition ${
      isUsed
        ? 'border-slate-200 bg-slate-100 text-slate-300 cursor-default'
        : 'border-teal-200 bg-white hover:border-teal-500 hover:bg-teal-50 text-slate-800 shadow-xs active:scale-95 cursor-pointer'
    }`;
    btn.textContent = chip.word;
    btn.onclick = () => onSelectWordBankChip(chip);
    btn.ondragstart = (e) => e.dataTransfer.setData('text/plain', chip.uid);
    bankFrag.appendChild(btn);
  });

  grid.innerHTML = '';
  bankEl.innerHTML = '';
  grid.appendChild(gridFrag);
  bankEl.appendChild(bankFrag);

  document.getElementById('picture-filled-count').textContent = filledCount;
  document.getElementById('picture-check-btn').disabled = filledCount < pictureItems.length;
}

function onPictureSlotClick(slotIdx) {
  if (pictureChecked) return;
  AudioEngine.click();
  if (pictureSlots[slotIdx] !== null) {
    pictureSlots[slotIdx] = null;
  }
  pictureFocusedSlot = slotIdx;
  renderPictureQuiz();
}

function onSelectWordBankChip(chip) {
  if (pictureChecked) return;
  if (autoSpeak) speakText(chip.word, currentCategory.lang, { item: chip });
  else AudioEngine.click();

  let targetSlot = pictureFocusedSlot;
  if (targetSlot === null || targetSlot < 0 || targetSlot >= pictureSlots.length) {
    targetSlot = pictureSlots.findIndex(s => s === null);
  }
  if (targetSlot === -1) return;

  placeWordInSlot(chip.uid, targetSlot);
}

function placeWordInSlot(uid, slotIdx) {
  pictureSlots = pictureSlots.map(s => (s === uid ? null : s));
  pictureSlots[slotIdx] = uid;

  const nextEmpty = pictureSlots.findIndex(s => s === null);
  pictureFocusedSlot = nextEmpty !== -1 ? nextEmpty : slotIdx;
  renderPictureQuiz();
}

function clearPictureSlots() {
  if (pictureChecked) {
    initPictureQuiz();
    return;
  }
  pictureSlots = new Array(pictureItems.length).fill(null);
  pictureFocusedSlot = 0;
  AudioEngine.click();
  renderPictureQuiz();
}

function checkPictureAnswers() {
  if (pictureChecked) return;
  pictureChecked = true;

  const bankByUid = new Map(pictureBank.map(b => [b.uid, b]));
  let roundCorrect = 0;
  let earnedStars = 0;
  let lostStars = 0;
  const elapsedMs = Date.now() - (pictureLoadedAt || Date.now());
  pictureItems.forEach((item, idx) => {
    const placedUid = pictureSlots[idx];
    const placedChip = placedUid ? bankByUid.get(placedUid) : null;
    const isOk = !!(placedChip && placedChip.id === item.id);
    if (isOk) roundCorrect++;
    const res = recordWordAttempt(item, isOk, { mode: 'picture', elapsedMs });
    if (res.awarded) earnedStars++;
    if (res.deducted) lostStars++;
  });

  pictureScore += roundCorrect;
  document.getElementById('picture-score').textContent = pictureScore;

  const netText = (earnedStars > 0 || lostStars > 0)
    ? ` (${earnedStars > 0 ? `+${earnedStars}⭐` : ''}${earnedStars > 0 && lostStars > 0 ? ' / ' : ''}${lostStars > 0 ? `-${lostStars}⭐` : ''})`
    : '';
  const resEl = document.getElementById('picture-round-result');
  resEl.classList.remove('hidden', 'bg-emerald-100', 'text-emerald-800', 'bg-amber-100', 'text-amber-800');
  if (roundCorrect === pictureItems.length) {
    resEl.classList.add('bg-emerald-100', 'text-emerald-800');
    resEl.textContent = `🎉 ถูกต้องครบทั้ง ${roundCorrect} ภาพ!${netText}`;
    AudioEngine.celebrate();
  } else {
    resEl.classList.add('bg-amber-100', 'text-amber-800');
    resEl.textContent = `ถูก ${roundCorrect} / ${pictureItems.length} ภาพ${netText}`;
    if (roundCorrect > 0) AudioEngine.correct();
    else AudioEngine.wrong();
  }

  document.getElementById('picture-check-btn').classList.add('hidden');
  document.getElementById('picture-next-btn').classList.remove('hidden');
  renderPictureQuiz();
}

// ============================================================================
// MODE 6: เกมจับคู่แผ่นป้าย (Tile Matching Game)
// ============================================================================
function startMatchingGame() {
  selectedMatching = [];
  matchedPairs = 0;
  document.getElementById('matching-matched-count').textContent = '0';

  const pool = shuffleArray(activeWords).slice(0, 6);
  document.getElementById('matching-total-pairs').textContent = pool.length;

  const cards = [];
  pool.forEach(item => {
    cards.push({ id: item.id, type: 'word', text: item.word, lang: currentCategory.lang, item });
    cards.push({ id: item.id, type: 'meaning', text: item.meaning, lang: 'th', item: null });
  });
  matchingCards = shuffleArray(cards);

  const grid = document.getElementById('matching-grid');
  const frag = document.createDocumentFragment();

  matchingCards.forEach((card, index) => {
    const el = document.createElement('div');
    el.className = 'matching-tile h-24 p-3 bg-white border-2 border-slate-200 rounded-2xl flex items-center justify-center text-center font-bold text-sm cursor-pointer hover:border-amber-400 hover:shadow-md transition active:scale-95';
    el.textContent = card.text;
    el.dataset.index = index;
    el.onclick = () => onSelectMatchingTile(card, el);
    frag.appendChild(el);
  });

  grid.innerHTML = '';
  grid.appendChild(frag);
}

function onSelectMatchingTile(card, element) {
  if (element.classList.contains('matched') || element.classList.contains('selected') || selectedMatching.length >= 2) return;

  AudioEngine.click();
  if (card.type === 'word') {
    speakText(card.text, card.lang, { item: card.item });
  }

  element.classList.add('selected', 'border-amber-500', 'bg-amber-50', 'text-amber-900');
  selectedMatching.push({ card, element });

  if (selectedMatching.length === 2) {
    const [first, second] = selectedMatching;
    if (first.card.id === second.card.id && first.card.type !== second.card.type) {
      AudioEngine.correct();
      matchedPairs++;
      document.getElementById('matching-matched-count').textContent = matchedPairs;

      first.element.classList.remove('selected', 'border-amber-500', 'bg-amber-50');
      second.element.classList.remove('selected', 'border-amber-500', 'bg-amber-50');
      first.element.classList.add('matched', 'border-emerald-500', 'bg-emerald-100/60', 'text-emerald-800', 'opacity-60', 'cursor-default');
      second.element.classList.add('matched', 'border-emerald-500', 'bg-emerald-100/60', 'text-emerald-800', 'opacity-60', 'cursor-default');

      selectedMatching = [];
      if (matchedPairs === matchingCards.length / 2) {
        AudioEngine.celebrate();
      }
    } else {
      AudioEngine.wrong();
      first.element.classList.add('border-rose-400', 'bg-rose-50');
      second.element.classList.add('border-rose-400', 'bg-rose-50');

      setTimeout(() => {
        first.element.classList.remove('selected', 'border-amber-500', 'bg-amber-50', 'border-rose-400', 'bg-rose-50', 'text-amber-900');
        second.element.classList.remove('selected', 'border-amber-500', 'bg-amber-50', 'border-rose-400', 'bg-rose-50', 'text-amber-900');
        selectedMatching = [];
      }, 600);
    }
  }
}

// ============================================================================
// MODE 7: ตารางคำศัพท์ทั้งหมด (Full List)
// ============================================================================
function renderTable() {
  const tbody = document.getElementById('vocab-table-body');
  if (!tbody) return;

  const rawQuery = document.getElementById('vocab-search-input')?.value || '';
  const filtered = searchVocabWords(activeWords, rawQuery);

  document.getElementById('table-count-label').textContent = filtered.length;

  const frag = document.createDocumentFragment();
  const lang = currentCategory.lang;

  for (let i = 0; i < filtered.length; i++) {
    const { word: item, idStr } = filtered[i];
    const key = getWordKey(item);
    const isMastered = !!userProgress.mastered[key];
    const wrongCount = userProgress.wrongCounts[key] || 0;
    const statusBadge = isMastered
      ? '<span class="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-700">✓ จำได้</span>'
      : (wrongCount > 0 ? `<span class="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-700">ผิด ${wrongCount}</span>` : '');

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-blue-50/40 transition';
    tr.innerHTML = `
      <td class="py-3 px-4 text-center font-bold text-slate-500 text-xs">
        <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold">#${escapeHtml(idStr)}</span>
      </td>
      <td class="py-3 px-4 font-bold text-slate-800 text-base">${escapeHtml(item.word)}${statusBadge}</td>
      <td class="py-3 px-4 text-indigo-600 font-medium">${item.pronunciation ? `[${escapeHtml(item.pronunciation)}]` : '-'}</td>
      <td class="py-3 px-4 text-slate-600 font-medium">${escapeHtml(item.meaning)}</td>
      <td class="py-3 px-4 text-center">
        <button type="button" class="table-speak-btn p-2 hover:bg-blue-100 rounded-xl text-blue-600 transition" title="ฟังเสียง">
          ${TABLE_SPEAKER_SVG}
        </button>
      </td>
    `;
    tr.querySelector('.table-speak-btn').addEventListener('click', () => speakText(item.word, lang, { item, meaning: item.meaning }));
    frag.appendChild(tr);
  }

  tbody.innerHTML = '';
  tbody.appendChild(frag);
}

const filterVocabTable = debounce(() => {
  renderTable();
}, 100);

// ============================================================================
// Print Worksheet Builder (A4 Printable Handwriting & Exams)
// ============================================================================
function openPrintModal() {
  const modal = document.getElementById('print-modal');
  const countEl = document.getElementById('print-source-count');
  if (countEl) countEl.textContent = activeWords.length;
  modal?.classList.remove('hidden');
  AudioEngine.click();
}

function closePrintModal() {
  document.getElementById('print-modal')?.classList.add('hidden');
}

function generateAndPrintWorksheet() {
  const type = document.getElementById('print-type-select')?.value || 'handwriting';
  const includeKey = !!document.getElementById('print-include-key')?.checked;
  const printArea = document.getElementById('print-area');
  if (!printArea || activeWords.length === 0) return;

  const catTitle = escapeHtml(currentCategory?.title || 'SmartVocab');
  let bodyHtml = '';
  let keyHtml = '';

  if (type === 'handwriting') {
    const items = activeWords.slice(0, 12);
    bodyHtml = `
      <div class="print-sheet">
        <h2 class="print-title">ใบงานคัดลายมือ — ${catTitle}</h2>
        <div class="print-meta">ชื่อ-นามสกุล: _______________________________________ &nbsp; ชั้น: ________ &nbsp; เลขที่: _____</div>
        <div class="print-list">
          ${items.map((w, idx) => `
            <div class="print-trace-row">
              <div class="print-trace-info">
                <strong>${idx + 1}.</strong>
                <span class="print-word">${escapeHtml(w.word)}</span>
                <span class="print-pron">${w.pronunciation ? `[${escapeHtml(w.pronunciation)}]` : ''}</span>
                <span class="print-meaning">= ${escapeHtml(w.meaning)}</span>
              </div>
              <div class="print-lines-box">
                <span class="print-ghost-word">${escapeHtml(w.word)}</span>
                <div class="print-line-top"></div>
                <div class="print-line-mid"></div>
                <div class="print-line-bot"></div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } else if (type === 'connect') {
    const picked = shuffleArray(activeWords).slice(0, Math.min(8, activeWords.length));
    const rightShuffled = shuffleArray(picked);
    bodyHtml = `
      <div class="print-sheet">
        <h2 class="print-title">ใบงานข้อสอบโยงเส้นจับคู่ — ${catTitle}</h2>
        <div class="print-meta">ชื่อ-นามสกุล: _______________________________________ &nbsp; ชั้น: ________ &nbsp; คะแนน: ____ / ${picked.length}</div>
        <p class="print-instr">คำชี้แจง: ให้นักเรียนโยงเส้นจับคู่คำศัพท์ฝั่งซ้ายกับความหมายฝั่งขวาให้ถูกต้อง</p>
        <div class="print-connect-grid">
          <div class="print-connect-col">
            ${picked.map((w, i) => `
              <div class="print-connect-item">
                <span>${i + 1}. <strong>${escapeHtml(w.word)}</strong></span>
                <span class="print-dot"></span>
              </div>
            `).join('')}
          </div>
          <div class="print-connect-col">
            ${rightShuffled.map((w, i) => `
              <div class="print-connect-item print-connect-right">
                <span class="print-dot"></span>
                <span>${String.fromCharCode(65 + i)}. ${escapeHtml(w.meaning)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    if (includeKey) {
      keyHtml = `
        <div class="print-sheet print-page-break">
          <h2 class="print-title">เฉลยข้อสอบโยงเส้น — ${catTitle}</h2>
          <ol class="print-key-list">
            ${picked.map((w, i) => {
              const rIdx = rightShuffled.findIndex(r => r.id === w.id);
              return `<li>ข้อ ${i + 1}. <strong>${escapeHtml(w.word)}</strong> → ${String.fromCharCode(65 + rIdx)}. ${escapeHtml(w.meaning)}</li>`;
            }).join('')}
          </ol>
        </div>
      `;
    }
  } else if (type === 'picture') {
    let visualPool = activeWords.filter(w => getWordVisual(w) !== null);
    if (visualPool.length < 4 && currentCategory) {
      const seen = new Set(visualPool.map(w => w.id));
      visualPool = [...visualPool, ...currentCategory.words.filter(w => !seen.has(w.id) && getWordVisual(w) !== null)];
    }
    const picked = shuffleArray(visualPool).slice(0, Math.min(8, visualPool.length));
    const wordBank = shuffleArray(picked);
    bodyHtml = `
      <div class="print-sheet">
        <h2 class="print-title">ใบงานข้อสอบเลือกคำมาเติมใต้ภาพ — ${catTitle}</h2>
        <div class="print-meta">ชื่อ-นามสกุล: _______________________________________ &nbsp; ชั้น: ________ &nbsp; คะแนน: ____ / ${picked.length}</div>
        <div class="print-word-bank">
          <strong>คลังคำศัพท์:</strong>
          ${wordBank.map(w => `<span class="print-bank-chip">${escapeHtml(w.word)}</span>`).join(' ')}
        </div>
        <div class="print-picture-grid">
          ${picked.map((w, i) => `
            <div class="print-picture-card">
              <div class="print-pic-num">ข้อ ${i + 1}</div>
              <div class="print-pic-art">${getWordVisual(w)}</div>
              <div class="print-pic-blank">_____________________</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    if (includeKey) {
      keyHtml = `
        <div class="print-sheet print-page-break">
          <h2 class="print-title">เฉลยข้อสอบเติมคำใต้ภาพ — ${catTitle}</h2>
          <ol class="print-key-list">
            ${picked.map((w, i) => `<li>ข้อ ${i + 1}. <strong>${escapeHtml(w.word)}</strong> (${escapeHtml(w.meaning)})</li>`).join('')}
          </ol>
        </div>
      `;
    }
  } else {
    const picked = shuffleArray(activeWords).slice(0, Math.min(10, activeWords.length));
    const choiceLabels = ['ก', 'ข', 'ค', 'ง'];
    const questionsData = picked.map(q => {
      const distractors = pickQuizDistractors(q, 3);
      return { q, opts: shuffleArray([q, ...distractors]) };
    });
    bodyHtml = `
      <div class="print-sheet">
        <h2 class="print-title">ใบงานข้อสอบ 4 ตัวเลือก — ${catTitle}</h2>
        <div class="print-meta">ชื่อ-นามสกุล: _______________________________________ &nbsp; ชั้น: ________ &nbsp; คะแนน: ____ / ${picked.length}</div>
        <div class="print-quiz-list">
          ${questionsData.map(({ q, opts }, i) => `
            <div class="print-quiz-item">
              <div><strong>${i + 1}. ${escapeHtml(q.word)}</strong> หมายถึงข้อใด</div>
              <div class="print-quiz-opts">
                ${opts.map((o, oi) => `<span>${choiceLabels[oi]}. ${escapeHtml(o.meaning)}</span>`).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    if (includeKey) {
      keyHtml = `
        <div class="print-sheet print-page-break">
          <h2 class="print-title">เฉลยข้อสอบ 4 ตัวเลือก — ${catTitle}</h2>
          <ol class="print-key-list">
            ${questionsData.map(({ q, opts }, i) => {
              const ansIdx = opts.findIndex(o => o.id === q.id);
              return `<li>ข้อ ${i + 1}. <strong>${choiceLabels[ansIdx]}. ${escapeHtml(q.meaning)}</strong> (${escapeHtml(q.word)})</li>`;
            }).join('')}
          </ol>
        </div>
      `;
    }
  }

  printArea.innerHTML = bodyHtml + keyHtml;
  closePrintModal();
  setTimeout(() => window.print(), 80);
}

// ============================================================================
// Custom Word Lists Manager (localStorage + JSON Import/Export)
// ============================================================================
function loadCustomCategories() {
  try {
    const raw = localStorage.getItem(CUSTOM_VOCAB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        customCategories = parsed.filter(c => c && c.id && c.title && Array.isArray(c.words));
      }
    }
  } catch (_) {
    customCategories = [];
  }
}

function persistCustomCategories() {
  try {
    localStorage.setItem(CUSTOM_VOCAB_STORAGE_KEY, JSON.stringify(customCategories));
  } catch (_) {}
}

function openCustomVocabModal() {
  const select = document.getElementById('custom-target-select');
  if (select) {
    const frag = document.createDocumentFragment();
    const newOpt = document.createElement('option');
    newOpt.value = '__new__';
    newOpt.textContent = '➕ สร้างชุดคำศัพท์ใหม่';
    frag.appendChild(newOpt);

    customCategories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.title;
      frag.appendChild(opt);
    });
    select.innerHTML = '';
    select.appendChild(frag);
    select.value = customCategories.some(c => c.id === currentCategory?.id) ? currentCategory.id : '__new__';
  }
  onSelectCustomTarget();
  document.getElementById('custom-vocab-modal')?.classList.remove('hidden');
  AudioEngine.click();
}

function closeCustomVocabModal() {
  document.getElementById('custom-vocab-modal')?.classList.add('hidden');
}

function onSelectCustomTarget() {
  const targetVal = document.getElementById('custom-target-select')?.value || '__new__';
  const nameInput = document.getElementById('custom-cat-name');
  const langSelect = document.getElementById('custom-cat-lang');
  const textArea = document.getElementById('custom-words-textarea');
  const delBtn = document.getElementById('custom-delete-btn');

  if (targetVal === '__new__') {
    if (nameInput) nameInput.value = '';
    if (langSelect) langSelect.value = 'th';
    if (textArea) textArea.value = '';
    delBtn?.classList.add('hidden');
  } else {
    const found = customCategories.find(c => c.id === targetVal);
    if (found) {
      if (nameInput) nameInput.value = found.title.replace(/^📝\s*/, '');
      if (langSelect) langSelect.value = found.lang || 'th';
      if (textArea) {
        textArea.value = found.words
          .map(w => (w.pronunciation ? `${w.word} | ${w.pronunciation} | ${w.meaning}` : `${w.word} | ${w.meaning}`))
          .join('\n');
      }
      delBtn?.classList.remove('hidden');
    }
  }
}

function parseCustomWordsText(rawText) {
  const lines = (rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const words = [];
  lines.forEach((line, idx) => {
    const parts = line.includes('|')
      ? line.split('|').map(s => s.trim())
      : (line.includes('\t') ? line.split('\t').map(s => s.trim()) : line.split(',').map(s => s.trim()));
    if (parts.length >= 3) {
      words.push({ id: idx + 1, word: parts[0], pronunciation: parts[1], meaning: parts.slice(2).join(', ') });
    } else if (parts.length === 2) {
      words.push({ id: idx + 1, word: parts[0], pronunciation: '', meaning: parts[1] });
    } else if (parts[0]) {
      words.push({ id: idx + 1, word: parts[0], pronunciation: '', meaning: parts[0] });
    }
  });
  return words;
}

function saveCustomCategory() {
  const targetVal = document.getElementById('custom-target-select')?.value || '__new__';
  const rawName = (document.getElementById('custom-cat-name')?.value || '').trim();
  const lang = document.getElementById('custom-cat-lang')?.value || 'th';
  const rawWords = document.getElementById('custom-words-textarea')?.value || '';

  const parsedWords = parseCustomWordsText(rawWords);
  if (parsedWords.length === 0) {
    alert('กรุณากรอกคำศัพท์อย่างน้อย 1 คำครับ');
    return;
  }

  const baseName = rawName || 'ชุดคำศัพท์เพิ่มเอง';
  const title = `📝 ${baseName} (${parsedWords.length} คำ)`;

  let savedId = targetVal;
  if (targetVal === '__new__') {
    savedId = `custom_${Date.now()}`;
    const cat = {
      id: savedId,
      title,
      description: 'ชุดคำศัพท์ที่เพิ่มเอง',
      lang,
      words: parsedWords
    };
    indexCategoryWords(cat);
    customCategories.push(cat);
  } else {
    const idx = customCategories.findIndex(c => c.id === targetVal);
    if (idx !== -1) {
      customCategories[idx].title = title;
      customCategories[idx].lang = lang;
      customCategories[idx].words = parsedWords;
      indexCategoryWords(customCategories[idx]);
    }
  }

  persistCustomCategories();
  closeCustomVocabModal();
  initCategories(savedId);
  populateVoiceSelect();
  AudioEngine.correct();
}

function deleteSelectedCustomCategory() {
  const targetVal = document.getElementById('custom-target-select')?.value;
  if (!targetVal || targetVal === '__new__') return;
  if (!confirm('ต้องการลบชุดคำศัพท์นี้ใช่หรือไม่?')) return;

  customCategories = customCategories.filter(c => c.id !== targetVal);
  persistCustomCategories();
  closeCustomVocabModal();
  initCategories();
  populateVoiceSelect();
  AudioEngine.click();
}

function exportCustomCategories() {
  if (customCategories.length === 0) {
    alert('ยังไม่มีชุดคำศัพท์ที่สร้างเองสำหรับส่งออกครับ');
    return;
  }
  const blob = new Blob([JSON.stringify(customCategories, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'smartvocab-custom-words.json';
  a.click();
  URL.revokeObjectURL(url);
  AudioEngine.click();
}

function importCustomCategories(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || '[]'));
      if (!Array.isArray(data)) throw new Error('Invalid JSON');
      let importedCount = 0;
      data.forEach(c => {
        if (c && c.title && Array.isArray(c.words) && c.words.length > 0) {
          const id = c.id && !customCategories.some(x => x.id === c.id) ? c.id : `custom_${Date.now()}_${importedCount}`;
          const newCat = {
            id,
            title: c.title,
            description: c.description || 'ชุดคำศัพท์นำเข้า',
            lang: c.lang === 'en' ? 'en' : 'th',
            words: c.words.map((w, i) => ({
              id: w.id !== undefined ? w.id : i + 1,
              word: String(w.word || ''),
              pronunciation: String(w.pronunciation || ''),
              meaning: String(w.meaning || '')
            }))
          };
          indexCategoryWords(newCat);
          customCategories.push(newCat);
          importedCount++;
        }
      });
      if (importedCount > 0) {
        persistCustomCategories();
        closeCustomVocabModal();
        initCategories(customCategories[customCategories.length - 1].id);
        populateVoiceSelect();
        AudioEngine.correct();
      } else {
        alert('ไม่พบข้อมูลชุดคำศัพท์ที่ถูกต้องในไฟล์');
      }
    } catch (_) {
      alert('ไฟล์ JSON ไม่ถูกต้องครับ');
    }
    inputEl.value = '';
  };
  reader.readAsText(file);
}
