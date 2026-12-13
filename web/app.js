/* =========================================================================
   Co-Op Battels — hub application logic
   -------------------------------------------------------------------------
   Responsibilities:
     • render the game list + the "library" cover grid
     • load the selected game into the stage (iframe OR canvas runtime)
     • tear a game down completely when switching (no zombie loops)
     • details modal, keyboard shortcuts, toasts
   ========================================================================= */
(() => {
  'use strict';

  const GAMES = window.GAMES || [];
  const $ = (sel) => document.querySelector(sel);

  const els = {
    list: $('#game-list'),
    covers: $('#covers'),
    splash: $('#splash'),
    frameWrap: $('#frame-wrap'),
    frame: $('#game-frame'),
    loader: $('#loader'),
    stageTitle: $('#stage-title'),
    stageSub: $('#stage-sub'),
    btnHome: $('#btn-home'),
    btnInfo: $('#btn-info'),
    btnOpen: $('#btn-open'),
    btnPlay: $('#btn-play'),
    search: $('#search'),
    modal: $('#modal'),
    modalHero: $('#modal-hero'),
    modalTitle: $('#modal-title'),
    modalPills: $('#modal-pills'),
    modalDesc: $('#modal-desc'),
    modalDl: $('#modal-dl'),
    modalClose: $('#modal-close'),
    modalPlay: $('#modal-play'),
    toast: $('#toast')
  };

  /** Current view: 'library' | game id */
  let current = 'library';
  /** Active canvas runtime (has .destroy()); null when iframe/none. */
  let runtime = null;
  /** Canvas mounted by the current runtime */
  let runtimeCanvas = null;
  /** Frame load watchdog */
  let frameWatchdog = null;
  /** True while the chess iframe is alive (it must never be reloaded) */
  let chessBooted = false;

  // ---------------------------------------------------------------- helpers
  const statusLabel = (s) =>
    s === 'live' ? 'Ready to play' : s === 'source' ? 'Source build' : 'Coming soon';

  function toast(msg, ms = 2200) {
    els.toast.textContent = msg;
    els.toast.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove('on'), ms);
  }

  function setLoading(on) {
    els.loader.classList.toggle('on', !!on);
  }

  // ------------------------------------------------------------------ list
  function renderList(filter = '') {
    const q = filter.trim().toLowerCase();
    const items = GAMES.filter(
      (g) =>
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.kicker.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q)
    );

    els.list.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.style.cssText = 'color:#6d7f9e;font-size:12.5px;padding:8px 4px;margin:0';
      empty.textContent = 'No game matches that search.';
      els.list.appendChild(empty);
      return;
    }

    items.forEach((g) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'game-card';
      card.dataset.id = g.id;
      card.setAttribute('role', 'option');
      card.setAttribute('aria-current', String(current === g.id));
      card.innerHTML = `
        <div class="thumb" style="background-image:url('${g.thumb}')"></div>
        <div class="meta">
          <div class="title">${g.title}</div>
          <div class="sub">
            <span class="pill ${g.status === 'live' ? 'live' : g.status === 'source' ? 'warn' : 'soon'}">${statusLabel(g.status)}</span>
            <span>${g.kicker}</span>
          </div>
        </div>`;
      card.addEventListener('click', () => play(g.id));
      els.list.appendChild(card);
    });
  }

  // ---------------------------------------------------------------- covers
  function renderCovers() {
    els.covers.innerHTML = `
      <div class="covers-head">
        <h3>What do you want to play?</h3>
        <p>
          All games live inside this one app — pick a card and it starts right here.
          Chess and the two arcade ports run right here; native C++ / Unity titles
          show their build instructions. Shortcuts: <kbd>1</kbd>–<kbd>${GAMES.length}</kbd> pick a game,
          <kbd>/</kbd> search, <kbd>Esc</kbd> back to library.
        </p>
      </div>`;
    GAMES.forEach((g) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cover';
      b.innerHTML = `
        <img src="${g.thumb}" alt="${g.title}" loading="lazy" />
        <span class="badge ${g.status === 'live' ? 'live' : 'soon'}">${g.status === 'live' ? 'Playable' : 'Source'}</span>
        <div class="overlay">
          <strong>${g.title}</strong>
          <span>${g.tagline}</span>
        </div>`;
      b.addEventListener('click', () => play(g.id));
      els.covers.appendChild(b);
    });
  }

  // ------------------------------------------------------------- teardown
  function unmountRuntime() {
    if (runtime && typeof runtime.destroy === 'function') {
      try {
        runtime.destroy();
      } catch (err) {
        console.warn('[hub] runtime destroy failed', err);
      }
    }
    runtime = null;
    if (runtimeCanvas && runtimeCanvas.parentNode) runtimeCanvas.remove();
    runtimeCanvas = null;
  }

  function unloadFrame() {
    clearTimeout(frameWatchdog);
    frameWatchdog = null;
    setLoading(false);
    // Blank the iframe only when leaving the chess game — the chess DOM is
    // expensive to rebuild (900+ pieces/squares) and must survive Play/Details.
    if (els.frame.getAttribute('src')) {
      els.frame.setAttribute('src', 'about:blank');
      chessBooted = false;
    }
    els.frameWrap.classList.remove('on');
    document.body.classList.remove('pad-on');
    document.body.classList.remove('playing');
  }

  function stopCurrent() {
    unmountRuntime();
    unloadFrame();
    els.splash.classList.add('hide');
    els.covers.style.display = 'none';
  }

  // ---------------------------------------------------------------- stage
  function updateStage(g) {
    if (!g) {
      els.stageTitle.textContent = 'Pick a game';
      els.stageSub.textContent = 'Pick a game and it starts right here.';
      els.btnPlay.disabled = true;
      els.btnInfo.disabled = true;
      els.btnOpen.disabled = true;
      return;
    }
    els.stageTitle.textContent = g.title;
    els.stageSub.textContent = g.tagline;
    els.btnPlay.disabled = false;
    els.btnInfo.disabled = false;
    els.btnOpen.disabled = !g.src;
    els.btnPlay.textContent = g.status === 'source' ? '▶ Play / Build info' : '▶ Play';
  }

  function showLibrary() {
    stopCurrent();
    current = 'library';
    restoreSplash();
    els.splash.classList.add('hide');
    els.covers.style.display = '';
    updateStage(null);
    renderList(els.search.value);
    history.replaceState(null, '', location.pathname + location.search);
  }

  function play(id) {
    const g = GAME_BY_ID[id];
    if (!g) return;
    if (current === id && (runtime || frameWatchdog || els.frameWrap.classList.contains('on'))) {
      // already running — just make sure it is visible
      els.frameWrap.classList.add('on');
      return;
    }
    stopCurrent();
    current = id;
    updateStage(g);
    renderList(els.search.value);
    history.replaceState(null, '', `#${id}`);

    if (g.src) {
      startFrame(g);
      return;
    }
    if (g.runtime && window.GameRuntimes && window.GameRuntimes[g.runtime]) {
      startCanvas(g);
      return;
    }
    // No browser build: explain how to run the original source.
    showSourceNotice(g);
  }

  function startFrame(g) {
    els.frameWrap.classList.add('on');
    document.body.classList.add('playing');
    setLoading(true);
    els.frame.setAttribute('src', g.src);
    clearTimeout(frameWatchdog);
    // Failsafe: never leave the spinner stuck if the game never signals ready.
    frameWatchdog = setTimeout(() => setLoading(false), 12000);
    els.frame.onload = () => {
      clearTimeout(frameWatchdog);
      frameWatchdog = null;
      // Give the game a moment to paint its first frame.
      setTimeout(() => setLoading(false), 450);
      chessBooted = true;
    };
  }

  function startCanvas(g) {
    setLoading(true);
    els.frameWrap.classList.add('on');
    document.body.classList.add('playing');
    runtimeCanvas = document.createElement('canvas');
    runtimeCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;background:#05080f';
    runtimeCanvas.width = 960;
    runtimeCanvas.height = 600;
    els.frameWrap.appendChild(runtimeCanvas);
    els.frameWrap.classList.add('on');
    document.body.classList.add('pad-on');

    try {
      runtime = window.GameRuntimes[g.runtime]({
        canvas: runtimeCanvas,
        games: GAMES,
        toast
      });
      setTimeout(() => setLoading(false), 320);
    } catch (err) {
      console.error('[hub] failed to start runtime', err);
      setLoading(false);
      showSourceNotice(g, 'The browser port could not start in this browser.');
    }
  }

  function showSourceNotice(g, extra) {
    els.splash.classList.remove('hide');
    const buildCmds = (g.build || []).map((c) => `<code style="display:block;color:#9be7d8;font-family:ui-monospace,Menlo,monospace;font-size:11.5px;margin:2px 0">${c}</code>`).join('');
    els.splash.innerHTML = `
      <div class="splash-inner">
        <div class="hero" style="background-image:url('${g.thumb}')"></div>
        <h3>${g.title} is a native build</h3>
        <p>${extra ? extra + ' ' : ''}${g.note || ''}</p>
        <div style="width:min(520px,86vw);text-align:left;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:12px;padding:12px 14px">
          ${buildCmds || '<code style="color:#9be7d8">See games/README.md</code>'}
        </div>
        <div class="hint">Source folder: <strong>${g.repo}</strong> · <a style="color:#37e6c6" href="${g.repoUrl}" target="_blank" rel="noopener">upstream repo ↗</a></div>
      </div>`;
  }

  /** Re-show splash content for the library view (it is replaced by source notice). */
  const SPLASH_HTML = els.splash.innerHTML;
  function restoreSplash() {
    els.splash.innerHTML = SPLASH_HTML;
  }

  // ---------------------------------------------------------------- modal
  function openInfo(g) {
    if (!g) return;
    els.modalHero.style.backgroundImage = `url('${g.thumb}')`;
    els.modalTitle.textContent = g.title;
    els.modalPills.innerHTML = [
      `<span class="pill ${g.status === 'live' ? 'live' : 'warn'}">${statusLabel(g.status)}</span>`,
      ...g.licenses.map((l) => `<span class="pill">${l}</span>`),
      ...g.tech.map((t) => `<span class="pill">${t}</span>`)
    ].join('');
    els.modalDesc.textContent = g.description;
    els.modalDl.innerHTML = `
      <dt>Players</dt><dd>${g.players}</dd>
      <dt>Controls</dt><dd>${g.controls}</dd>
      <dt>Source</dt><dd><a href="${g.repoUrl}" target="_blank" rel="noopener">${g.repoUrl.replace('https://github.com/', '')}</a><br/><span style="color:#7d8fae">bundled at ${g.repo}</span></dd>`;
    els.modal.classList.add('on');
    els.modalPlay.onclick = () => {
      closeInfo();
      play(g.id);
    };
  }

  function closeInfo() {
    els.modal.classList.remove('on');
  }

  // ---------------------------------------------------------------- events
  els.search.addEventListener('input', () => renderList(els.search.value));

  els.btnHome.addEventListener('click', () => showLibrary());

  els.btnPlay.addEventListener('click', () => {
    if (current === 'library') toast('Pehle koi game select karo 🙂');
    else play(current);
  });

  els.btnInfo.addEventListener('click', () => {
    if (current === 'library') toast('Pehle koi game select karo 🙂');
    else openInfo(GAME_BY_ID[current]);
  });

  els.btnOpen.addEventListener('click', () => {
    const g = GAME_BY_ID[current];
    if (g && g.src) window.open(g.src, '_blank', 'noopener');
  });

  els.modalClose.addEventListener('click', closeInfo);
  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal) closeInfo();
  });

  document.addEventListener('keydown', (e) => {
    const typing = e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
    if (typing) return;
    if (e.key === 'Escape') {
      if (els.modal.classList.contains('on')) return closeInfo();
      return showLibrary();
    }
    if (e.key === '/') {
      e.preventDefault();
      els.search.focus();
      return;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= GAMES.length) play(GAMES[n - 1].id);
  });

  // Embedded games announce themselves: hide the spinner as soon as the
  // chess board is really playable instead of waiting for the timeout.
  window.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.source === 'opb-chess' && d.type === 'ready') {
      clearTimeout(frameWatchdog);
      frameWatchdog = null;
      setLoading(false);
    }
  });

  // Pause canvas games when the tab is hidden (battery + no dt spikes).
  document.addEventListener('visibilitychange', () => {
    if (!runtime) return;
    if (document.hidden && runtime.pause) runtime.pause();
  });

  window.addEventListener('hashchange', () => {
    const id = location.hash.replace('#', '');
    if (id && GAME_BY_ID[id] && id !== current) play(id);
    else if (!id && current !== 'library') showLibrary();
  });

  // ------------------------------------------------------------------ boot
  renderCovers();
  renderList();
  els.splash.innerHTML = SPLASH_HTML;

  const startId = location.hash.replace('#', '');
  if (startId && GAME_BY_ID[startId]) play(startId);

  // Expose a minimal API (handy for debugging / future co-op lobby code).
  window.Hub = {
    play,
    library: showLibrary,
    current: () => current,
    games: GAMES
  };
})();

// ------------------------------------------------- on-screen touch controls
// Canvas games (car, runner) read keyboard events. The pad fires the same
// KeyboardEvents, so the games need no changes.
(function setupTouchPad() {
  const pad = document.getElementById('touchpad');
  if (!pad) return;
  const fire = (type, code) => {
    window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  };
  pad.querySelectorAll('button[data-key]').forEach((btn) => {
    const code = btn.dataset.key;
    if (btn.dataset.tap) {
      btn.addEventListener('click', () => { fire('keydown', code); fire('keyup', code); });
      return;
    }
    const down = (e) => { e.preventDefault(); btn.classList.add('down'); fire('keydown', code); };
    const up = (e) => { if (e) e.preventDefault(); btn.classList.remove('down'); fire('keyup', code); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });
  // Stop sticky keys if the page loses focus mid-press.
  window.addEventListener('blur', () => {
    pad.querySelectorAll('button[data-key]').forEach((b) => fire('keyup', b.dataset.key));
  });
})();
