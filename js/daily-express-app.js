/* Daily Express — js/daily-express-app.js
 * index.html의 메인 인라인 스크립트에서 분리한 앱 스크립트
 * (상태 · 카드/퀴즈/복습 · 찾아보기 · 3D 지식맵 · PDF/회고 카드 · Firestore/정적 데이터 로더 · initApp).
 * 내장 폴백(DATA · BROWSE_KEYWORDS · I18N_BUILTIN)은 js/daily-express-fallback.js 에서 먼저 로드된다.
 * 로드 순서: assets/*.js → js/daily-express-fallback.js → js/daily-express-app.js → js/daily-express-ui-init.js
 */

    // State
    let currentLang = 'ko'; // 'ko' | 'en' | 'ja'

    // UI i18n 사전 — 정본은 data/daily-english-express_i18n.json (빌드 시 내장 기본 사전으로 심는다).
    // 런타임 우선순위(assets/rtdb-i18n.js):
    //   ① localStorage `daily-english-express_i18n_v1` 동기 로드(0ms)
    //   ② Firebase RTDB `/i18n/daily-english-express` version 비교 → 다르면 전체 strings 받아 캐시 갱신 + UI 재렌더
    //   ③ RTDB 오프라인/오류 시 정적 `./data/daily-english-express_i18n.json` fetch
    //   ④ 이 내장 기본 사전(I18N_BUILTIN) 폴백
    let UI_I18N = (I18N_BUILTIN && I18N_BUILTIN.strings) ? I18N_BUILTIN.strings : { ko: {}, en: {}, ja: {} };
    let __deI18n = null;

    function __deApplyI18nPayload(payload) {
      if (!payload || !payload.strings) return;
      if (!UI_I18N) UI_I18N = { ko: {}, en: {}, ja: {} };
      ['ko', 'en', 'ja'].forEach(function (lang) {
        if (payload.strings[lang] && typeof payload.strings[lang] === 'object') {
          UI_I18N[lang] = payload.strings[lang];
        }
      });
    }

    function t(key) {
      const pack = UI_I18N[currentLang] || UI_I18N.ko || {};
      return pack[key] !== undefined ? pack[key] : ((UI_I18N.ko && UI_I18N.ko[key]) || '');
    }

    (function initRtdbI18n() {
      if (!window.RtdbI18n) return;
      try {
        __deI18n = window.RtdbI18n.init({
          projectId: 'daily-english-express',
          builtin: I18N_BUILTIN,
          onUpdate: function (payload, meta) {
            __deApplyI18nPayload(payload);
            if (window.__deBooted && typeof setLanguage === 'function') {
              setLanguage(currentLang, false);
            }
          }
        });
        // 1순위: localStorage 캐시(또는 내장 기본 사전)를 첫 렌더 전에 동기 적용 — 0ms 깜빡임 없음
        __deApplyI18nPayload(__deI18n && __deI18n.getData ? __deI18n.getData() : null);
      } catch (_) {}
    })();

    function t(key) {
      const pack = UI_I18N[currentLang] || UI_I18N.ko;
      return pack[key] !== undefined ? pack[key] : (UI_I18N.ko[key] || '');
    }
    let order = []; // index order of DATA items
    let pos = 0; // current index in order
    let isFlipped = false;
    let knownSet = new Set(); // localStorage persisted indices
    let seenArray = []; // localStorage persisted indices
    let quizHistory = []; // localStorage persisted quiz results
    let leitnerMap = {}; // localStorage persisted Leitner box & nextDue per item.id
    const LEITNER_DAYS = [0, 1, 3, 7, 14];
    let soundEnabled = true;
    let currentDeck = 'en';

    function getDeckConfig(deck = currentDeck) {
      if (deck === 'ja') {
        return {
          id: 'ja',
          flag: '🇯🇵',
          name: 'Jpn',
          fullNameKo: '일본어 표현',
          fullNameEn: 'Japanese Expressions',
          badge: 'JA',
          dataFile: 'data/jap_expressions.json',
          cacheKey: 'english-expressions-practice:ja:expressions-cache-v1',
          seenKey: 'english-expressions-practice:ja:seen',
          knownKey: 'english-expressions-practice:ja:known',
          quizKey: 'english-expressions-practice:ja:quiz-history',
          leitnerKey: 'english-expressions-practice:ja:leitner',
          likesKey: 'english-expressions-practice:ja:likes',
          audioPrefix: 'audio/ja/',
          idbKeyPrefix: 'ja:',
          ttsLang: 'ja-JP',
          emptyTitleKo: '🇯🇵 준비 중인 일본어 덱이에요',
          emptyTitleEn: '🇯🇵 Japanese Deck Coming Soon',
          emptyTitleJa: '🇯🇵 準備中の日本語デッキです',
          emptyDescKo: '곧 일본어 일상 표현이 업데이트될 예정이에요.',
          emptyDescEn: 'Japanese everyday expressions will be added soon.',
          emptyDescJa: 'まもなく日本語の日常表現が追加されます。'
        };
      }
      return {
        id: 'en',
        flag: '🇺🇸',
        name: 'Eng',
        fullNameKo: '영어 이디엄',
        fullNameEn: 'Everyday English Idioms',
        badge: 'EN',
        dataFile: 'data/eng_expressions.json',
        cacheKey: 'english-expressions-practice:expressions-cache-v1',
        seenKey: 'english-expressions-practice:seen',
        knownKey: 'english-expressions-practice:known',
        quizKey: 'english-expressions-practice:quiz-history',
        leitnerKey: 'english-expressions-practice:en:leitner',
        likesKey: 'english-expressions-practice:en:likes',
        audioPrefix: 'audio/',
        idbKeyPrefix: '',
        ttsLang: 'en-US',
        emptyTitleKo: '등록된 표현이 없습니다',
        emptyTitleEn: 'No Expressions Available',
        emptyTitleJa: '登録された表現がありません',
        emptyDescKo: '표현 데이터를 불러오지 못했습니다.',
        emptyDescEn: 'Could not load expressions.',
        emptyDescJa: '表現データを読み込めませんでした。'
      };
    }

    function getSeenKey() { return getDeckConfig().seenKey; }
    function getKnownKey() { return getDeckConfig().knownKey; }
    function getQuizKey() { return getDeckConfig().quizKey; }
    function getLeitnerKey() { return getDeckConfig().leitnerKey; }
    function getLikesKey() { return getDeckConfig().likesKey; }
    function getDataCacheKey() { return getDeckConfig().cacheKey; }

    // LocalStorage keys
    const KEY_LANG = 'english-expressions-practice:lang';
    const KEY_SOUND = 'english-expressions-practice:page-sound';
    const KEY_SELECTED_DECK = 'daily-express:selected-deck';

    // Elements
    const cardFlipper = document.getElementById('cardFlipper');
    const frontExpr = document.getElementById('frontExpr');
    const frontReading = document.getElementById('frontReading');
    const tagSeen = document.getElementById('tagSeen');
    const backExpr = document.getElementById('backExpr');
    const backReading = document.getElementById('backReading');
    const menuStudyLangSlot = document.getElementById('menuStudyLangSlot');
    const dockStudyLangSlot = document.getElementById('dockStudyLangSlot');
    const deckActiveBadge = document.getElementById('deckActiveBadge');
    const backMeanEn = document.getElementById('backMeanEn');
    const backMeanKo = document.getElementById('backMeanKo');
    const backWhy = document.getElementById('backWhy');
    const backExample = document.getElementById('backExample');
    const cardPos = document.getElementById('cardPos');
    const primaryBtn = document.getElementById('primaryBtn');
    const primaryBtnKr = document.getElementById('primaryBtnKr');
    const primaryBtnEn = document.getElementById('primaryBtnEn');
    const primaryBtnSep = document.getElementById('primaryBtnSep');
    const dockListenBtn = document.getElementById('dockListenBtn');
    const dockListenLabel = document.getElementById('dockListenLabel');
    const dockCopyBtn = document.getElementById('dockCopyBtn');
    const btnPrev = document.getElementById('btnPrev');
    const btnNext = document.getElementById('btnNext');

    // Menu Elements
    const themeToggleBtn = document.getElementById('menuThemeBtn');
    const KEY_THEME = 'english-expressions-practice:theme';
    function updateThemeButtonUI(theme) {
      const isDark = theme === 'dark';
      if (themeToggleBtn) {
        themeToggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      }
      const stateEl = document.getElementById('menuThemeState');
      if (stateEl) stateEl.textContent = t(isDark ? 'menuThemeDark' : 'menuThemeLight');
      const labelEl = document.getElementById('menuThemeLabel');
      if (labelEl) labelEl.textContent = t('menuThemeLabel');
    }
    function applyTheme(theme) {
      const next = theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      updateThemeButtonUI(next);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0f1218' : '#f6f7f9');
    }
    (function initTheme() {
      let saved = null;
      try { saved = localStorage.getItem(KEY_THEME); } catch (_) {}
      if (saved === 'dark' || saved === 'light') {
        applyTheme(saved);
      } else {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        applyTheme(prefersDark ? 'dark' : 'light');
      }
    })();
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(KEY_THEME, next); } catch (_) {}
        if (typeof playTap === 'function') playTap();
      });
    }

    const moreBtn = document.getElementById('moreBtn');
    const moreMenu = document.getElementById('moreMenu');
    const menuCards = document.getElementById('menuCards');
    const menuQuiz = document.getElementById('menuQuiz');
    const menuList = document.getElementById('menuList');
    const menuBrowse = document.getElementById('menuBrowse');
    const listenBtn = document.getElementById('listenBtn');
    const markKnow = document.getElementById('markKnow');
    const markLearn = document.getElementById('markLearn');
    const shuffleBtn = document.getElementById('shuffleBtn');
    const soundToggle = document.getElementById('soundToggle');
    const soundLabel = document.getElementById('soundLabel');
    const downloadPdf = document.getElementById('downloadPdf');
    const resetSeen = document.getElementById('resetSeen');
    const statSeen = document.getElementById('statSeen');
    const statKnow = document.getElementById('statKnow');
    const statQuiz = document.getElementById('statQuiz');

    // Views & Sheets
    const flashcardView = document.getElementById('flashcardView');
    const browseView = document.getElementById('browseView');
    const btnBackToCards = document.getElementById('btnBackToCards');
    const browseHeading = document.getElementById('browseHeading');
    const browseDesc = document.getElementById('browseDesc');
    const browseInput = document.getElementById('browseInput');
    const browseCountLabel = document.getElementById('browseCountLabel');
    const browseResults = document.getElementById('browseResults');
    const filterAllBtn = document.getElementById('filterAllBtn');
    const filterLikedBtn = document.getElementById('filterLikedBtn');
    const hudSearchBtn = document.getElementById('hudSearchBtn');
    const hudFilterLiked = document.getElementById('hudFilterLiked');
    const browseSheetOverlay = document.getElementById('browseSheetOverlay');
    const browseSheetTitle = document.getElementById('browseSheetTitle');
    const browseSheetCloseBtn = document.getElementById('browseSheetCloseBtn');
    const sheetBrowseInput = document.getElementById('sheetBrowseInput');
    const sheetDeckCycleBtn = document.getElementById('sheetDeckCycleBtn');
    const sheetFilterAllBtn = document.getElementById('sheetFilterAllBtn');
    const sheetFilterLikedBtn = document.getElementById('sheetFilterLikedBtn');
    const sheetBrowseCountLabel = document.getElementById('sheetBrowseCountLabel');
    const sheetBrowseResults = document.getElementById('sheetBrowseResults');
    const btnLikeFront = document.getElementById('btnLikeFront');
    const btnLikeBack = document.getElementById('btnLikeBack');
    const btnKnowFront = document.getElementById('btnKnowFront');
    const btnKnowBack = document.getElementById('btnKnowBack');
    const btnShuffleFront = document.getElementById('btnShuffleFront');
    const btnShuffleBack = document.getElementById('btnShuffleBack');
    const quizSheet = document.getElementById('quizSheet');
    const quizBody = document.getElementById('quizBody');
    const quizCloseBtn = document.getElementById('quizCloseBtn');
    const listSheet = document.getElementById('listSheet');
    const listBody = document.getElementById('listBody');
    const listCloseBtn = document.getElementById('listCloseBtn');

    // UI text references
    const moreText = document.getElementById('moreText');
    const frontHint = document.getElementById('frontHint');
    const swipeHint = document.getElementById('swipeHint');
    const backWhyLabel = document.getElementById('backWhyLabel');
    const backExampleLabel = document.getElementById('backExampleLabel');

    // --- Audio Synthesis (Web Audio Page Turn) ---
    let audioCtx = null;
    function getAudioContext() {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          audioCtx = new AudioContextClass();
        }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return audioCtx;
    }

    function unlockAudio() {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume();
      }
    }
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(evt => {
      document.addEventListener(evt, unlockAudio, { once: true, passive: true });
    });

    function playPageTurn(direction = 1) {
      if (!soundEnabled) return;
      const ctx = getAudioContext();
      if (!ctx || ctx.state !== 'running') return;

      const duration = 0.27;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = direction > 0 ? 1200 : 950;
      filter.Q.value = 1.2;

      const gainNode = ctx.createGain();
      const now = ctx.currentTime;
      gainNode.gain.setValueAtTime(0.01, now);
      gainNode.gain.linearRampToValueAtTime(0.15, now + 0.08);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
    }

    // --- LocalStorage Seen Management (item.id based + lossless migration) ---
    function getItemId(item, fallbackIdx) {
      if (item && item.id != null && String(item.id).trim() !== '') {
        return String(item.id).trim();
      }
      return String(fallbackIdx + 1).padStart(2, '0');
    }

    function normalizeIdList(parsed) {
      const validIds = new Set(DATA.map((it, idx) => getItemId(it, idx)));
      const out = [];
      const seenOut = new Set();
      let migrated = false;
      if (!Array.isArray(parsed)) return { list: out, migrated: false };
      for (const v of parsed) {
        let id = null;
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < DATA.length) {
          id = getItemId(DATA[v], v);
          migrated = true;
        } else if (typeof v === 'string') {
          const trimmed = v.trim();
          if (validIds.has(trimmed)) id = trimmed;
        }
        if (id && !seenOut.has(id)) {
          seenOut.add(id);
          out.push(id);
        }
      }
      return { list: out, migrated };
    }

    // --- LocalStorage Likes Management (per-deck item.id) ---
    let likedSet = new Set();
    let browseFilter = 'all';
    let browseDeckScope = 'all'; // 'all' | 'en' | 'ja'
    const DECK_CYCLE_ORDER = ['all', 'en', 'ja'];
    const DECK_CYCLE_LABELS = { all: '🌐 ALL', en: '🇺🇸 EN', ja: '🇯🇵 JP' };
    const DECK_ITEMS_CACHE = { en: [], ja: [] };
    const DECK_LIKES_CACHE = { en: new Set(), ja: new Set() };

    function getDeckLikesSet(deck) {
      if (deck === currentDeck) return likedSet;
      return DECK_LIKES_CACHE[deck] || new Set();
    }

    function syncAllDeckLikesFromStorage() {
      ['en', 'ja'].forEach(d => {
        try {
          const key = getDeckConfig(d).likesKey;
          const raw = localStorage.getItem(key);
          const arr = raw ? JSON.parse(raw) : [];
          DECK_LIKES_CACHE[d] = new Set(Array.isArray(arr) ? arr.map(String) : []);
        } catch (_) {
          DECK_LIKES_CACHE[d] = new Set();
        }
      });
    }

    function cycleBrowseDeckScope() {
      const curIdx = DECK_CYCLE_ORDER.indexOf(browseDeckScope);
      browseDeckScope = DECK_CYCLE_ORDER[(curIdx + 1) % DECK_CYCLE_ORDER.length];
      updateBrowseFilterUI();
    }

    function loadLikes() {
      try {
        const raw = localStorage.getItem(getLikesKey());
        const parsed = raw ? JSON.parse(raw) : [];
        const res = normalizeIdList(parsed);
        likedSet = new Set(res.list);
      } catch (_) {
        likedSet = new Set();
      }
      updateBrowseFilterUI();
    }

    function saveLikes() {
      try {
        localStorage.setItem(getLikesKey(), JSON.stringify(Array.from(likedSet)));
      } catch (_) {}
    }

    function updateLikeButtons(item) {
      const itemId = item ? getItemId(item, order[pos] || 0) : null;
      const isLiked = !!(itemId && likedSet.has(itemId));
      const isKnown = !!(itemId && knownSet.has(itemId));
      [btnLikeFront, btnLikeBack].forEach(btn => {
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
        btn.classList.toggle('liked', isLiked);
        btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
      });
      [btnKnowFront, btnKnowBack].forEach(btn => {
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
        btn.classList.toggle('known', isKnown);
        btn.setAttribute('aria-pressed', isKnown ? 'true' : 'false');
      });
      [btnShuffleFront, btnShuffleBack].forEach(btn => {
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
      });
    }

    function toggleCurrentKnow(e) {
      if (e) e.stopPropagation();
      if (!order.length) return;
      const idx = order[pos];
      const item = DATA[idx];
      if (!item) return;
      const id = getItemId(item, idx);
      const willKnow = !knownSet.has(id);
      if (willKnow) { knownSet.add(id); bumpDailyLog('known', 1); }
      else knownSet.delete(id);
      saveKnown();
      recordLeitner(idx, willKnow);
      updateLikeButtons(item);
      if (typeof playTap === 'function') playTap();
      showShareToast(t(willKnow ? 'knownAdded' : 'knownRemoved'));
    }

    function shuffleDeckCards(e) {
      if (e) e.stopPropagation();
      if (!order.length) return;
      const newOrder = [...order];
      for (let i = newOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newOrder[i], newOrder[j]] = [newOrder[j], newOrder[i]];
      }
      order = newOrder;
      pos = 0;
      renderCard(true);
      if (typeof playTap === 'function') playTap();
      showShareToast(t('shuffledToast'));
    }

    function updateBrowseFilterUI() {
      if (filterAllBtn) {
        filterAllBtn.textContent = t('browseFilterAll');
        filterAllBtn.classList.toggle('active', browseFilter === 'all');
      }
      if (filterLikedBtn) {
        filterLikedBtn.textContent = t('browseFilterLiked').replace('{n}', String(likedSet.size));
        filterLikedBtn.classList.toggle('active', browseFilter === 'liked');
      }
      if (sheetFilterAllBtn) {
        sheetFilterAllBtn.textContent = t('browseFilterAll');
        sheetFilterAllBtn.classList.toggle('active', browseFilter === 'all');
      }
      if (sheetFilterLikedBtn) {
        sheetFilterLikedBtn.textContent = t('browseFilterLiked').replace('{n}', String(likedSet.size));
        sheetFilterLikedBtn.classList.toggle('active', browseFilter === 'liked');
      }
      if (sheetDeckCycleBtn) {
        sheetDeckCycleBtn.textContent = DECK_CYCLE_LABELS[browseDeckScope] || '🌐 ALL';
        sheetDeckCycleBtn.classList.toggle('active', true);
      }
      if (hudFilterLiked) {
        hudFilterLiked.textContent = `❤️ ${likedSet.size}`;
        hudFilterLiked.classList.toggle('active', browseFilter === 'liked');
      }
    }

    function toggleCurrentLike(e) {
      if (e) e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const dataIdx = order[pos];
      const item = DATA[dataIdx];
      if (!item) return;
      const id = getItemId(item, dataIdx);
      const willLike = !likedSet.has(id);
      if (willLike) likedSet.add(id);
      else likedSet.delete(id);
      saveLikes();
      updateLikeButtons(item);
      updateBrowseFilterUI();
      if (typeof playTap === 'function') playTap();
      showShareToast(t(willLike ? 'likeAdded' : 'likeRemoved'));
      if (browseView && browseView.style.display !== 'none') {
        searchBrowse(browseInput.value);
      }
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      }
    }

    if (btnLikeFront) btnLikeFront.addEventListener('click', toggleCurrentLike);
    if (btnLikeBack) btnLikeBack.addEventListener('click', toggleCurrentLike);
    if (btnKnowFront) btnKnowFront.addEventListener('click', toggleCurrentKnow);
    if (btnKnowBack) btnKnowBack.addEventListener('click', toggleCurrentKnow);
    if (btnShuffleFront) btnShuffleFront.addEventListener('click', shuffleDeckCards);
    if (btnShuffleBack) btnShuffleBack.addEventListener('click', shuffleDeckCards);
    if (filterAllBtn) filterAllBtn.addEventListener('click', () => {
      browseFilter = 'all';
      updateBrowseFilterUI();
      searchBrowse(browseInput.value);
    });
    if (filterLikedBtn) filterLikedBtn.addEventListener('click', () => {
      browseFilter = 'liked';
      updateBrowseFilterUI();
      searchBrowse(browseInput.value);
    });
    if (sheetFilterLikedBtn) sheetFilterLikedBtn.addEventListener('click', () => {
      browseFilter = browseFilter === 'liked' ? 'all' : 'liked';
      updateBrowseFilterUI();
      searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
    });

    function loadSeen() {
      try {
        const raw = localStorage.getItem(getSeenKey());
        if (raw) {
          const parsed = JSON.parse(raw);
          const res = normalizeIdList(parsed);
          seenArray = res.list;
          if (res.migrated) {
            localStorage.setItem(getSeenKey(), JSON.stringify(seenArray));
          }
        } else {
          seenArray = [];
        }
      } catch (e) {
        seenArray = [];
      }
    }

    function saveSeen() {
      try {
        localStorage.setItem(getSeenKey(), JSON.stringify(seenArray));
      } catch (e) {}
      updateStats();
    }

    function markSeen(dataIndex) {
      if (dataIndex < 0 || dataIndex >= DATA.length) return;
      const id = getItemId(DATA[dataIndex], dataIndex);
      if (!seenArray.includes(id)) {
        seenArray.push(id);
        saveSeen();
        bumpDailyLog(currentDeck === 'ja' ? 'jaSeen' : 'enSeen', 1);
      }
    }

    // --- LocalStorage Known & Quiz History Management ---
    function loadKnown() {
      try {
        const raw = localStorage.getItem(getKnownKey());
        if (raw) {
          const parsed = JSON.parse(raw);
          const res = normalizeIdList(parsed);
          knownSet = new Set(res.list);
          if (res.migrated) {
            localStorage.setItem(getKnownKey(), JSON.stringify(res.list));
          }
        } else {
          knownSet = new Set();
        }
      } catch (e) {
        knownSet = new Set();
      }
    }

    function saveKnown() {
      try {
        localStorage.setItem(getKnownKey(), JSON.stringify(Array.from(knownSet)));
      } catch (e) {}
      updateStats();
    }

    function loadLeitner() {
      try {
        const raw = localStorage.getItem(getLeitnerKey());
        if (raw) {
          const parsed = JSON.parse(raw);
          leitnerMap = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
        } else {
          leitnerMap = {};
        }
      } catch (e) {
        leitnerMap = {};
      }
    }

    function saveLeitner() {
      try {
        localStorage.setItem(getLeitnerKey(), JSON.stringify(leitnerMap));
      } catch (e) {}
      updateStats();
    }

    function recordLeitner(dataIndex, isKnown) {
      if (dataIndex < 0 || dataIndex >= DATA.length) return;
      const id = getItemId(DATA[dataIndex], dataIndex);
      const now = Date.now();
      const prev = leitnerMap[id] && typeof leitnerMap[id] === 'object' ? leitnerMap[id] : null;
      const curBox = prev && typeof prev.box === 'number' ? prev.box : 0;
      if (isKnown) {
        const nextBox = curBox === 0 ? 1 : Math.min(4, curBox + 1);
        const days = LEITNER_DAYS[nextBox] || 1;
        leitnerMap[id] = { box: nextBox, nextDue: now + days * 86400000 };
        saveLeitner();
        showToast(t('leitnerKnownToast').replace('{box}', String(nextBox)).replace('{days}', String(days)));
      } else {
        leitnerMap[id] = { box: 1, nextDue: now };
        saveLeitner();
        showToast(t('leitnerLearnToast'));
      }
    }

    function getDueCount() {
      const now = Date.now();
      let count = 0;
      for (let i = 0; i < DATA.length; i++) {
        const id = getItemId(DATA[i], i);
        const entry = leitnerMap[id];
        if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) {
          count++;
        }
      }
      return count;
    }

    function loadQuizHistory() {
      try {
        const raw = localStorage.getItem(getQuizKey());
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            quizHistory = parsed;
            if (quizHistory.length > 0 && statQuiz) {
              const last = quizHistory[0];
              if (last && typeof last.score === 'number') {
                statQuiz.textContent = `${t('quizLabel')}: ${last.score} / ${last.total || 10}`;
              }
            } else if (statQuiz) {
              statQuiz.textContent = t('quizNotStarted');
            }
          } else {
            quizHistory = [];
            if (statQuiz) statQuiz.textContent = t('quizNotStarted');
          }
        } else {
          quizHistory = [];
          if (statQuiz) statQuiz.textContent = t('quizNotStarted');
        }
      } catch (e) {
        quizHistory = [];
        if (statQuiz) statQuiz.textContent = t('quizNotStarted');
      }
    }

    function saveQuizResult(score, mistakes) {
      try {
        const entry = {
          date: new Date().toISOString(),
          score: score,
          total: 10,
          mistakes: (mistakes || []).map(m => ({ id: m.id || '', e: m.e, k: m.k }))
        };
        quizHistory = [entry].concat(quizHistory).slice(0, 10);
        localStorage.setItem(getQuizKey(), JSON.stringify(quizHistory));
        bumpDailyLog('quiz', 1);
      } catch (e) {}
    }

    // --- Daily Activity Log (de_daily_log_v1) · Monthly Comparison & Yearly Review ---
    const DAILY_LOG_KEY = 'de_daily_log_v1';
    const REVIEW_MONTH_LABELS = {
      ko: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
      en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
    };
    let dailyLog = {};
    let reviewYear = new Date().getFullYear();
    let reviewMonth = null;
    let reviewCardDataUrl = '';
    let reviewCardBlob = null;

    function pad2Num(n) {
      return n < 10 ? '0' + n : String(n);
    }
    function getLocalDateKey(d) {
      const dt = d || new Date();
      return dt.getFullYear() + '-' + pad2Num(dt.getMonth() + 1) + '-' + pad2Num(dt.getDate());
    }
    function emptyDailyBucket() {
      return { enSeen: 0, jaSeen: 0, known: 0, quiz: 0 };
    }
    function sanitizeDailyBucket(b) {
      const out = emptyDailyBucket();
      if (b && typeof b === 'object') {
        ['enSeen', 'jaSeen', 'known', 'quiz'].forEach(k => {
          const v = Number(b[k]);
          out[k] = (isFinite(v) && v > 0) ? Math.floor(v) : 0;
        });
      }
      return out;
    }
    function bucketTotal(b) {
      if (!b) return 0;
      return (b.enSeen || 0) + (b.jaSeen || 0) + (b.known || 0) + (b.quiz || 0);
    }
    function loadDailyLog() {
      dailyLog = {};
      try {
        const raw = localStorage.getItem(DAILY_LOG_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          Object.keys(parsed).forEach(k => {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k)) dailyLog[k] = sanitizeDailyBucket(parsed[k]);
          });
        }
      } catch (_) {
        dailyLog = {};
      }
    }
    function saveDailyLog() {
      try {
        localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(dailyLog));
      } catch (_) {}
    }
    function readJsonArrayFromStorage(key) {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }
    function bumpDailyLog(field, delta) {
      const step = typeof delta === 'number' ? delta : 1;
      const key = getLocalDateKey();
      const bucket = sanitizeDailyBucket(dailyLog[key]);
      bucket[field] = Math.max(0, (bucket[field] || 0) + step);
      dailyLog[key] = bucket;
      saveDailyLog();
    }
    function backfillDailyLogIfNeeded() {
      let raw = null;
      try { raw = localStorage.getItem(DAILY_LOG_KEY); } catch (_) { raw = null; }
      if (raw !== null) {
        loadDailyLog();
        return;
      }
      dailyLog = {};
      // 1) Import quiz completion dates from both decks' quizHistory -> quiz += 1 per attempt
      ['english-expressions-practice:quiz-history', 'english-expressions-practice:ja:quiz-history'].forEach(key => {
        readJsonArrayFromStorage(key).forEach(entry => {
          const d = entry && entry.date ? new Date(entry.date) : null;
          if (d && !isNaN(d.getTime())) {
            const dk = getLocalDateKey(d);
            const bucket = sanitizeDailyBucket(dailyLog[dk]);
            bucket.quiz += 1;
            dailyLog[dk] = bucket;
          }
        });
      });
      // 2) Seed today's baseline from existing seen/known arrays (en + ja)
      const enSeenArr = readJsonArrayFromStorage('english-expressions-practice:seen');
      const jaSeenArr = readJsonArrayFromStorage('english-expressions-practice:ja:seen');
      const enKnownArr = readJsonArrayFromStorage('english-expressions-practice:known');
      const jaKnownArr = readJsonArrayFromStorage('english-expressions-practice:ja:known');
      const todayKey = getLocalDateKey();
      const today = sanitizeDailyBucket(dailyLog[todayKey]);
      const anyProgress = enSeenArr.length + jaSeenArr.length + enKnownArr.length + jaKnownArr.length > 0;
      if (anyProgress && (today.enSeen + today.jaSeen + today.known) === 0) {
        today.enSeen = enSeenArr.length;
        today.jaSeen = jaSeenArr.length;
        today.known = enKnownArr.length + jaKnownArr.length;
        dailyLog[todayKey] = today;
      }
      saveDailyLog();
    }
    function getMonthMetrics(year, month) {
      const prefix = String(year) + '-' + pad2Num(month) + '-';
      const out = { enSeen: 0, jaSeen: 0, seen: 0, known: 0, quiz: 0, activeDays: 0, total: 0 };
      Object.keys(dailyLog).forEach(k => {
        if (!k.startsWith(prefix)) return;
        const b = sanitizeDailyBucket(dailyLog[k]);
        const tot = bucketTotal(b);
        if (tot <= 0) return;
        out.enSeen += b.enSeen;
        out.jaSeen += b.jaSeen;
        out.known += b.known;
        out.quiz += b.quiz;
        out.total += tot;
        out.activeDays += 1;
      });
      out.seen = out.enSeen + out.jaSeen;
      return out;
    }
    function computeLongestStreak(dateKeys) {
      if (!dateKeys || !dateKeys.length) return 0;
      const sorted = Array.from(new Set(dateKeys)).sort();
      let longest = 0, cur = 0, prevTime = null;
      sorted.forEach(k => {
        const parts = k.split('-').map(Number);
        const time = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
        if (prevTime !== null) {
          const diffDays = Math.round((time - prevTime) / 86400000);
          cur = diffDays === 1 ? cur + 1 : 1;
        } else {
          cur = 1;
        }
        if (cur > longest) longest = cur;
        prevTime = time;
      });
      return longest;
    }
    function computeCurrentStreak() {
      const active = new Set();
      Object.keys(dailyLog).forEach(k => {
        if (bucketTotal(dailyLog[k]) > 0) active.add(k);
      });
      const cursor = new Date();
      cursor.setHours(12, 0, 0, 0);
      if (!active.has(getLocalDateKey(cursor))) {
        cursor.setDate(cursor.getDate() - 1);
        if (!active.has(getLocalDateKey(cursor))) return 0;
      }
      let streak = 0;
      while (active.has(getLocalDateKey(cursor))) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      }
      return streak;
    }
    function getMasteredStats() {
      let knownCount = 0, box3Plus = 0;
      const union = new Set();
      const decks = [
        { id: 'en', knownKey: 'english-expressions-practice:known', leitnerKey: 'english-expressions-practice:en:leitner' },
        { id: 'ja', knownKey: 'english-expressions-practice:ja:known', leitnerKey: 'english-expressions-practice:ja:leitner' }
      ];
      decks.forEach(d => {
        const knownArr = readJsonArrayFromStorage(d.knownKey);
        knownCount += knownArr.length;
        knownArr.forEach(id => union.add(d.id + ':' + String(id)));
        let map = {};
        try { map = JSON.parse(localStorage.getItem(d.leitnerKey) || '{}') || {}; } catch (_) { map = {}; }
        Object.keys(map).forEach(id => {
          const box = map[id] && typeof map[id].box === 'number' ? map[id].box : 0;
          if (box >= 3) {
            box3Plus += 1;
            union.add(d.id + ':' + String(id));
          }
        });
      });
      return { known: knownCount, box3Plus: box3Plus, mastered: union.size };
    }
    function getReviewYearOverview(year) {
      const months = [];
      for (let m = 1; m <= 12; m++) months.push(getMonthMetrics(year, m));
      const totals = { enSeen: 0, jaSeen: 0, seen: 0, known: 0, quiz: 0, activeDays: 0, total: 0 };
      months.forEach(mo => {
        totals.enSeen += mo.enSeen;
        totals.jaSeen += mo.jaSeen;
        totals.seen += mo.seen;
        totals.known += mo.known;
        totals.quiz += mo.quiz;
        totals.activeDays += mo.activeDays;
        totals.total += mo.total;
      });
      const activeDates = Object.keys(dailyLog).filter(k => k.startsWith(String(year) + '-') && bucketTotal(dailyLog[k]) > 0).sort();
      return {
        year: year,
        months: months,
        totals: totals,
        activeDates: activeDates,
        longestStreak: computeLongestStreak(activeDates),
        currentStreak: computeCurrentStreak(),
        mastered: getMasteredStats()
      };
    }
    loadDailyLog();

    function priorityOrder() {
      const now = Date.now();
      const seenSet = new Set(seenArray);
      const dueList = [];
      const unseen = [];
      const seen = [];
      for (let i = 0; i < DATA.length; i++) {
        const id = getItemId(DATA[i], i);
        const entry = leitnerMap[id];
        if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) {
          dueList.push({ idx: i, due: entry.nextDue });
        } else if (seenSet.has(id)) {
          seen.push(i);
        } else {
          unseen.push(i);
        }
      }
      dueList.sort((a, b) => a.due - b.due);
      const due = dueList.map(d => d.idx);
      if (!due.length && (unseen.length === 0 || seen.length === 0)) {
        return Array.from({ length: DATA.length }, (_, i) => i);
      }
      return due.concat(unseen, seen);
    }

    // --- Sound Setting ---
    function loadSoundSetting() {
      try {
        const saved = localStorage.getItem(KEY_SOUND);
        if (saved !== null) {
          soundEnabled = saved === 'on';
        }
      } catch (e) {
        soundEnabled = true;
      }
      soundToggle.classList.toggle('on', soundEnabled);
      soundToggle.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
      soundLabel.textContent = soundEnabled
        ? (currentLang === 'en' ? '♪ Page sound on' : (currentLang === 'ja' ? '♪ ページ音 オン' : '♪ 종이 소리 켜짐 · Page sound on'))
        : (currentLang === 'en' ? '♪ Page sound off' : (currentLang === 'ja' ? '♪ ページ音 オフ' : '♪ 종이 소리 꺼짐 · Page sound off'));
    }

    // --- Render Card ---
    function renderCard(resetFlip = true) {
      const cfg = getDeckConfig();
      if (!DATA.length || !order.length) {
        isFlipped = false;
        cardFlipper.style.transform = '';
        cardFlipper.classList.remove('flipped');

        const title = currentLang === 'en' ? cfg.emptyTitleEn : (currentLang === 'ja' ? (cfg.emptyTitleJa || cfg.emptyTitleEn) : cfg.emptyTitleKo);
        const desc = currentLang === 'en' ? cfg.emptyDescEn : (currentLang === 'ja' ? (cfg.emptyDescJa || cfg.emptyDescEn) : cfg.emptyDescKo);

        frontExpr.textContent = title;
        frontExpr.style.fontSize = '24px';
        if (frontReading) frontReading.classList.remove('visible');
        tagSeen.classList.remove('visible');
        frontHint.textContent = desc;

        backExpr.textContent = title;
        if (backReading) backReading.classList.remove('visible');
        backMeanEn.textContent = cfg.emptyDescEn;
        backMeanKo.textContent = cfg.emptyDescKo;
        backWhy.textContent = '';
        backExample.textContent = '';
        const backSourceEmpty = document.getElementById('backSource');
        if (backSourceEmpty) {
          backSourceEmpty.textContent = '';
          backSourceEmpty.classList.remove('visible');
        }
        const backSimilarEmpty = document.getElementById('backSimilarBox');
        if (backSimilarEmpty) backSimilarEmpty.classList.remove('visible');

        cardPos.textContent = '0 / 0';
        primaryBtnKr.textContent = t('comingSoonKr');
        primaryBtnEn.textContent = t('comingSoonSub');
        if (primaryBtnSep) primaryBtnSep.textContent = ' · ';
        primaryBtn.setAttribute('disabled', 'true');
        primaryBtn.style.opacity = '0.45';
        primaryBtn.style.pointerEvents = 'none';
        btnPrev.style.opacity = '0.35';
        btnNext.style.opacity = '0.35';
        if (dockListenBtn) {
          dockListenBtn.setAttribute('disabled', 'true');
          dockListenBtn.style.opacity = '0.35';
          dockListenBtn.style.pointerEvents = 'none';
        }
        if (dockCopyBtn) {
          dockCopyBtn.setAttribute('disabled', 'true');
          dockCopyBtn.style.opacity = '0.35';
          dockCopyBtn.style.pointerEvents = 'none';
        }
        btnSpeakFront.style.display = 'none';
        btnSpeakExample.style.display = 'none';
        updateLikeButtons(null);
        return;
      }

      primaryBtn.removeAttribute('disabled');
      primaryBtn.style.opacity = '';
      primaryBtn.style.pointerEvents = '';
      btnPrev.style.opacity = '';
      btnNext.style.opacity = '';
      if (dockListenBtn) {
        dockListenBtn.removeAttribute('disabled');
        dockListenBtn.style.opacity = '';
        dockListenBtn.style.pointerEvents = '';
      }
      if (dockCopyBtn) {
        dockCopyBtn.removeAttribute('disabled');
        dockCopyBtn.style.opacity = '';
        dockCopyBtn.style.pointerEvents = '';
      }
      btnSpeakFront.style.display = '';
      btnSpeakExample.style.display = '';
      frontExpr.style.fontSize = '';

      if (resetFlip) isFlipped = false;
      cardFlipper.style.transform = '';
      cardFlipper.classList.toggle('flipped', isFlipped);

      const dataIdx = order[pos];
      const item = DATA[dataIdx];

      // Reset inline styles & apply Japanese line-break / length-adaptive sizing
      frontExpr.style.fontSize = '';
      frontExpr.removeAttribute('data-pkl-fs-base');
      const isJaItem = cfg.id === 'ja' || /[぀-ヿ一-龯]/.test(item.e || '');
      const exprLen = (item.e || '').length;
      frontExpr.classList.toggle('is-ja', isJaItem);
      frontExpr.classList.toggle('len-md', isJaItem && exprLen >= 13 && exprLen < 22);
      frontExpr.classList.toggle('len-lg', isJaItem && exprLen >= 22);
      frontExpr.textContent = item.e;
      backExpr.textContent = item.e;
      updateLikeButtons(item);

      // Restore normal frontHint text (clear any leftover empty-deck message)
      if (frontHint) {
        frontHint.textContent = getFrontHintText(currentLang);
      }
      if (item.r) {
        if (frontReading) {
          frontReading.textContent = item.r;
          frontReading.classList.add('visible');
        }
        if (backReading) {
          backReading.textContent = item.r;
          backReading.classList.add('visible');
        }
      } else {
        if (frontReading) frontReading.classList.remove('visible');
        if (backReading) backReading.classList.remove('visible');
      }

      backMeanEn.textContent = item.m || '';
      backMeanKo.textContent = item.k || '';
      backWhy.textContent = item.w || '';
      backExample.textContent = item.x || '';
      const backSourceEl = document.getElementById('backSource');
      if (backSourceEl) {
        const srcText = (item.source || '').trim() || 'Daily Express · Core';
        const srcPrefix = currentLang === 'en' ? 'Source' : (currentLang === 'ja' ? '出典' : '출처');
        backSourceEl.textContent = `${srcPrefix} · ${srcText}`;
        backSourceEl.classList.add('visible');
      }
      renderSimilarChips(item);
      updateCardBackButtons();
      updateBackScrollHint();

      tagSeen.classList.toggle('visible', seenArray.includes(getItemId(item, dataIdx)));

      cardPos.textContent = `${pos + 1} / ${DATA.length}`;
      updatePrimary();

      // Step 24 rule: cards flipped to see back are marked seen
      if (isFlipped) {
        markSeen(dataIdx);
      }
      if (typeof prefetchCardAudio === 'function') {
        prefetchCardAudio(pos);
      }
    }

    function updatePrimary() {
      if (!isFlipped) {
        if (currentLang === 'ja') {
          primaryBtnKr.textContent = '👀 意味を見る';
        } else if (currentLang === 'en') {
          primaryBtnKr.textContent = '👀 Meaning';
        } else {
          primaryBtnKr.textContent = '👀 뜻 보기';
        }
      } else {
        if (currentLang === 'ja') {
          primaryBtnKr.textContent = '次へ';
        } else if (currentLang === 'en') {
          primaryBtnKr.textContent = 'Next';
        } else {
          primaryBtnKr.textContent = '다음';
        }
      }
      if (primaryBtnEn) primaryBtnEn.textContent = '';
      if (primaryBtnSep) primaryBtnSep.textContent = '';
      if (typeof fitPrimaryLabel === 'function') fitPrimaryLabel();
    }

    function fitPrimaryLabel() {
      const fit = document.getElementById('primaryBtnFit');
      if (!fit || !primaryBtn) return;
      fit.style.transform = '';
      const avail = primaryBtn.clientWidth - 20;
      const need = fit.scrollWidth;
      if (!avail || !need) return;
      if (need > avail) {
        const s = Math.max(0.7, (avail / need) * 0.985);
        fit.style.transform = 'scale(' + s.toFixed(3) + ')';
      }
    }

    window.addEventListener('resize', fitPrimaryLabel);
    document.addEventListener('DOMContentLoaded', fitPrimaryLabel);
    if (window.ResizeObserver) {
      const pbFitObserver = new ResizeObserver(() => fitPrimaryLabel());
      [primaryBtnKr, primaryBtnEn].forEach((el) => { if (el) pbFitObserver.observe(el); });
    }

    function flipCard() {
      if (!DATA.length || !order.length) return;
      stopSpeaking();
      isFlipped = !isFlipped;
      cardFlipper.style.transform = '';
      cardFlipper.classList.toggle('flipped', isFlipped);
      updatePrimary();
      if (isFlipped) {
        markSeen(order[pos]);
      }
    }

    let cardHistory = [];
    function updateCardBackButtons() {
      const hasHist = cardHistory.length > 0;
      const lbl = currentLang === 'en' ? 'Back' : (currentLang === 'ja' ? '戻る' : '뒤로');
      ['btnCardBackFront', 'btnCardBackBack'].forEach((id) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.classList.toggle('is-disabled', !hasHist);
        btn.disabled = !hasHist;
        const sp = btn.querySelector('.card-back-label');
        if (sp) sp.textContent = lbl;
      });
    }

    function pushCardHistory() {
      if (!DATA.length || !order.length) return;
      const cur = DATA[order[pos]];
      if (!cur) return;
      const entry = { trackId: currentDeck, id: String(cur.id) };
      const last = cardHistory[cardHistory.length - 1];
      if (last && last.trackId === entry.trackId && last.id === entry.id) return;
      cardHistory.push(entry);
      if (cardHistory.length > 40) cardHistory.shift();
      updateCardBackButtons();
    }

    async function goBackCardHistory() {
      if (!cardHistory.length) return;
      const prev = cardHistory.pop();
      updateCardBackButtons();
      await jumpToExpression(prev.trackId, prev.id, false);
    }

    ['btnCardBackFront', 'btnCardBackBack'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        goBackCardHistory();
      });
    });

    function navigate(delta, playSound = 1) {
      if (!DATA.length || !order.length) return;
      stopSpeaking();
      pushCardHistory();
      const oldPos = pos;
      pos = (pos + delta + order.length) % order.length;
      renderCard(true);
      if (playSound && soundEnabled) {
        playPageTurn(delta);
      }
    }

    // --- Stats Update ---
    function updateStats() {
      statSeen.textContent = `${seenArray.length} / ${DATA.length} ${t('seenUnit')}`;
      const dueCount = getDueCount();
      statKnow.textContent = dueCount > 0
        ? `${knownSet.size} ${t('knownUnit')} · ${t('dueUnit')} ${dueCount}`
        : `${knownSet.size} ${t('knownUnit')}`;
      if (statQuiz) {
        if (quizHistory && quizHistory.length > 0 && typeof quizHistory[0].score === 'number') {
          statQuiz.textContent = `${t('quizLabel')}: ${quizHistory[0].score} / ${quizHistory[0].total || 10}`;
        } else {
          statQuiz.textContent = t('quizNotStarted');
        }
      }
    }

    // --- Swipe Navigation (Pointer Events + WAAPI) ---
    let pointerStartX = 0;
    let pointerStartY = 0;
    let isDragging = false;
    let isHorizontalSwipe = false;
    const SWIPE_THRESHOLD = 52;

    const cardScene = document.getElementById('cardScene');

    cardScene.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      isDragging = true;
      isHorizontalSwipe = false;
    });

    cardScene.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - pointerStartX;
      const dy = e.clientY - pointerStartY;

      if (!isHorizontalSwipe) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          isHorizontalSwipe = true;
        } else if (Math.abs(dy) > 10) {
          isDragging = false;
          return;
        }
      }

      if (isHorizontalSwipe) {
        cardFlipper.style.transform = isFlipped
          ? `rotateY(180deg) translate3d(${dx * 0.4}px, 0, 0)`
          : `translate3d(${dx * 0.4}px, 0, 0)`;
      }
    });

    function endDrag(e) {
      if (!isDragging) return;
      isDragging = false;
      const dx = e.clientX - pointerStartX;

      if (isHorizontalSwipe && Math.abs(dx) > SWIPE_THRESHOLD) {
        const dir = dx < 0 ? 1 : -1;
        cardFlipper.style.transform = '';
        navigate(dir, 1);
      } else {
        // Spring back
        cardFlipper.animate([
          { transform: cardFlipper.style.transform },
          { transform: isFlipped ? 'rotateY(180deg)' : 'none' }
        ], {
          duration: 180,
          easing: 'ease-out'
        }).onfinish = () => {
          cardFlipper.style.transform = isFlipped ? 'rotateY(180deg)' : '';
        };
      }
      isHorizontalSwipe = false;
    }

    cardScene.addEventListener('pointerup', endDrag);
    cardScene.addEventListener('pointercancel', endDrag);

    // Click on card flipper (differentiate from drag and ignore .no-flip isolated zones)
    cardFlipper.addEventListener('click', (e) => {
      if (e.target.closest('.no-flip')) return;
      if (Math.abs(e.clientX - pointerStartX) < 8) {
        flipCard();
      }
    });

    // Keyboard support
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') {
        navigate(1, 1);
      } else if (e.key === 'ArrowLeft') {
        navigate(-1, 1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flipCard();
      }
    });

    // Button interactions
    primaryBtn.addEventListener('click', () => {
      if (!isFlipped) {
        flipCard();
      } else {
        navigate(1, 1);
      }
    });

    btnPrev.addEventListener('click', () => navigate(-1, 1));
    btnNext.addEventListener('click', () => navigate(1, 1));

    // --- Share Button inside More Menu (Copy warm invite + URL to clipboard) ---
    const shareBtn = document.getElementById('menuShareBtn');
    const shareToast = document.getElementById('shareToast');
    let toastTimer = null;

    function showShareToast(msg) {
      if (!shareToast) return;
      shareToast.textContent = msg;
      shareToast.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        shareToast.classList.remove('show');
      }, 2600);
    }

    // Generic status toast (PDF export and other non-share notices reuse the share toast)
    function showToast(msg) {
      showShareToast(msg);
    }

    async function copyTextSafe(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) {}
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (_) {
        return false;
      }
    }

    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        moreMenu.classList.remove('open');
        moreBtn.setAttribute('aria-expanded', 'false');
        const copied = await copyTextSafe(t('shareInvite'));
        if (copied) {
          showShareToast(t('shareCopied'));
        } else {
          showShareToast(t('shareFailed'));
        }
      });
    }

    // --- More Menu ---
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = moreMenu.classList.toggle('open');
      moreBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    document.addEventListener('click', (e) => {
      if (!moreMenu.contains(e.target) && e.target !== moreBtn) {
        moreMenu.classList.remove('open');
        moreBtn.setAttribute('aria-expanded', 'false');
      }
    });

    if (menuCards) menuCards.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      openFlashcardView();
      renderCard(false);
    });

    // Common SpeechSynthesis (Listen) helper
    const btnSpeakFront = document.getElementById('btnSpeakFront');
    const btnSpeakExample = document.getElementById('btnSpeakExample');
    const listenFrontLabel = document.getElementById('listenFrontLabel');
    const listenExLabel = document.getElementById('listenExLabel');
    let activeSpeakBtn = null;

    let activeAudio = null;
    let speakRequestSeq = 0;

    function stopSpeaking() {
      speakRequestSeq++;
      if (activeAudio) {
        try {
          activeAudio.pause();
          activeAudio.currentTime = 0;
        } catch (_) {}
        activeAudio = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (activeSpeakBtn) {
        activeSpeakBtn.classList.remove('speaking');
        activeSpeakBtn = null;
      }
    }

    function pickBestEnglishVoice() {
      if (!('speechSynthesis' in window) || !window.speechSynthesis.getVoices) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      const enVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
      if (!enVoices.length) return null;
      const score = (v) => {
        const name = (v.name || '').toLowerCase();
        const lang = (v.lang || '').toLowerCase();
        let s = 0;
        if (lang.startsWith('en-us')) s += 40;
        if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
        if (name.includes('enhanced') || name.includes('siri') || name.includes('google us english')) s += 35;
        if (name.includes('ava') || name.includes('allison') || name.includes('samantha') || name.includes('daniel')) s += 20;
        if (v.localService === false) s += 10;
        return s;
      };
      enVoices.sort((a, b) => score(b) - score(a));
      return enVoices[0];
    }

    function pickBestJapaneseVoice() {
      if (!('speechSynthesis' in window) || !window.speechSynthesis.getVoices) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      const jaVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
      if (!jaVoices.length) return null;
      const score = (v) => {
        const name = (v.name || '').toLowerCase();
        let s = 0;
        if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
        if (name.includes('kyoko') || name.includes('otoya') || name.includes('siri') || name.includes('haruka')) s += 30;
        if (v.localService === false) s += 10;
        return s;
      };
      jaVoices.sort((a, b) => score(b) - score(a));
      return jaVoices[0];
    }

    function speakFallbackTTS(rawText, btnEl) {
      if (!('speechSynthesis' in window)) {
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
        return;
      }
      let text = String(rawText || '').replace(/[“”"]/g, '').trim();
      if (currentDeck === 'en' && text === '86') text = 'eighty-six';
      if (!text) return;

      const cfg = getDeckConfig();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = cfg.ttsLang;
      if (cfg.id === 'ja') {
        utter.rate = 0.95;
        const bestVoice = pickBestJapaneseVoice();
        if (bestVoice) utter.voice = bestVoice;
      } else {
        utter.rate = 0.94;
        const bestVoice = pickBestEnglishVoice();
        if (bestVoice) utter.voice = bestVoice;
      }

      utter.onend = () => {
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
      };
      utter.onerror = () => {
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
      };
      setTimeout(() => {
        window.speechSynthesis.speak(utter);
      }, 20);
    }

    // MP3 영구 캐시: IndexedDB `de_audio_cache_v1`(store `audio`, keyPath `path`)
    // 조회 순서(assets/firebase-media-cache.js · window.DeFirebaseMedia):
    //   1) IndexedDB 히트 → 즉시 재생(네트워크 0건)  2) Firebase Storage  3) GitHub Pages ./audio 폴백
    const audioBlobCache = new Map();
    const audioPendingCache = new Map();
    const failedAudioKeys = new Set();

    function audioRelPath(key) {
      return getDeckConfig().audioPrefix + key + '.mp3';
    }

    async function loadAudioIntoCache(key) {
      if (!key) return null;
      const cfg = getDeckConfig();
      const cacheKey = cfg.id + ':' + key;
      if (failedAudioKeys.has(cacheKey)) return null;
      if (audioBlobCache.has(cacheKey)) return audioBlobCache.get(cacheKey);
      if (audioPendingCache.has(cacheKey)) return audioPendingCache.get(cacheKey);

      const relPath = audioRelPath(key);
      const task = (async () => {
        try {
          const media = window.DeFirebaseMedia || window.FirebaseMediaCache;
          if (!media || typeof media.resolve !== 'function') {
            failedAudioKeys.add(cacheKey);
            return null;
          }
          const res = await media.resolve(relPath);
          if (!res || !res.url) {
            failedAudioKeys.add(cacheKey);
            return null;
          }
          audioBlobCache.set(cacheKey, res.url);
          return res.url;
        } catch (_) {
          failedAudioKeys.add(cacheKey);
          return null;
        } finally {
          audioPendingCache.delete(cacheKey);
        }
      })();
      audioPendingCache.set(cacheKey, task);
      return task;
    }

    function prefetchCardAudio(posIdx) {
      if (!order.length) return;
      const targets = [posIdx];
      if (posIdx + 1 < order.length) targets.push(posIdx + 1);
      targets.forEach((p) => {
        const it = DATA[order[p]];
        const prefix = (it && it.id) ? String(it.id) : String(order[p] + 1).padStart(2, '0');
        loadAudioIntoCache(prefix + '-e');
        loadAudioIntoCache(prefix + '-ex');
      });
    }

    function speakEnglish(rawText, btnEl, audioKey) {
      if (btnEl && activeSpeakBtn === btnEl && btnEl.classList.contains('speaking')) {
        stopSpeaking();
        return;
      }
      stopSpeaking();
      const reqSeq = ++speakRequestSeq;
      if (btnEl) {
        btnEl.classList.add('speaking');
        activeSpeakBtn = btnEl;
      }
      const cfg = getDeckConfig();
      const cacheKey = cfg.id + ':' + audioKey;

      const startPlayback = (src) => {
        if (reqSeq !== speakRequestSeq) return;
        try {
          const audio = new Audio(src);
          activeAudio = audio;
          let fellBack = false;
          const triggerFallback = () => {
            if (fellBack || activeAudio !== audio) return;
            fellBack = true;
            activeAudio = null;
            speakFallbackTTS(rawText, btnEl);
          };
          audio.onended = () => {
            if (activeAudio === audio) activeAudio = null;
            if (btnEl) btnEl.classList.remove('speaking');
            if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
          };
          audio.onerror = triggerFallback;
          const p = audio.play();
          if (p && typeof p.catch === 'function') {
            p.catch(triggerFallback);
          }
        } catch (_) {
          speakFallbackTTS(rawText, btnEl);
        }
      };

      if (audioKey && !failedAudioKeys.has(cacheKey)) {
        const cachedSrc = audioBlobCache.get(cacheKey);
        if (cachedSrc) {
          startPlayback(cachedSrc);
          return;
        }
        loadAudioIntoCache(audioKey).then((src) => {
          if (reqSeq !== speakRequestSeq) return;
          if (src) {
            startPlayback(src);
          } else {
            speakFallbackTTS(rawText, btnEl);
          }
        });
        return;
      }
      speakFallbackTTS(rawText, btnEl);
    }

    function currentAudioPrefix() {
      const item = DATA[order[pos]];
      return (item && item.id) ? String(item.id) : String(order[pos] + 1).padStart(2, '0');
    }

    if (listenBtn) listenBtn.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.e, null, currentAudioPrefix() + '-e');
    });

    btnSpeakFront.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.e, btnSpeakFront, currentAudioPrefix() + '-e');
    });

    btnSpeakExample.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.x, btnSpeakExample, currentAudioPrefix() + '-ex');
    });

    if (dockListenBtn) {
      dockListenBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item) return;
        if (!isFlipped) {
          speakEnglish(item.e, dockListenBtn, currentAudioPrefix() + '-e');
        } else {
          speakEnglish(item.x, dockListenBtn, currentAudioPrefix() + '-ex');
        }
      });
    }

    if (dockCopyBtn) {
      const copyIconSvg = dockCopyBtn.innerHTML;
      let dockCopyTimer = null;
      dockCopyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item) return;
        const rawText = !isFlipped ? item.e : item.x;
        if (!rawText) return;
        const cleanText = String(rawText).replace(/^[“"]|[”"]$/g, '').trim();
        const ok = await copyTextSafe(cleanText);
        if (ok) {
          dockCopyBtn.classList.add('copied');
          dockCopyBtn.textContent = '✓';
          if (dockCopyTimer) clearTimeout(dockCopyTimer);
          dockCopyTimer = setTimeout(() => {
            dockCopyBtn.classList.remove('copied');
            dockCopyBtn.innerHTML = copyIconSvg;
          }, 1400);
          showShareToast(t(!isFlipped ? 'exprCopied' : 'exampleCopied'));
        } else {
          showShareToast(t('shareFailed'));
        }
      });
    }

    const btnCopyExample = document.getElementById('btnCopyExample');
    let copyExTimer = null;
    if (btnCopyExample) {
      btnCopyExample.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item || !item.x) return;
        const cleanEx = String(item.x).replace(/^[“"]|[”"]$/g, '').trim();
        let ok = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(cleanEx);
            ok = true;
          } catch (err) {}
        }
        if (!ok) {
          try {
            const ta = document.createElement('textarea');
            ta.value = cleanEx;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            ok = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch (err) {}
        }
        if (ok) {
          btnCopyExample.classList.add('copied');
          btnCopyExample.textContent = '✓';
          if (copyExTimer) clearTimeout(copyExTimer);
          copyExTimer = setTimeout(() => {
            btnCopyExample.classList.remove('copied');
            btnCopyExample.textContent = '📋';
          }, 1400);
          showShareToast(t('exampleCopied'));
        } else {
          showShareToast(t('shareFailed'));
        }
      });
    }

    // I know this / Still learning
    if (markKnow) markKnow.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      if (!order.length) return;
      const idx = order[pos];
      knownSet.add(getItemId(DATA[idx], idx));
      saveKnown();
      recordLeitner(idx, true);
    });

    if (markLearn) markLearn.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      if (!order.length) return;
      const idx = order[pos];
      knownSet.delete(getItemId(DATA[idx], idx));
      saveKnown();
      recordLeitner(idx, false);
    });

    // Shuffle (Fisher-Yates)
    if (shuffleBtn) shuffleBtn.addEventListener('click', shuffleDeckCards);

    // Sound toggle
    soundToggle.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      try {
        localStorage.setItem(KEY_SOUND, soundEnabled ? 'on' : 'off');
      } catch (e) {}
      loadSoundSetting();
    });

    // Reset seen
    resetSeen.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      if (!DATA.length) return;
      seenArray = [];
      try {
        localStorage.removeItem(getSeenKey());
      } catch (e) {}
      order = Array.from({ length: DATA.length }, (_, i) => i);
      pos = 0;
      renderCard(true);
      updateStats();
    });

    // Clear local cache only — diary/progress/settings in localStorage are kept
    const menuClearCache = document.getElementById('menuClearCache');
    if (menuClearCache) menuClearCache.addEventListener('click', async () => {
      moreMenu.classList.remove('open');
      moreBtn.setAttribute('aria-expanded', 'false');
      showToast(t('cacheClearToast'));
      try {
        if (window.caches && caches.keys) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (_) {}
      try {
        if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch (_) {}
      let nextUrl = location.href;
      try {
        const u = new URL(location.href);
        u.searchParams.set('_cb', String(Date.now()));
        nextUrl = u.toString();
      } catch (_) {}
      setTimeout(() => { location.replace(nextUrl); }, 700);
    });

    // --- Quiz (10 questions, weighted unseen) ---
    let quizState = {};

    function buildQuiz() {
      const seenSet = new Set(seenArray);
      const unseen = [];
      const seen = [];
      for (let i = 0; i < DATA.length; i++) {
        if (seenSet.has(getItemId(DATA[i], i))) seen.push(i);
        else unseen.push(i);
      }

      // Shuffle unseen and seen separately
      const shuffleArr = (arr) => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      const candidateIndices = shuffleArr(unseen).concat(shuffleArr(seen)).slice(0, 10);
      const finalIndices = shuffleArr(candidateIndices);

      quizState = {
        indices: finalIndices,
        current: 0,
        score: 0,
        mistakes: []
      };
      renderQuizQuestion();
    }

    function renderQuizQuestion() {
      const idx = quizState.indices[quizState.current];
      const target = DATA[idx];
      const type = quizState.current % 2; // 0: expr -> mean, 1: mean -> expr

      // 1 correct + 3 random distractors
      const distractors = [];
      const pool = Array.from({ length: DATA.length }, (_, i) => i).filter(i => i !== idx);
      while (distractors.length < 3 && pool.length > 0) {
        const r = Math.floor(Math.random() * pool.length);
        distractors.push(pool.splice(r, 1)[0]);
      }
      const options = [idx, ...distractors].sort(() => Math.random() - 0.5);

      const progressPct = ((quizState.current) / 10) * 100;

      let html = `
        <div class="quiz-progress"><div class="quiz-bar" style="width: ${progressPct}%;"></div></div>
        <div class="quiz-q-label">${quizState.current + 1} / 10 · ${type === 0 ? t('quizQ0') : t('quizQ1')}</div>
        <div class="quiz-question">${type === 0 ? target.e : target.m}</div>
        <div class="quiz-options">
      `;

      options.forEach(optIdx => {
        const optItem = DATA[optIdx];
        const label = type === 0 ? optItem.m : optItem.e;
        html += `<button type="button" class="opt-btn" data-idx="${optIdx}">${label}</button>`;
      });

      html += `
        </div>
        <div class="quiz-feedback" id="quizFeedback"></div>
        <button type="button" class="btn-primary" id="quizNextBtn" style="display:none; margin: 14px auto 0;">
          ${quizState.current === 9 ? t('quizSeeScore') : t('quizNext')}
        </button>
      `;

      quizBody.innerHTML = html;

      const optBtns = quizBody.querySelectorAll('.opt-btn');
      const feedback = document.getElementById('quizFeedback');
      const nextBtn = document.getElementById('quizNextBtn');

      optBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          optBtns.forEach(b => b.disabled = true);
          const chosenIdx = parseInt(btn.dataset.idx, 10);
          const isCorrect = chosenIdx === idx;
          const meaningText = currentLang === 'en' ? target.m : target.k;

          if (isCorrect) {
            btn.classList.add('correct');
            quizState.score++;
            feedback.innerHTML = `<strong>${t('quizCorrect')}</strong><br>${target.e} — ${meaningText}<br>${target.w}`;
          } else {
            btn.classList.add('wrong');
            const correctBtn = Array.from(optBtns).find(b => parseInt(b.dataset.idx, 10) === idx);
            if (correctBtn) correctBtn.classList.add('correct');
            quizState.mistakes.push(target);
            feedback.innerHTML = `<strong>${t('quizWrong')}</strong> <b>${target.e}</b> — ${meaningText}<br>${target.w}`;
          }
          feedback.style.display = 'block';
          nextBtn.style.display = 'flex';
        });
      });

      nextBtn.addEventListener('click', () => {
        quizState.current++;
        if (quizState.current < 10) {
          renderQuizQuestion();
        } else {
          renderQuizEnd();
        }
      });
    }

    function renderQuizEnd() {
      const score = quizState.score;
      statQuiz.textContent = `${t('quizLabel')}: ${score} / 10`;
      saveQuizResult(score, quizState.mistakes);

      let message = '';
      if (score === 10) {
        message = t('quizMsg10');
      } else if (score >= 8) {
        message = t('quizMsg8');
      } else if (score >= 5) {
        message = t('quizMsg5');
      } else {
        message = t('quizMsg0');
      }

      let mistakesHtml = '';
      if (quizState.mistakes.length > 0) {
        mistakesHtml = `<h3>${t('quizReview')} (${quizState.mistakes.length}):</h3><ul>`;
        quizState.mistakes.forEach(m => {
          const mMean = currentLang === 'en' ? m.m : m.k;
          mistakesHtml += `<li><b>${m.e}</b> — ${mMean}</li>`;
        });
        mistakesHtml += `</ul>`;
      }

      quizBody.innerHTML = `
        <div style="text-align:center; padding: 18px 0;">
          <div style="font-size: 14px; font-weight: 800; color: var(--muted); text-transform: uppercase;">${t('quizFinished')}</div>
          <div style="font-size: 56px; font-weight: 800; color: var(--accent); margin: 12px 0;">${score} / 10</div>
          <div style="font-size: 15px; line-height: 1.5; color: var(--ink); margin-bottom: 20px;">${message}</div>
        </div>
        ${mistakesHtml}
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:20px;">
          <button type="button" class="btn-primary" id="btnPlayAgain">${t('quizPlayAgain')}</button>
          <button type="button" class="opt-btn" style="text-align:center;" id="btnBackCards">${t('quizBackCards')}</button>
        </div>
      `;

      document.getElementById('btnPlayAgain').addEventListener('click', buildQuiz);
      document.getElementById('btnBackCards').addEventListener('click', () => {
        quizSheet.classList.remove('open');
      });
    }

    menuQuiz.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      if (!DATA.length) {
        alert(currentLang === 'en' ? 'No expressions available for quiz yet.' : '표현이 등록된 후 퀴즈를 풀 수 있어요.');
        return;
      }
      buildQuiz();
      quizSheet.classList.add('open');
    });

    quizCloseBtn.addEventListener('click', () => quizSheet.classList.remove('open'));

    // --- All List ---
    function renderList() {
      if (!DATA.length) {
        listBody.innerHTML = `<div style="padding:48px 20px;text-align:center;color:var(--muted);font-weight:600;">${t('emptyList')}</div>`;
        return;
      }
      let html = '';
      DATA.forEach((item, idx) => {
        const readingHtml = item.r ? `<div style="font-size:12px;font-weight:600;color:var(--accent);margin-bottom:2px;">${item.r}</div>` : '';
        html += `
          <div class="list-item" data-idx="${idx}">
            ${readingHtml}
            <div class="li-expr">${idx + 1}. ${item.e}</div>
            <div class="li-mean kr">${item.k}</div>
          </div>
        `;
      });
      listBody.innerHTML = html;
      listBody.querySelectorAll('.list-item').forEach(el => {
        el.addEventListener('click', () => {
          const targetDataIdx = parseInt(el.dataset.idx, 10);
          const foundPos = order.indexOf(targetDataIdx);
          if (foundPos !== -1) {
            pos = foundPos;
          }
          listSheet.classList.remove('open');
          renderCard(true);
        });
      });
    }

    if (menuList) menuList.addEventListener('click', () => {
      moreMenu.classList.remove('open');
      renderList();
      listSheet.classList.add('open');
    });

    listCloseBtn.addEventListener('click', () => listSheet.classList.remove('open'));

    // --- Pre-tokenized Search Index & Language-Agnostic Token Query ---
    const CHOSUNG_LIST = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
    function getKoreanChosung(str) {
      let out = '';
      for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code >= 0xAC00 && code <= 0xD7A3) {
          out += CHOSUNG_LIST[Math.floor((code - 0xAC00) / 588)];
        } else if (/[ㄱ-ㅎ]/.test(str[i])) {
          out += str[i];
        }
      }
      return out;
    }

    function isChosungQuery(q) {
      return /^[ㄱ-ㅎ]+$/.test(q);
    }

    function stripKoSuffix(tok) {
      const m = tok.match(/^([가-힣]{1,}?)(?:은|는|이|가|을|를|에|에서|으로|로|와|과|도|만|까지|부터|처럼|하다|한다|했다|해요|어요|아요|입니다|습니다|니다|다|요|고|며|서)$/);
      return m && m[1].length >= 1 ? m[1] : '';
    }

    function stripEnStem(tok) {
      if (tok.length <= 4) return '';
      if (tok.endsWith('ing')) return tok.slice(0, -3);
      if (tok.endsWith('ied')) return tok.slice(0, -3) + 'y';
      if (tok.endsWith('ed')) return tok.slice(0, -2);
      if (tok.endsWith('es')) return tok.slice(0, -2);
      if (tok.endsWith('s') && !tok.endsWith('ss')) return tok.slice(0, -1);
      return '';
    }

    function tokenizeText(str) {
      const base = String(str || '')
        .toLowerCase()
        .replace(/[’']/g, "'")
        .replace(/[“”".,!?;:()\-—/·（）「」『』【】、。・〜！？\[\]]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
      const expanded = [];
      for (let i = 0; i < base.length; i++) {
        const tok = base[i];
        expanded.push(tok);
        const koRoot = stripKoSuffix(tok);
        if (koRoot && koRoot !== tok) expanded.push(koRoot);
        const enRoot = stripEnStem(tok);
        if (enRoot && enRoot !== tok) expanded.push(enRoot);
        if (tok.length >= 2 && /[\u3040-\u30ff\u4e00-\u9faf가-힣]/.test(tok)) {
          for (let j = 0; j < tok.length - 1; j++) {
            expanded.push(tok.slice(j, j + 2));
          }
        }
      }
      return expanded;
    }

    function buildIndexForDeck(deck, items) {
      const flag = deck === 'ja' ? '🇯🇵' : '🇺🇸';
      return (items || []).map((item, idx) => {
        const kwRaw = item.keywords || (deck === currentDeck ? BROWSE_KEYWORDS[idx] : '');
        const kw = Array.isArray(kwRaw) ? kwRaw.join(' ') : (kwRaw || '');
        const tokens = Array.from(new Set([
          ...tokenizeText(item.e),
          ...tokenizeText(item.r),
          ...tokenizeText(item.m),
          ...tokenizeText(item.k),
          ...tokenizeText(item.w),
          ...tokenizeText(item.x),
          ...tokenizeText(kw)
        ]));
        const koChosung = [
          getKoreanChosung(item.k || ''),
          getKoreanChosung(kw)
        ].filter(Boolean).join(' ');
        return {
          deck,
          deckFlag: flag,
          idx,
          id: getItemId(item, idx),
          item,
          exprLower: (item.e || '').toLowerCase().replace(/[’']/g, "'"),
          koLower: (item.k || '').toLowerCase(),
          kwLower: kw.toLowerCase(),
          chosung: koChosung,
          tokens,
          fullCorpus: tokens.join(' ')
        };
      });
    }

    let SEARCH_INDEX = [];
    let ALL_SEARCH_INDEX = [];
    function buildSearchIndex() {
      DECK_ITEMS_CACHE[currentDeck] = DATA;
      SEARCH_INDEX = buildIndexForDeck(currentDeck, DATA);
      ALL_SEARCH_INDEX = [
        ...buildIndexForDeck('en', DECK_ITEMS_CACHE.en),
        ...buildIndexForDeck('ja', DECK_ITEMS_CACHE.ja)
      ];
    }

    function findExpressionItem(trackId, itemId) {
      const t = String(trackId || 'en');
      const pool = (DECK_ITEMS_CACHE[t] && DECK_ITEMS_CACHE[t].length)
        ? DECK_ITEMS_CACHE[t]
        : (ALL_UNIFIED_ITEMS || []).filter(x => String(x.trackId || 'en') === t);
      return pool.find(x => String(x.id) === String(itemId)) || null;
    }

    function updateBackScrollHint() {
      const bs = document.getElementById('backScroll');
      const cardBackEl = document.getElementById('cardBack');
      if (!bs || !cardBackEl) return;
      bs.scrollTop = 0;
      cardBackEl.classList.remove('fit-1', 'fit-2', 'fit-3');
      bs.classList.remove('is-scrollable');
      const over = () => bs.scrollHeight - bs.clientHeight > 2;
      ['fit-1', 'fit-2', 'fit-3'].some((cls) => {
        if (!over()) return true;
        cardBackEl.classList.add(cls);
        return false;
      });
      if (over()) bs.classList.add('is-scrollable');
    }

    function playWheelTick() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!window.__wheelAudioCtx) window.__wheelAudioCtx = new Ctx();
        const ctx = window.__wheelAudioCtx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const now = ctx.currentTime;
        osc.frequency.setValueAtTime(1350, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.012);
        gain.gain.setValueAtTime(0.022, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.016);
      } catch (_e) {}
    }

    function buildWheelPicker(containerEl, rows, onSelect) {
      containerEl.innerHTML = '';
      if (!rows || !rows.length) return;
      const wrap = document.createElement('div');
      wrap.className = 'wheel-picker-wrap no-flip';
      const lens = document.createElement('div');
      lens.className = 'wheel-picker-lens';
      const track = document.createElement('div');
      track.className = 'wheel-picker-track no-flip';
      wrap.appendChild(lens);
      wrap.appendChild(track);

      const btnEls = [];
      rows.forEach((row, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wheel-picker-item no-flip';
        btn.innerHTML = `<span class="sim-flag" aria-hidden="true">${row.flag}</span><span class="sim-expr"></span><span class="sim-score">${row.pct}%</span>`;
        btn.querySelector('.sim-expr').textContent = row.label;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          track.scrollTo({ top: idx * 30, behavior: 'smooth' });
          onSelect(row, idx);
        });
        track.appendChild(btn);
        btnEls.push(btn);
      });

      let lastIdx = 0;
      let userInteracted = false;
      const applyClasses = (centerIdx) => {
        btnEls.forEach((el, i) => {
          el.classList.remove('is-center', 'is-near-up', 'is-near-down', 'is-far-up', 'is-far-down');
          const d = i - centerIdx;
          if (d === 0) el.classList.add('is-center');
          else if (d === -1) el.classList.add('is-near-up');
          else if (d === 1) el.classList.add('is-near-down');
          else if (d < -1) el.classList.add('is-far-up');
          else el.classList.add('is-far-down');
        });
      };
      applyClasses(0);

      track.addEventListener('touchstart', (ev) => {
        ev.stopPropagation();
        userInteracted = true;
      }, { passive: true });
      track.addEventListener('wheel', () => { userInteracted = true; }, { passive: true });
      track.addEventListener('scroll', () => {
        const centerIdx = Math.max(0, Math.min(btnEls.length - 1, Math.round(track.scrollTop / 30)));
        if (centerIdx !== lastIdx) {
          lastIdx = centerIdx;
          applyClasses(centerIdx);
          if (userInteracted) playWheelTick();
        }
      }, { passive: true });

      containerEl.appendChild(wrap);
    }

    function renderSimilarChips(item) {
      const box = document.getElementById('backSimilarBox');
      const chipsEl = document.getElementById('backSimilarChips');
      const labelEl = document.getElementById('backSimilarLabel');
      if (!box || !chipsEl) return;
      const sims = Array.isArray(item && item.cosSimilarity) ? item.cosSimilarity.slice(0, 5) : [];
      if (!sims.length) {
        chipsEl.innerHTML = '';
        box.classList.remove('visible');
        return;
      }
      if (labelEl) {
        labelEl.textContent = currentLang === 'en'
          ? '✨ Similar Expressions'
          : (currentLang === 'ja' ? '✨ 似た表現 · Similar' : '✨ 비슷한 표현 · Similar');
      }
      const rows = [];
      sims.forEach((sim) => {
        const tId = String(sim.trackId || 'en');
        const target = findExpressionItem(tId, sim.id);
        if (!target) return;
        const flag = tId === 'ja' ? '🇯🇵' : '🇺🇸';
        const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
        rows.push({ trackId: tId, target, flag, label: target.e, pct });
      });
      buildWheelPicker(chipsEl, rows, (row) => {
        jumpToExpression(row.trackId, row.target.id);
      });
      box.classList.toggle('visible', rows.length > 0);
    }

    async function jumpToExpression(trackId, itemId, recordHistory = true) {
      const targetTrack = String(trackId || 'en');
      if (recordHistory) pushCardHistory();
      const wcView = document.getElementById('wordCloudView');
      if (wcView && wcView.style.display === 'flex') {
        closeWordCloud();
      }
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {
        closeBrowseSheet();
      }
      if (listSheet && listSheet.classList.contains('open')) {
        listSheet.classList.remove('open');
      }
      if (targetTrack !== currentDeck) {
        await switchDeck(targetTrack);
      }
      const idx = DATA.findIndex(it => String(it.id) === String(itemId));
      if (idx >= 0) {
        const foundPos = order.indexOf(idx);
        pos = foundPos >= 0 ? foundPos : 0;
      }
      openFlashcardView();
      renderCard(true);
      updateStats();
      if (typeof playTap === 'function') playTap();
    }

    async function preloadOtherDeckForSearch() {
      if (ALL_UNIFIED_ITEMS && ALL_UNIFIED_ITEMS.length) {
        buildSearchIndex();
        return;
      }
      await fetchAndSyncExpressions(false);
    }

    function openBrowseView() {
      moreMenu.classList.remove('open');
      stopSpeaking();
      flashcardView.style.display = 'none';
      browseView.style.display = 'block';
      browseInput.value = '';
      searchBrowse('');
      window.scrollTo({ top: 0, behavior: 'instant' });
      setTimeout(() => browseInput.focus(), 120);
    }

    function openFlashcardView() {
      browseView.style.display = 'none';
      flashcardView.style.display = 'flex';
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function renderBrowseInto(query, targetResultsEl, targetCountEl, onCardSelect, useAllDecks = false) {
      updateBrowseFilterUI();
      syncAllDeckLikesFromStorage();
      const q = (query || '').trim().toLowerCase().replace(/[’']/g, "'");
      const sourcePool = useAllDecks
        ? (browseDeckScope === 'all' ? ALL_SEARCH_INDEX : ALL_SEARCH_INDEX.filter(e => e.deck === browseDeckScope))
        : SEARCH_INDEX;
      const baseIndex = browseFilter === 'liked'
        ? sourcePool.filter(entry => getDeckLikesSet(entry.deck).has(entry.id))
        : sourcePool;
      let itemsToRender = [];

      if (!q) {
        targetCountEl.textContent = currentLang === 'en'
          ? `${browseFilter === 'liked' ? 'Favorites' : 'All'} ${baseIndex.length} expression${baseIndex.length === 1 ? '' : 's'}`
          : (browseFilter === 'liked'
            ? `❤️ 좋아요 ${baseIndex.length}개 · Favorites`
            : `전체 ${baseIndex.length}개 · All ${baseIndex.length} expressions`);
        itemsToRender = baseIndex;
      } else {
        const rawTokens = q.split(/\s+/).filter(Boolean);
        const qTokens = rawTokens.map(tok => {
          const koR = stripKoSuffix(tok);
          const enR = stripEnStem(tok);
          return koR || enR || tok;
        });
        const scored = [];
        for (let i = 0; i < baseIndex.length; i++) {
          const entry = baseIndex[i];
          const allMatch = qTokens.every((tok, tIdx) => {
            const rawTok = rawTokens[tIdx];
            if (isChosungQuery(rawTok)) {
              return entry.chosung.includes(rawTok);
            }
            return entry.tokens.some(t => t.includes(tok))
              || entry.fullCorpus.includes(tok)
              || (rawTok !== tok && entry.fullCorpus.includes(rawTok));
          });
          if (allMatch) {
            let score = 0;
            if (entry.exprLower.startsWith(q)) score += 40;
            else if (entry.exprLower.includes(q)) score += 30;
            if (entry.koLower.includes(q)) score += 25;
            if (entry.kwLower.includes(q)) score += 20;
            qTokens.forEach((tok, tIdx) => {
              const rawTok = rawTokens[tIdx];
              if (isChosungQuery(rawTok) && entry.chosung.includes(rawTok)) score += 18;
              else if (entry.tokens.some(t => t === tok)) score += 15;
              else if (entry.tokens.some(t => t.startsWith(tok))) score += 10;
            });
            score += 5;
            scored.push({ deck: entry.deck, deckFlag: entry.deckFlag, idx: entry.idx, id: entry.id, item: entry.item, score });
          }
        }
        scored.sort((a, b) => b.score - a.score);
        itemsToRender = scored;

        targetCountEl.textContent = currentLang === 'en'
          ? `${itemsToRender.length} expression${itemsToRender.length === 1 ? '' : 's'} found`
          : `검색 결과 ${itemsToRender.length}개 · ${itemsToRender.length} found`;
      }

      if (!baseIndex.length && !ALL_SEARCH_INDEX.length) {
        targetResultsEl.innerHTML = `<div style="padding: 48px 20px; text-align:center; color:var(--muted); font-weight:600;">${t('emptyList')}</div>`;
        return;
      }
      if (itemsToRender.length === 0) {
        const emptyMsg = (browseFilter === 'liked' && !q) ? t('noLikedResults') : t('noResults');
        targetResultsEl.innerHTML = `<div style="padding: 32px 20px; text-align:center; color:var(--muted); font-weight:600;">${emptyMsg}</div>`;
        return;
      }

      let html = '';
      itemsToRender.forEach(res => {
        const readingHtml = res.item.r ? `<div style="font-size:12px;font-weight:600;color:var(--accent);margin-bottom:2px;">${res.item.r}</div>` : '';
        const likeBadge = getDeckLikesSet(res.deck).has(res.id) ? `<span class="bc-like" aria-label="Liked">❤️</span>` : '';
        const deckPill = useAllDecks && browseDeckScope === 'all' ? `<span style="font-size:12px;margin-right:4px;">${res.deckFlag}</span>` : '';
        html += `
          <div class="browse-card" data-idx="${res.idx}" data-deck="${res.deck}">
            <div class="bc-title">
              ${deckPill}<span class="bc-num">${res.idx + 1}</span>
              <span class="bc-expr">${res.item.e}</span>
              ${likeBadge}
            </div>
            ${readingHtml}
            <div class="bc-mean kr">${res.item.k}</div>
          </div>
        `;
      });
      targetResultsEl.innerHTML = html;

      targetResultsEl.querySelectorAll('.browse-card').forEach(el => {
        el.addEventListener('click', () => {
          const targetDataIdx = parseInt(el.dataset.idx, 10);
          const targetDeck = el.dataset.deck || currentDeck;
          onCardSelect(targetDataIdx, targetDeck);
        });
      });
    }

    function searchBrowse(query) {
      renderBrowseInto(query, browseResults, browseCountLabel, (targetDataIdx) => {
        const foundPos = order.indexOf(targetDataIdx);
        if (foundPos !== -1) pos = foundPos;
        openFlashcardView();
        renderCard(false);
        if (!isFlipped) flipCard();
      }, false);
    }

    function searchBrowseInSheet(query) {
      if (!sheetBrowseResults || !sheetBrowseCountLabel) return;
      renderBrowseInto(query, sheetBrowseResults, sheetBrowseCountLabel, async (targetDataIdx, targetDeck) => {
        closeBrowseSheet();
        if (targetDeck && targetDeck !== currentDeck) {
          await switchDeck(targetDeck);
        }
        const foundPos = order.indexOf(targetDataIdx);
        if (foundPos !== -1) pos = foundPos;
        renderCard(true);
      }, true);
    }

    function openBrowseSheet(initialQuery) {
      if (!browseSheetOverlay) return;
      stopSpeaking();
      browseSheetOverlay.classList.remove('closing');
      browseSheetOverlay.classList.add('open');
      if (sheetBrowseInput && typeof initialQuery === 'string') {
        sheetBrowseInput.value = initialQuery;
      }
      searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
    }

    function closeBrowseSheet() {
      if (!browseSheetOverlay || !browseSheetOverlay.classList.contains('open')) return;
      browseSheetOverlay.classList.add('closing');
      setTimeout(() => {
        browseSheetOverlay.classList.remove('open', 'closing');
      }, 210);
    }

    if (hudSearchBtn) {
      hudSearchBtn.addEventListener('click', () => {
        openBrowseSheet('');
        setTimeout(() => {
          if (sheetBrowseInput) {
            try { sheetBrowseInput.focus({ preventScroll: true }); } catch (_) { sheetBrowseInput.focus(); }
          }
        }, 280);
      });
    }
    if (sheetDeckCycleBtn) {
      sheetDeckCycleBtn.addEventListener('click', () => {
        cycleBrowseDeckScope();
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      });
    }
    if (hudFilterLiked) {
      hudFilterLiked.addEventListener('click', () => {
        browseFilter = browseFilter === 'liked' ? 'all' : 'liked';
        updateBrowseFilterUI();
        openBrowseSheet('');
      });
    }
    if (sheetBrowseInput) {
      sheetBrowseInput.addEventListener('input', (e) => {
        const val = e.target.value || '';
        searchBrowseInSheet(val);
      });
    }
    if (browseSheetCloseBtn) browseSheetCloseBtn.addEventListener('click', closeBrowseSheet);
    if (browseSheetOverlay) {
      browseSheetOverlay.addEventListener('click', (e) => {
        if (e.target === browseSheetOverlay) closeBrowseSheet();
      });
    }

    if (btnBackToCards) btnBackToCards.addEventListener('click', openFlashcardView);
    if (menuBrowse) menuBrowse.addEventListener('click', openBrowseView);
    if (browseInput) browseInput.addEventListener('input', (e) => searchBrowse(e.target.value));

    // --- Zero-Dependency Client A4 PDF Generator (Multilingual + CJK Wrap) ---
    downloadPdf.addEventListener('click', async () => {
      moreMenu.classList.remove('open');
      if (!DATA.length) {
        showToast(t('pdfEmpty'));
        return;
      }
      showToast(t('pdfGenerating'));

      if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch (e) {}
      }

      const FONT_STACK = '"Plus Jakarta Sans", "Noto Sans KR", "Noto Sans JP", sans-serif';
      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext('2d');

      const itemsPerPage = 3;
      const bodyPages = Math.ceil(DATA.length / itemsPerPage);
      const tocPerPage = 36; // 2 columns x 18 rows
      const tocPages = Math.ceil(DATA.length / tocPerPage);
      const totalPages = 1 + tocPages + bodyPages;
      const pageImages = [];
      const deckTitleTpl = currentDeck === 'ja' ? t('pdfTitleJa') : t('pdfTitleEn');
      const headerTitle = deckTitleTpl.replace('{n}', String(DATA.length));
      const nowDate = new Date();
      const todayStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

      // --- 1. Cover Page ---
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top accent band
      ctx.fillStyle = '#0b8f7a';
      ctx.fillRect(0, 0, canvas.width, 28);

      // Soft background card
      ctx.fillStyle = '#f6faf9';
      ctx.strokeStyle = '#d7ebe6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(80, 140, 1080, 1420, 32);
      ctx.fill();
      ctx.stroke();

      // Badge pill
      ctx.fillStyle = '#e0f3ee';
      ctx.beginPath();
      ctx.roundRect(140, 230, 510, 48, 24);
      ctx.fill();
      ctx.fillStyle = '#0b8f7a';
      ctx.font = `bold 18px ${FONT_STACK}`;
      ctx.fillText(t('pdfCoverBadge'), 168, 261);

      // Cover main title
      ctx.fillStyle = '#161a22';
      ctx.font = `bold 56px ${FONT_STACK}`;
      const coverTitleLines = wrapText(ctx, headerTitle, 140, 380, 960, 72, 3);

      const descY = 380 + coverTitleLines * 72 + 24;
      ctx.fillStyle = '#4b5563';
      ctx.font = `500 26px ${FONT_STACK}`;
      wrapText(ctx, currentDeck === 'ja' ? t('pdfCoverDescJa') : t('pdfCoverDescEn'), 140, descY, 940, 38, 3);

      // Divider
      ctx.strokeStyle = '#d7ebe6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(140, 1020);
      ctx.lineTo(1100, 1020);
      ctx.stroke();

      // 3 Summary stat boxes
      const stats = [
        { label: t('pdfCoverCount'), val: `${DATA.length}` },
        { label: t('pdfCoverPages'), val: `${totalPages}p` },
        { label: t('pdfCoverDate'), val: todayStr }
      ];
      stats.forEach((st, idx) => {
        const bx = 140 + idx * 330;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dce7e4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, 1080, 300, 150, 20);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6a7280';
        ctx.font = `600 18px ${FONT_STACK}`;
        ctx.fillText(st.label, bx + 28, 1126);

        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 36px ${FONT_STACK}`;
        ctx.fillText(st.val, bx + 28, 1184);
      });

      // Cover footer
      ctx.fillStyle = '#6a7280';
      ctx.font = `500 20px ${FONT_STACK}`;
      ctx.fillText(t('pdfSubtitle'), 140, 1480);

      pageImages.push(canvas.toDataURL('image/jpeg', 0.92));

      // --- 2. Table of Contents Pages ---
      for (let tp = 0; tp < tocPages; tp++) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 34px ${FONT_STACK}`;
        ctx.fillText(t('pdfTocTitle'), 80, 96);

        ctx.fillStyle = '#6a7280';
        ctx.font = `500 20px ${FONT_STACK}`;
        ctx.fillText(t('pdfTocSub'), 80, 132);

        ctx.strokeStyle = '#e3e6eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(80, 158);
        ctx.lineTo(1160, 158);
        ctx.stroke();

        const tocStart = tp * tocPerPage;
        const tocSlice = DATA.slice(tocStart, tocStart + tocPerPage);
        const rowsPerCol = 18;

        tocSlice.forEach((item, idx) => {
          const globalIdx = tocStart + idx;
          const col = Math.floor(idx / rowsPerCol);
          const row = idx % rowsPerCol;
          const colX = col === 0 ? 80 : 640;
          const rowY = 216 + row * 78;
          const colW = 520;
          const targetPage = 1 + tocPages + Math.floor(globalIdx / itemsPerPage) + 1;

          // Subtle row divider
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(colX, rowY + 18);
          ctx.lineTo(colX + colW, rowY + 18);
          ctx.stroke();

          // Page number badge on right
          const pgLabel = `p.${targetPage}`;
          ctx.fillStyle = '#0b8f7a';
          ctx.font = `bold 18px ${FONT_STACK}`;
          const pgW = ctx.measureText(pgLabel).width;
          ctx.fillText(pgLabel, colX + colW - pgW, rowY);

          // Number + title (ellipsis if long)
          ctx.fillStyle = '#161a22';
          ctx.font = `600 19px ${FONT_STACK}`;
          const maxLabelW = colW - pgW - 24;
          let label = `${globalIdx + 1}. ${item.e || ''}`;
          if (ctx.measureText(label).width > maxLabelW) {
            while (label.length > 2 && ctx.measureText(label + '…').width > maxLabelW) {
              label = label.slice(0, -1);
            }
            label += '…';
          }
          ctx.fillText(label, colX, rowY);
        });

        // Footer page number
        const curPageNo = 1 + tp + 1;
        ctx.fillStyle = '#9aa3b2';
        ctx.font = `500 18px ${FONT_STACK}`;
        const pageStr = t('pdfPageOf').replace('{p}', String(curPageNo)).replace('{total}', String(totalPages));
        const pageW = ctx.measureText(pageStr).width;
        ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

        pageImages.push(canvas.toDataURL('image/jpeg', 0.92));
      }

      // --- 3. Body Card Pages ---
      for (let p = 0; p < bodyPages; p++) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Header
        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 34px ${FONT_STACK}`;
        ctx.fillText(headerTitle, 80, 96);

        ctx.fillStyle = '#6a7280';
        ctx.font = `500 20px ${FONT_STACK}`;
        ctx.fillText(t('pdfSubtitle'), 80, 132);

        ctx.strokeStyle = '#e3e6eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(80, 158);
        ctx.lineTo(1160, 158);
        ctx.stroke();

        const startIdx = p * itemsPerPage;
        const pageItems = DATA.slice(startIdx, startIdx + itemsPerPage);

        let y = 195;
        pageItems.forEach((item, i) => {
          const num = startIdx + i + 1;
          const cardH = 450;

          // Card container box
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(80, y, 1080, cardH, 20);
          ctx.fill();
          ctx.stroke();

          let curY = y + 48;

          // Expression title (wrapped for long words / CJK)
          ctx.fillStyle = '#161a22';
          ctx.font = `bold 27px ${FONT_STACK}`;
          const titleLines = wrapText(ctx, `${num}. ${item.e || ''}`, 110, curY, 1020, 34, 2);
          curY += titleLines * 34 + 2;

          // Optional reading (Japanese romaji / kana)
          if (item.r) {
            ctx.fillStyle = '#0b8f7a';
            ctx.font = `600 18px ${FONT_STACK}`;
            const rLines = wrapText(ctx, item.r, 110, curY, 1020, 24, 1);
            curY += rLines * 24 + 4;
          }

          // Korean meaning
          if (item.k) {
            ctx.fillStyle = '#0b8f7a';
            ctx.font = `bold 21px ${FONT_STACK}`;
            const kLines = wrapText(ctx, item.k, 110, curY, 1020, 27, 2);
            curY += kLines * 27 + 2;
          }

          // English meaning
          if (item.m) {
            ctx.fillStyle = '#3c4452';
            ctx.font = `600 18px ${FONT_STACK}`;
            const mLines = wrapText(ctx, `${t('pdfMeaningLabel')}: ${item.m}`, 110, curY, 1020, 24, 2);
            curY += mLines * 24 + 8;
          }

          // Why Box
          const whyH = 112;
          ctx.fillStyle = '#eef5f3';
          ctx.beginPath();
          ctx.roundRect(110, curY, 1020, whyH, 12);
          ctx.fill();

          ctx.fillStyle = '#0b8f7a';
          ctx.font = `bold 15px ${FONT_STACK}`;
          ctx.fillText(t('pdfWhyLabel'), 128, curY + 26);

          ctx.fillStyle = '#161a22';
          ctx.font = `18px ${FONT_STACK}`;
          wrapText(ctx, item.w || '', 128, curY + 54, 984, 25, 3);
          curY += whyH + 22;

          // Example (wrapped up to 3 lines for long EN/JA sentences)
          ctx.fillStyle = '#6a7280';
          ctx.font = `bold 15px ${FONT_STACK}`;
          ctx.fillText(t('pdfExampleLabel'), 110, curY);
          curY += 26;

          ctx.fillStyle = '#161a22';
          ctx.font = `italic 19px ${FONT_STACK}`;
          wrapText(ctx, item.x || '', 110, curY, 1020, 26, 3);

          y += cardH + 34;
        });

        // Footer & Page number
        const curBodyPageNo = 1 + tocPages + p + 1;
        ctx.fillStyle = '#9aa3b2';
        ctx.font = `500 18px ${FONT_STACK}`;
        const pageStr = t('pdfPageOf').replace('{p}', String(curBodyPageNo)).replace('{total}', String(totalPages));
        const pageW = ctx.measureText(pageStr).width;
        ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        pageImages.push(dataUrl);
      }

      const pdfBlob = createPdfFromJpegDataUrls(pageImages, 1240, 1754);
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daily-express-${currentDeck}-${DATA.length}-${currentLang}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(t('pdfDone'));
    });

    function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 0) {
      const src = String(text || '').replace(/\r?\n/g, ' ').trim();
      if (!src) return 0;
      const tokens = src.split(/(\s+)/);
      const lines = [];
      let line = '';

      function pushWrappedChars(word) {
        for (const ch of Array.from(word)) {
          const test = line + ch;
          if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line.trimEnd());
            line = ch;
          } else {
            line = test;
          }
        }
      }

      for (const tok of tokens) {
        if (!tok) continue;
        if (/^\s+$/.test(tok)) {
          if (line && ctx.measureText(line + ' ').width <= maxWidth) {
            line += ' ';
          }
          continue;
        }
        const testLine = line + tok;
        if (ctx.measureText(testLine).width <= maxWidth) {
          line = testLine;
        } else {
          if (line.trim()) {
            lines.push(line.trimEnd());
            line = '';
          }
          if (ctx.measureText(tok).width > maxWidth) {
            pushWrappedChars(tok);
          } else {
            line = tok;
          }
        }
      }
      if (line.trim()) lines.push(line.trimEnd());

      const limit = maxLines > 0 ? Math.min(lines.length, maxLines) : lines.length;
      for (let i = 0; i < limit; i++) {
        let out = lines[i];
        if (maxLines > 0 && i === limit - 1 && lines.length > maxLines) {
          while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) {
            out = out.slice(0, -1);
          }
          out += '…';
        }
        ctx.fillText(out, x, y + i * lineHeight);
      }
      return limit;
    }

    function createPdfFromJpegDataUrls(dataUrls, widthPt, heightPt) {
      // Standard minimal PDF 1.4 structure
      let pdfStr = '%PDF-1.4\n';
      const offsets = [];

      function addObj(content) {
        offsets.push(pdfStr.length);
        pdfStr += `${offsets.length} 0 obj\n${content}\nendobj\n`;
        return offsets.length;
      }

      // 1: Catalog
      // 2: Pages
      const catalogObj = 1;
      const pagesObj = 2;

      const pageObjIds = [];
      const imageObjIds = [];

      // Pre-reserve
      offsets.push(pdfStr.length);
      pdfStr += '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';

      offsets.push(pdfStr.length);
      // Pages placeholder, will overwrite later
      const pagesPlaceholderIdx = pdfStr.length;
      pdfStr += '2 0 obj\n<< /Type /Pages /Count ' + dataUrls.length + ' /Kids [';
      for (let i = 0; i < dataUrls.length; i++) {
        pdfStr += `${5 + i * 3} 0 R `;
      }
      pdfStr += '] >>\nendobj\n';

      dataUrls.forEach((dUrl, idx) => {
        const base64Data = dUrl.split(',')[1];
        const binary = atob(base64Data);
        const imgLen = binary.length;

        // Image XObject
        const imgObjId = addObj(
          `<< /Type /XObject /Subtype /Image /Width ${widthPt} /Height ${heightPt} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgLen} >>\nstream\n` +
          binary +
          '\nendstream'
        );

        // Content stream to draw image full page
        const contentStream = `q ${widthPt} 0 0 ${heightPt} 0 0 cm /Im${idx + 1} Do Q`;
        const contentObjId = addObj(
          `<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`
        );

        // Page Object
        addObj(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents ${contentObjId} 0 R /Resources << /XObject << /Im${idx + 1} ${imgObjId} 0 R >> >> >>`
        );
      });

      const xrefOffset = pdfStr.length;
      pdfStr += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
      offsets.forEach(off => {
        pdfStr += String(off).padStart(10, '0') + ' 00000 n \n';
      });
      pdfStr += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

      // Convert binary string to Uint8Array
      const len = pdfStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = pdfStr.charCodeAt(i) & 0xff;
      }
      return new Blob([bytes], { type: 'application/pdf' });
    }

    function updateDynamicCounts() {
      const cfg = getDeckConfig();
      const total = DATA.length;
      const brandLabelEl = document.getElementById('brandLabel');
      const listTitleEl = document.getElementById('listTitle');
      const menuListSpan = menuList ? menuList.querySelector('span') : null;
      if (brandLabelEl) {
        brandLabelEl.textContent = total > 0 ? `${total} ${cfg.name}` : `${cfg.name} (0)`;
      }
      if (currentLang === 'en') {
        if (menuListSpan) menuListSpan.textContent = `All ${total}`;
        if (listTitleEl) listTitleEl.textContent = `All ${total} ${cfg.fullNameEn}`;
      } else if (currentLang === 'ja') {
        if (menuListSpan) menuListSpan.textContent = `すべて ${total}件`;
        if (listTitleEl) listTitleEl.textContent = `全${total}件 · ${cfg.fullNameEn}`;
      } else {
        if (menuListSpan) menuListSpan.textContent = `전체 ${total}개 · All ${total}`;
        if (listTitleEl) listTitleEl.textContent = `전체 ${total}개 ${cfg.fullNameKo} · All ${total}`;
      }
      if (browseCountLabel) {
        if (currentLang === 'en') browseCountLabel.textContent = `All ${total} expressions`;
        else if (currentLang === 'ja') browseCountLabel.textContent = `全${total}件の表現`;
        else browseCountLabel.textContent = `전체 ${total}개 · All ${total} expressions`;
      }
    }

    function getFrontHintText(lang) {
      if (lang === 'en') return 'Tap to flip / Swipe ← →';
      if (lang === 'ja') return 'タップで意味表示 / 左右にスワイプ ← →';
      return '탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →';
    }

    // --- Language Toggle Logic (공통 순환 토글 한/En/日) ---
    function setLanguage(lang, persist = true) {
      if (lang !== 'ko' && lang !== 'en' && lang !== 'ja') lang = 'ko';
      currentLang = lang;
      document.documentElement.lang = lang;
      if (persist) {
        try {
          localStorage.setItem(KEY_LANG, lang);
        } catch (e) {}
      }
      if (window.pklLangCtrl && window.pklLangCtrl.getLang() !== lang) {
        window.pklLangCtrl.setLang(lang, false);
      }
      updateDynamicCounts();

      // Update share button, all moreMenu items, quiz title & bottom stats
      if (shareBtn) {
        shareBtn.setAttribute('title', t('shareTitle'));
        shareBtn.setAttribute('aria-label', t('shareAria'));
      }
      const setSpanText = (el, text) => {
        if (!el) return;
        const sp = el.querySelector('span');
        if (sp) sp.textContent = text;
        else el.textContent = text;
      };
      setSpanText(menuCards, t('menuCards'));
      setSpanText(menuQuiz, t('menuQuiz'));
      setSpanText(document.getElementById('menuReview'), t('menuReview'));
      setSpanText(shareBtn, t('menuShareLabel'));
      const menuFontSizeLabelEl = document.getElementById('menuFontSizeLabel');
      if (menuFontSizeLabelEl) menuFontSizeLabelEl.textContent = t('menuFontSizeLabel');
      const menuLangLabelEl = document.getElementById('menuLangLabel');
      if (menuLangLabelEl) menuLangLabelEl.textContent = t('menuLangLabel');
      updateThemeButtonUI(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
      syncMenuLangPills();
      setSpanText(menuBrowse, t('menuBrowse'));
      setSpanText(listenBtn, t('listenBtn'));
      setSpanText(markKnow, t('markKnow'));
      setSpanText(markLearn, t('markLearn'));
      setSpanText(shuffleBtn, t('shuffleBtn'));
      setSpanText(downloadPdf, t('downloadPdf'));
      const resetSeenLabelEl = document.getElementById('resetSeenLabel');
      if (resetSeenLabelEl) resetSeenLabelEl.textContent = t('resetSeen');
      const menuClearCacheLabelEl = document.getElementById('menuClearCacheLabel');
      if (menuClearCacheLabelEl) menuClearCacheLabelEl.textContent = t('menuClearCache');
      const quizTitleEl = document.getElementById('quizTitle');
      if (quizTitleEl) quizTitleEl.textContent = t('quizTitle');
      updateStats();

      const deckSelectLabelEl = document.getElementById('deckSelectLabel');

      if (lang === 'en') {
        moreText.textContent = 'More';
        frontHint.textContent = 'Tap to flip / Swipe ← →';
        swipeHint.textContent = 'Swipe left/right ← →';
        backWhyLabel.textContent = 'Why it means that';
        backExampleLabel.textContent = 'Example';
        listenFrontLabel.textContent = 'Listen';
        listenExLabel.textContent = 'Listen';
        btnBackToCards.textContent = '‹ Back to flashcards';
        browseHeading.textContent = 'Browse';
        browseDesc.innerHTML = 'Can\'t recall the exact expression? Search by related keywords or situation.<br />Ex: nervous, stuck, secret, comparison';
        browseInput.placeholder = 'Search by keyword · Search';
        if (browseSheetTitle) browseSheetTitle.textContent = 'Browse';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = 'Search by keyword · Search';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = 'Learning Deck';
      } else if (lang === 'ja') {
        moreText.textContent = 'その他';
        frontHint.textContent = 'タップで意味表示 / 左右にスワイプ ← →';
        swipeHint.textContent = '左右にスワイプ ← →';
        backWhyLabel.textContent = '意味・ニュアンス';
        backExampleLabel.textContent = '例文';
        listenFrontLabel.textContent = '再生';
        listenExLabel.textContent = '再生';
        btnBackToCards.textContent = '‹ カードに戻る';
        browseHeading.textContent = '検索';
        browseDesc.innerHTML = '思い浮かぶキーワードで表現を探せます。<br />例: 緊張 · 秘密 · nervous';
        browseInput.placeholder = 'キーワードで検索';
        if (browseSheetTitle) browseSheetTitle.textContent = '検索';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = 'キーワードで検索';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = '学習言語 · Deck';
      } else {
        moreText.textContent = '더보기';
        frontHint.textContent = '탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →';
        swipeHint.textContent = '좌우로 쓸어 넘기기 · Swipe ← →';
        backWhyLabel.textContent = 'Why it means that · 왜?';
        backExampleLabel.textContent = 'Example · 예문';
        listenFrontLabel.textContent = '듣기';
        listenExLabel.textContent = '듣기';
        btnBackToCards.textContent = '‹ 플래시카드로 돌아가기 · Back to flashcards';
        browseHeading.textContent = '찾아보기';
        browseDesc.innerHTML = '그게 뭐였더라... 아리까리할 때, 기억나는 연관 단어로 찾아보세요.<br />예: 긴장 · 곤란 · 비밀 · nervous';
        browseInput.placeholder = '연관 단어로 검색 · Search';
        if (browseSheetTitle) browseSheetTitle.textContent = '찾아보기';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = '연관 단어로 검색 · Search';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = '학습 언어 · Deck';
      }
      if (typeof syncSelectStudyLangToggleBtns === 'function') {
        syncSelectStudyLangToggleBtns(currentDeck, lang);
      }
      if (dockListenBtn) {
        dockListenBtn.setAttribute('aria-label', t('dockListen'));
        dockListenBtn.title = t('dockListen');
      }
      if (dockCopyBtn) {
        const copyTitle = t(!isFlipped ? 'exprCopyTitle' : 'exampleCopyTitle');
        dockCopyBtn.title = copyTitle;
        dockCopyBtn.setAttribute('aria-label', copyTitle);
      }
      const copyExEl = document.getElementById('btnCopyExample');
      if (copyExEl) {
        copyExEl.title = t('exampleCopyTitle');
        copyExEl.setAttribute('aria-label', t('exampleCopyTitle'));
      }
      if (browseView && browseView.style.display !== 'none') {
        searchBrowse(browseInput.value);
      } else {
        updateBrowseFilterUI();
      }
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      }
      if (listSheet && listSheet.classList.contains('open')) {
        renderList();
      }
      if (quizSheet && quizSheet.classList.contains('open') && DATA.length > 0) {
        renderQuizQuestion();
      }
      if (reviewModal && reviewModal.classList.contains('open')) {
        renderReview();
      } else if (typeof localizeReviewStatic === 'function') {
        localizeReviewStatic();
      }
      if (typeof syncWcStatusUI === 'function') syncWcStatusUI();
      loadSoundSetting();
      renderCard(false);
    }

    // --- UI Language 3-Pill Toggle inside #moreMenu (한 / En / 日) ---
    function syncMenuLangPills() {
      document.querySelectorAll('#menuLangPills .menu-lang-pill').forEach(btn => {
        const on = btn.dataset.lang === currentLang;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    document.querySelectorAll('#menuLangPills .menu-lang-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lang;
        if (next && next !== currentLang) {
          if (typeof playTap === 'function') playTap();
          setLanguage(next, true);
        } else {
          syncMenuLangPills();
        }
      });
    });
    syncMenuLangPills();

    // --- Unified Expressions Loader ---
    // 조회 순서: localStorage 캐시(de_expressions_cache_v1, 버전/updatedAt·metaKey 비교)
    //   → Firestore `expressions` (meta 1회 + 바뀐 경우에만 트랙 문서)
    //   → 실패/미적재 시 data/expressions.json 정적 폴백 → 그래도 실패하면 build.py 내장 DATA 유지
    const UNIFIED_DATA_FILE = 'data/expressions.json';
    const UNIFIED_CACHE_KEY = 'daily-express:expressions-unified-v2';
    const EXPRESSIONS_FB_CACHE_KEY = 'de_expressions_cache_v1';
    let ALL_UNIFIED_ITEMS = [];

    function readCachedExpressionsPayload() {
      // 1) Firebase 캐시(de_expressions_cache_v1): {version, schema, updatedAt, metaKey, source, syncedAt, items}
      try {
        const raw = localStorage.getItem(EXPRESSIONS_FB_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items) && parsed.items.length) return parsed;
        }
      } catch (_) {}
      // 2) 레거시 캐시(daily-express:expressions-unified-v2)
      try {
        const raw = localStorage.getItem(UNIFIED_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) return parsed;
      } catch (_) {}
      return null;
    }

    function cachedExpressionsMetaKey() {
      try {
        const raw = localStorage.getItem(EXPRESSIONS_FB_CACHE_KEY);
        if (!raw) return '';
        const parsed = JSON.parse(raw);
        return parsed && parsed.metaKey ? String(parsed.metaKey) : '';
      } catch (_) {}
      return '';
    }

    function saveCachedExpressionsPayload(payload, source) {
      try {
        const items = Array.isArray(payload.items) ? payload.items : [];
        const envelope = {
          version: payload.version || 2,
          schema: payload.schema || 'unified-iso-639-1',
          updatedAt: payload.updatedAt || null,
          contentHash: payload.contentHash || null,
          metaKey: payload.metaKey || null,
          source: source || 'static',
          syncedAt: Date.now(),
          itemCount: items.length,
          items: items
        };
        localStorage.setItem(EXPRESSIONS_FB_CACHE_KEY, JSON.stringify(envelope));
        // 레거시 키도 최신 내용으로 유지(이전 버전 앱·롤백 호환)
        localStorage.setItem(UNIFIED_CACHE_KEY, JSON.stringify({ version: envelope.version, schema: envelope.schema, items: items }));
      } catch (_) {}
    }

    function splitUnifiedItems(allItems) {
      ALL_UNIFIED_ITEMS = Array.isArray(allItems) ? allItems : [];
      DECK_ITEMS_CACHE.en = ALL_UNIFIED_ITEMS.filter(it => String(it.trackId || 'en') === 'en');
      DECK_ITEMS_CACHE.ja = ALL_UNIFIED_ITEMS.filter(it => String(it.trackId || 'en') === 'ja');
    }

    function applyExpressionsItems(items, preservePosition) {
      if (typeof failedAudioKeys !== 'undefined') failedAudioKeys.clear();
      const prevItem = (preservePosition && DATA.length && order.length && DATA[order[pos]]) ? DATA[order[pos]] : null;
      const prevId = prevItem ? (prevItem.id || prevItem.e) : null;
      DATA = items;
      BROWSE_KEYWORDS = items.map(it => it.keywords || []);
      buildSearchIndex();
      loadSeen();
      loadKnown();
      loadLeitner();
      loadLikes();
      loadQuizHistory();
      order = priorityOrder();
      if (preservePosition && prevId) {
        const foundPos = order.findIndex(idx => (DATA[idx].id || DATA[idx].e) === prevId);
        pos = foundPos >= 0 ? foundPos : Math.min(pos, Math.max(0, order.length - 1));
      } else {
        pos = 0;
      }
      updateDynamicCounts();
    }

    async function fetchAndSyncExpressions(hasCached) {
      let payload = null;
      let source = null;

      // 1) Firestore `expressions` — meta 문서 1회 비교, 바뀐 경우에만 트랙 문서 읽기
      try {
        const fb = window.DeFirebaseData || window.FirebaseDataCache;
        if (fb && typeof fb.loadExpressions === 'function') {
          const r = await fb.loadExpressions({ cachedMetaKey: cachedExpressionsMetaKey() });
          if (r && r.status === 'unchanged') {
            const cachedNow = readCachedExpressionsPayload();
            return cachedNow && Array.isArray(cachedNow.items) ? cachedNow.items : null;
          }
          if (r && r.status === 'ok' && Array.isArray(r.items) && r.items.length) {
            payload = {
              version: r.version || 2,
              schema: r.schema || 'unified-iso-639-1',
              updatedAt: r.updatedAt || null,
              contentHash: r.contentHash || null,
              metaKey: r.metaKey || null,
              items: r.items
            };
            source = 'firestore';
          }
        }
      } catch (_) {}

      // 2) 정적 폴백: data/expressions.json
      if (!payload) {
        try {
          const resp = await fetch(UNIFIED_DATA_FILE, { cache: 'no-cache' });
          if (resp && resp.ok) {
            const p = await resp.json();
            if (p && Array.isArray(p.items)) {
              payload = p;
              source = 'static';
            }
          }
        } catch (_) {}
      }

      if (!payload) return null;

      const nextRaw = JSON.stringify(payload.items);
      const prev = readCachedExpressionsPayload();
      const prevRaw = prev ? JSON.stringify(prev.items) : null;
      saveCachedExpressionsPayload(payload, source);
      splitUnifiedItems(payload.items);
      if (hasCached && prevRaw !== nextRaw) {
        applyExpressionsItems(DECK_ITEMS_CACHE[currentDeck] || [], true);
        renderCard(true);
        updateStats();
        if (browseView && browseView.style.display !== 'none') {
          searchBrowse(browseInput.value);
        }
        if (listSheet && listSheet.classList.contains('open')) {
          renderList();
        }
      }
      return payload.items;
    }

    const STUDY_LANG_OPTIONS = [
      { deck: 'en', flag: '🇺🇸', code: 'EN', labels: { ko: '영어', en: 'English', ja: '英語' } },
      { deck: 'ja', flag: '🇯🇵', code: 'JP', labels: { ko: '일본어', en: 'Japanese', ja: '日本語' } },
    ];
    const studyLangToggleBtns = [];

    function SelectStudyLangToggleBtn(options) {
      const opts = options || {};
      const display = opts.display === 'compact' ? 'compact' : 'fill';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = opts.id || ('studyLangToggle_' + display);
      btn.className = 'prj-btn study-lang-toggle is-' + display;
      btn.dataset.display = display;
      btn.addEventListener('click', () => {
        const curIdx = Math.max(0, STUDY_LANG_OPTIONS.findIndex((item) => item.deck === currentDeck));
        const nextOpt = STUDY_LANG_OPTIONS[(curIdx + 1) % STUDY_LANG_OPTIONS.length];
        switchDeck(nextOpt.deck);
      });
      studyLangToggleBtns.push(btn);
      return btn;
    }

    function syncSelectStudyLangToggleBtns(deck, lang) {
      const activeOpt = STUDY_LANG_OPTIONS.find((item) => item.deck === deck) || STUDY_LANG_OPTIONS[0];
      const l = lang || currentLang || 'ko';
      const langLabel = activeOpt.labels[l] || activeOpt.labels.ko;
      const ariaSwitch = l === 'en' ? 'Switch study language' : (l === 'ja' ? '学習言語を切り替え' : '학습 언어 전환');
      studyLangToggleBtns.forEach((btn) => {
        const display = btn.dataset.display;
        btn.setAttribute('aria-label', ariaSwitch + ': ' + langLabel);
        btn.title = ariaSwitch + ' (' + langLabel + ')';
        if (display === 'compact') {
          btn.innerHTML = '<span class="slt-flag">' + activeOpt.flag + '</span><span class="slt-code">' + activeOpt.code + '</span>';
        } else {
          btn.innerHTML = '<span class="slt-main"><span class="slt-flag">' + activeOpt.flag + '</span><span class="slt-label">' + langLabel + '</span></span><span class="slt-cycle" aria-hidden="true">⇄</span>';
        }
      });
    }

    if (menuStudyLangSlot) {
      menuStudyLangSlot.appendChild(SelectStudyLangToggleBtn({ id: 'menuStudyLangToggleBtn', display: 'fill' }));
    }
    if (dockStudyLangSlot) {
      dockStudyLangSlot.appendChild(SelectStudyLangToggleBtn({ id: 'dockStudyLangToggleBtn', display: 'compact' }));
    }

    function updateDeckUI(deck) {
      document.documentElement.setAttribute('data-deck', deck);
      syncSelectStudyLangToggleBtns(deck, currentLang);
      if (deckActiveBadge) {
        deckActiveBadge.textContent = deck === 'ja' ? 'JA' : 'EN';
      }
    }

    async function loadAndApplyDeck(deck) {
      currentDeck = deck;
      updateDeckUI(deck);
      if (ALL_UNIFIED_ITEMS.length) {
        applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        renderCard(true);
        updateStats();
        return;
      }
      const cached = readCachedExpressionsPayload();
      if (cached && Array.isArray(cached.items)) {
        splitUnifiedItems(cached.items);
        applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        renderCard(true);
        fetchAndSyncExpressions(true);
      } else {
        const freshItems = await fetchAndSyncExpressions(false);
        if (freshItems && freshItems.length) {
          applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        } else if (DATA.length) {
          // Firestore·정적 JSON 둘 다 실패 → build.py가 내장한 DATA(영어 덱)로 폴백
          const embedded = DATA.filter(it => String(it.trackId || 'en') === deck);
          applyExpressionsItems(embedded, false);
        } else {
          applyExpressionsItems([], false);
        }
        renderCard(true);
      }
      updateStats();
    }

    // --- WordCloud 3D Translucent Glass Sphere (1000+ Ready · Flower/Fruit Nodes) ---
    const menuWordCloud = document.getElementById('menuWordCloud');
    const wordCloudView = document.getElementById('wordCloudView');
    const wcBackBtn = document.getElementById('wcBackBtn');
    const wcScopeBtn = document.getElementById('wcScopeBtn');
    const wcLegendUnseenBtn = document.getElementById('wcLegendUnseenBtn');
    const wcLegendSeenBtn = document.getElementById('wcLegendSeenBtn');
    const wcHintDrag = document.getElementById('wcHintDrag');
    const wcRefreshBtn = document.getElementById('wcRefreshBtn');
    const wcSearchInput = document.getElementById('wcSearchInput');
    const wcSearchClear = document.getElementById('wcSearchClear');
    const wcZoomInBtn = document.getElementById('wcZoomInBtn');
    const wcZoomOutBtn = document.getElementById('wcZoomOutBtn');
    const wcStage = document.getElementById('wcStage');
    const wcCanvas = document.getElementById('wordCloudCanvas');
    const wcPopover = document.getElementById('wcPopover');
    const wcPopCloseBtn = document.getElementById('wcPopCloseBtn');
    const wcPopExpr = document.getElementById('wcPopExpr');
    const wcPopReading = document.getElementById('wcPopReading');
    const wcPopKo = document.getElementById('wcPopKo');
    const wcPopEn = document.getElementById('wcPopEn');
    const wcPopLinks = document.getElementById('wcPopLinks');
    const wcPopListenBtn = document.getElementById('wcPopListenBtn');
    const wcPopGoBtn = document.getElementById('wcPopGoBtn');

    let wcScope = 'all';   // 'all' | 'en' | 'ja'
    let wcStatus = 'all';  // 'all' | 'unseen' | 'seen'
    let wcNodes = [];
    let wcSelectedKey = null;
    let wcRafId = null;

    // 3D Sphere camera & physics state
    let wcYaw = 0.35;
    let wcPitch = -0.18;
    let wcVelYaw = 0.0022;
    let wcVelPitch = 0;
    let wcZoom = 1.0;
    let wcTargetZoom = 1.0;
    let wcTargetYaw = null;
    let wcTargetPitch = null;
    let wcDragging = false;
    let wcMoved = false;
    let wcLastX = 0;
    let wcLastY = 0;
    let wcPinchDist = 0;
    let wcTouchStartZoom = 1.0;

    // Bottom legend cycle-filter pills (synced with #wcScopeBtn)
    // wcStatus: 'all' | 'unseen' | 'unseen:ja' | 'unseen:en' | 'seen' | 'seen:ja' | 'seen:en'
    function parseWcStatus(st) {
      if (st === 'unseen' || st === 'seen') return { kind: st, track: 'all' };
      if (st === 'unseen:ja' || st === 'seen:ja') return { kind: st.slice(0, st.indexOf(':')), track: 'ja' };
      if (st === 'unseen:en' || st === 'seen:en') return { kind: st.slice(0, st.indexOf(':')), track: 'en' };
      return { kind: 'all', track: 'all' };
    }

    function wcStatusValue(kind, scope) {
      if (kind !== 'unseen' && kind !== 'seen') return 'all';
      return (scope === 'en' || scope === 'ja') ? `${kind}:${scope}` : kind;
    }

    function setWcScopeBtnLabel() {
      if (!wcScopeBtn) return;
      wcScopeBtn.textContent = wcScope === 'en' ? '🇺🇸' : (wcScope === 'ja' ? '🇯🇵' : '🌐');
      const scopeLabel = wcScope === 'en' ? t('wcScopeAriaEn') : (wcScope === 'ja' ? t('wcScopeAriaJa') : t('wcScopeAriaAll'));
      wcScopeBtn.setAttribute('aria-label', scopeLabel);
      wcScopeBtn.title = scopeLabel;
    }

    function syncWcStatusUI() {
      const info = parseWcStatus(wcStatus);
      const unseenBtn = document.getElementById('wcLegendUnseenBtn');
      const seenBtn = document.getElementById('wcLegendSeenBtn');
      const dragHint = document.getElementById('wcHintDrag');
      const groupPill = document.getElementById('wcHintPill');
      let unseenLabel = t('wcLegendUnseen');
      let seenLabel = t('wcLegendSeen');
      let unseenSel = false, seenSel = false, unseenMute = false, seenMute = false;
      if (info.kind === 'unseen') {
        unseenSel = true;
        seenMute = true;
        unseenLabel = info.track === 'ja' ? t('wcLegendUnseenJa') : (info.track === 'en' ? t('wcLegendUnseenEn') : t('wcLegendUnseen'));
        seenLabel = t('wcLegendSeenMuted');
      } else if (info.kind === 'seen') {
        seenSel = true;
        unseenMute = true;
        seenLabel = info.track === 'ja' ? t('wcLegendSeenJa') : (info.track === 'en' ? t('wcLegendSeenEn') : t('wcLegendSeen'));
        unseenLabel = t('wcLegendUnseenMuted');
      }
      if (unseenBtn) {
        unseenBtn.textContent = unseenLabel;
        unseenBtn.classList.toggle('is-selected', unseenSel);
        unseenBtn.classList.toggle('is-muted', unseenMute);
        unseenBtn.setAttribute('aria-pressed', unseenSel ? 'true' : 'false');
        unseenBtn.title = t('wcLegendUnseenTitle');
      }
      if (seenBtn) {
        seenBtn.textContent = seenLabel;
        seenBtn.classList.toggle('is-selected', seenSel);
        seenBtn.classList.toggle('is-muted', seenMute);
        seenBtn.setAttribute('aria-pressed', seenSel ? 'true' : 'false');
        seenBtn.title = t('wcLegendSeenTitle');
      }
      if (dragHint) dragHint.textContent = t('wcHintDrag');
      if (groupPill) groupPill.setAttribute('aria-label', t('wcLegendGroupAria'));
      // Surrounding 지식맵 static UI (kept in sync with UI_I18N ko/en/ja)
      const wcTitleEl = document.getElementById('wcTitle');
      if (wcTitleEl) {
        const sp = wcTitleEl.querySelector('span');
        if (sp) sp.textContent = t('wcTitle');
      }
      if (wcBackBtn) {
        wcBackBtn.setAttribute('aria-label', t('wcBack'));
        wcBackBtn.title = t('wcBack');
      }
      if (wcRefreshBtn) {
        wcRefreshBtn.setAttribute('aria-label', t('wcRefreshTitle'));
        wcRefreshBtn.title = t('wcRefreshTitle');
      }
      setWcScopeBtnLabel();
      if (wcSearchInput) wcSearchInput.placeholder = t('wcSearchPlaceholder');
      if (wcSearchClear) wcSearchClear.setAttribute('aria-label', t('wcSearchClearAria'));
      if (wcZoomInBtn) wcZoomInBtn.setAttribute('aria-label', t('wcZoomInAria'));
      if (wcZoomOutBtn) wcZoomOutBtn.setAttribute('aria-label', t('wcZoomOutAria'));
      if (wcPopCloseBtn) wcPopCloseBtn.setAttribute('aria-label', t('wcCloseAria'));
      if (wcPopListenBtn) wcPopListenBtn.textContent = t('wcPopListen');
      if (wcPopGoBtn) wcPopGoBtn.textContent = t('wcPopGo');
    }

    function setWcStatus(next) {
      const validStates = ['all', 'unseen', 'unseen:ja', 'unseen:en', 'seen', 'seen:ja', 'seen:en'];
      wcStatus = validStates.indexOf(next) >= 0 ? next : 'all';
      const info = parseWcStatus(wcStatus);
      // Keep the top scope chip aligned: a language-specific status owns the scope, and
      // returning to 'all' always shows every node (scope back to ALL).
      wcScope = info.kind === 'all' ? 'all' : info.track;
      setWcScopeBtnLabel();
      wcSelectedKey = null;
      if (wcPopover) wcPopover.classList.remove('open');
      syncWcStatusUI();
      buildWordCloudScene();
    }

    function cycleWcLegendStatus(kind) {
      const cyc = kind === 'seen'
        ? ['seen', 'seen:ja', 'seen:en']
        : ['unseen', 'unseen:ja', 'unseen:en'];
      const idx = cyc.indexOf(wcStatus);
      // From 'all' (or the other kind) -> kind:all -> kind:ja -> kind:en -> all
      const next = idx === -1 ? cyc[0] : (idx + 1 < cyc.length ? cyc[idx + 1] : 'all');
      setWcStatus(next);
    }

    function getSeenSetForTrack(trackId) {
      if (trackId === currentDeck) {
        return new Set(seenArray.map(String));
      }
      try {
        const cfg = getDeckConfig(trackId);
        if (cfg && cfg.seenKey) {
          const raw = localStorage.getItem(cfg.seenKey);
          if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) return new Set(arr.map(String));
          }
        }
      } catch (_) {}
      return new Set();
    }

    function isNodeSeen(trackId, itemId) {
      return getSeenSetForTrack(trackId).has(String(itemId));
    }

    // Draw custom crisp Flower (Rose / Sakura) or Fruit (Apple / Persimmon) vector glyph
    function drawSphereNodeGlyph(ctx, x, y, r, trackId, isSeen, alpha) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.12, Math.min(1, alpha));
      ctx.translate(x, y);
      if (!isSeen) {
        if (trackId === 'ja') {
          // 🌸 Cherry Blossom (Sakura): 5 soft pink petals + golden center
          for (let p = 0; p < 5; p++) {
            ctx.save();
            ctx.rotate((p * Math.PI * 2) / 5 - Math.PI / 2);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-r * 0.55, -r * 0.45, -r * 0.42, -r * 1.05, 0, -r * 0.88);
            ctx.bezierCurveTo(r * 0.42, -r * 1.05, r * 0.55, -r * 0.45, 0, 0);
            ctx.fillStyle = p % 2 === 0 ? '#f9a8d4' : '#fbcfe8';
            ctx.fill();
            ctx.strokeStyle = 'rgba(219, 39, 119, 0.35)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
            ctx.restore();
          }
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
        } else {
          // 🌹 Rose: layered crimson petals + emerald sepal leaves
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.ellipse(-r * 0.48, r * 0.46, r * 0.36, r * 0.16, -0.5, 0, Math.PI * 2);
          ctx.ellipse(r * 0.48, r * 0.46, r * 0.36, r * 0.16, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
          ctx.fillStyle = '#e11d48';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-r * 0.12, -r * 0.08, r * 0.54, 0, Math.PI * 2);
          ctx.fillStyle = '#fb7185';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(r * 0.06, r * 0.04, r * 0.30, 0, Math.PI * 2);
          ctx.fillStyle = '#be123c';
          ctx.fill();
        }
      } else {
        if (trackId === 'ja') {
          // 🍊 Persimmon (감): warm orange-red rounded fruit + 4-leaf green calyx (꼭지)
          const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 0.88);
          grad.addColorStop(0, '#fdba74');
          grad.addColorStop(0.45, '#f97316');
          grad.addColorStop(1, '#c2410c');
          ctx.beginPath();
          ctx.ellipse(0, r * 0.08, r * 0.84, r * 0.74, 0, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          // Green 4-point calyx leaf on top
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.52);
          ctx.lineTo(-r * 0.44, -r * 0.72);
          ctx.lineTo(-r * 0.14, -r * 0.42);
          ctx.lineTo(0, -r * 0.84);
          ctx.lineTo(r * 0.14, -r * 0.42);
          ctx.lineTo(r * 0.44, -r * 0.72);
          ctx.closePath();
          ctx.fill();
        } else {
          // 🍎 Apple: glossy red apple + stem + green leaf
          const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.22, r * 0.1, 0, 0, r * 0.88);
          grad.addColorStop(0, '#fca5a5');
          grad.addColorStop(0.35, '#ef4444');
          grad.addColorStop(1, '#b91c1c');
          ctx.beginPath();
          ctx.arc(-r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
          ctx.arc(r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = Math.max(1.2, r * 0.16);
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.42);
          ctx.lineTo(r * 0.08, -r * 0.86);
          ctx.stroke();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(r * 0.34, -r * 0.66, r * 0.32, r * 0.16, -0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function buildWordCloudScene(focusItem = null) {
      if (!wcCanvas || !wcStage) return;
      const w = wcStage.clientWidth || 390;
      const h = wcStage.clientHeight || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      wcCanvas.width = Math.floor(w * dpr);
      wcCanvas.height = Math.floor(h * dpr);

      const enSeen = getSeenSetForTrack('en');
      const jaSeen = getSeenSetForTrack('ja');
      const stInfo = parseWcStatus(wcStatus);
      const pool = (ALL_UNIFIED_ITEMS || []).filter((it) => {
        const tid = String(it.trackId || 'en');
        if (wcScope !== 'all' && tid !== wcScope) return false;
        if (stInfo.track !== 'all' && tid !== stInfo.track) return false;
        const seen = tid === 'ja' ? jaSeen.has(String(it.id)) : enSeen.has(String(it.id));
        if (stInfo.kind === 'seen' && !seen) return false;
        if (stInfo.kind === 'unseen' && seen) return false;
        return true;
      });
      if (!pool.length) {
        wcNodes = [];
        return;
      }

      // Fibonacci Sphere uniform placement (handles 100 to 2,000+ expressions evenly!)
      const n = pool.length;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      wcNodes = pool.map((it, idx) => {
        const tid = String(it.trackId || 'en');
        const key = `${tid}:${it.id}`;
        const seen = tid === 'ja' ? jaSeen.has(String(it.id)) : enSeen.has(String(it.id));
        const y = n === 1 ? 0 : 1 - (idx / (n - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const x = Math.cos(theta) * radiusAtY;
        const z = Math.sin(theta) * radiusAtY;
        const raw = it.e || '';
        const label = raw.length > 20 ? raw.slice(0, 18) + '…' : raw;
        return {
          key,
          trackId: tid,
          item: it,
          seen,
          label,
          sx: x,
          sy: y,
          sz: z,
          px: 0,
          py: 0,
          pz: 0,
          scale: 1,
          hitR: 22
        };
      });

      if (focusItem) {
        const fk = `${String(focusItem.trackId || 'en')}:${focusItem.id}`;
        const fNode = wcNodes.find(nd => nd.key === fk);
        if (fNode) rotateSphereToNode(fNode, true);
      }
    }

    function rotateSphereToNode(node, zoomIn = true) {
      if (!node) return;
      // Rotate unit vector (sx, sy, sz) to front-center (0, 0, +1)
      // First Yaw around Y: x' = sx*cos(yaw) + sz*sin(yaw) = 0 -> tan(yaw) = -sx/sz
      // z' = -sx*sin(yaw) + sz*cos(yaw) > 0
      const targetYaw = Math.atan2(-node.sx, node.sz);
      const zAfterYaw = -node.sx * Math.sin(targetYaw) + node.sz * Math.cos(targetYaw);
      // Then Pitch around X: y'' = sy*cos(pitch) - z'*sin(pitch) = 0 -> tan(pitch) = sy/z'
      const targetPitch = Math.atan2(node.sy, zAfterYaw);
      wcTargetYaw = targetYaw;
      wcTargetPitch = Math.max(-1.25, Math.min(1.25, targetPitch));
      wcVelYaw = 0;
      wcVelPitch = 0;
      if (zoomIn) wcTargetZoom = Math.max(wcZoom, 1.32);
    }

    function projectSpherePoint(x, y, z, cx, cy, R) {
      const cyaw = Math.cos(wcYaw), syaw = Math.sin(wcYaw);
      const cpitch = Math.cos(wcPitch), spitch = Math.sin(wcPitch);
      // Yaw around Y
      const x1 = x * cyaw + z * syaw;
      const z1 = -x * syaw + z * cyaw;
      // Pitch around X
      const y2 = y * cpitch - z1 * spitch;
      const z2 = y * spitch + z1 * cpitch;
      const persp = 2.6 / (2.6 - z2 * 0.55);
      return {
        px: cx + x1 * R * persp,
        py: cy + y2 * R * persp,
        pz: z2,
        persp
      };
    }

    function drawWordCloudFrame() {
      if (!wcCanvas || !wcStage || !wordCloudView || wordCloudView.style.display !== 'flex') return;
      const ctx = wcCanvas.getContext('2d');
      if (!ctx) return;
      const w = wcStage.clientWidth || 390;
      const h = wcStage.clientHeight || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (wcCanvas.width !== Math.floor(w * dpr) || wcCanvas.height !== Math.floor(h * dpr)) {
        wcCanvas.width = Math.floor(w * dpr);
        wcCanvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Update camera physics
      if (wcTargetYaw !== null && wcTargetPitch !== null) {
        // Shortest angular delta for yaw
        let dyaw = wcTargetYaw - wcYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const dpitch = wcTargetPitch - wcPitch;
        wcYaw += dyaw * 0.14;
        wcPitch += dpitch * 0.14;
        if (Math.abs(dyaw) < 0.004 && Math.abs(dpitch) < 0.004) {
          wcYaw = wcTargetYaw;
          wcPitch = wcTargetPitch;
          wcTargetYaw = null;
          wcTargetPitch = null;
        }
      } else if (!wcDragging) {
        wcYaw += wcVelYaw;
        wcPitch = Math.max(-1.25, Math.min(1.25, wcPitch + wcVelPitch));
        wcVelYaw *= 0.94;
        wcVelPitch *= 0.92;
        if (!wcSelectedKey && Math.abs(wcVelYaw) < 0.0012) {
          wcYaw += 0.0014;
        }
      }
      wcZoom += (wcTargetZoom - wcZoom) * 0.16;

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

      const cx = w * 0.5;
      const cy = wcSelectedKey ? h * 0.36 : h * 0.47;
      const baseR = Math.min(w, h) * 0.40 * wcZoom;

      // 1. Draw Translucent 3D Glass Sphere Backdrop
      ctx.save();
      const sphereGrad = ctx.createRadialGradient(
        cx - baseR * 0.32, cy - baseR * 0.32, baseR * 0.08,
        cx, cy, baseR * 1.04
      );
      if (isDark) {
        sphereGrad.addColorStop(0, 'rgba(45, 212, 191, 0.18)');
        sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.09)');
        sphereGrad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
      } else {
        sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
        sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.08)');
        sphereGrad.addColorStop(1, 'rgba(15, 118, 110, 0.16)');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.24)' : 'rgba(15, 118, 110, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subtle latitude / longitude grid rings for 3D depth cue
      ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.08)' : 'rgba(15, 118, 110, 0.08)';
      ctx.lineWidth = 0.8;
      for (let m = 0; m < 3; m++) {
        const ang = (m * Math.PI) / 3;
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {
          const t = (s / 40) * Math.PI * 2;
          const pt = projectSpherePoint(Math.cos(t) * Math.cos(ang), Math.sin(t), Math.cos(t) * Math.sin(ang), cx, cy, baseR * 0.99);
          if (s === 0) ctx.moveTo(pt.px, pt.py);
          else ctx.lineTo(pt.px, pt.py);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 2. Project all sphere nodes
      const selNode = wcSelectedKey ? wcNodes.find(n => n.key === wcSelectedKey) : null;
      const connectedKeys = new Set();
      if (selNode && Array.isArray(selNode.item.cosSimilarity)) {
        selNode.item.cosSimilarity.slice(0, 5).forEach(s => connectedKeys.add(s.key));
      }

      wcNodes.forEach((nd) => {
        const p = projectSpherePoint(nd.sx, nd.sy, nd.sz, cx, cy, baseR * 0.90);
        nd.px = p.px;
        nd.py = p.py;
        nd.pz = p.pz;
        nd.scale = p.persp;
      });

      // 3. Draw curved glowing connection arcs between selected node & Top-5 neighbors
      if (selNode) {
        (selNode.item.cosSimilarity || []).slice(0, 5).forEach((sim) => {
          const nb = wcNodes.find(n => n.key === sim.key);
          if (!nb) return;
          ctx.save();
          // Midpoint lifted slightly outward along sphere normal for graceful 3D arc
          const mx = (selNode.sx + nb.sx) * 0.5;
          const my = (selNode.sy + nb.sy) * 0.5;
          const mz = (selNode.sz + nb.sz) * 0.5;
          const mLen = Math.hypot(mx, my, mz) || 1;
          const arcMid = projectSpherePoint((mx / mLen) * 1.16, (my / mLen) * 1.16, (mz / mLen) * 1.16, cx, cy, baseR * 0.90);
          ctx.beginPath();
          ctx.moveTo(selNode.px, selNode.py);
          ctx.quadraticCurveTo(arcMid.px, arcMid.py, nb.px, nb.py);
          ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.78)' : 'rgba(11, 143, 122, 0.78)';
          ctx.lineWidth = 2.1;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();
        });
      }

      // 4. Painter's algorithm z-sort (back to front)
      const sortedNodes = [...wcNodes].sort((a, b) => a.pz - b.pz);
      const placedLabels = [];
      const maxLabels = Math.min(34, Math.round(18 * wcZoom));

      sortedNodes.forEach((nd) => {
        const isSel = nd.key === wcSelectedKey;
        const isConn = connectedKeys.has(nd.key);
        const depthAlpha = 0.20 + ((nd.pz + 1) * 0.5) * 0.80;
        const alpha = wcSelectedKey && !isSel && !isConn ? depthAlpha * 0.34 : depthAlpha;
        const glyphR = (isSel ? 13 : (isConn ? 10.5 : 8.2)) * Math.max(0.75, Math.min(1.25, nd.scale * 0.92));
        nd.hitR = Math.max(18, glyphR + 10);

        // Selection or neighbor glow ring
        if (isSel || isConn) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(nd.px, nd.py, glyphR + (isSel ? 5 : 3), 0, Math.PI * 2);
          ctx.fillStyle = isSel
            ? (isDark ? 'rgba(45, 212, 191, 0.32)' : 'rgba(11, 143, 122, 0.22)')
            : (isDark ? 'rgba(94, 234, 212, 0.16)' : 'rgba(11, 143, 122, 0.12)');
          ctx.fill();
          ctx.strokeStyle = isDark ? '#5eead4' : '#0b8f7a';
          ctx.lineWidth = isSel ? 2.0 : 1.2;
          ctx.stroke();
          ctx.restore();
        }

        drawSphereNodeGlyph(ctx, nd.px, nd.py, glyphR, nd.trackId, nd.seen, alpha);

        // LOD Label: always show for selected/connected, or front-facing non-overlapping nodes
        const showCandidate = isSel || isConn || (nd.pz > 0.18 && placedLabels.length < maxLabels);
        if (showCandidate) {
          ctx.save();
          const fontSize = isSel ? 12 : (isConn ? 11 : 10);
          ctx.font = `${isSel ? 700 : 600} ${fontSize}px ${getAppFontFamilyForCanvas()}`;
          const tw = ctx.measureText(nd.label).width;
          const pw = tw + 14;
          const ph = fontSize + 8;
          const lx = Math.max(pw * 0.5 + 8, Math.min(w - pw * 0.5 - 8, nd.px));
          const ly = nd.py + glyphR + ph * 0.5 + 3;
          const overlaps = !isSel && !isConn && placedLabels.some((b) =>
            Math.abs(lx - b.x) < (pw + b.w) * 0.52 && Math.abs(ly - b.y) < (ph + b.h) * 0.56
          );
          if (!overlaps) {
            placedLabels.push({ x: lx, y: ly, w: pw, h: ph });
            ctx.globalAlpha = isSel || isConn ? 1 : Math.min(0.92, depthAlpha);
            ctx.beginPath();
            ctx.roundRect(lx - pw * 0.5, ly - ph * 0.5, pw, ph, ph * 0.5);
            if (isSel) {
              ctx.fillStyle = '#0b8f7a';
            } else if (isDark) {
              ctx.fillStyle = isConn ? 'rgba(13, 148, 136, 0.42)' : 'rgba(22, 30, 40, 0.76)';
            } else {
              ctx.fillStyle = isConn ? 'rgba(231, 244, 241, 0.95)' : 'rgba(255, 255, 255, 0.84)';
            }
            ctx.fill();
            ctx.strokeStyle = isSel
              ? '#0b8f7a'
              : (isConn ? 'rgba(11, 143, 122, 0.65)' : (isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)'));
            ctx.lineWidth = isSel ? 1.4 : 0.8;
            ctx.stroke();
            ctx.fillStyle = isSel ? '#ffffff' : (isDark ? '#f1f5f9' : '#111827');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(nd.label, lx, ly + 0.5);
          }
          ctx.restore();
        }
      });

      wcRafId = requestAnimationFrame(drawWordCloudFrame);
    }

    function showWordCloudPopover(node) {
      if (!node || !wcPopover) return;
      const it = node.item;
      const flag = node.trackId === 'ja' ? '🇯🇵' : '🇺🇸';
      const statusBadge = node.seen
        ? (node.trackId === 'ja' ? t('wcBadgeSeenJa') : t('wcBadgeSeenEn'))
        : (node.trackId === 'ja' ? t('wcBadgeUnseenJa') : t('wcBadgeUnseenEn'));
      wcPopExpr.textContent = `${flag} ${it.e} · ${statusBadge}`;
      if (it.r) {
        wcPopReading.textContent = it.r;
        wcPopReading.style.display = 'block';
      } else {
        wcPopReading.style.display = 'none';
      }
      wcPopKo.textContent = it.k || '';
      wcPopEn.textContent = it.m || '';
      wcPopLinks.innerHTML = '';
      const wcRows = [];
      (it.cosSimilarity || []).slice(0, 5).forEach((sim) => {
        const target = findExpressionItem(sim.trackId, sim.id);
        if (!target) return;
        const f = sim.trackId === 'ja' ? '🇯🇵' : '🇺🇸';
        const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
        wcRows.push({ sim, target, flag: f, label: target.e, pct });
      });
      buildWheelPicker(wcPopLinks, wcRows, (row) => {
        const { sim, target } = row;
        let existing = wcNodes.find(n => n.key === sim.key);
        if (!existing) {
          if (wcScope !== 'all' && sim.trackId !== wcScope) {
            wcScope = 'all';
            setWcScopeBtnLabel();
          }
          if (wcStatus !== 'all') {
            wcStatus = 'all';
            syncWcStatusUI();
          }
          buildWordCloudScene(target);
          existing = wcNodes.find(n => n.key === sim.key);
        }
        if (existing) {
          wcSelectedKey = existing.key;
          rotateSphereToNode(existing, true);
          showWordCloudPopover(existing);
        }
      });
      wcPopover.classList.add('open');
      if (typeof playTap === 'function') playTap();
    }

    function openWordCloud() {
      moreMenu.classList.remove('open');
      stopSpeaking();
      wcSelectedKey = null;
      wcZoom = 1.0;
      wcTargetZoom = 1.0;
      wcTargetYaw = null;
      wcTargetPitch = null;
      if (wcPopover) wcPopover.classList.remove('open');
      wordCloudView.style.display = 'flex';
      syncWcStatusUI();
      buildWordCloudScene();
      if (wcRafId) cancelAnimationFrame(wcRafId);
      wcRafId = requestAnimationFrame(drawWordCloudFrame);
    }

    function closeWordCloud() {
      if (wcRafId) {
        cancelAnimationFrame(wcRafId);
        wcRafId = null;
      }
      if (wcPopover) wcPopover.classList.remove('open');
      wordCloudView.style.display = 'none';
    }

    if (menuWordCloud) menuWordCloud.addEventListener('click', openWordCloud);
    if (wcBackBtn) wcBackBtn.addEventListener('click', closeWordCloud);
    if (wcPopCloseBtn) wcPopCloseBtn.addEventListener('click', () => {
      wcSelectedKey = null;
      wcTargetZoom = 1.0;
      if (wcPopover) wcPopover.classList.remove('open');
    });
    if (wcScopeBtn) wcScopeBtn.addEventListener('click', () => {
      const orderScopes = ['all', 'en', 'ja'];
      const curInfo = parseWcStatus(wcStatus);
      wcScope = orderScopes[(orderScopes.indexOf(wcScope) + 1) % orderScopes.length];
      // Keep the legend status aligned with the chosen scope (e.g. unseen + en -> unseen:en)
      wcStatus = wcStatusValue(curInfo.kind, wcScope);
      setWcScopeBtnLabel();
      wcSelectedKey = null;
      if (wcPopover) wcPopover.classList.remove('open');
      syncWcStatusUI();
      buildWordCloudScene();
    });
    if (wcLegendUnseenBtn) wcLegendUnseenBtn.addEventListener('click', () => cycleWcLegendStatus('unseen'));
    if (wcLegendSeenBtn) wcLegendSeenBtn.addEventListener('click', () => cycleWcLegendStatus('seen'));
    syncWcStatusUI();
    if (wcRefreshBtn) wcRefreshBtn.addEventListener('click', () => {
      wcSelectedKey = null;
      wcTargetZoom = 1.0;
      wcTargetYaw = null;
      wcTargetPitch = null;
      wcYaw = 0.35;
      wcPitch = -0.18;
      if (wcPopover) wcPopover.classList.remove('open');
    });
    if (wcZoomInBtn) wcZoomInBtn.addEventListener('click', () => {
      wcTargetZoom = Math.min(2.4, wcTargetZoom + 0.25);
    });
    if (wcZoomOutBtn) wcZoomOutBtn.addEventListener('click', () => {
      wcTargetZoom = Math.max(0.75, wcTargetZoom - 0.25);
    });

    // Search inside 3D Sphere -> rotate directly to matching node
    if (wcSearchInput) {
      wcSearchInput.addEventListener('input', () => {
        const q = (wcSearchInput.value || '').trim().toLowerCase();
        if (wcSearchClear) wcSearchClear.style.display = q ? 'inline-block' : 'none';
        if (!q) return;
        let best = null;
        for (const nd of wcNodes) {
          const e = (nd.item.e || '').toLowerCase();
          const k = (nd.item.k || '').toLowerCase();
          const m = (nd.item.m || '').toLowerCase();
          if (e.includes(q) || k.includes(q) || m.includes(q)) {
            best = nd;
            break;
          }
        }
        if (best) {
          wcSelectedKey = best.key;
          rotateSphereToNode(best, true);
          showWordCloudPopover(best);
        }
      });
    }
    if (wcSearchClear) {
      wcSearchClear.addEventListener('click', () => {
        if (wcSearchInput) wcSearchInput.value = '';
        wcSearchClear.style.display = 'none';
      });
    }

    // Drag rotation + pinch zoom + tap node selection
    if (wcCanvas) {
      wcCanvas.addEventListener('pointerdown', (ev) => {
        wcDragging = true;
        wcMoved = false;
        wcTargetYaw = null;
        wcTargetPitch = null;
        wcLastX = ev.clientX;
        wcLastY = ev.clientY;
        try { wcCanvas.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      wcCanvas.addEventListener('pointermove', (ev) => {
        if (!wcDragging) return;
        const dx = ev.clientX - wcLastX;
        const dy = ev.clientY - wcLastY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) wcMoved = true;
        wcLastX = ev.clientX;
        wcLastY = ev.clientY;
        wcVelYaw = dx * 0.008;
        wcVelPitch = dy * 0.008;
        wcYaw += wcVelYaw;
        wcPitch = Math.max(-1.25, Math.min(1.25, wcPitch + wcVelPitch));
      });
      wcCanvas.addEventListener('pointerup', (ev) => {
        wcDragging = false;
        if (wcMoved) return;
        const rect = wcCanvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        // Hit test front-to-back
        const frontToBack = [...wcNodes].sort((a, b) => b.pz - a.pz);
        let hit = null;
        for (const nd of frontToBack) {
          if (nd.pz < -0.25) continue;
          const dist = Math.hypot(x - nd.px, y - nd.py);
          if (dist <= nd.hitR) {
            hit = nd;
            break;
          }
        }
        if (hit) {
          wcSelectedKey = hit.key;
          rotateSphereToNode(hit, true);
          showWordCloudPopover(hit);
        } else {
          wcSelectedKey = null;
          wcTargetZoom = 1.0;
          if (wcPopover) wcPopover.classList.remove('open');
        }
      });
      wcCanvas.addEventListener('touchstart', (ev) => {
        if (ev.touches.length === 2) {
          wcPinchDist = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          wcTouchStartZoom = wcTargetZoom;
          wcMoved = true;
        }
      }, { passive: true });
      wcCanvas.addEventListener('touchmove', (ev) => {
        if (ev.touches.length === 2 && wcPinchDist > 0) {
          const d = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          wcTargetZoom = Math.max(0.75, Math.min(2.4, wcTouchStartZoom * (d / wcPinchDist)));
        }
      }, { passive: true });
      wcCanvas.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        wcTargetZoom = Math.max(0.75, Math.min(2.4, wcTargetZoom - ev.deltaY * 0.0012));
      }, { passive: false });
    }

    if (wcPopListenBtn) wcPopListenBtn.addEventListener('click', () => {
      const node = wcNodes.find(n => n.key === wcSelectedKey);
      if (!node) return;
      const audioPath = (node.trackId === 'ja' ? 'audio/ja/' : 'audio/') + node.item.id + '-e.mp3';
      const media = window.DeFirebaseMedia || window.FirebaseMediaCache;
      const playUrl = (url) => {
        try {
          const audio = new Audio(url);
          audio.play().catch(() => {});
        } catch (_) {}
      };
      if (media && typeof media.resolve === 'function') {
        media.resolve(audioPath).then((res) => { if (res && res.url) playUrl(res.url); }).catch(() => {});
      } else {
        playUrl('./' + audioPath);
      }
    });
    if (wcPopGoBtn) wcPopGoBtn.addEventListener('click', () => {
      const node = wcNodes.find(n => n.key === wcSelectedKey);
      if (!node) return;
      jumpToExpression(node.trackId, node.item.id);
    });
    window.addEventListener('resize', () => {
      if (wordCloudView && wordCloudView.style.display === 'flex') buildWordCloudScene();
    });

    async function switchDeck(newDeck) {
      if (newDeck === currentDeck) {
        moreMenu.classList.remove('open');
        return;
      }
      stopSpeaking();
      moreMenu.classList.remove('open');
      try {
        localStorage.setItem(KEY_SELECTED_DECK, newDeck);
      } catch (_) {}
      try {
        const url = new URL(window.location);
        url.searchParams.set('deck', newDeck);
        window.history.replaceState({}, '', url.toString());
      } catch (_) {}
      await loadAndApplyDeck(newDeck);
      if (browseView && browseView.style.display !== 'none') {
        searchBrowse(browseInput.value);
      }
      if (listSheet && listSheet.classList.contains('open')) {
        renderList();
      }
    }

    // --- Study Review Modal · Monthly Comparison & Yearly Review Card (1080×1350) ---
    const reviewModal = document.getElementById('reviewModal');
    const reviewCloseBtn = document.getElementById('reviewCloseBtn');
    const reviewYearPrev = document.getElementById('reviewYearPrev');
    const reviewYearNext = document.getElementById('reviewYearNext');
    const reviewYearLabel = document.getElementById('reviewYearLabel');
    const reviewCompareTitle = document.getElementById('reviewCompareTitle');
    const reviewCompareSub = document.getElementById('reviewCompareSub');
    const reviewCompareGrid = document.getElementById('reviewCompareGrid');
    const reviewChartTitle = document.getElementById('reviewChartTitle');
    const reviewChartSub = document.getElementById('reviewChartSub');
    const reviewChart = document.getElementById('reviewChart');
    const reviewChartHint = document.getElementById('reviewChartHint');
    const reviewSummaryTitle = document.getElementById('reviewSummaryTitle');
    const reviewSummarySub = document.getElementById('reviewSummarySub');
    const reviewSummaryGrid = document.getElementById('reviewSummaryGrid');
    const reviewEmpty = document.getElementById('reviewEmpty');
    const reviewEmptyTitle = document.getElementById('reviewEmptyTitle');
    const reviewEmptyHint = document.getElementById('reviewEmptyHint');
    const reviewCardCreate = document.getElementById('reviewCardCreate');
    const reviewCardPreviewWrap = document.getElementById('reviewCardPreviewWrap');
    const reviewCardPreview = document.getElementById('reviewCardPreview');
    const reviewCardShare = document.getElementById('reviewCardShare');
    const reviewCardSave = document.getElementById('reviewCardSave');
    const menuReview = document.getElementById('menuReview');

    function getReviewMonthLabels() {
      const lang = (currentLang === 'en' || currentLang === 'ja') ? currentLang : 'ko';
      return REVIEW_MONTH_LABELS[lang] || REVIEW_MONTH_LABELS.ko;
    }
    function formatReviewYearMonth(year, month) {
      const labels = getReviewMonthLabels();
      return t('reviewYearMonth').replace('{y}', String(year)).replace('{m}', labels[month - 1] || String(month));
    }
    function getReviewYearBounds() {
      const cur = new Date().getFullYear();
      let min = cur - 1;
      Object.keys(dailyLog).forEach(k => {
        const y = parseInt(k.slice(0, 4), 10);
        if (y && y < min) min = y;
      });
      return { min: min, max: cur };
    }
    function getReviewTargetMonth(year) {
      if (reviewMonth && reviewMonth >= 1 && reviewMonth <= 12) return reviewMonth;
      const now = new Date();
      return year === now.getFullYear() ? (now.getMonth() + 1) : 12;
    }
    function makeReviewDeltaBadge(diff) {
      if (diff > 0) return '<span class="review-delta up">▲ +' + diff + '</span>';
      if (diff < 0) return '<span class="review-delta down">▼ ' + diff + '</span>';
      return '<span class="review-delta" title="' + t('reviewNoChange') + '">—</span>';
    }
    function localizeReviewStatic() {
      const reviewTitleEl = document.getElementById('reviewTitle');
      if (reviewTitleEl) reviewTitleEl.textContent = t('reviewTitle');
      if (reviewYearPrev) reviewYearPrev.setAttribute('aria-label', t('reviewPrevYearAria'));
      if (reviewYearNext) reviewYearNext.setAttribute('aria-label', t('reviewNextYearAria'));
      if (reviewEmptyTitle) reviewEmptyTitle.textContent = t('reviewEmptyTitle');
      if (reviewEmptyHint) reviewEmptyHint.textContent = t('reviewEmptyHint');
      if (reviewChart) reviewChart.setAttribute('aria-label', t('reviewChartAria'));
      if (reviewChartHint) reviewChartHint.textContent = t('reviewChartTapHint');
      if (reviewChartTitle) reviewChartTitle.textContent = t('reviewChartTitle');
      if (reviewSummaryTitle) reviewSummaryTitle.textContent = t('reviewSummaryTitle');
      const shareSecTitle = document.getElementById('reviewShareTitle');
      if (shareSecTitle) shareSecTitle.textContent = t('reviewShareSectionTitle');
      if (reviewCardCreate) reviewCardCreate.textContent = reviewCardDataUrl ? t('reviewRegenerateCard') : t('reviewCreateCard');
      if (reviewCardShare) reviewCardShare.textContent = t('reviewShare');
      if (reviewCardSave) reviewCardSave.textContent = t('reviewSavePng');
      if (reviewCardPreview) reviewCardPreview.setAttribute('alt', t('reviewPreviewAria'));
    }
    function renderReview() {
      loadDailyLog();
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const bounds = getReviewYearBounds();
      if (!(reviewYear >= bounds.min && reviewYear <= bounds.max)) reviewYear = curYear;
      const year = reviewYear;
      const labels = getReviewMonthLabels();
      const yearData = getReviewYearOverview(year);
      const targetMonth = getReviewTargetMonth(year);
      const prevInfo = targetMonth === 1 ? { year: year - 1, month: 12 } : { year: year, month: targetMonth - 1 };
      const curM = yearData.months[targetMonth - 1];
      const prevM = getMonthMetrics(prevInfo.year, prevInfo.month);

      localizeReviewStatic();
      if (reviewYearLabel) reviewYearLabel.textContent = String(year);
      if (reviewYearPrev) reviewYearPrev.disabled = year <= bounds.min;
      if (reviewYearNext) reviewYearNext.disabled = year >= bounds.max;
      if (reviewEmpty) reviewEmpty.style.display = yearData.totals.total === 0 ? 'block' : 'none';

      const isCurrent = (year === curYear && targetMonth === curMonth);
      if (reviewCompareTitle) {
        reviewCompareTitle.textContent = isCurrent
          ? t('reviewCompareNow')
          : t('reviewComparePair').replace('{a}', labels[targetMonth - 1]).replace('{b}', labels[prevInfo.month - 1]);
      }
      if (reviewCompareSub) reviewCompareSub.textContent = formatReviewYearMonth(year, targetMonth) + ' · ' + formatReviewYearMonth(prevInfo.year, prevInfo.month);

      const metrics = [
        { key: 'seen', label: t('reviewMetricSeen'), cur: curM.seen, prev: prevM.seen },
        { key: 'known', label: t('reviewMetricKnown'), cur: curM.known, prev: prevM.known },
        { key: 'quiz', label: t('reviewMetricQuiz'), cur: curM.quiz, prev: prevM.quiz },
        { key: 'activeDays', label: t('reviewMetricDays'), cur: curM.activeDays, prev: prevM.activeDays }
      ];
      if (reviewCompareGrid) {
        reviewCompareGrid.innerHTML = metrics.map(m => {
          const prevLabel = t('reviewPrevValue').replace('{n}', String(m.prev));
          return '<div class="review-metric" data-metric="' + m.key + '">' +
            '<div class="review-metric-top"><span class="review-metric-label">' + m.label + '</span>' + makeReviewDeltaBadge(m.cur - m.prev) + '</div>' +
            '<div class="review-metric-main"><span class="review-metric-cur">' + m.cur + '</span></div>' +
            '<div class="review-metric-prev">' + prevLabel + '</div>' +
          '</div>';
        }).join('');
      }

      if (reviewChartSub) reviewChartSub.textContent = String(year);
      const months = yearData.months;
      const maxTotal = Math.max.apply(null, [1].concat(months.map(m => m.total)));
      if (reviewChart) {
        reviewChart.innerHTML = months.map((mo, idx) => {
          const mNum = idx + 1;
          const pct = mo.total > 0 ? Math.max(8, Math.round((mo.total / maxTotal) * 100)) : 0;
          const isTarget = mNum === targetMonth;
          const hasVal = mo.total > 0;
          return '<div class="review-bar-col' + (isTarget ? ' is-target' : '') + '" role="button" tabindex="0" data-month="' + mNum + '" aria-pressed="' + (isTarget ? 'true' : 'false') + '" aria-label="' + labels[idx] + ' ' + mo.total + '">' +
            '<span class="review-bar-val">' + (hasVal ? mo.total : '') + '</span>' +
            '<span class="review-bar-track"><span class="review-bar' + (hasVal ? ' has-val' : '') + '" style="height:' + pct + '%"></span></span>' +
            '<span class="review-bar-month">' + labels[idx] + '</span>' +
          '</div>';
        }).join('');
      }

      if (reviewSummarySub) reviewSummarySub.textContent = String(year);
      const ms = yearData.mastered;
      const sumItems = [
        { label: t('reviewTotalStudied'), value: String(yearData.totals.seen), sub: t('reviewSeenSub').replace('{en}', String(yearData.totals.enSeen)).replace('{ja}', String(yearData.totals.jaSeen)), wide: false },
        { label: t('reviewMastered'), value: String(ms.mastered), sub: t('reviewMasteredSub').replace('{box}', String(ms.box3Plus)).replace('{known}', String(ms.known)), wide: false },
        { label: t('reviewLongestStreak'), value: '🔥 ' + t('reviewDayValue').replace('{n}', String(yearData.longestStreak)), sub: t('reviewCurrentStreak') + ' ' + t('reviewDayValue').replace('{n}', String(yearData.currentStreak)), wide: false },
        { label: t('reviewQuizCount'), value: t('reviewTimesValue').replace('{n}', String(yearData.totals.quiz)), sub: '', wide: false },
        { label: t('reviewActiveDays'), value: t('reviewDayValue').replace('{n}', String(yearData.totals.activeDays)), sub: '', wide: true }
      ];
      if (reviewSummaryGrid) {
        reviewSummaryGrid.innerHTML = sumItems.map(it => {
          return '<div class="review-sum-item' + (it.wide ? ' wide' : '') + '">' +
            '<span class="review-sum-label">' + it.label + '</span>' +
            '<span class="review-sum-value">' + it.value + '</span>' +
            (it.sub ? '<span class="review-sum-sub">' + it.sub + '</span>' : '') +
          '</div>';
        }).join('');
      }
    }
    function openReview() {
      moreMenu.classList.remove('open');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
      reviewMonth = null;
      reviewYear = new Date().getFullYear();
      renderReview();
      if (reviewModal) reviewModal.classList.add('open');
      if (typeof playTap === 'function') playTap();
    }
    function closeReview() {
      if (reviewModal) reviewModal.classList.remove('open');
    }
    if (menuReview) menuReview.addEventListener('click', openReview);
    if (reviewCloseBtn) reviewCloseBtn.addEventListener('click', closeReview);
    if (reviewModal) reviewModal.addEventListener('click', (e) => { if (e.target === reviewModal) closeReview(); });
    if (reviewYearPrev) reviewYearPrev.addEventListener('click', () => {
      reviewYear -= 1;
      reviewMonth = null;
      renderReview();
      if (typeof playTap === 'function') playTap();
    });
    if (reviewYearNext) reviewYearNext.addEventListener('click', () => {
      reviewYear += 1;
      reviewMonth = null;
      renderReview();
      if (typeof playTap === 'function') playTap();
    });
    if (reviewChart) {
      const selectReviewMonthFromEvent = (e) => {
        const col = e.target.closest ? e.target.closest('.review-bar-col') : null;
        if (!col) return;
        const m = parseInt(col.dataset.month, 10);
        if (!m) return;
        reviewMonth = m;
        if (typeof playTap === 'function') playTap();
        renderReview();
      };
      reviewChart.addEventListener('click', selectReviewMonthFromEvent);
      reviewChart.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectReviewMonthFromEvent(e);
        }
      });
    }

    function getAppFontFamilyForCanvas() {
      try {
        const ff = getComputedStyle(document.body).fontFamily;
        if (ff && ff.trim()) return ff;
      } catch (_) {}
      return '"Plus Jakarta Sans", "Noto Sans KR", sans-serif';
    }
    function roundRectPath(ctx2, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx2.beginPath();
      ctx2.moveTo(x + rr, y);
      ctx2.arcTo(x + w, y, x + w, y + h, rr);
      ctx2.arcTo(x + w, y + h, x, y + h, rr);
      ctx2.arcTo(x, y + h, x, y, rr);
      ctx2.arcTo(x, y, x + w, y, rr);
      ctx2.closePath();
    }
    function fitCanvasText(ctx2, text, maxWidth, startSize, minSize, weight, family) {
      let size = startSize;
      while (size > minSize) {
        ctx2.font = weight + ' ' + size + 'px ' + family;
        if (ctx2.measureText(text).width <= maxWidth) break;
        size -= 2;
      }
      return size;
    }
    function drawReviewCardCanvas(canvas, year, yearData) {
      const W = 1080, H = 1350;
      const ctx2 = canvas.getContext('2d');
      const family = getAppFontFamilyForCanvas();
      const lang = (currentLang === 'en' || currentLang === 'ja') ? currentLang : 'ko';
      const labels = REVIEW_MONTH_LABELS[lang] || REVIEW_MONTH_LABELS.ko;
      const cx = W / 2;
      const white = '#f4fffc';
      const muted = 'rgba(244, 255, 252, 0.76)';
      const glassFill = 'rgba(255, 255, 255, 0.13)';
      const glassStroke = 'rgba(255, 255, 255, 0.36)';

      // Emerald glass gradient background
      const bg = ctx2.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#13a98e');
      bg.addColorStop(0.52, '#0b8f7a');
      bg.addColorStop(1, '#075c56');
      ctx2.fillStyle = bg;
      ctx2.fillRect(0, 0, W, H);

      // Pastel glow blobs
      const blobs = [
        { x: 150, y: 110, r: 430, c0: 'rgba(167, 243, 208, 0.44)', c1: 'rgba(167, 243, 208, 0)' },
        { x: 980, y: 310, r: 390, c0: 'rgba(186, 230, 253, 0.32)', c1: 'rgba(186, 230, 253, 0)' },
        { x: 910, y: 1250, r: 470, c0: 'rgba(253, 230, 210, 0.28)', c1: 'rgba(253, 230, 210, 0)' },
        { x: 130, y: 1190, r: 390, c0: 'rgba(224, 231, 255, 0.26)', c1: 'rgba(224, 231, 255, 0)' }
      ];
      blobs.forEach(b => {
        const g = ctx2.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, b.c0);
        g.addColorStop(1, b.c1);
        ctx2.fillStyle = g;
        ctx2.fillRect(0, 0, W, H);
      });

      // Soft diagonal sheen
      const sheen = ctx2.createLinearGradient(0, 0, W, H * 0.62);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
      sheen.addColorStop(0.34, 'rgba(255, 255, 255, 0.02)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx2.fillStyle = sheen;
      ctx2.fillRect(0, 0, W, H);

      // Top badge pill
      ctx2.save();
      ctx2.font = '800 30px ' + family;
      const badgeText = t('reviewCardBadge');
      const bw = ctx2.measureText(badgeText).width + 68;
      roundRectPath(ctx2, cx - bw / 2, 66, bw, 60, 30);
      ctx2.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx2.fill();
      ctx2.lineWidth = 2;
      ctx2.strokeStyle = 'rgba(255, 255, 255, 0.44)';
      ctx2.stroke();
      ctx2.fillStyle = white;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillText(badgeText, cx, 97);
      ctx2.restore();

      // Big year
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = white;
      ctx2.font = '800 160px ' + family;
      ctx2.shadowColor = 'rgba(4, 60, 54, 0.30)';
      ctx2.shadowBlur = 28;
      ctx2.shadowOffsetY = 10;
      ctx2.fillText(String(year), cx, 218);
      ctx2.restore();

      // Full title + subtitle
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = white;
      const titleText = t('reviewCardTitle').replace('{year}', String(year));
      const titleSize = fitCanvasText(ctx2, titleText, W - 120, 54, 30, '800', family);
      ctx2.font = '800 ' + titleSize + 'px ' + family;
      ctx2.fillText(titleText, cx, 338);
      ctx2.fillStyle = muted;
      ctx2.font = '700 27px ' + family;
      ctx2.fillText(t('reviewCardSub'), cx, 392);
      ctx2.restore();

      // Hero glass panel: total expressions studied
      const px = 72;
      const pw = W - 144;
      const heroY = 446;
      const heroH = 304;
      ctx2.save();
      roundRectPath(ctx2, px, heroY, pw, heroH, 44);
      ctx2.fillStyle = glassFill;
      ctx2.fill();
      ctx2.lineWidth = 2.5;
      ctx2.strokeStyle = glassStroke;
      ctx2.stroke();
      roundRectPath(ctx2, px + 10, heroY + 10, pw - 20, heroH - 20, 34);
      ctx2.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx2.lineWidth = 1.5;
      ctx2.stroke();
      ctx2.restore();

      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = muted;
      ctx2.font = '700 30px ' + family;
      ctx2.fillText(t('reviewTotalStudied'), cx, heroY + 60);

      ctx2.fillStyle = white;
      ctx2.font = '800 144px ' + family;
      ctx2.shadowColor = 'rgba(4, 60, 54, 0.28)';
      ctx2.shadowBlur = 22;
      ctx2.shadowOffsetY = 8;
      ctx2.fillText(String(yearData.totals.seen), cx, heroY + 156);
      ctx2.shadowColor = 'transparent';
      ctx2.shadowBlur = 0;
      ctx2.shadowOffsetY = 0;

      const chipY = heroY + 250;
      const enText = 'EN ' + yearData.totals.enSeen;
      const jaText = 'JP ' + yearData.totals.jaSeen;
      ctx2.font = '800 30px ' + family;
      const enW = ctx2.measureText(enText).width + 52;
      const jaW = ctx2.measureText(jaText).width + 52;
      const chipGap = 20;
      const chipX = cx - (enW + jaW + chipGap) / 2;
      const drawChip = (x, w, text) => {
        roundRectPath(ctx2, x, chipY - 27, w, 54, 27);
        ctx2.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx2.fill();
        ctx2.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx2.lineWidth = 2;
        ctx2.stroke();
        ctx2.fillStyle = white;
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'middle';
        ctx2.fillText(text, x + w / 2, chipY + 1);
      };
      drawChip(chipX, enW, enText);
      drawChip(chipX + enW + chipGap, jaW, jaText);
      ctx2.restore();

      // 2×2 glass stat tiles
      const ms = yearData.mastered;
      const tiles = [
        { label: t('reviewMastered'), value: String(ms.mastered), sub: t('reviewMasteredSub').replace('{box}', String(ms.box3Plus)).replace('{known}', String(ms.known)) },
        { label: t('reviewLongestStreak'), value: '🔥 ' + t('reviewDayValue').replace('{n}', String(yearData.longestStreak)), sub: t('reviewCurrentStreak') + ' ' + t('reviewDayValue').replace('{n}', String(yearData.currentStreak)) },
        { label: t('reviewQuizCount'), value: t('reviewTimesValue').replace('{n}', String(yearData.totals.quiz)), sub: '' },
        { label: t('reviewActiveDays'), value: t('reviewDayValue').replace('{n}', String(yearData.totals.activeDays)), sub: '' }
      ];
      const gridY = 780;
      const tileGap = 22;
      const tileW = (pw - tileGap) / 2;
      const tileH = 150;
      tiles.forEach((tile, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const tx = px + col * (tileW + tileGap);
        const ty = gridY + row * (tileH + tileGap);
        ctx2.save();
        roundRectPath(ctx2, tx, ty, tileW, tileH, 36);
        ctx2.fillStyle = glassFill;
        ctx2.fill();
        ctx2.lineWidth = 2.5;
        ctx2.strokeStyle = glassStroke;
        ctx2.stroke();
        ctx2.textAlign = 'left';
        ctx2.textBaseline = 'middle';
        ctx2.fillStyle = muted;
        ctx2.font = '700 27px ' + family;
        ctx2.fillText(tile.label, tx + 34, ty + 40);
        ctx2.fillStyle = white;
        const valSize = fitCanvasText(ctx2, tile.value, tileW - 68, 52, 30, '800', family);
        ctx2.font = '800 ' + valSize + 'px ' + family;
        ctx2.fillText(tile.value, tx + 34, ty + 88);
        if (tile.sub) {
          ctx2.fillStyle = 'rgba(244, 255, 252, 0.66)';
          const subSize = fitCanvasText(ctx2, tile.sub, tileW - 68, 22, 15, '700', family);
          ctx2.font = '700 ' + subSize + 'px ' + family;
          ctx2.fillText(tile.sub, tx + 34, ty + 124);
        }
        ctx2.restore();
      });

      // 12-month mini bars
      const chartTop = 1150;
      const chartBottom = 1244;
      const chartLabelY = 1118;
      ctx2.save();
      ctx2.fillStyle = muted;
      ctx2.font = '700 24px ' + family;
      ctx2.textAlign = 'left';
      ctx2.textBaseline = 'top';
      ctx2.fillText(t('reviewChartTitle'), px, chartLabelY);
      const maxTotal = Math.max.apply(null, [1].concat(yearData.months.map(m => m.total)));
      const targetMonth = getReviewTargetMonth(year);
      const slotW = pw / 12;
      const barW = Math.min(34, slotW * 0.52);
      yearData.months.forEach((mo, idx) => {
        const bx = px + idx * slotW + (slotW - barW) / 2;
        const h = mo.total > 0 ? Math.max(10, Math.round((mo.total / maxTotal) * (chartBottom - chartTop))) : 4;
        const isT = (idx + 1) === targetMonth;
        ctx2.fillStyle = isT ? '#ffffff' : (mo.total > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.22)');
        roundRectPath(ctx2, bx, chartBottom - h, barW, h, 8);
        ctx2.fill();
        ctx2.fillStyle = isT ? '#ffffff' : 'rgba(255, 255, 255, 0.56)';
        ctx2.font = (isT ? '800' : '700') + ' 18px ' + family;
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'top';
        ctx2.fillText(labels[idx], bx + barW / 2, chartBottom + 10);
      });
      ctx2.restore();

      // Subtle humble footer
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = 'rgba(244, 255, 252, 0.72)';
      ctx2.font = '700 26px ' + family;
      ctx2.fillText(t('reviewCardFooter'), cx, 1312);
      ctx2.restore();
    }
    function dataUrlToBlob(dataUrl) {
      try {
        const parts = dataUrl.split(',');
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/png';
        const bin = atob(parts[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
      } catch (_) {
        return null;
      }
    }
    async function generateReviewCard() {
      loadDailyLog();
      const year = reviewYear;
      const yearData = getReviewYearOverview(year);
      const family = getAppFontFamilyForCanvas();
      try {
        if (document.fonts && document.fonts.load) {
          const sample = '2026 Daily Express Study Review 0123456789 · EN JP';
          const loads = ['400', '700', '800'].map(w => document.fonts.load(w + ' 64px ' + family, sample).catch(() => null));
          await Promise.all(loads);
          if (document.fonts.ready) { try { await document.fonts.ready; } catch (_) {} }
        }
      } catch (_) {}
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      drawReviewCardCanvas(canvas, year, yearData);
      const dataUrl = canvas.toDataURL('image/png');
      reviewCardDataUrl = dataUrl;
      reviewCardBlob = dataUrlToBlob(dataUrl);
      if (reviewCardPreview) reviewCardPreview.src = dataUrl;
      if (reviewCardPreviewWrap) reviewCardPreviewWrap.classList.add('show');
      if (reviewCardCreate) reviewCardCreate.textContent = t('reviewRegenerateCard');
      showToast(t('reviewCardReady'));
      return dataUrl;
    }
    function downloadReviewCardPng() {
      if (!reviewCardDataUrl) return;
      const a = document.createElement('a');
      a.href = reviewCardDataUrl;
      a.download = 'daily-express-review-' + reviewYear + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 120);
    }
    async function shareReviewCard() {
      if (!reviewCardDataUrl) return;
      try {
        if (reviewCardBlob && navigator.share && navigator.canShare) {
          const file = new File([reviewCardBlob], 'daily-express-review-' + reviewYear + '.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: t('reviewCardTitle').replace('{year}', String(reviewYear)),
              text: t('reviewCardFooter')
            });
            return;
          }
        }
      } catch (err) {
        if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
      }
      downloadReviewCardPng();
      showToast(t('reviewShareFallback'));
    }
    if (reviewCardCreate) reviewCardCreate.addEventListener('click', async () => {
      if (typeof playTap === 'function') playTap();
      if (reviewCardCreate.disabled) return;
      reviewCardCreate.disabled = true;
      reviewCardCreate.textContent = t('reviewGenerating');
      try {
        await generateReviewCard();
      } catch (_) {
        showToast(t('reviewShareFallback'));
      }
      reviewCardCreate.disabled = false;
      reviewCardCreate.textContent = t('reviewRegenerateCard');
    });
    if (reviewCardSave) reviewCardSave.addEventListener('click', () => {
      if (!reviewCardDataUrl) return;
      downloadReviewCardPng();
      showToast(t('reviewCardSaved'));
    });
    if (reviewCardShare) reviewCardShare.addEventListener('click', shareReviewCard);

    async function initApp() {
      const urlParams = new URLSearchParams(window.location.search);
      const paramDeck = (urlParams.get('deck') || '').toLowerCase();
      let initDeck = 'en';
      if (paramDeck === 'ja' || paramDeck === 'jp' || paramDeck === 'japanese') {
        initDeck = 'ja';
      } else if (paramDeck === 'en' || paramDeck === 'english') {
        initDeck = 'en';
      } else {
        try {
          const saved = localStorage.getItem(KEY_SELECTED_DECK);
          if (saved === 'ja') initDeck = 'ja';
        } catch (_) {}
      }
      currentDeck = initDeck;
      updateDeckUI(initDeck);

      await loadAndApplyDeck(initDeck);
      backfillDailyLogIfNeeded();
      localizeReviewStatic();
      (function dismissPwaSplash() {
        const splashEl = document.getElementById('pwaSplash');
        if (!splashEl) return;
        const elapsed = Date.now() - (window.__pwaSplashAt || Date.now());
        const waitMs = Math.max(0, 680 - elapsed);
        setTimeout(() => {
          splashEl.classList.add('is-hidden');
          setTimeout(() => {
            if (splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
          }, 380);
        }, waitMs);
      })();
      preloadOtherDeckForSearch();

      // Check URL parameter (?lang=en / ?lang=ko / ?lang=ja), then saved preference, then browser language
      const paramLang = (urlParams.get('lang') || '').toLowerCase();
      let savedLang = null;
      try { savedLang = localStorage.getItem(KEY_LANG); } catch (_) {}
      if (paramLang === 'en' || paramLang === 'ko' || paramLang === 'ja') {
        setLanguage(paramLang, true);
      } else if (savedLang === 'en' || savedLang === 'ko' || savedLang === 'ja') {
        setLanguage(savedLang, false);
      } else {
        const userLang = (navigator.language || navigator.userLanguage || '').toLowerCase();
        if (userLang.startsWith('ja')) setLanguage('ja', false);
        else if (userLang.startsWith('en')) setLanguage('en', false);
        else setLanguage('ko', false);
      }

      loadSoundSetting();
      renderCard(true);
      updateStats();
      window.__deBooted = true;
    }

    initApp();
