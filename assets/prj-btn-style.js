/*!
 * PrjBtnStyle — Shared Glassmorphism + Water-Skipping Ripple + Sol(G5) Tone
 * Usage:
 *   PrjBtnStyle.init({
 *     selector: 'button',
 *     primarySelector: '.btn-primary',
 *     soundEnabled: () => true
 *   });
 */
(function (global) {
  'use strict';

  var STYLE_ID = 'prj-btn-style-css';
  var DEFAULTS = {
    selector: 'button',
    primarySelector: '.btn-primary',
    soundEnabled: function () { return true; }
  };

  var audioCtx = null;
  var lastSoundAt = 0;

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.prj-btn {',
      '  overflow: hidden;',
      '  -webkit-backdrop-filter: blur(12px) saturate(160%);',
      '  backdrop-filter: blur(12px) saturate(160%);',
      '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.58), 0 4px 14px rgba(15, 23, 42, 0.06);',
      '  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background 0.18s ease, border-color 0.18s ease;',
      '}',
      '.prj-btn:not(.prj-btn-primary):not(.active):not(.liked):not(.known):not(.btn-more):not(.deck-btn.active):not(.btn-listen):not(.menu-item) {',
      '  background: rgba(255, 255, 255, 0.68);',
      '  border-color: rgba(255, 255, 255, 0.72);',
      '}',
      '.prj-btn.prj-btn-primary {',
      '  background: rgba(11, 143, 122, 0.88);',
      '  border: 1px solid rgba(255, 255, 255, 0.28);',
      '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.36), 0 8px 22px rgba(11, 143, 122, 0.24);',
      '}',
      '.prj-btn.active, .prj-btn.deck-btn.active {',
      '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 4px 14px rgba(11, 143, 122, 0.20);',
      '}',
      'html[data-theme="dark"] .prj-btn {',
      '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 16px rgba(0, 0, 0, 0.30);',
      '}',
      'html[data-theme="dark"] .prj-btn:not(.prj-btn-primary):not(.active):not(.liked):not(.known):not(.btn-more):not(.deck-btn.active):not(.btn-listen):not(.menu-item) {',
      '  background: rgba(30, 36, 47, 0.66);',
      '  border-color: rgba(255, 255, 255, 0.14);',
      '}',
      'html[data-theme="dark"] .prj-btn.prj-btn-primary {',
      '  background: rgba(62, 201, 174, 0.88);',
      '  border: 1px solid rgba(255, 255, 255, 0.24);',
      '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 8px 22px rgba(62, 201, 174, 0.22);',
      '}',
      '@media (prefers-color-scheme: dark) {',
      '  :root:not([data-theme="light"]) .prj-btn {',
      '    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 16px rgba(0, 0, 0, 0.30);',
      '  }',
      '  :root:not([data-theme="light"]) .prj-btn:not(.prj-btn-primary):not(.active):not(.liked):not(.known):not(.btn-more):not(.deck-btn.active):not(.btn-listen):not(.menu-item) {',
      '    background: rgba(30, 36, 47, 0.66);',
      '    border-color: rgba(255, 255, 255, 0.14);',
      '  }',
      '}',
      '.prj-btn:active {',
      '  transform: scale(0.95);',
      '}',
      '.prj-btn.hud-search-clear:active {',
      '  transform: translateY(-50%) scale(0.92);',
      '}',
      '.prj-water-ring {',
      '  position: absolute;',
      '  border-radius: 50%;',
      '  pointer-events: none;',
      '  z-index: 2;',
      '  border: 1.5px solid rgba(255, 255, 255, 0.72);',
      '  background: radial-gradient(circle, rgba(255, 255, 255, 0.28) 0%, rgba(11, 143, 122, 0.12) 55%, rgba(255, 255, 255, 0) 75%);',
      '  will-change: transform, opacity;',
      '}',
      '.prj-water-ring-2 {',
      '  border: 1px solid rgba(11, 143, 122, 0.45);',
      '  background: transparent;',
      '}',
      'html[data-theme="dark"] .prj-water-ring-2 {',
      '  border-color: rgba(62, 201, 174, 0.55);',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getAudioCtx() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try { audioCtx = new AC(); } catch (_) { return null; }
    }
    return audioCtx;
  }

  function ensureRunning(ctx, cb) {
    if (!ctx) return;
    if (ctx.state === 'running') {
      cb(ctx);
      return;
    }
    if (typeof ctx.resume === 'function') {
      ctx.resume().then(function () {
        if (ctx.state === 'running') cb(ctx);
      }).catch(function () {});
    }
  }

  function playSolTone() {
    var nowMs = Date.now();
    if (nowMs - lastSoundAt < 45) return;
    lastSoundAt = nowMs;

    var ctx = getAudioCtx();
    ensureRunning(ctx, function (c) {
      try {
        var t0 = c.currentTime;
        // Sol (G5 = 783.99 Hz) + soft G6 harmonic (1567.98 Hz)
        var osc1 = c.createOscillator();
        var osc2 = c.createOscillator();
        var gain1 = c.createGain();
        var gain2 = c.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(783.99, t0);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1567.98, t0);

        gain1.gain.setValueAtTime(0.0001, t0);
        gain1.gain.exponentialRampToValueAtTime(0.11, t0 + 0.008);
        gain1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);

        gain2.gain.setValueAtTime(0.0001, t0);
        gain2.gain.exponentialRampToValueAtTime(0.032, t0 + 0.006);
        gain2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);

        osc1.connect(gain1);
        gain1.connect(c.destination);
        osc2.connect(gain2);
        gain2.connect(c.destination);

        osc1.start(t0);
        osc1.stop(t0 + 0.14);
        osc2.start(t0);
        osc2.stop(t0 + 0.09);
      } catch (_) {}
    });
  }

  function spawnWaterSkip(btn, clientX, clientY) {
    if (!btn || !btn.isConnected) return;
    var rect = btn.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    var x = (typeof clientX === 'number' && clientX > 0) ? (clientX - rect.left) : (rect.width / 2);
    var y = (typeof clientY === 'number' && clientY > 0) ? (clientY - rect.top) : (rect.height / 2);
    var maxDim = Math.max(rect.width, rect.height, 44);
    var size = Math.round(maxDim * 1.45);

    [0, 75].forEach(function (delay, idx) {
      var ring = document.createElement('span');
      ring.className = idx === 0 ? 'prj-water-ring' : 'prj-water-ring prj-water-ring-2';
      ring.style.width = size + 'px';
      ring.style.height = size + 'px';
      ring.style.left = x + 'px';
      ring.style.top = y + 'px';
      ring.style.transform = 'translate3d(-50%, -50%, 0) scale(0.08)';
      btn.appendChild(ring);

      if (typeof ring.animate === 'function') {
        var anim = ring.animate([
          { transform: 'translate3d(-50%, -50%, 0) scale(0.08)', opacity: idx === 0 ? 0.85 : 0.65 },
          { transform: 'translate3d(-50%, -50%, 0) scale(' + (idx === 0 ? 1.15 : 1.45) + ')', opacity: 0 }
        ], {
          duration: idx === 0 ? 440 : 580,
          delay: delay,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards'
        });
        anim.onfinish = function () { ring.remove(); };
      } else {
        setTimeout(function () { ring.remove(); }, 620);
      }
    });
  }

  function enhanceButton(btn, opts) {
    if (!btn || btn.dataset.prjBtnBound === '1') return;
    btn.dataset.prjBtnBound = '1';

    var computedPos = global.getComputedStyle ? global.getComputedStyle(btn).position : '';
    if (computedPos === 'static') {
      btn.style.position = 'relative';
    }
    btn.classList.add('prj-btn');
    if (opts.primarySelector && btn.matches(opts.primarySelector)) {
      btn.classList.add('prj-btn-primary');
    }

    var lastPtrAt = 0;
    btn.addEventListener('pointerdown', function (e) {
      if (btn.disabled) return;
      lastPtrAt = Date.now();
      spawnWaterSkip(btn, e.clientX, e.clientY);
      if (typeof opts.soundEnabled === 'function' ? opts.soundEnabled() : !!opts.soundEnabled) {
        playSolTone();
      }
    }, { passive: true });

    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      if (Date.now() - lastPtrAt < 350) return;
      spawnWaterSkip(btn);
      if (typeof opts.soundEnabled === 'function' ? opts.soundEnabled() : !!opts.soundEnabled) {
        playSolTone();
      }
    }, { passive: true });
  }

  function applyTo(root, opts) {
    var scope = root || document;
    var list = scope.querySelectorAll(opts.selector);
    for (var i = 0; i < list.length; i++) {
      enhanceButton(list[i], opts);
    }
  }

  function init(userOpts) {
    var opts = Object.assign({}, DEFAULTS, userOpts || {});
    ensureStyle();
    applyTo(document, opts);

    if (typeof MutationObserver !== 'undefined' && document.body) {
      var obs = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var node = added[j];
            if (node.nodeType !== 1) continue;
            if (node.matches && node.matches(opts.selector)) {
              enhanceButton(node, opts);
            }
            if (node.querySelectorAll) {
              applyTo(node, opts);
            }
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  global.PrjBtnStyle = {
    init: init,
    applyTo: applyTo,
    playSolTone: playSolTone,
    spawnWaterSkip: spawnWaterSkip
  };
})(window);
