/* Daily Express — js/daily-express-ui-init.js
 * index.html의 인라인 초기화 스크립트 3곳을 모은 파일
 *  1) PWA 스플래시 타이머(window.__pwaSplashAt + 2800ms 폴백)
 *  2) PickleFontSize(#menuFontSizeSlot) · PrjBtnStyle · Service Worker 등록
 *  3) FontSelect(#menuFontSelect) 초기화
 * 로드 순서: assets/*.js → js/daily-express-fallback.js → js/daily-express-app.js → 이 파일.
 */

// ── 1) PWA 스플래시 타이머 ──────────────────────────────────────────────
    window.__pwaSplashAt = Date.now();
    setTimeout(function() {
      var el = document.getElementById('pwaSplash');
      if (el && !el.classList.contains('is-hidden')) {
        el.classList.add('is-hidden');
        setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 380);
      }
    }, 2800);

// ── 2) 글자 크기 토글(PickleFontSize) · 유리 버튼(PrjBtnStyle) · Service Worker 등록 ──
    // Topbar is clean (brand + 🔍 search + ❤️ likes + ··· 더보기): PickleFontSize is mounted inside #moreMenu.
    if (window.PickleFontSize) {
      window.pklFontSizeCtrl = window.PickleFontSize.mount('#menuFontSizeSlot', {
        compact: true,
        storageKey: 'dee:font-size-step',
        exclude: ['.topbar', '.bottom-dock', '.btn-listen', '.btn-example-listen'],
        getLang: function () { return typeof currentLang !== 'undefined' ? currentLang : 'ko'; },
        onChange: function () { if (typeof playTap === 'function') playTap(); }
      });
    }
    if (window.PrjBtnStyle) {
      window.PrjBtnStyle.init({
        selector: 'button',
        primarySelector: '.btn-primary',
        soundEnabled: function () { return typeof soundEnabled === 'boolean' ? soundEnabled : true; }
      });
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }

// ── 3) 글씨체 선택(FontSelect) ──────────────────────────────────────────
    if (window.FontSelect) {
      var deFontCurEl = document.getElementById('menuFontCurrent');
      var deMoreMenu = document.getElementById('moreMenu');
      var deMoreBtn = document.getElementById('moreBtn');
      var deFontBtn = document.getElementById('menuFontSelect');
      if (deFontBtn) {
        deFontBtn.addEventListener('click', function () {
          if (deMoreMenu) deMoreMenu.classList.remove('open');
          if (deMoreBtn) deMoreBtn.setAttribute('aria-expanded', 'false');
        });
      }
      FontSelect.init({
        button: deFontBtn,
        storageKey: 'daily-express:font-v1',
        defaultFontId: 'gaegu',
        cssVar: '--app-font',
        onChange: function (font) {
          if (deFontCurEl && font && font.name) deFontCurEl.textContent = font.name;
        }
      });
    }
