/* =========================================================================
   3D Hartwig chess — Co-Op Battels embed shim
   Loaded AFTER scripts.min.js (which already contains the game + chess.js).
   Nothing here changes game rules; it only adapts the page for embedding.
   ========================================================================= */
(function () {
  'use strict';

  // The chess engine calls preventDefault() inside touchstart/touchmove. Chrome
  // treats those as passive by default on some targets, which logs errors and
  // can break dragging. Make them explicitly non-passive.
  (function makeTouchNonPassive() {
    var orig = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === 'touchstart' || type === 'touchmove') {
        if (options === undefined || options === null || typeof options === 'boolean') {
          options = { passive: false, capture: options === true };
        } else if (typeof options === 'object' && options.passive === undefined) {
          options = Object.assign({}, options, { passive: false });
        }
      }
      return orig.call(this, type, listener, options);
    };
  })();

  // 1) The webkit-only 3D title menu is broken in modern browsers/iframes,
  //    so embedded builds drop the player straight onto the board.
  function enterGame(tries) {
    var appEl = document.getElementById('app');
    if (appEl && typeof Continue === 'function') {
      try { Continue(); } catch (e) {}
    } else if (tries > 0) {
      setTimeout(function () { enterGame(tries - 1); }, 200);
    }
  }
  if (document.readyState === 'complete') setTimeout(function () { enterGame(30); }, 500);
  else window.addEventListener('load', function () { setTimeout(function () { enterGame(30); }, 500); });

  // 2) Pointer maths anchors on document.body.offsetWidth. Inside a sized
  //    iframe that can read 0 → pieces could not be dropped. Anchor to viewport.
  function fixAnchor() {
    if (document.body.offsetWidth < 50) {
      try {
        Object.defineProperty(document.body, 'offsetWidth', {
          configurable: true,
          get: function () { return window.innerWidth; }
        });
        Object.defineProperty(document.body, 'offsetHeight', {
          configurable: true,
          get: function () { return window.innerHeight; }
        });
      } catch (e) {}
    }
  }
  fixAnchor();
  window.addEventListener('resize', fixAnchor);

  // 3) Esc always returns to the board (in-game menu button still works).
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && typeof Continue === 'function') {
      try { Continue(); } catch (err) {}
    }
  });

  // 4) Hub commands: start a fresh game.
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.source === 'opb-hub' && d.type === 'newGame' && typeof chess !== 'undefined' && chess.reset) {
      try {
        chess.reset();
        if (typeof updateBoard === 'function') updateBoard();
        if (typeof Continue === 'function') Continue();
      } catch (err) {}
    }
  });
})();
