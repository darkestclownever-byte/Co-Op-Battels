/*
 * Co-Op Battels — chess bridge
 * Runs inside the embedded chess iframe. It never touches the chess rules:
 * it only reports readiness to the hub and accepts a "new game" command.
 */
(function () {
  var hubReadySent = false;

  function send(type, extra) {
    if (hubReadySent && type === 'ready') return;
    try {
      parent.postMessage(Object.assign({ source: 'opb-chess', type: type }, extra || {}), '*');
    } catch (e) {}
  }

  // Ready = the game left the (webkit-only) title menu and all 32 pieces are
  // cloned onto the 64 board squares.
  function checkReady() {
    var app = document.getElementById('app');
    var placed = document.querySelectorAll('.square .piece').length;
    if (app && app.dataset.state === 'game' && placed >= 32) {
      hubReadySent = true;
      send('ready', { pieces: placed, squares: document.querySelectorAll('.square').length });
      return;
    }
    setTimeout(checkReady, 150);
  }

  if (document.readyState === 'complete') checkReady();
  else window.addEventListener('load', checkReady);

  // Keep the 3D projection fitted when the hub resizes the iframe.
  var t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () {
      if (typeof resetPoly === 'function') { try { resetPoly(); } catch (e) {} }
    }, 200);
  });

  // Hub → game commands.
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.source !== 'opb-hub') return;
    if (d.type === 'newGame' && typeof chess !== 'undefined' && chess && chess.reset) {
      try {
        chess.reset();
        if (typeof updateBoard === 'function') updateBoard();
        if (typeof Continue === 'function') Continue();
      } catch (err) {}
    }
  });
})();
