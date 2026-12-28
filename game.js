/* ==========================================================================
   Тёплые огоньки — маленькая игра-открытка
   Чистый Canvas 2D + Web Audio, без внешних зависимостей.
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Константы и утилиты
     ------------------------------------------------------------------------ */

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeText(value, maxLength = 24) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  function capitalize(value) {
    if (!value) return value;
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function comboMult(combo) {
    if (combo >= 8) return 3;
    if (combo >= 3) return 2;
    return 1;
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.round(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const STAR_COLORS = ['#fff5d8', '#ffe0a0', '#ffc38b', '#ffab9d', '#ffffff'];
  const WISH_COLORS = ['#fff7dc', '#ffe3a0', '#ffc0a8', '#ff9bb4', '#ffffff'];
  const HEART_COLORS = ['#ffb0c2', '#ff8ba8', '#ffd1d9', '#ffe0b4', '#f7e6ff'];
  const CLOUD_COLORS = ['#8a79b8', '#6a589e', '#b4a5dd', '#94aee8', '#5a4a8a'];

  const SKY_PALETTES = [
    {
      sky: [[6, 7, 26], [22, 14, 58], [86, 36, 99], [236, 146, 123]],
      lake: [[189, 106, 124], [62, 30, 96], [8, 9, 30]],
      far: [[128, 64, 124], [62, 31, 96]],
      near: [[41, 22, 74], [14, 10, 34]],
      mist: [255, 177, 150],
      moon: [255, 205, 162],
    },
    {
      sky: [[6, 9, 28], [18, 18, 61], [66, 39, 101], [211, 134, 132]],
      lake: [[153, 93, 126], [47, 30, 92], [7, 9, 31]],
      far: [[99, 68, 130], [48, 36, 98]],
      near: [[31, 24, 72], [11, 11, 34]],
      mist: [203, 174, 194],
      moon: [228, 200, 180],
    },
    {
      sky: [[5, 6, 22], [28, 14, 56], [100, 37, 93], [247, 161, 118]],
      lake: [[198, 108, 119], [59, 28, 93], [7, 8, 29]],
      far: [[135, 60, 102], [62, 29, 86]],
      near: [[43, 21, 66], [13, 8, 30]],
      mist: [255, 186, 150],
      moon: [255, 208, 154],
    },
  ];

  /* Три главы: цели, темп и строки письма */
  const CHAPTERS = [
    {
      numeral: 'первая', name: 'Первый вечер', target: 12, segments: [0, 5],
      starGap: [0.78, 1.02], starSpeed: [150, 188],
      cloudGap: [5.2, 7.2], cloudSpeed: [100, 122],
      wishFirst: 5.2, wishGap: [10, 14],
      goal: 'Собери 12 звёзд',
      quote: 'Среди тысяч огней я всегда узнаю твой — самый тёплый.',
    },
    {
      numeral: 'вторая', name: 'Тихий дождь', target: 16, segments: [5, 11],
      starGap: [0.64, 0.86], starSpeed: [172, 212],
      cloudGap: [2.8, 4.0], cloudSpeed: [112, 138],
      wishFirst: 6.0, wishGap: [9, 13],
      goal: 'Собери 16 звёзд · берегись тучек',
      quote: 'Даже в самую тихую ночь ты умеешь зажечь целое небо.',
    },
    {
      numeral: 'третья', name: 'Целое небо', target: 20, segments: [11, 16],
      starGap: [0.53, 0.74], starSpeed: [192, 236],
      cloudGap: [2.2, 3.1], cloudSpeed: [122, 152],
      wishFirst: 5.0, wishGap: [8, 12],
      goal: 'Собери 20 звёзд · звёзды желаний дают +3',
      quote: 'Моё сердце давно нарисовано вон там, между звёзд. Оно твоё.',
    },
  ];

  const LETTER_PARAGRAPHS = [
    'Ты собрала все звёзды этого неба — и зажгла сердце, которое я рисовал для тебя.',
    'Среди тысяч огней я всегда узнаю твой — самый тёплый. Даже в самую тихую ночь ты зажигаешь целое небо. А моё сердце давно нарисовано вон там, между звёзд. Оно твоё.',
    'Спасибо, что ты есть. Я люблю тебя — не только под звёздами, но и в каждом обычном дне.',
  ];

  /* Точки сердца-созвездия: 16 точек по параметрической кривой сердца */
  const HEART_PTS = Array.from({ length: 16 }, (_, i) => {
    const t = (i / 16) * TAU;
    const rawX = (16 * Math.pow(Math.sin(t), 3)) / 16;
    const rawY = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17;
    return { x: rawX, y: (rawY - 0.15863) / 0.84137 };
  });

  /* ------------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const canvas = $('scene');
  const ctx = canvas.getContext('2d');

  const menuEl = $('menu');
  const startForm = $('startForm');
  const nameInput = $('nameInput');
  const senderInput = $('senderInput');
  const hud = $('hud');
  const hudChapterNum = $('hudChapterNum');
  const hudChapterName = $('hudChapterName');
  const hudCount = $('hudCount');
  const hudTarget = $('hudTarget');
  const hudFill = $('hudFill');
  const hudProgress = $('hudProgress');
  const hudCombo = $('hudCombo');
  const hudComboMult = $('hudComboMult');
  const soundBtn = $('soundBtn');
  const pauseBtn = $('pauseBtn');
  const controlTip = $('controlTip');
  const introEl = $('intro');
  const introKicker = $('introKicker');
  const introTitle = $('introTitle');
  const introGoal = $('introGoal');
  const chapterOverlay = $('chapterOverlay');
  const chapterKicker = $('chapterKicker');
  const chapterQuote = $('chapterQuote');
  const chapterStarsLabel = $('chapterStarsLabel');
  const nextChapterBtn = $('nextChapterBtn');
  const pauseOverlay = $('pauseOverlay');
  const resumeBtn = $('resumeBtn');
  const restartBtn = $('restartBtn');
  const menuBtn = $('menuBtn');
  const pauseSoundBtn = $('pauseSoundBtn');
  const finalOverlay = $('finalOverlay');
  const letterTitle = $('letterTitle');
  const letterGreeting = $('letterGreeting');
  const letterSign = $('letterSign');
  const statStars = $('statStars');
  const statCombo = $('statCombo');
  const statTime = $('statTime');
  const againBtn = $('againBtn');
  const shareBtn = $('shareBtn');
  const shareLabel = $('shareLabel');
  const skyBtn = $('skyBtn');
  const openLetterBtn = $('openLetterBtn');
  const toastEl = $('toast');
  const liveStatus = $('liveStatus');

  /* ------------------------------------------------------------------------
     Состояние
     ------------------------------------------------------------------------ */

  const state = {
    screen: 'menu', // menu | playing | paused | transition | final | final-view
    chapter: 0,
    target: CHAPTERS[0].target,
    progress: 0,
    collected: 0,
    combo: 0,
    bestCombo: 0,
    elapsed: 0,
    chapterTime: 0,
    dim: 0,
    magnet: 0,
    shake: 0,
    heartBurst: 0,
    items: [],
    particles: [],
    ripples: [],
    floaters: [],
    ambient: [],
    meteors: [],
    spawn: { star: 0.55, cloud: 3, wish: 5.2 },
    name: '',
    sender: '',
    holdTimer: 0,
    holdAction: null,
    tipTimer: 0,
    fireworkTimer: 1.2,
    dropTimer: 2.2,
    meteorTimer: 3.5,
  };

  const boat = { x: 0, targetX: 0, vx: 0, phase: 1.7, glow: 1, minX: 56, maxX: 1384 };
  const keys = { left: false, right: false };

  let W = 0;
  let H = 0;
  let DPR = 1;
  let horizon = 0;
  let worldT = 0;
  let lastTs = 0;
  let introTimer = null;
  let toastTimer = null;
  let shareLabelTimer = null;
  let resizeRaf = 0;

  const layout = {
    moon: { x: 0, y: 0, r: 60 },
    heart: { x: 0, y: 0, s: 110 },
    boatScale: 1,
    boatBaseX: 0,
  };

  let staticStars = [];
  let skyClusters = [];
  let hillsFar = [];
  let hillsNear = [];
  let farPines = [];
  let pines = [];
  let fireflies = [];
  let lakeLines = [];
  let lakeStars = [];
  let rainDrops = [];
  let reeds = [];

  /* ------------------------------------------------------------------------
     Звук: мягкие синтезированные колокольчики и колыбельная на Web Audio
     ------------------------------------------------------------------------ */

  const audio = (() => {
    let ctxA = null;
    let master = null;
    let sfxBus = null;
    let musicBus = null;
    let delay = null;
    let delayFb = null;
    let delayWet = null;
    let timer = null;
    let enabled = true;
    let musicOn = false;
    let ducked = false;
    let nextBar = 0;
    let barIndex = 0;

    try { enabled = localStorage.getItem('warm-lights-sound') !== '0'; } catch (_) { enabled = true; }

    const CHORDS = [
      [130.81, 196.0, 329.63, 392.0],
      [110.0, 164.81, 261.63, 329.63],
      [87.31, 130.81, 220.0, 329.63],
      [98.0, 146.83, 246.94, 392.0],
    ];
    const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

    function ensure() {
      if (ctxA) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctxA = new AC();
        master = ctxA.createGain();
        master.gain.value = enabled ? 0.85 : 0.0001;
        master.connect(ctxA.destination);
        sfxBus = ctxA.createGain();
        sfxBus.gain.value = 1;
        sfxBus.connect(master);
        musicBus = ctxA.createGain();
        musicBus.gain.value = 1;
        musicBus.connect(master);
        delay = ctxA.createDelay(1);
        delay.delayTime.value = 0.34;
        delayFb = ctxA.createGain();
        delayFb.gain.value = 0.26;
        delayWet = ctxA.createGain();
        delayWet.gain.value = 0.32;
        delay.connect(delayFb);
        delayFb.connect(delay);
        delay.connect(delayWet);
        delayWet.connect(master);
        timer = setInterval(schedule, 250);
      } catch (_) {
        ctxA = null;
        return false;
      }
      return true;
    }

    function saveEnabled() {
      try { localStorage.setItem('warm-lights-sound', enabled ? '1' : '0'); } catch (_) { /* ignore */ }
    }

    function tone({ freq, dur = 0.6, type = 'sine', vol = 0.08, when = 0, attack = 0.012, send = 0, toMusic = false, glideTo = null }) {
      if (!ctxA || !enabled) return;
      const t0 = Math.max(ctxA.currentTime, when || ctxA.currentTime);
      try {
        const osc = ctxA.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
        const g = ctxA.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t0 + Math.max(0.008, attack));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(toMusic ? musicBus : sfxBus);
        if (send > 0 && delay) {
          const sg = ctxA.createGain();
          sg.gain.value = send;
          g.connect(sg);
          sg.connect(delay);
        }
        osc.start(t0);
        osc.stop(t0 + dur + 0.06);
      } catch (_) { /* звук не критичен для игры */ }
    }

    function schedule() {
      if (!ctxA || !enabled || !musicOn || ducked || ctxA.state !== 'running' || document.hidden) return;
      const now = ctxA.currentTime;
      if (nextBar < now - 0.4) nextBar = now + 0.08;
      let guard = 0;
      while (nextBar < now + 0.45 && guard++ < 4) {
        const chord = CHORDS[barIndex % CHORDS.length];
        chord.forEach((f, i) => {
          tone({ freq: f, dur: 5.4, type: i === 0 ? 'sine' : 'triangle', vol: i === 0 ? 0.03 : 0.017, when: nextBar, attack: 1.3, send: 0.16, toMusic: true });
        });
        for (let s = 0; s < 4; s++) {
          if (Math.random() < 0.52) {
            const f = MELODY[Math.floor(Math.random() * MELODY.length)];
            const when = nextBar + 0.15 + s * 0.7;
            tone({ freq: f, dur: 1.5, type: 'sine', vol: 0.044, when, attack: 0.02, send: 0.55, toMusic: true });
            if (Math.random() < 0.32) tone({ freq: f * 2, dur: 0.9, type: 'sine', vol: 0.013, when, attack: 0.015, send: 0.4, toMusic: true });
          }
        }
        nextBar += 2.8;
        barIndex += 1;
      }
    }

    function unlock() {
      if (!ensure()) return;
      if (ctxA.state === 'suspended') ctxA.resume().catch(() => {});
    }

    return {
      unlock,
      isEnabled: () => enabled,
      setEnabled(value) {
        enabled = !!value;
        saveEnabled();
        if (ensure()) {
          const now = ctxA.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setTargetAtTime(enabled ? 0.85 : 0.0001, now, 0.035);
          if (enabled && ctxA.state === 'suspended') ctxA.resume().catch(() => {});
        }
        return enabled;
      },
      setMusic(on) {
        musicOn = !!on;
        if (!on || !ensure()) return;
        if (ctxA.state === 'suspended') ctxA.resume().catch(() => {});
        if (nextBar < ctxA.currentTime - 0.3 || nextBar === 0) nextBar = ctxA.currentTime + 0.12;
        schedule();
      },
      duck(on) {
        ducked = !!on;
        if (!ctxA) return;
        const now = ctxA.currentTime;
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setTargetAtTime(on ? 0.2 : 1, now, 0.09);
        if (!on) schedule();
      },
      click() {
        if (!ctxA || !enabled) return;
        const now = ctxA.currentTime;
        tone({ freq: 740, dur: 0.09, type: 'sine', vol: 0.035, when: now });
        tone({ freq: 1110, dur: 0.12, type: 'sine', vol: 0.022, when: now + 0.035 });
      },
      chime(step) {
        if (!ctxA || !enabled) return;
        const seq = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
        const idx = (Math.max(1, step) - 1) % seq.length;
        const octave = Math.floor((Math.max(1, step) - 1) / seq.length);
        const f = seq[idx] * (octave % 2 === 0 ? 1 : 2);
        tone({ freq: f, dur: 0.85, type: 'sine', vol: 0.075, send: 0.4 });
        tone({ freq: f * 2, dur: 0.42, type: 'triangle', vol: 0.017, send: 0.25 });
      },
      magic() {
        if (!ctxA || !enabled) return;
        const now = ctxA.currentTime;
        [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
          tone({ freq: f, dur: 0.9, type: 'sine', vol: 0.07, when: now + i * 0.07, send: 0.55 });
          tone({ freq: f * 1.5, dur: 0.5, type: 'sine', vol: 0.02, when: now + i * 0.07, send: 0.3 });
        });
      },
      success() {
        if (!ctxA || !enabled) return;
        const now = ctxA.currentTime;
        [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
          tone({ freq: f, dur: 1.25, type: 'sine', vol: 0.06, when: now + i * 0.1, send: 0.5 });
        });
        tone({ freq: 261.63, dur: 2.2, type: 'sine', vol: 0.04, when: now, attack: 0.25, send: 0.15 });
      },
      fanfare() {
        if (!ctxA || !enabled) return;
        const now = ctxA.currentTime;
        [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
          tone({ freq: f, dur: 1.7, type: 'sine', vol: 0.065, when: now + i * 0.095, send: 0.55 });
          if (i > 2) tone({ freq: f * 0.5, dur: 1.4, type: 'triangle', vol: 0.025, when: now + i * 0.095, send: 0.3 });
        });
        [261.63, 329.63, 392.0].forEach((f) => tone({ freq: f, dur: 3.6, type: 'sine', vol: 0.032, when: now, attack: 0.5, send: 0.2 }));
      },
      thud() {
        if (!ctxA || !enabled) return;
        const now = ctxA.currentTime;
        tone({ freq: 170, dur: 0.34, type: 'sine', vol: 0.15, when: now, glideTo: 58, attack: 0.01 });
        tone({ freq: 280, dur: 0.18, type: 'triangle', vol: 0.035, when: now, glideTo: 140 });
      },
    };
  })();

  /* ------------------------------------------------------------------------
     Пути и фигуры
     ------------------------------------------------------------------------ */

  function starPath(c, x, y, R, r, points = 5, rot = -Math.PI / 2) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 === 0 ? R : r;
      const a = rot + (i * Math.PI) / points;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }

  function sparkPath(c, x, y, r, rot = 0) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.2;
      const a = rot + (i * Math.PI) / 4 - Math.PI / 2;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }

  function heartPath(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * 0.9);
    c.bezierCurveTo(x - s * 1.3, y - s * 0.05, x - s * 0.8, y - s * 1.05, x, y - s * 0.4);
    c.bezierCurveTo(x + s * 0.8, y - s * 1.05, x + s * 1.3, y - s * 0.05, x, y + s * 0.9);
    c.closePath();
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
    c.closePath();
  }

  /* ------------------------------------------------------------------------
     Размеры и генерация фона
     ------------------------------------------------------------------------ */

  function speedScale() {
    return clamp(H / 900, 0.78, 1.08);
  }

  function currentPalette() {
    return SKY_PALETTES[clamp(state.chapter, 0, SKY_PALETTES.length - 1)];
  }

  function isHeartComplete() {
    return state.screen !== 'menu' && state.chapter === CHAPTERS.length - 1 && state.progress >= state.target;
  }

  function computeLayout() {
    const mobile = W < 700;
    horizon = Math.round(H * 0.8);
    layout.moon = {
      x: W * (mobile ? 0.8 : 0.835),
      y: horizon * (mobile ? 0.185 : 0.24),
      r: mobile ? clamp(W * 0.085, 26, 40) : clamp(W * 0.05, 46, 74),
    };
    layout.heart = {
      x: W * 0.5,
      y: horizon * (mobile ? 0.36 : 0.4),
      s: mobile ? clamp(W * 0.235, 70, 112) : clamp(W * 0.096, 96, 138),
    };
    layout.boatScale = mobile ? clamp(W / 430, 0.78, 0.94) : clamp(W / 1440, 0.94, 1.08);
    layout.boatBaseX = mobile ? W * 0.5 : W * 0.71;
    const margin = 60 * layout.boatScale;
    boat.minX = margin;
    boat.maxX = W - margin;
    if (!boat.x) {
      boat.x = clamp(layout.boatBaseX, boat.minX, boat.maxX);
      boat.targetX = boat.x;
    }
    boat.x = clamp(boat.x, boat.minX, boat.maxX);
    boat.targetX = clamp(boat.targetX, boat.minX, boat.maxX);
  }

  function sampleHill(points, x) {
    if (!points.length) return horizon;
    const step = W / (points.length - 1);
    const fi = clamp(x / step, 0, points.length - 1);
    const i = Math.floor(fi);
    const j = Math.min(points.length - 1, i + 1);
    return lerp(points[i].y, points[j].y, fi - i);
  }

  function buildScenery() {
    const rng = mulberry32(20260214);
    const mobile = W < 700;

    /* Звёздное небо */
    const starCount = clamp(Math.round((W * H) / 6400), 64, 230);
    staticStars = Array.from({ length: starCount }, () => {
      const r = 0.45 + Math.pow(rng(), 2.1) * 1.45;
      return {
        x: rng() * W,
        y: 8 + rng() * (horizon - 26),
        r,
        a: 0.3 + rng() * 0.58,
        sp: 0.5 + rng() * 1.7,
        ph: rng() * TAU,
        big: r > 1.45 && rng() > 0.45,
        warm: rng() > 0.68,
      };
    });

    /* Пара декоративных созвездий на заднем плане */
    skyClusters = [];
    if (!mobile) {
      skyClusters.push({
        pts: [
          [0.565, 0.1], [0.605, 0.155], [0.648, 0.125], [0.69, 0.2], [0.655, 0.275],
        ].map(([fx, fy]) => ({ x: W * fx, y: horizon * fy })),
        links: [[0, 1], [1, 2], [2, 3], [3, 4]],
      });
      skyClusters.push({
        pts: [
          [0.085, 0.15], [0.135, 0.1], [0.185, 0.17], [0.235, 0.12], [0.275, 0.2],
        ].map(([fx, fy]) => ({ x: W * fx, y: horizon * fy })),
        links: [[0, 1], [1, 2], [2, 3], [3, 4]],
      });
    }

    /* Холмы */
    const farBase = clamp(H * 0.068, 34, 78);
    const nearBase = clamp(H * 0.044, 20, 46);
    const ph1 = rng() * TAU;
    const ph2 = rng() * TAU;
    const ph3 = rng() * TAU;
    const ph4 = rng() * TAU;
    const ph5 = rng() * TAU;
    const farFn = (x) => horizon - farBase * (
      0.3 + 0.34 * (0.5 + 0.5 * Math.sin(x * 0.0045 + ph1)) +
      0.22 * (0.5 + 0.5 * Math.sin(x * 0.011 + ph2)) +
      0.12 * (0.5 + 0.5 * Math.sin(x * 0.022 + ph3))
    );
    const nearFn = (x) => horizon - nearBase * (
      0.22 + 0.46 * (0.5 + 0.5 * Math.sin(x * 0.0062 + ph4)) +
      0.26 * (0.5 + 0.5 * Math.sin(x * 0.0019 + ph5))
    );
    hillsFar = [];
    hillsNear = [];
    const step = 12;
    for (let x = 0; x <= W; x += step) {
      hillsFar.push({ x, y: farFn(x) });
      hillsNear.push({ x, y: nearFn(x) });
    }
    if (hillsFar[hillsFar.length - 1].x < W) {
      hillsFar.push({ x: W, y: farFn(W) });
      hillsNear.push({ x: W, y: nearFn(W) });
    }

    /* Деревья на холмах */
    farPines = [];
    const farTreeCount = mobile ? 4 : 7;
    for (let i = 0; i < farTreeCount; i++) {
      const x = rand(0, W);
      const h = rand(11, 19) * clamp(H / 900, 0.8, 1.1);
      farPines.push({ x, baseY: farFn(x) + 2, h, w: h * 0.42 });
    }
    pines = [];
    const treeCount = mobile ? 7 : 13;
    for (let i = 0; i < treeCount; i++) {
      const left = i % 2 === 0;
      const t = Math.pow(rng(), 1.35);
      const x = left ? t * W * 0.145 : W - t * W * 0.145;
      const h = (24 + rng() * 22) * clamp(H / 900, 0.8, 1.12);
      pines.push({ x, baseY: sampleHill(hillsNear, x) + 3, h, w: h * 0.44 });
    }

    /* Светлячки у берега */
    fireflies = Array.from({ length: mobile ? 8 : 16 }, () => ({
      x: rand(8, W - 8),
      y: horizon - rand(8, clamp(H * 0.16, 56, 130)),
      r: rand(1.2, 2.2),
      ph: rand(0, TAU),
      sp: rand(0.22, 0.55),
      amp: rand(8, 26) * (mobile ? 0.7 : 1),
      warm: rng() > 0.35,
    }));

    /* Дорожки на воде */
    lakeLines = Array.from({ length: mobile ? 18 : 28 }, (_, i) => ({
      yFrac: 0.035 + Math.pow(i / (mobile ? 17 : 27), 1.25) * 0.93,
      x: rng() * (W + 200),
      len: rand(24, 100) * (mobile ? 0.75 : 1),
      amp: rand(2, 7),
      sp: rand(5, 13),
      a: rand(0.035, 0.1),
    }));

    lakeStars = Array.from({ length: mobile ? 16 : 30 }, () => ({
      x: rng() * W,
      yFrac: rand(0.035, 0.9),
      r: rand(0.6, 1.5),
      ph: rand(0, TAU),
      sp: rand(0.8, 2.2),
      warm: rng() > 0.55,
    }));

    rainDrops = Array.from({ length: mobile ? 34 : 56 }, () => ({
      x: rng() * (W + 120),
      y: rng() * (H + 80),
      sp: rand(480, 760),
      len: rand(10, 22),
      a: rand(0.05, 0.13),
    }));

    /* Камыши на переднем плане */
    reeds = [];
    const reedClusters = mobile ? 5 : 8;
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < reedClusters; i++) {
        const edgeT = Math.pow(rng(), 1.5);
        const x = side === 0 ? 4 + edgeT * W * 0.075 : W - 4 - edgeT * W * 0.075;
        const h = clamp(H * 0.17, 62, 150) * (0.55 + rng() * 0.55);
        reeds.push({ x, h, lean: rand(5, 16) * (side === 0 ? 1 : -1), ph: rand(0, TAU), w: rand(1.3, 2.6), cattail: rng() > 0.55 });
      }
    }
    reeds.sort((a, b) => a.h - b.h);
  }

  function resizeCanvas() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxPixels = 4_300_000;
    if (W * H * dpr * dpr > maxPixels) dpr = Math.max(1, Math.sqrt(maxPixels / (W * H)));
    DPR = dpr;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    computeLayout();
    buildScenery();
    for (const it of state.items) it.x = clamp(it.x, 16, W - 16);
    for (const a of state.ambient) { a.baseX = clamp(a.baseX, 20, W - 20); a.x = clamp(a.x, 16, W - 16); }
    for (const p of state.particles) { p.x = clamp(p.x, 0, W); p.y = clamp(p.y, 0, H); }
  }

  /* ------------------------------------------------------------------------
     Отрисовка сцены
     ------------------------------------------------------------------------ */

  function drawSky(t) {
    const pal = currentPalette();

    let g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, rgb(pal.sky[0]));
    g.addColorStop(0.44, rgb(pal.sky[1]));
    g.addColorStop(0.78, rgb(pal.sky[2]));
    g.addColorStop(1, rgb(pal.sky[3]));
    ctx.fillStyle = g;
    ctx.fillRect(-24, -24, W + 48, horizon + 26);

    /* Тёплое свечение у горизонта */
    g = ctx.createRadialGradient(W * 0.58, horizon, 8, W * 0.58, horizon, Math.max(W * 0.62, 420));
    g.addColorStop(0, rgb(pal.moon, 0.3));
    g.addColorStop(0.34, rgb(pal.moon, 0.12));
    g.addColorStop(1, rgb(pal.moon, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-24, -24, W + 48, horizon + 26);

    /* Цветные туманности */
    g = ctx.createRadialGradient(W * 0.23, horizon * 0.38, 10, W * 0.23, horizon * 0.38, Math.max(W * 0.42, 300));
    g.addColorStop(0, 'rgba(147,98,224,0.16)');
    g.addColorStop(0.55, 'rgba(98,62,180,0.06)');
    g.addColorStop(1, 'rgba(98,62,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, horizon);
    g = ctx.createRadialGradient(W * 0.64, horizon * 0.62, 10, W * 0.64, horizon * 0.62, Math.max(W * 0.36, 260));
    g.addColorStop(0, 'rgba(255,120,150,0.1)');
    g.addColorStop(1, 'rgba(255,120,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, horizon);

    /* Звёзды */
    ctx.save();
    for (const s of staticStars) {
      const a = s.a * (0.62 + 0.38 * Math.sin(t * s.sp + s.ph));
      if (a <= 0.02) continue;
      const col = s.warm ? [255, 230, 196] : [228, 236, 255];
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = rgb(col);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
      if (s.big) {
        ctx.strokeStyle = rgb(col, Math.min(1, a * 0.65));
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s.x - s.r * 3.6, s.y);
        ctx.lineTo(s.x + s.r * 3.6, s.y);
        ctx.moveTo(s.x, s.y - s.r * 3.6);
        ctx.lineTo(s.x, s.y + s.r * 3.6);
        ctx.stroke();
      }
    }
    ctx.restore();

    /* Декоративные созвездия */
    ctx.save();
    for (let ci = 0; ci < skyClusters.length; ci++) {
      const c = skyClusters[ci];
      const twinkle = 0.75 + 0.25 * Math.sin(t * 0.7 + ci * 2.1);
      ctx.strokeStyle = `rgba(255,226,200,${0.15 * twinkle})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [a, b] of c.links) {
        ctx.moveTo(c.pts[a].x, c.pts[a].y);
        ctx.lineTo(c.pts[b].x, c.pts[b].y);
      }
      ctx.stroke();
      for (let i = 0; i < c.pts.length; i++) {
        const p = c.pts[i];
        const pulse = 0.55 + 0.3 * Math.sin(t * 1.1 + i * 1.7 + ci);
        ctx.fillStyle = `rgba(255,236,210,${0.55 + 0.25 * pulse})`;
        sparkPath(ctx, p.x, p.y, 2.6 + pulse * 1.2, 0);
        ctx.fill();
      }
    }
    ctx.restore();

    /* Падающие звёзды */
    for (const m of state.meteors) {
      if (m.life <= 0) continue;
      const k = clamp(m.life / m.maxLife, 0, 1);
      const fade = Math.min(1, k * 2.4);
      const tailX = m.x - m.vx * 0.15;
      const tailY = m.y - m.vy * 0.15;
      const mg = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      mg.addColorStop(0, `rgba(255,250,236,${0.95 * fade})`);
      mg.addColorStop(0.3, `rgba(255,214,170,${0.5 * fade})`);
      mg.addColorStop(1, 'rgba(255,200,160,0)');
      ctx.save();
      ctx.strokeStyle = mg;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,252,240,${fade})`;
      sparkPath(ctx, m.x, m.y, 4 + 2 * fade, 0);
      ctx.fill();
      ctx.restore();
    }

    drawMoon(t, pal);
  }

  function drawMoon(t, pal) {
    const { x, y, r } = layout.moon;
    ctx.save();

    let g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 4.4);
    g.addColorStop(0, rgb(pal.moon, 0.34));
    g.addColorStop(0.22, rgb(pal.moon, 0.15));
    g.addColorStop(0.55, rgb(pal.moon, 0.045));
    g.addColorStop(1, rgb(pal.moon, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 4.4, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgb(pal.moon, 0.13 + 0.04 * Math.sin(t * 0.6));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.72, 0, TAU);
    ctx.stroke();

    g = ctx.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.08, x, y, r * 1.02);
    g.addColorStop(0, '#fffcf4');
    g.addColorStop(0.48, '#ffeed7');
    g.addColorStop(1, '#ffc6a4');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    const craters = [
      [-0.3, -0.24, 0.17], [0.2, -0.42, 0.1], [0.34, 0.16, 0.2],
      [-0.1, 0.4, 0.12], [-0.5, 0.18, 0.09], [0.08, -0.02, 0.07], [0.46, -0.2, 0.07],
    ];
    for (const [cx, cy, cr] of craters) {
      const cg = ctx.createRadialGradient(
        x + cx * r - cr * r * 0.3, y + cy * r - cr * r * 0.3, cr * r * 0.1,
        x + cx * r, y + cy * r, cr * r
      );
      cg.addColorStop(0, 'rgba(200,134,116,0.2)');
      cg.addColorStop(0.7, 'rgba(200,134,116,0.09)');
      cg.addColorStop(1, 'rgba(200,134,116,0.02)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x + cx * r, y + cy * r, cr * r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,248,234,0.6)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r - 0.6, Math.PI * 0.92, Math.PI * 1.86);
    ctx.stroke();
    ctx.restore();
  }

  function drawPine(x, baseY, h, w, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x - w * 0.06, baseY - h * 0.28, w * 0.12, h * 0.28);
    for (let k = 0; k < 3; k++) {
      const top = baseY - h + k * h * 0.22;
      const bottom = baseY - h * 0.22 + k * h * 0.17;
      const half = w * (0.55 + k * 0.25);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, bottom);
      ctx.lineTo(x - half, bottom);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHills(t) {
    const pal = currentPalette();
    const farG = ctx.createLinearGradient(0, horizon - clamp(H * 0.09, 34, 96), 0, horizon);
    farG.addColorStop(0, rgb(pal.far[0]));
    farG.addColorStop(1, rgb(pal.far[1]));
    ctx.beginPath();
    ctx.moveTo(0, horizon + 4);
    for (const p of hillsFar) ctx.lineTo(p.x, p.y);
    ctx.lineTo(W, horizon + 4);
    ctx.closePath();
    ctx.fillStyle = farG;
    ctx.fill();
    for (const p of farPines) drawPine(p.x, p.baseY, p.h, p.w, rgb(pal.far[1]));

    const nearG = ctx.createLinearGradient(0, horizon - clamp(H * 0.055, 22, 54), 0, horizon + 4);
    nearG.addColorStop(0, rgb(pal.near[0]));
    nearG.addColorStop(1, rgb(pal.near[1]));
    ctx.beginPath();
    ctx.moveTo(0, horizon + 5);
    for (const p of hillsNear) ctx.lineTo(p.x, p.y);
    ctx.lineTo(W, horizon + 5);
    ctx.closePath();
    ctx.fillStyle = nearG;
    ctx.fill();
    for (const p of pines) drawPine(p.x, p.baseY, p.h, p.w, rgb(pal.near[1]));

    /* Тонкий световой контур дальних холмов */
    ctx.strokeStyle = rgb(pal.mist, 0.13);
    ctx.lineWidth = 1;
    ctx.beginPath();
    hillsNear.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    /* Светлячки */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of fireflies) {
      const fx = f.x + Math.sin(t * f.sp + f.ph) * f.amp;
      const fy = f.y + Math.cos(t * f.sp * 0.7 + f.ph * 1.3) * f.amp * 0.35;
      const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * f.sp * 3.4 + f.ph));
      const col = f.warm ? [255, 224, 150] : [190, 220, 255];
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, f.r * 6);
      fg.addColorStop(0, rgb(col, a));
      fg.addColorStop(0.3, rgb(col, a * 0.45));
      fg.addColorStop(1, rgb(col, 0));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, f.r * 6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLake(t) {
    const pal = currentPalette();
    const lakeH = H - horizon;
    let g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, rgb(pal.lake[0]));
    g.addColorStop(0.24, rgb(pal.lake[1]));
    g.addColorStop(0.72, rgb(pal.lake[1]));
    g.addColorStop(1, rgb(pal.lake[2]));
    ctx.fillStyle = g;
    ctx.fillRect(-24, horizon, W + 48, lakeH + 26);

    /* Тонкая линия у кромки воды */
    ctx.fillStyle = rgb(pal.moon, 0.26);
    ctx.fillRect(0, horizon - 0.5, W, 1.4);

    /* Медленные волны */
    ctx.save();
    ctx.lineCap = 'round';
    for (const l of lakeLines) {
      const y = horizon + l.yFrac * lakeH;
      const span = W + l.len * 2 + 40;
      const x = (((l.x + t * l.sp) % span) + span) % span - l.len - 20;
      ctx.strokeStyle = `rgba(255,232,214,${l.a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + l.len * 0.5, y + Math.sin(t * 0.8 + l.yFrac * 34) * l.amp, x + l.len, y);
      ctx.stroke();
    }
    ctx.restore();

    /* Отражённые звёзды */
    for (const s of lakeStars) {
      const y = horizon + s.yFrac * lakeH;
      const a = (0.32 + 0.34 * Math.sin(t * s.sp + s.ph)) * (1 - s.yFrac * 0.55);
      if (a <= 0.01) continue;
      ctx.fillStyle = rgb(s.warm ? [255, 226, 190] : [216, 226, 255], Math.max(0, a));
      ctx.fillRect(s.x + Math.sin(t * 0.5 + s.ph) * 4, y, s.r * 2.4, 1.3);
    }

    /* Туман над водой */
    g = ctx.createLinearGradient(0, horizon - 46, 0, horizon + 46);
    g.addColorStop(0, rgb(pal.mist, 0));
    g.addColorStop(0.52, rgb(pal.mist, 0.25));
    g.addColorStop(1, rgb(pal.mist, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon - 46, W, 92);

    /* Лунная дорожка */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mx = layout.moon.x;
    const mr = layout.moon.r;
    for (let i = 0; i < 24; i++) {
      const k = i / 23;
      const y = horizon + 7 + k * (lakeH - 18);
      const width = mr * (1.35 - k * 0.42) * (0.55 + 0.45 * Math.abs(Math.sin(t * 1.35 + i * 1.29 + Math.sin(t * 0.5 + i * 0.7) * 0.9)));
      const a = (1 - k * 0.88) * 0.3 * (0.65 + 0.35 * Math.sin(t * 1.8 + i * 1.7));
      if (a <= 0.005) continue;
      ctx.fillStyle = rgb(pal.moon, a);
      ctx.beginPath();
      ctx.ellipse(mx + Math.sin(t * 0.6 + i * 0.85) * mr * 0.18, y, Math.max(2, width), Math.max(1, 2.4 * (1 - k * 0.45)), 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    drawRipples();
  }

  function drawRipples() {
    for (const r of state.ripples) {
      const k = 1 - r.life / r.maxLife;
      const rx = 8 + r.width * easeOutCubic(k);
      ctx.save();
      ctx.strokeStyle = rgb(r.color, (1 - k) * 0.5);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rx, rx * 0.26, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgb(r.color, (1 - k) * 0.24);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rx * 0.62, rx * 0.16, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRain(t) {
    if (state.chapter !== 1) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.05;
    for (const d of rainDrops) {
      const span = H + 100;
      const y = ((d.y + t * d.sp) % span) - 40;
      const x = (((d.x - t * d.sp * 0.22) % (W + 140)) + (W + 140)) % (W + 140) - 70;
      ctx.strokeStyle = `rgba(208,218,255,${d.a})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.len * 0.24, y + d.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawReeds(t) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of reeds) {
      const sway = Math.sin(t * 0.8 + r.ph) * r.lean;
      const tipX = r.x + sway;
      const tipY = H + 8 - r.h;
      ctx.strokeStyle = 'rgba(8,7,26,0.82)';
      ctx.lineWidth = r.w;
      ctx.beginPath();
      ctx.moveTo(r.x, H + 8);
      ctx.quadraticCurveTo(r.x + sway * 0.25, H + 8 - r.h * 0.55, tipX, tipY);
      ctx.stroke();
      if (r.cattail) {
        ctx.save();
        ctx.translate(tipX, tipY + r.h * 0.14);
        ctx.rotate(Math.atan2(sway * 0.35, -r.h) + 0.06);
        ctx.fillStyle = 'rgba(8,7,26,0.88)';
        ctx.beginPath();
        ctx.ellipse(0, 0, r.w * 2.1, r.h * 0.075, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawConstellation(t) {
    const complete = isHeartComplete();
    const cfg = CHAPTERS[state.chapter];
    const cx = layout.heart.x;
    const cy = layout.heart.y;
    const S = layout.heart.s;
    const segStart = cfg.segments[0];
    const segEnd = cfg.segments[1];
    const within = cfg.target > 0 ? clamp(state.progress / cfg.target, 0, 1) : 0;
    const litTotal = segStart + (segEnd - segStart) * within;
    const pulse = 1 + 0.045 * state.heartBurst + (complete ? 0.018 * Math.sin(t * 1.7) : 0);
    const pts = HEART_PTS.map((p) => ({ x: p.x * S, y: p.y * S * 0.98 }));

    ctx.save();
    ctx.translate(cx, cy);

    if (complete) {
      const halo = ctx.createRadialGradient(0, 0, S * 0.2, 0, 0, S * 2.05);
      halo.addColorStop(0, 'rgba(255,166,150,0.2)');
      halo.addColorStop(0.5, 'rgba(255,130,150,0.08)');
      halo.addColorStop(1, 'rgba(255,130,150,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, S * 2.05, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.scale(pulse, pulse);

    /* Едва заметный контур будущего созвездия */
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255,232,214,0.11)';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 16];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,232,210,0.34)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, i === 8 ? 2.2 : 1.7, 0, TAU);
      ctx.fill();
    }

    /* Зажжённые линии */
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const f = clamp(litTotal - i, 0, 1);
      if (f <= 0.001) continue;
      const a = pts[i];
      const b = pts[(i + 1) % 16];
      const ef = easeOutCubic(f);
      const ex = lerp(a.x, b.x, ef);
      const ey = lerp(a.y, b.y, ef);
      ctx.save();
      ctx.shadowColor = 'rgba(255,150,145,0.9)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,166,150,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const lg = ctx.createLinearGradient(a.x, a.y, ex, ey);
      lg.addColorStop(0, '#fff4d8');
      lg.addColorStop(1, '#ffb6b1');
      ctx.shadowBlur = 8;
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
      if (f >= 0.995) {
        const size = 4.6 + 1.1 * Math.sin(t * 2.3 + i * 1.7);
        ctx.save();
        ctx.shadowColor = 'rgba(255,176,150,0.95)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#fff3d6';
        sparkPath(ctx, b.x, b.y, size + 1.4, 0);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 1.3, 0, TAU);
        ctx.fill();
      } else if (f > 0.02) {
        ctx.fillStyle = '#fff0d0';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.1, 0, TAU);
        ctx.fill();
      }
    }

    /* Искры вокруг готового сердца */
    if (complete) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const ang = t * 0.24 + (i * TAU) / 12;
        const rr = S * (1.13 + 0.12 * Math.sin(t * 0.9 + i * 2.0));
        const px = Math.cos(ang) * rr * 1.06;
        const py = Math.sin(ang) * rr * 0.93;
        const al = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.3));
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,166,190,${al})` : `rgba(255,224,170,${al})`;
        sparkPath(ctx, px, py, 1.8 + 1.3 * Math.sin(t * 1.4 + i), ang);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawStarShape(x, y, R, rot, wish = false) {
    ctx.save();
    ctx.translate(x, y);

    /* Свечение */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R * (wish ? 3.6 : 3.0));
    if (wish) {
      gr.addColorStop(0, 'rgba(255,226,160,0.62)');
      gr.addColorStop(0.4, 'rgba(255,150,170,0.24)');
      gr.addColorStop(1, 'rgba(255,140,170,0)');
    } else {
      gr.addColorStop(0, 'rgba(255,220,145,0.55)');
      gr.addColorStop(0.45, 'rgba(255,160,130,0.2)');
      gr.addColorStop(1, 'rgba(255,150,120,0)');
    }
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, R * (wish ? 3.6 : 3.0), 0, TAU);
    ctx.fill();
    ctx.restore();

    if (wish) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,222,170,0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, R * (1.55 + 0.08 * Math.sin(rot * 3)), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(rot);
    ctx.lineJoin = 'round';
    starPath(ctx, 0, 0, R, R * (wish ? 0.5 : 0.47), 5, -Math.PI / 2);
    const g = ctx.createLinearGradient(-R, -R, R, R);
    if (wish) {
      g.addColorStop(0, '#fffbe8');
      g.addColorStop(0.42, '#ffe1a0');
      g.addColorStop(1, '#ff9caf');
    } else {
      g.addColorStop(0, '#fffbe0');
      g.addColorStop(0.5, '#ffe3a3');
      g.addColorStop(1, '#ffb05e');
    }
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(255,250,235,0.85)';
    ctx.lineWidth = Math.max(1.2, R * 0.1);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-R * 0.18, -R * 0.2, R * 0.15, 0, TAU);
    ctx.fill();

    if (wish) {
      ctx.fillStyle = 'rgba(206,72,112,0.9)';
      heartPath(ctx, 0, R * 0.04, R * 0.25);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const a = rot * 0.45 + (i * TAU) / 3 + 1.2;
        ctx.save();
        ctx.translate(Math.cos(a) * R * 1.22, Math.sin(a) * R * 1.22);
        ctx.fillStyle = 'rgba(255,244,214,0.86)';
        sparkPath(ctx, 0, 0, R * 0.28, a);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawAmbientDrop(a) {
    ctx.save();
    ctx.globalAlpha = a.heart ? 0.85 : 0.9;
    if (a.heart) {
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, a.size * 3.2);
      g.addColorStop(0, 'rgba(255,150,175,0.45)');
      g.addColorStop(1, 'rgba(255,150,175,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, a.size * 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffb0c4';
      heartPath(ctx, 0, 0, a.size * 0.72);
      ctx.fill();
    } else {
      drawStarShape(a.x, a.y, a.size, a.rot, false);
    }
    ctx.restore();
  }

  function drawItems(t) {
    for (const it of state.items) {
      if (!it.alive) continue;
      if (it.kind === 'cloud') drawCloudItem(it, t);
      else drawStarShape(it.x, it.y, it.size, it.rot, it.kind === 'wish');
    }
  }

  function drawCloudItem(it, t) {
    const r = it.size;
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.2);
    hg.addColorStop(0, 'rgba(124,104,220,0.2)');
    hg.addColorStop(1, 'rgba(124,104,220,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (!it.shadow) {
      it.shadow = ctx.createLinearGradient(0, -r * 0.64, 0, r * 0.64);
      it.shadow.addColorStop(0, '#7d68aa');
      it.shadow.addColorStop(0.45, '#4c3a79');
      it.shadow.addColorStop(1, '#2a1e4e');
    }

    ctx.fillStyle = it.shadow;
    ctx.beginPath();
    ctx.arc(-r * 0.62, r * 0.1, r * 0.4, 0, TAU);
    ctx.arc(-r * 0.22, -r * 0.16, r * 0.5, 0, TAU);
    ctx.arc(r * 0.28, -r * 0.1, r * 0.44, 0, TAU);
    ctx.arc(r * 0.64, r * 0.15, r * 0.34, 0, TAU);
    roundRectPath(ctx, -r * 0.82, r * 0.06, r * 1.68, r * 0.52, r * 0.25);
    ctx.fill();

    ctx.strokeStyle = 'rgba(214,201,255,0.24)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.16, r * 0.5, Math.PI * 1.04, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.62, r * 0.1, r * 0.4, Math.PI * 0.88, Math.PI * 1.5);
    ctx.stroke();

    /* Немного вредный, но обаятельный характер */
    ctx.fillStyle = 'rgba(226,221,255,0.78)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, r * 0.11, r * 0.05, r * 0.065, 0, 0, TAU);
    ctx.ellipse(r * 0.22, r * 0.11, r * 0.05, r * 0.065, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(21,14,46,0.85)';
    ctx.lineWidth = Math.max(1.5, r * 0.055);
    ctx.beginPath();
    ctx.moveTo(-r * 0.37, -r * 0.04);
    ctx.lineTo(-r * 0.12, r * 0.02);
    ctx.moveTo(r * 0.37, -r * 0.04);
    ctx.lineTo(r * 0.12, r * 0.02);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,201,255,0.5)';
    ctx.lineWidth = Math.max(1.1, r * 0.04);
    ctx.beginPath();
    ctx.arc(0, r * 0.35, r * 0.1, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();

    /* Капельки */
    for (let i = 0; i < 3; i++) {
      const phase = ((it.age * 1.5 + i * 0.35) % 1 + 1) % 1;
      const dx = (i - 1) * r * 0.32;
      const dy = r * 0.74 + phase * r * 0.55;
      ctx.fillStyle = `rgba(160,190,255,${0.55 * (1 - phase)})`;
      ctx.beginPath();
      ctx.ellipse(dx, dy, r * 0.045, r * 0.105, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBoat(t) {
    const b = boat;
    const bs = layout.boatScale;
    const waterLineY = horizon + 9;

    /* Тёплое отражение на воде */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(b.x, waterLineY + 10);
    ctx.scale(1, 0.34);
    let g = ctx.createRadialGradient(0, 0, 2, 0, 0, 108 * bs);
    g.addColorStop(0, `rgba(255,192,132,${0.3 * b.glow})`);
    g.addColorStop(0.5, `rgba(255,140,120,${0.12 * b.glow})`);
    g.addColorStop(1, 'rgba(255,130,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 108 * bs, 0, TAU);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const y = waterLineY + 14 + i * 7 * bs;
      const half = (52 - i * 6) * bs * (0.6 + 0.4 * Math.abs(Math.sin(t * 2.0 + i * 1.4 + b.phase)));
      ctx.fillStyle = `rgba(255,205,150,${Math.max(0, 0.22 - i * 0.025) * b.glow})`;
      ctx.beginPath();
      ctx.ellipse(b.x + Math.sin(t * 1.7 + i) * 5 * bs, y, Math.max(3, half), 1.5, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    const bob = Math.sin(t * 2.05 + b.phase) * 2.8 * bs + Math.sin(t * 0.9) * 1.2;
    const tilt = clamp(b.vx * 0.00075, -0.15, 0.15) + Math.sin(t * 1.5 + b.phase) * 0.022;

    ctx.save();
    ctx.translate(b.x, waterLineY + bob);
    ctx.rotate(tilt);
    ctx.scale(bs, bs);

    /* Большое свечение фонарика */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    g = ctx.createRadialGradient(0, -20, 2, 0, -20, 120);
    g.addColorStop(0, `rgba(255,208,140,${0.34 * b.glow})`);
    g.addColorStop(0.4, `rgba(255,150,120,${0.13 * b.glow})`);
    g.addColorStop(1, 'rgba(255,140,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -20, 120, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* Кольца магнита от звезды желания */
    if (state.magnet > 0 && state.screen === 'playing') {
      const k = clamp(state.magnet / 6.2, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        ctx.strokeStyle = `rgba(255,214,150,${(0.28 - i * 0.1) * Math.min(1, k * 3) * (0.7 + 0.3 * pulse)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -16, 64 + i * 24 + pulse * 6, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* Холодное сияние, пока огонёк погас */
    if (b.glow < 0.85) {
      const da = (0.85 - b.glow) / 0.63;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const dg = ctx.createRadialGradient(0, -22, 4, 0, -22, 94);
      dg.addColorStop(0, `rgba(110,140,255,${0.28 * da})`);
      dg.addColorStop(1, 'rgba(90,120,255,0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(0, -22, 94, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* Парус */
    const sail = ctx.createLinearGradient(-24, -42, 24, 4);
    if (b.glow > 0.6) {
      sail.addColorStop(0, '#fffbf0');
      sail.addColorStop(0.5, '#fff0d8');
      sail.addColorStop(1, '#ffd2c4');
    } else {
      sail.addColorStop(0, '#d7dcf1');
      sail.addColorStop(0.5, '#b7bfe0');
      sail.addColorStop(1, '#9ba1cc');
    }
    ctx.save();
    ctx.shadowColor = `rgba(255,190,120,${0.55 * b.glow})`;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(0, -43);
    ctx.quadraticCurveTo(10, -22, 25, 1);
    ctx.quadraticCurveTo(4, 4, -24, 1);
    ctx.quadraticCurveTo(-10, -22, 0, -43);
    ctx.closePath();
    ctx.fillStyle = sail;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(204,128,138,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.quadraticCurveTo(10, -22, 25, 1);
    ctx.lineTo(0, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(191,124,116,0.35)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -41);
    ctx.quadraticCurveTo(2, -18, 0, 1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,235,0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -43);
    ctx.quadraticCurveTo(-10, -22, -24, 1);
    ctx.stroke();

    /* Сердечко-фонарик на парусе */
    const beat = 1 + 0.06 * Math.sin(t * 2.4);
    ctx.save();
    ctx.translate(0, -15.5 + Math.sin(t * 2.4) * 0.7);
    ctx.scale(beat, beat);
    ctx.shadowColor = 'rgba(255,110,140,0.8)';
    ctx.shadowBlur = 10 + 4 * Math.sin(t * 2.4);
    ctx.fillStyle = b.glow > 0.6 ? '#ee6f8c' : '#8f8fbe';
    heartPath(ctx, 0, 0.4, 6.2);
    ctx.fill();
    ctx.restore();

    /* Бумажный корпус кораблика */
    const hull = ctx.createLinearGradient(-56, -4, 52, 28);
    if (b.glow > 0.6) {
      hull.addColorStop(0, '#ffddc2');
      hull.addColorStop(0.42, '#fff5e6');
      hull.addColorStop(0.78, '#ffe0d1');
      hull.addColorStop(1, '#f4b6b6');
    } else {
      hull.addColorStop(0, '#b6b8dc');
      hull.addColorStop(0.45, '#d7d9ee');
      hull.addColorStop(1, '#9c9fc9');
    }
    ctx.beginPath();
    ctx.moveTo(-58, -6);
    ctx.quadraticCurveTo(-46, 15, -29, 26);
    ctx.lineTo(29, 26);
    ctx.quadraticCurveTo(46, 15, 58, -6);
    ctx.lineTo(19, 3);
    ctx.quadraticCurveTo(0, 15, -19, 3);
    ctx.closePath();
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = 'rgba(161,91,99,0.42)';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(164,98,104,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-19, 3);
    ctx.lineTo(-29, 26);
    ctx.moveTo(19, 3);
    ctx.lineTo(29, 26);
    ctx.moveTo(-19, 3);
    ctx.quadraticCurveTo(0, 16, 19, 3);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255,247,228,${0.65 * b.glow})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-27, 27);
    ctx.lineTo(27, 27);
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      if (!p.alive) continue;
      const k = clamp(p.life / p.maxLife, 0, 1);
      const a = Math.min(1, k * 1.9);
      if (a <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        sparkPath(ctx, 0, 0, p.size * 1.9, 0);
        ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot * 0.25);
        heartPath(ctx, 0, 0, p.size * 0.82);
        ctx.fill();
      } else if (p.kind === 'drop') {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 0.65, p.size * 1.1, 0.3, 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloaters() {
    if (!state.floaters.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of state.floaters) {
      const k = clamp(f.life / f.maxLife, 0, 1);
      const a = Math.min(1, k * 2.6);
      const pop = 1 + 0.12 * Math.max(0, 1 - (1 - k) * 5);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = `700 ${f.size}px Manrope, system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(10,8,32,0.42)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = rgb(f.color);
      ctx.shadowColor = rgb(f.color, 0.55);
      ctx.shadowBlur = 12;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Частицы, всплески, подписи
     ------------------------------------------------------------------------ */

  function addParticle(p) {
    if (state.particles.length > 300) state.particles.splice(0, state.particles.length - 280);
    state.particles.push(p);
  }

  function addBurst(x, y, opts = {}) {
    const count = Math.max(1, Math.round((opts.count ?? 14) * (reduceMotion ? 0.55 : 1)));
    const colors = opts.colors || STAR_COLORS;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(opts.speedMin ?? 35, opts.speedMax ?? 170);
      const kind = opts.kind || (Math.random() < 0.6 ? 'spark' : 'dot');
      const life = rand(opts.lifeMin ?? 0.45, opts.lifeMax ?? 1.0);
      addParticle({
        kind,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (opts.up ?? 12),
        gravity: opts.gravity ?? 34,
        drag: opts.drag ?? 1.9,
        life,
        maxLife: life,
        size: rand(opts.sizeMin ?? 1.8, opts.sizeMax ?? 4.4),
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: rand(0, TAU),
        vr: rand(-4, 4),
        alive: true,
      });
    }
  }

  function addRipple(x, width, color = [255, 214, 164], life = 0.85) {
    state.ripples.push({ x: clamp(x, 6, W - 6), y: horizon + 11 + rand(0, 8), life, maxLife: life, width, color });
    if (state.ripples.length > 40) state.ripples.splice(0, state.ripples.length - 30);
  }

  function addFloater(text, x, y, color = [255, 232, 186], size = 15) {
    state.floaters.push({ text, x: clamp(x, 70, Math.max(70, W - 70)), y, vy: -32, life: 1.2, maxLife: 1.2, color, size });
    if (state.floaters.length > 24) state.floaters.shift();
  }

  /* ------------------------------------------------------------------------
     Фоновые падающие звёзды, метеоры, салют
     ------------------------------------------------------------------------ */

  function spawnAmbientDrop(festive = false) {
    const edge = W < 700 ? 30 : 60;
    const heartChance = festive ? 0.3 : 0.16;
    state.ambient.push({
      baseX: rand(edge, W - edge),
      x: edge,
      y: -24,
      vy: rand(95, 150) * clamp(H / 900, 0.7, 1.05),
      size: festive && Math.random() < 0.35 ? rand(7.5, 11) : rand(5.5, 8.8),
      sway: rand(6, 18),
      swayFreq: rand(0.7, 1.5),
      ph: rand(0, TAU),
      rot: rand(-0.4, 0.4),
      vr: rand(-1.0, 1.0),
      heart: Math.random() < heartChance,
      alive: true,
    });
  }

  function spawnMeteor() {
    const x = rand(W * 0.16, W * 0.9);
    const y = rand(horizon * 0.04, horizon * 0.34);
    const ang = Math.PI * (0.76 + rand(0, 0.1));
    const sp = rand(520, 760);
    state.meteors.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: rand(0.6, 0.9), maxLife: 0.9, alive: true });
  }

  function spawnHeartFirework() {
    const x = rand(W * 0.14, W * 0.86);
    const y = rand(horizon * 0.12, horizon * 0.55);
    const golden = Math.random() < 0.45;
    const colors = golden ? ['#ffe3a6', '#ffc07e', '#fff6df', '#ff9d9d'] : ['#ff9db6', '#ffb8c8', '#ffe0b5', '#fff3e2'];
    addBurst(x, y, {
      count: 22, colors, speedMin: 55, speedMax: 155, sizeMin: 1.6, sizeMax: 4.2,
      lifeMin: 0.7, lifeMax: 1.4, gravity: 26, drag: 1.6, kind: Math.random() < 0.2 ? 'heart' : 'spark',
    });
  }

  function updateEffects(dt) {
    for (const p of state.particles) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy += p.gravity * dt;
      p.vx *= Math.max(0, 1 - p.drag * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    if (state.particles.length) state.particles = state.particles.filter((p) => p.alive);

    for (const r of state.ripples) r.life -= dt;
    if (state.ripples.length) state.ripples = state.ripples.filter((r) => r.life > 0);

    for (const f of state.floaters) { f.life -= dt; f.y += f.vy * dt; }
    if (state.floaters.length) state.floaters = state.floaters.filter((f) => f.life > 0);

    state.heartBurst = Math.max(0, state.heartBurst - dt * 1.6);
    state.shake = Math.max(0, state.shake - dt * 4.5);
  }

  function updateAmbientDecor(dt, rate = 1, allowDrops = true) {
    state.meteorTimer -= dt * rate;
    if (state.meteorTimer <= 0) {
      if (state.meteors.length < 2) spawnMeteor();
      state.meteorTimer = rand(4.6, 9.6) / clamp(rate, 0.6, 1.6);
    }
    for (const m of state.meteors) {
      m.life -= dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }
    if (state.meteors.length) state.meteors = state.meteors.filter((m) => m.life > 0);

    if (allowDrops) {
      state.dropTimer -= dt * rate;
      if (state.dropTimer <= 0) {
        spawnAmbientDrop(state.screen === 'final' || state.screen === 'final-view');
        state.dropTimer = rand(1.15, 2.3) / clamp(rate, 0.6, 1.6);
      }
      for (const a of state.ambient) {
        if (!a.alive) continue;
        a.y += a.vy * dt;
        a.x = clamp(a.baseX + Math.sin(a.y * 0.012 + a.ph) * a.sway, 12, W - 12);
        a.rot += a.vr * dt;
        if (a.y >= horizon - 14) {
          a.alive = false;
          addRipple(a.x, 44, [255, 214, 164], 0.8);
          addBurst(a.x, horizon - 10, {
            count: a.heart ? 6 : 8, colors: a.heart ? HEART_COLORS : STAR_COLORS,
            speedMin: 15, speedMax: 70, sizeMin: 1.2, sizeMax: 2.8, lifeMin: 0.35, lifeMax: 0.7,
            gravity: 40, kind: a.heart ? 'heart' : 'spark',
          });
        }
      }
      if (state.ambient.length) state.ambient = state.ambient.filter((a) => a.alive);
    }

    if (isHeartComplete() && (state.screen === 'final-view' || state.screen === 'final')) {
      state.fireworkTimer -= dt;
      if (state.fireworkTimer <= 0) {
        spawnHeartFirework();
        state.fireworkTimer = rand(1.0, 2.0);
      }
    }
  }

  /* ------------------------------------------------------------------------
     Игровой процесс
     ------------------------------------------------------------------------ */

  function constrainBoat(x) {
    return clamp(x, boat.minX, boat.maxX);
  }

  function updateBoatPlaying(dt) {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir !== 0) {
      boat.targetX = constrainBoat(boat.targetX + dir * 660 * dt * (W < 700 ? 0.86 : 1));
    }
    boat.targetX = constrainBoat(boat.targetX);
    const prev = boat.x;
    boat.x += (boat.targetX - boat.x) * (1 - Math.exp(-dt * 11.5));
    boat.x = constrainBoat(boat.x);
    boat.vx = dt > 0 ? (boat.x - prev) / dt : 0;
  }

  function updateBoatAmbient(dt, t) {
    const desired = clamp(layout.boatBaseX + Math.sin(t * 0.22 + 0.4) * Math.min(W * 0.045, 46), boat.minX, boat.maxX);
    const prev = boat.x;
    boat.x += (desired - boat.x) * (1 - Math.exp(-dt * 0.9));
    boat.vx = dt > 0 ? (boat.x - prev) / dt : 0;
    boat.targetX = boat.x;
  }

  function spawnStar() {
    const cfg = CHAPTERS[state.chapter];
    const edge = W < 700 ? 24 : 38;
    const sc = speedScale();
    state.items.push({
      kind: 'star',
      x: rand(edge, W - edge),
      y: -30,
      vy: rand(cfg.starSpeed[0], cfg.starSpeed[1]) * sc,
      swayAmp: rand(4, 16),
      swayFreq: rand(1.0, 2.0),
      swayPhase: rand(0, TAU),
      rot: rand(-0.35, 0.35),
      rotSpeed: rand(-1.0, 1.0),
      size: rand(14, 19) * (W < 700 ? 0.94 : 1),
      age: 0,
      alive: true,
    });
  }

  function spawnWish() {
    const edge = W < 700 ? 34 : 52;
    const sc = speedScale();
    state.items.push({
      kind: 'wish',
      x: rand(edge, W - edge),
      y: -42,
      vy: rand(120, 150) * sc,
      swayAmp: rand(6, 12),
      swayFreq: rand(0.9, 1.5),
      swayPhase: rand(0, TAU),
      rot: rand(-0.2, 0.2),
      rotSpeed: rand(-0.5, 0.5),
      size: 23 * (W < 700 ? 0.94 : 1),
      age: 0,
      alive: true,
    });
  }

  function spawnCloud() {
    const cfg = CHAPTERS[state.chapter];
    const edge = W < 700 ? 50 : 70;
    const sc = speedScale();
    let x = rand(edge, W - edge);
    for (let tries = 0; tries < 5; tries++) {
      const candidate = rand(edge, W - edge);
      const crowded = state.items.some((o) => o.kind === 'cloud' && o.alive && Math.abs(o.x - candidate) < (W < 700 ? 86 : 120) && o.y < 150);
      if (!crowded) { x = candidate; break; }
    }
    state.items.push({
      kind: 'cloud',
      x,
      y: -44,
      vy: rand(cfg.cloudSpeed[0], cfg.cloudSpeed[1]) * sc,
      swayAmp: rand(8, 18),
      swayFreq: rand(0.55, 0.85),
      swayPhase: rand(0, TAU),
      rot: rand(-0.07, 0.07),
      rotSpeed: rand(-0.2, 0.2),
      size: rand(32, 38) * (W < 700 ? 0.9 : 1),
      age: 0,
      alive: true,
      shadow: null,
    });
  }

  function updateItems(dt) {
    const list = state.items;
    const b = boat;
    const bs = layout.boatScale;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it.alive) continue;
      it.age += dt;
      it.y += it.vy * dt;
      it.x += Math.cos(it.age * it.swayFreq + it.swayPhase) * it.swayAmp * it.swayFreq * dt;
      it.rot += it.rotSpeed * dt;

      /* Магнит от звезды желания мягко притягивает звёзды */
      if (state.magnet > 0 && it.kind !== 'cloud') {
        const dx = b.x - it.x;
        const dy = horizon - 48 - it.y;
        const d = Math.hypot(dx, dy);
        if (d < 250) it.x += clamp(dx, -1, 1) * 300 * dt * (1 - d / 320);
      }
      it.x = clamp(it.x, 16, W - 16);

      if (it.kind === 'cloud') {
        if (it.y > horizon - 48 * bs && it.y < horizon + 16 && Math.abs(it.x - b.x) < 35 * bs + it.size * 0.22) {
          hitCloud(it);
          continue;
        }
        if (it.y > horizon + it.size * 0.7) missItem(it);
      } else {
        if (it.y > horizon - 64 * bs && it.y < horizon + 12 && Math.abs(it.x - b.x) < 42 * bs + it.size * 0.28) {
          catchStar(it);
          if (state.screen !== 'playing') break;
          continue;
        }
        if (it.y - it.size * 0.9 > horizon + 4) missItem(it);
      }
    }
    state.items = list.filter((it) => it.alive);
  }

  function catchStar(it) {
    it.alive = false;
    const prevMult = comboMult(state.combo);
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const mult = comboMult(state.combo);
    const gain = it.kind === 'wish' ? 3 : mult;
    state.progress = Math.min(state.target, state.progress + gain);
    state.collected += gain;
    hideTip();

    if (it.kind === 'wish') {
      state.magnet = 6.2;
      addFloater('Звезда желания! +3', it.x, it.y - 18, [255, 226, 166], 16);
      audio.magic();
    } else {
      addFloater(`+${gain}`, it.x, it.y - 10, [255, 232, 186], 15);
      audio.chime(state.combo);
    }
    if (mult > prevMult) {
      addFloater(`серия ×${mult}!`, boat.x, horizon - 94, mult === 3 ? [255, 205, 170] : [255, 232, 186], 13);
    }

    addBurst(it.x, horizon - 34, {
      count: it.kind === 'wish' ? 24 : 13,
      colors: it.kind === 'wish' ? WISH_COLORS : STAR_COLORS,
      speedMin: 40, speedMax: it.kind === 'wish' ? 215 : 160,
      sizeMin: 1.6, sizeMax: 4.4, lifeMin: 0.45, lifeMax: 1.0, gravity: 26,
    });
    if (it.kind === 'wish') {
      addBurst(boat.x, horizon - 40, { count: 8, colors: HEART_COLORS, speedMin: 30, speedMax: 95, sizeMin: 2, sizeMax: 4, lifeMin: 0.6, lifeMax: 1.1, gravity: -10, kind: 'heart' });
    }
    addRipple(boat.x, it.kind === 'wish' ? 92 : 56, [255, 214, 164], 0.85);

    updateHud(mult > 1);
    if (state.progress >= state.target) {
      finishChapter();
    } else {
      liveStatus.textContent = `Звёзд собрано: ${Math.floor(state.progress)} из ${state.target}`;
    }
  }

  function hitCloud(it) {
    it.alive = false;
    state.combo = 0;
    state.progress = Math.max(0, state.progress - 1);
    state.dim = 2.0;
    state.shake = reduceMotion ? 0 : 1;
    hideTip();

    addBurst(it.x, it.y, { count: 14, colors: CLOUD_COLORS, speedMin: 30, speedMax: 140, sizeMin: 1.8, sizeMax: 4.5, lifeMin: 0.4, lifeMax: 0.8, gravity: 60, kind: 'dot' });
    addBurst(it.x, it.y + it.size * 0.3, { count: 4, colors: CLOUD_COLORS, speedMin: 20, speedMax: 72, sizeMin: 2, sizeMax: 3, lifeMin: 0.4, lifeMax: 0.75, gravity: 130, kind: 'drop' });
    addFloater('−1', it.x, it.y - 10, [186, 205, 255], 16);
    addRipple(boat.x, 82, [160, 180, 250], 0.9);
    audio.thud();
    updateHud(false);
    liveStatus.textContent = `Тучка погасила одну звезду. Собрано ${Math.floor(state.progress)} из ${state.target}.`;
  }

  function missItem(it) {
    it.alive = false;
    addRipple(it.x, it.kind === 'cloud' ? 52 : 38, it.kind === 'cloud' ? [150, 155, 220] : [255, 214, 164], 0.8);
    if (it.kind === 'cloud') return;
    if (state.combo > 0) {
      state.combo = 0;
      updateHud(false);
    }
    addBurst(it.x, horizon - 2, { count: 5, colors: STAR_COLORS, speedMin: 15, speedMax: 55, sizeMin: 1.2, sizeMax: 2.6, lifeMin: 0.3, lifeMax: 0.6, gravity: 60 });
  }

  function finishChapter() {
    const cfg = CHAPTERS[state.chapter];
    state.screen = 'transition';
    state.progress = cfg.target;
    state.dim = 0;
    state.magnet = 0;
    state.heartBurst = 1;
    hideTip();
    hideIntro();
    for (const it of state.items) {
      if (!it.alive) continue;
      it.alive = false;
      addBurst(it.x, it.y, { count: 4, colors: it.kind === 'cloud' ? CLOUD_COLORS : STAR_COLORS, speedMin: 20, speedMax: 85, sizeMin: 1.4, sizeMax: 3.4, lifeMin: 0.45, lifeMax: 0.9, gravity: 30 });
    }
    state.items = [];
    boat.targetX = boat.x;
    updateHud(false);
    syncScreen();
    if (state.chapter < CHAPTERS.length - 1) {
      audio.success();
      state.holdTimer = 0.9;
      state.holdAction = showChapterOverlay;
      liveStatus.textContent = `Глава «${cfg.name}» пройдена!`;
    } else {
      state.holdTimer = 1.15;
      state.holdAction = showFinal;
      liveStatus.textContent = 'Созвездие собрано!';
    }
  }

  /* ------------------------------------------------------------------------
     Кадр
     ------------------------------------------------------------------------ */

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shake > 0.001 && !reduceMotion) {
      const s = state.shake * 4;
      ctx.translate(rand(-s, s), rand(-s * 0.6, s * 0.6));
    }
    drawSky(t);
    drawHills(t);
    drawLake(t);
    if (state.screen !== 'menu') drawConstellation(t);
    for (const a of state.ambient) if (a.alive) drawAmbientDrop(a);
    drawItems(t);
    drawBoat(t);
    drawParticles();
    drawFloaters();
    if (state.screen === 'playing' || state.screen === 'paused' || state.screen === 'transition') drawRain(t);
    drawReeds(t);
    ctx.restore();
  }

  function update(dt) {
    if (state.screen === 'paused') return;
    worldT += dt;

    const glowTarget = state.screen === 'playing' && state.dim > 0 ? 0.24 : 1;
    boat.glow += (glowTarget - boat.glow) * (1 - Math.exp(-dt * 7));
    updateEffects(dt);

    if (state.screen === 'playing') {
      state.elapsed += dt;
      state.chapterTime += dt;
      if (state.dim > 0) state.dim = Math.max(0, state.dim - dt);
      if (state.magnet > 0) state.magnet = Math.max(0, state.magnet - dt);
      if (state.tipTimer > 0) {
        state.tipTimer -= dt;
        if (state.tipTimer <= 0) hideTip();
      }

      updateBoatPlaying(dt);

      const cfg = CHAPTERS[state.chapter];
      state.spawn.star -= dt;
      if (state.spawn.star <= 0) {
        spawnStar();
        state.spawn.star = rand(cfg.starGap[0], cfg.starGap[1]);
      }
      state.spawn.cloud -= dt;
      if (state.spawn.cloud <= 0) {
        spawnCloud();
        state.spawn.cloud = rand(cfg.cloudGap[0], cfg.cloudGap[1]) * (W < 620 ? 1.3 : 1);
      }
      state.spawn.wish -= dt;
      if (state.spawn.wish <= 0) {
        spawnWish();
        state.spawn.wish = rand(cfg.wishGap[0], cfg.wishGap[1]);
      }

      updateItems(dt);
      if (state.screen === 'playing') updateAmbientDecor(dt, 0.45, false);
    } else if (state.screen === 'transition') {
      updateAmbientDecor(dt, 1, false);
      if (state.holdTimer > 0) {
        state.holdTimer -= dt;
        if (state.holdTimer <= 0) {
          const act = state.holdAction;
          state.holdAction = null;
          if (act) act();
        }
      }
    } else {
      updateBoatAmbient(dt, worldT);
      updateAmbientDecor(dt, state.screen === 'menu' ? 1 : 1.25, true);
    }
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    const dt = lastTs ? clamp(now - lastTs, 0, 0.034) : 0.016;
    lastTs = now;
    if (state.screen !== 'paused') update(dt);
    render(worldT);
  }

  /* ------------------------------------------------------------------------
     Интерфейс, письмо и переходы между экранами
     ------------------------------------------------------------------------ */

  function readStored(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function saveStored(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* ignore */ }
  }

  function loadPersonalization() {
    nameInput.value = readStored('warm-lights-name').slice(0, 24);
    senderInput.value = readStored('warm-lights-sender').slice(0, 24);
  }

  function savePersonalization() {
    saveStored('warm-lights-name', state.name);
    saveStored('warm-lights-sender', state.sender);
  }

  function updateSoundUi() {
    const on = audio.isEnabled();
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Выключить звук' : 'Включить звук');
    pauseSoundBtn.textContent = on ? 'Звук: вкл' : 'Звук: выкл';
  }

  function updateHud(popCombo = false) {
    const cfg = CHAPTERS[state.chapter];
    const p = Math.max(0, Math.min(state.target, Math.floor(state.progress)));
    hudChapterNum.textContent = String(state.chapter + 1);
    hudChapterName.textContent = cfg.name;
    hudTarget.textContent = String(state.target);
    hudCount.textContent = String(p);
    hudFill.style.width = `${clamp(state.progress / state.target, 0, 1) * 100}%`;
    hudProgress.setAttribute('aria-valuemax', String(state.target));
    hudProgress.setAttribute('aria-valuenow', String(p));
    hudProgress.setAttribute('aria-valuetext', `Собрано ${p} из ${state.target} звёзд`);

    const mult = comboMult(state.combo);
    if (mult > 1) {
      hudComboMult.textContent = `×${mult}`;
      if (!hudCombo.classList.contains('is-active')) hudCombo.classList.add('is-active');
      if (popCombo) {
        hudCombo.classList.remove('is-pop');
        void hudCombo.offsetWidth;
        hudCombo.classList.add('is-pop');
      }
    } else {
      hudCombo.classList.remove('is-active', 'is-pop');
    }
  }

  function showIntro(cfg) {
    clearTimeout(introTimer);
    introKicker.textContent = `Глава ${cfg.numeral}`;
    introTitle.textContent = cfg.name;
    introGoal.textContent = cfg.goal;
    introEl.classList.remove('is-visible');
    void introEl.offsetWidth;
    introEl.classList.add('is-visible');
    introTimer = setTimeout(() => introEl.classList.remove('is-visible'), 2800);
  }

  function hideIntro() {
    clearTimeout(introTimer);
    introEl.classList.remove('is-visible');
  }

  function showTip() {
    controlTip.classList.add('is-visible');
  }

  function hideTip() {
    controlTip.classList.remove('is-visible');
  }

  function showToast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), ms);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastEl.classList.remove('is-visible');
  }

  function syncScreen() {
    app.dataset.screen = state.screen;
    const playing = state.screen === 'playing';
    hud.hidden = !playing;
    pauseBtn.hidden = !playing;
  }

  function dedication() {
    const name = capitalize(normalizeText(state.name, 24));
    const sender = capitalize(normalizeText(state.sender, 24));
    const displayName = name || 'любимая';
    const greeting = name ? `${name},` : 'Любимая,';
    let signature = sender || 'Твой';
    if (sender && !/^(твой|твоя|твоё|твое|с любовью|от|любящий|любящая|целую|обнимаю)(?:\s|$)/i.test(sender)) {
      signature = `Твой ${sender}`;
    }
    return { name, displayName, greeting, signature };
  }

  function populateLetter() {
    const d = dedication();
    letterTitle.textContent = `Для тебя, ${d.displayName}`;
    letterGreeting.textContent = d.greeting;
    letterSign.textContent = d.signature;
    statStars.textContent = String(Math.round(state.collected));
    statCombo.textContent = `×${comboMult(state.bestCombo)}`;
    statTime.textContent = formatTime(state.elapsed);
    shareLabel.textContent = 'Поделиться письмом';
  }

  function buildShareText() {
    const d = dedication();
    return `Тёплые огоньки — для тебя ✦\n\n${d.greeting}\n\n${LETTER_PARAGRAPHS.join('\n\n')}\n\n${d.signature} ♥`;
  }

  function showChapterOverlay() {
    const cfg = CHAPTERS[state.chapter];
    chapterKicker.textContent = `Глава ${cfg.numeral} собрана`;
    chapterQuote.textContent = cfg.quote;
    chapterStarsLabel.textContent = `${cfg.segments[1]} из 16 звёзд созвездия зажглись`;
    nextChapterBtn.querySelector('span').textContent = 'Продолжить путь';
    chapterOverlay.hidden = false;
    try { nextChapterBtn.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
  }

  function nextChapter() {
    if (chapterOverlay.hidden) return;
    audio.click();
    chapterOverlay.hidden = true;
    if (state.chapter >= CHAPTERS.length - 1) {
      showFinal();
      return;
    }
    state.chapter += 1;
    beginChapter();
  }

  function showFinal() {
    const cfg = CHAPTERS[CHAPTERS.length - 1];
    state.screen = 'final';
    state.chapter = CHAPTERS.length - 1;
    state.target = cfg.target;
    state.progress = cfg.target;
    state.dim = 0;
    state.magnet = 0;
    state.heartBurst = 1;
    state.holdAction = null;
    state.holdTimer = 0;
    hideTip();
    hideIntro();
    chapterOverlay.hidden = true;
    pauseOverlay.hidden = true;
    menuEl.hidden = true;
    openLetterBtn.hidden = true;
    finalOverlay.hidden = false;
    finalOverlay.scrollTop = 0;
    populateLetter();
    syncScreen();
    updateHud(false);
    audio.duck(false);
    audio.setMusic(true);
    audio.fanfare();
    spawnHeartFirework();
    state.fireworkTimer = 0.9;
    liveStatus.textContent = 'Созвездие собрано! Открыто письмо для тебя.';
  }

  function startRun() {
    const nameValue = normalizeText(nameInput.value, 24);
    const senderValue = normalizeText(senderInput.value, 24);
    state.name = nameValue;
    state.sender = senderValue;
    nameInput.value = nameValue;
    senderInput.value = senderValue;
    savePersonalization();

    audio.unlock();
    audio.duck(false);
    audio.setMusic(true);
    audio.click();

    state.chapter = 0;
    state.target = CHAPTERS[0].target;
    state.progress = 0;
    state.collected = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.elapsed = 0;
    state.chapterTime = 0;
    state.dim = 0;
    state.magnet = 0;
    state.shake = 0;
    state.heartBurst = 0;
    state.items = [];
    state.particles = [];
    state.ripples = [];
    state.floaters = [];
    state.ambient = [];
    state.meteors = [];
    state.holdAction = null;
    state.holdTimer = 0;
    state.fireworkTimer = 1.2;
    state.dropTimer = 2.2;
    state.meteorTimer = 3.5;
    keys.left = false;
    keys.right = false;

    menuEl.hidden = true;
    chapterOverlay.hidden = true;
    pauseOverlay.hidden = true;
    finalOverlay.hidden = true;
    openLetterBtn.hidden = true;
    hideToast();
    beginChapter();
  }

  function beginChapter() {
    const cfg = CHAPTERS[state.chapter];
    state.screen = 'playing';
    state.target = cfg.target;
    state.progress = 0;
    state.combo = 0;
    state.dim = 0;
    state.magnet = 0;
    state.shake = 0;
    state.heartBurst = 0;
    state.chapterTime = 0;
    state.items = [];
    state.spawn = {
      star: 0.55,
      cloud: rand(cfg.cloudGap[0] * 0.9, cfg.cloudGap[1]) + 0.7,
      wish: cfg.wishFirst,
    };
    boat.targetX = constrainBoat(boat.x);
    keys.left = false;
    keys.right = false;

    menuEl.hidden = true;
    chapterOverlay.hidden = true;
    pauseOverlay.hidden = true;
    finalOverlay.hidden = true;
    openLetterBtn.hidden = true;
    audio.duck(false);

    syncScreen();
    updateHud(false);
    showIntro(cfg);
    if (state.chapter === 0) {
      state.tipTimer = 8;
      showTip();
    } else {
      state.tipTimer = 0;
      hideTip();
    }
    liveStatus.textContent = `Глава ${state.chapter + 1} из 3: ${cfg.name}. ${cfg.goal}.`;
  }

  function goMenu() {
    state.screen = 'menu';
    state.holdAction = null;
    state.holdTimer = 0;
    state.chapter = 0;
    state.target = CHAPTERS[0].target;
    state.progress = 0;
    state.combo = 0;
    state.dim = 0;
    state.magnet = 0;
    state.shake = 0;
    state.heartBurst = 0;
    state.items = [];
    state.particles = [];
    state.ripples = [];
    state.floaters = [];
    state.ambient = [];
    state.meteors = [];
    keys.left = false;
    keys.right = false;

    chapterOverlay.hidden = true;
    pauseOverlay.hidden = true;
    finalOverlay.hidden = true;
    openLetterBtn.hidden = true;
    menuEl.hidden = false;
    hideIntro();
    hideTip();
    hideToast();
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();

    syncScreen();
    updateHud(false);
    updateSoundUi();
    audio.duck(false);
    liveStatus.textContent = 'Главное меню.';
  }

  function pauseGame() {
    if (state.screen !== 'playing') return;
    state.screen = 'paused';
    keys.left = false;
    keys.right = false;
    hideIntro();
    hideTip();
    audio.duck(true);
    updateSoundUi();
    pauseOverlay.hidden = false;
    syncScreen();
    liveStatus.textContent = 'Пауза.';
    try { resumeBtn.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
  }

  function resumeGame() {
    if (state.screen !== 'paused') return;
    pauseOverlay.hidden = true;
    state.screen = 'playing';
    syncScreen();
    audio.duck(false);
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    liveStatus.textContent = `Продолжаем. Глава ${state.chapter + 1}: ${CHAPTERS[state.chapter].name}.`;
  }

  function openFinalView() {
    if (state.screen !== 'final') return;
    audio.click();
    finalOverlay.hidden = true;
    openLetterBtn.hidden = false;
    state.screen = 'final-view';
    syncScreen();
    liveStatus.textContent = 'Небо открыто. Нажми «Открыть письмо», чтобы вернуться к письму.';
  }

  function reopenLetter() {
    if (state.screen !== 'final-view') return;
    audio.click();
    openLetterBtn.hidden = true;
    finalOverlay.hidden = false;
    finalOverlay.scrollTop = 0;
    state.screen = 'final';
    syncScreen();
    populateLetter();
  }

  function toggleSound() {
    audio.unlock();
    const on = audio.setEnabled(!audio.isEnabled());
    updateSoundUi();
    showToast(on ? 'Звук включён' : 'Звук выключен', 1500);
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) { /* попробуем запасной способ */ }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  async function shareLetter() {
    audio.click();
    const text = buildShareText();

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Тёплые огоньки', text });
        showToast('Письмо отправлено ♥', 2200);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const ok = await copyText(text);
    if (ok) {
      showToast('Письмо скопировано — осталось отправить ♥', 2800);
      shareLabel.textContent = 'Скопировано ✓';
      clearTimeout(shareLabelTimer);
      shareLabelTimer = setTimeout(() => { shareLabel.textContent = 'Поделиться письмом'; }, 2800);
    } else {
      showToast('Не получилось скопировать. Выдели текст письма и скопируй вручную ♥', 3400);
    }
  }

  /* ------------------------------------------------------------------------
     Ввод и события
     ------------------------------------------------------------------------ */

  function setPointerTarget(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    boat.targetX = constrainBoat(x);
  }

  function onKeyDown(e) {
    const k = (e.key || '').toLowerCase();
    const isLeft = k === 'arrowleft' || k === 'a' || k === 'ф' || e.code === 'KeyA';
    const isRight = k === 'arrowright' || k === 'd' || k === 'в' || e.code === 'KeyD';
    const isPause = k === 'escape' || k === 'p' || k === 'з' || e.code === 'KeyP';

    if (state.screen === 'playing') {
      if (isLeft) { keys.left = true; e.preventDefault(); return; }
      if (isRight) { keys.right = true; e.preventDefault(); return; }
      if (isPause) { e.preventDefault(); pauseGame(); return; }
    } else if (state.screen === 'paused') {
      if (isPause) { e.preventDefault(); resumeGame(); return; }
    } else if (state.screen === 'final-view') {
      if (k === 'escape') { e.preventDefault(); reopenLetter(); return; }
    }
  }

  function onKeyUp(e) {
    const k = (e.key || '').toLowerCase();
    if (k === 'arrowleft' || k === 'a' || k === 'ф' || e.code === 'KeyA') keys.left = false;
    if (k === 'arrowright' || k === 'd' || k === 'в' || e.code === 'KeyD') keys.right = false;
  }

  function handleResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resizeCanvas();
    });
  }

  function bindEvents() {
    startForm.addEventListener('submit', (e) => {
      e.preventDefault();
      startRun();
    });
    soundBtn.addEventListener('click', toggleSound);
    pauseSoundBtn.addEventListener('click', toggleSound);
    pauseBtn.addEventListener('click', pauseGame);
    resumeBtn.addEventListener('click', resumeGame);
    restartBtn.addEventListener('click', () => {
      pauseOverlay.hidden = true;
      audio.duck(false);
      startRun();
    });
    menuBtn.addEventListener('click', goMenu);
    nextChapterBtn.addEventListener('click', nextChapter);
    againBtn.addEventListener('click', startRun);
    shareBtn.addEventListener('click', shareLetter);
    skyBtn.addEventListener('click', openFinalView);
    openLetterBtn.addEventListener('click', reopenLetter);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    window.addEventListener('pointermove', (e) => {
      if (state.screen !== 'playing') return;
      const target = e.target;
      if (target && typeof target.closest === 'function' && target.closest('button, input, a, label')) return;
      setPointerTarget(e.clientX);
    }, { passive: true });

    canvas.addEventListener('pointerdown', (e) => {
      if (state.screen !== 'playing') return;
      setPointerTarget(e.clientX);
      if (e.pointerType !== 'mouse') e.preventDefault();
    }, { passive: false });

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 160));

    window.addEventListener('blur', () => {
      keys.left = false;
      keys.right = false;
      if (state.screen === 'playing') pauseGame();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.screen === 'playing') pauseGame();
    });
  }

  /* ------------------------------------------------------------------------
     Запуск
     ------------------------------------------------------------------------ */

  function init() {
    loadPersonalization();
    updateSoundUi();
    bindEvents();
    resizeCanvas();
    boat.x = constrainBoat(layout.boatBaseX);
    boat.targetX = boat.x;
    state.screen = 'menu';
    syncScreen();
    updateHud(false);
    menuEl.hidden = false;
    state.dropTimer = 1.5;
    state.meteorTimer = 1.4;
    spawnAmbientDrop(false);
    spawnAmbientDrop(false);
    const a0 = state.ambient[0];
    const a1 = state.ambient[1];
    if (a0) { a0.y = horizon * 0.24; a0.x = a0.baseX; }
    if (a1) { a1.y = horizon * 0.5; a1.x = a1.baseX; }
    requestAnimationFrame(frame);
  }

  /* Небольшой отладочный интерфейс — помогает проверять игру в браузере */
  window.__warmLights = {
    state, boat, layout, CHAPTERS,
    startRun, beginChapter, pauseGame, resumeGame, goMenu,
    showChapterOverlay, nextChapter, showFinal, openFinalView, reopenLetter,
    isHeartComplete,
    get W() { return W; },
    get H() { return H; },
    get horizon() { return horizon; },
  };

  init();
})();
