/**
 * PickleLangToggle — 공통 HUD 다국어 순환 토글 컴포넌트 (한 → En → 日)
 * - PickleFontSize와 쌍을 이루는 미니 도트 인디케이터(3개) + 컴팩트 캡슐 버튼
 * - ?lang=ko|en|ja 감지 + localStorage 영구 저장 + <html lang> 자동 동기화
 */
(function (global) {
  'use strict';

  var DEFAULT_LANGS = ['ko', 'en', 'ja'];
  var META = {
    ko: { short: '한', name: '한국어', aria: '언어 전환: 한국어 (다음: English)' },
    en: { short: 'En', name: 'English', aria: 'Language: English (Next: 日本語)' },
    ja: { short: '日', name: '日本語', aria: '言語切替: 日本語 (次: 한국어)' }
  };
  var STYLE_ID = 'pkl-langcycle-style';

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.pkl-lang-btn {',
      '  position: relative;',
      '  display: inline-flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 3px;',
      '  min-width: 38px;',
      '  height: 32px;',
      '  padding: 4px 10px;',
      '  border-radius: 999px;',
      '  border: 1px solid var(--line, #e4e7e5);',
      '  background: var(--surface, #ffffff);',
      '  color: var(--ink, #17201c);',
      '  font-family: inherit;',
      '  cursor: pointer;',
      '  flex-shrink: 0;',
      '  user-select: none;',
      '  -webkit-user-select: none;',
      '  touch-action: manipulation;',
      '  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, background-color 0.18s ease;',
      '}',
      '.pkl-lang-btn:hover { border-color: var(--accent, #0b8f7a); }',
      '.pkl-lang-btn:active { transform: scale(0.92); }',
      '.pkl-lang-btn.pkl-lang-compact { height: 30px; min-width: 36px; padding: 3px 9px; gap: 2.5px; }',
      '.pkl-lang-label {',
      '  font-size: 11.5px !important;',
      '  font-weight: 800;',
      '  line-height: 1 !important;',
      '  letter-spacing: -0.02em;',
      '  color: var(--accent, #0b8f7a);',
      '  pointer-events: none;',
      '}',
      '.pkl-lang-dots {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 2.5px;',
      '  pointer-events: none;',
      '}',
      '.pkl-lang-dot {',
      '  width: 3.5px;',
      '  height: 3.5px;',
      '  border-radius: 50%;',
      '  background: var(--line, #d1d5db);',
      '  transition: background-color 0.2s ease, transform 0.2s ease;',
      '}',
      '.pkl-lang-dot.active {',
      '  background: var(--accent, #0b8f7a);',
      '  transform: scale(1.2);',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function resolveInitialLang(langs, storageKey) {
    try {
      var params = new URLSearchParams(global.location.search || '');
      var q = (params.get('lang') || '').toLowerCase();
      if (langs.indexOf(q) !== -1) return q;
    } catch (_) {}
    if (storageKey) {
      try {
        var saved = global.localStorage.getItem(storageKey);
        if (langs.indexOf(saved) !== -1) return saved;
      } catch (_) {}
    }
    try {
      var nav = (global.navigator.language || '').toLowerCase();
      if (nav.indexOf('ja') === 0 && langs.indexOf('ja') !== -1) return 'ja';
      if (nav.indexOf('en') === 0 && langs.indexOf('en') !== -1) return 'en';
    } catch (_) {}
    return langs[0];
  }

  function mount(target, options) {
    injectStyle();
    var opts = options || {};
    var langs = Array.isArray(opts.langs) && opts.langs.length ? opts.langs.slice() : DEFAULT_LANGS.slice();
    var storageKey = opts.storageKey || 'pkl:lang';
    var currentLang = opts.initialLang && langs.indexOf(opts.initialLang) !== -1
      ? opts.initialLang
      : resolveInitialLang(langs, storageKey);

    var container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!container) return null;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pkl-lang-btn' + (opts.compact ? ' pkl-lang-compact' : '');
    if (opts.id) btn.id = opts.id;

    var labelEl = document.createElement('span');
    labelEl.className = 'pkl-lang-label';

    var dotsEl = document.createElement('span');
    dotsEl.className = 'pkl-lang-dots';
    var dotEls = langs.map(function () {
      var d = document.createElement('span');
      d.className = 'pkl-lang-dot';
      dotsEl.appendChild(d);
      return d;
    });

    btn.appendChild(labelEl);
    btn.appendChild(dotsEl);

    function syncVisual(lang) {
      var idx = langs.indexOf(lang);
      if (idx === -1) idx = 0;
      var info = META[lang] || { short: lang.toUpperCase(), aria: 'Language: ' + lang };
      labelEl.textContent = info.short;
      btn.setAttribute('aria-label', info.aria);
      btn.setAttribute('title', info.name || info.short);
      btn.setAttribute('data-lang', lang);
      dotEls.forEach(function (d, i) {
        d.classList.toggle('active', i === idx);
      });
      if (opts.syncHtmlLang !== false) {
        document.documentElement.lang = lang;
      }
    }

    function setLang(nextLang, persist) {
      if (langs.indexOf(nextLang) === -1) return;
      var prev = currentLang;
      currentLang = nextLang;
      syncVisual(nextLang);
      if (persist !== false && storageKey) {
        try { global.localStorage.setItem(storageKey, nextLang); } catch (_) {}
      }
      if (typeof opts.onChange === 'function') {
        opts.onChange(nextLang, prev);
      }
    }

    btn.addEventListener('click', function () {
      var curIdx = langs.indexOf(currentLang);
      var nextLang = langs[(curIdx + 1) % langs.length];
      setLang(nextLang, true);
    });

    if (opts.insertBefore) {
      var refNode = typeof opts.insertBefore === 'string'
        ? container.querySelector(opts.insertBefore)
        : opts.insertBefore;
      if (refNode && refNode.parentNode === container) {
        container.insertBefore(btn, refNode);
      } else {
        container.appendChild(btn);
      }
    } else {
      container.appendChild(btn);
    }

    syncVisual(currentLang);

    return {
      el: btn,
      getLang: function () { return currentLang; },
      setLang: setLang
    };
  }

  global.PickleLangToggle = {
    mount: mount,
    DEFAULT_LANGS: DEFAULT_LANGS
  };
})(window);
