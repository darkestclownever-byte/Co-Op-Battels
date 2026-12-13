/* =========================================================================
   Co-Op Battels — "Endless Runner" (Canvas port)
   -------------------------------------------------------------------------
   A 3-lane endless runner in the spirit of Unity's EndlessRunnerSampleGame
   ("Trash Dash", included in games/EndlessRunnerSampleGame). Art is drawn
   procedurally so the hub stays light; the Unity project has the 3D version.

   Controls:  ←/→ or A/D lanes · ↑/W/Space jump · ↓/S slide · P pause
   ========================================================================= */
(function () {
  'use strict';

  const LANE_W = 1;

  function makeRuntime({ canvas, toast }) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0;

    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, Math.round(r.width));
      H = Math.max(260, Math.round(r.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // ------------------------------------------------------------- state
    const S = {
      lane: 0,                 // -1, 0, 1
      laneVisual: 0,           // eased
      y: 0,                    // jump offset (0 = ground)
      vy: 0,
      sliding: 0,              // seconds left
      speed: 380,
      dist: 0,
      coins: 0,
      hp: 3,
      state: 'run',            // run | paused | over
      t: 0
    };

    const obstacles = [];
    const coins = [];
    let spawnAt = 0;
    let coinAt = 0;
    let shake = 0;

    function reset() {
      S.lane = 0; S.laneVisual = 0; S.y = 0; S.vy = 0; S.sliding = 0;
      S.speed = 380; S.dist = 0; S.coins = 0; S.hp = 3; S.state = 'run'; S.t = 0;
      obstacles.length = 0; coins.length = 0; spawnAt = 0; coinAt = 0; shake = 0;
    }

    // ------------------------------------------------------------- input
    const keys = Object.create(null);

    function jump() {
      if (S.state !== 'run') return;
      if (S.y <= 0.01) { S.vy = 6.4; S.sliding = 0; }
    }
    function slide() {
      if (S.state !== 'run') return;
      if (S.y > 0.01) { S.vy = -9; } else S.sliding = 0.62;
    }
    function lane(dir) {
      if (S.state !== 'run') return;
      S.lane = Math.max(-1, Math.min(1, S.lane + dir));
    }

    function onKeyDown(e) {
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': lane(-1); e.preventDefault(); break;
        case 'ArrowRight': case 'KeyD': lane(1); e.preventDefault(); break;
        case 'ArrowUp': case 'KeyW': case 'Space': jump(); e.preventDefault(); break;
        case 'ArrowDown': case 'KeyS': slide(); e.preventDefault(); break;
        case 'KeyP': case 'Escape': S.state = S.state === 'run' ? 'paused' : 'run'; break;
        case 'KeyR': if (S.state === 'over') reset(); break;
      }
    }
    window.addEventListener('keydown', onKeyDown);

    // touch controls
    let tx = 0, ty = 0;
    function onTouchStart(e) {
      const t = e.changedTouches[0];
      tx = t.clientX; ty = t.clientY;
    }
    function onTouchEnd(e) {
      const t = e.changedTouches[0];
      const dx = t.clientX - tx;
      const dy = t.clientY - ty;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 26) lane(dx > 0 ? 1 : -1);
      else if (dy < -26) jump();
      else if (dy > 26) slide();
      else if (S.state === 'over') reset();
      e.preventDefault();
    }
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('click', () => {
      if (S.state === 'over') reset();
      if (S.state === 'paused') S.state = 'run';
    });

    // ------------------------------------------------------------ spawns
    const OB_TYPES = ['barrier', 'gate', 'train'];

    function spawnObstacle() {
      const type = OB_TYPES[Math.floor(Math.random() * (S.speed > 620 ? 3 : 2))];
      let laneIdx = Math.floor(Math.random() * 3) - 1;
      // never block all lanes at once
      if (type === 'train') {
        // train blocks a lane for a longer stretch
        obstacles.push({ type, lane: laneIdx, z: 1, len: 0.55 });
      } else {
        obstacles.push({ type, lane: laneIdx, z: 1, len: type === 'gate' ? 0.12 : 0.1 });
      }
    }

    function spawnCoins() {
      const laneIdx = Math.floor(Math.random() * 3) - 1;
      const n = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        coins.push({ lane: laneIdx, z: 1 + i * 0.09, got: false, spin: Math.random() * 6 });
      }
    }

    // -------------------------------------------------------------- update
    function update(dt) {
      if (S.state !== 'run') return;
      S.t += dt;
      S.speed = Math.min(1150, 380 + S.dist * 2.2);
      S.dist += S.speed * dt;
      S.laneVisual += (S.lane - S.laneVisual) * Math.min(1, dt * 12);

      // jump physics
      if (S.y > 0 || S.vy > 0) {
        S.y += S.vy * dt;
        S.vy -= 26 * dt;
        if (S.y <= 0) { S.y = 0; S.vy = 0; }
      }
      S.sliding = Math.max(0, S.sliding - dt);
      shake = Math.max(0, shake - dt * 3);

      // spawn pacing
      spawnAt -= dt;
      if (spawnAt <= 0) {
        spawnObstacle();
        spawnAt = Math.max(0.42, 1.05 - S.dist * 0.00035);
      }
      coinAt -= dt;
      if (coinAt <= 0) {
        spawnCoins();
        coinAt = 0.9 + Math.random() * 1.1;
      }

      // move obstacles toward the player
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.z -= dt * (S.speed / 380) * 0.5;
        if (o.z < -0.12) { obstacles.splice(i, 1); continue; }

        // collision window
        if (o.z < 0.16 && o.z > -0.04 && Math.abs(o.lane - S.laneVisual) < 0.55) {
          let hit = false;
          if (o.type === 'barrier') hit = S.y < 0.55;
          else if (o.type === 'gate') hit = S.sliding <= 0 && S.y < 0.9;
          else hit = true; // train: must change lane
          if (hit) {
            S.hp--;
            shake = 1;
            if (toast) toast(o.type === 'train' ? 'Ouch! Train 🚂' : 'Hit!', 800);
            obstacles.splice(i, 1);
            if (S.hp <= 0) S.state = 'over';
          }
        }
      }

      // coins
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.z -= dt * (S.speed / 380) * 0.5;
        c.spin += dt * 6;
        if (c.z < -0.1) { coins.splice(i, 1); continue; }
        if (!c.got && c.z < 0.16 && Math.abs(c.lane - S.laneVisual) < 0.55 && S.y < 1.1) {
          c.got = true;
          S.coins++;
          coins.splice(i, 1);
        }
      }
    }

    // ------------------------------------------------------------ render
    function sky() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#132a63');
      g.addColorStop(0.45, '#1f6ea8');
      g.addColorStop(1, '#7ed4f2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // parallax clouds
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      for (let i = 0; i < 7; i++) {
        const px = ((i * 431 + S.dist * 0.06) % (W + 420)) - 210;
        const py = 30 + ((i * 97) % Math.max(80, H * 0.26));
        const r = 28 + (i % 3) * 20;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.7, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawTrack() {
      const horizon = H * 0.36;
      const cx = W / 2;
      const bottomW = W * 0.92;
      const topW = W * 0.10;

      // ground
      const g = ctx.createLinearGradient(0, horizon, 0, H);
      g.addColorStop(0, '#0b3a2a');
      g.addColorStop(1, '#12204a');
      ctx.fillStyle = g;
      ctx.fillRect(0, horizon, W, H - horizon);

      // rails: 3 lanes
      for (let l = -1; l <= 1; l++) {
        const bx = cx + (l * bottomW) / 4;
        const txp = cx + (l * topW) / 4;
        ctx.strokeStyle = 'rgba(120,220,255,.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(txp, horizon);
        ctx.lineTo(bx, H + 20);
        ctx.stroke();
      }
      // sleepers (ties) animated toward camera
      const period = 46;
      const offset = (S.dist * 0.9) % period;
      for (let i = 0; i < 26; i++) {
        const p = (i * period + offset) / (26 * period);
        const z = p; // 0 near … 1 far
        const y = H - (H - horizon) * (1 - z) * (1 - z);
        const t = 1 - (y - horizon) / (H - horizon); // 1 far … 0 near
        const halfW = (bottomW / 2) * (1 - t * 0.9);
        const alpha = Math.max(0, Math.min(1, 0.10 + (1 - t) * 0.22));
        ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx.lineWidth = 1 + (1 - t) * 3;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, y);
        ctx.lineTo(cx + halfW, y);
        ctx.stroke();
      }
      return { horizon, cx, bottomW, topW };
    }

    /** Convert world z (1 = far, 0 = at player) to screen y + scale */
    function proj(z, v) {
      const near = H;
      const far = v.horizon;
      const e = Math.max(0, Math.min(1, z));
      const y = near - (near - far) * Math.pow(1 - e, 0.55);
      const scale = 0.18 + (1 - e) * 1.4;
      const laneX = v.cx + (S.laneVisual * v.bottomW) / 4 * (1 - e) + 0; // for reference
      return { y, scale, laneX };
    }

    function laneToX(lane, z, v) {
      const e = Math.max(0, Math.min(1, z));
      const spread = (v.bottomW / 2) * (1 - e * 0.9);
      return v.cx + (lane / 2) * spread;
    }

    function drawObstacles(v) {
      const list = obstacles.slice().sort((a, b) => b.z - a.z);
      for (const o of list) {
        const p = proj(o.z, v);
        const x = laneToX(o.lane, o.z, v);
        const s = p.scale;
        if (o.type === 'barrier') {
          const w = 84 * s, h = 46 * s;
          ctx.fillStyle = '#f5c542';
          ctx.strokeStyle = '#1a1204';
          ctx.lineWidth = Math.max(1, 3 * s);
          ctx.beginPath();
          ctx.rect(x - w / 2, p.y - h, w, h);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1a1204';
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(x + i * w * 0.28 - w * 0.08, p.y - h);
            ctx.lineTo(x + i * w * 0.28, p.y - h);
            ctx.lineTo(x + i * w * 0.28 + w * 0.06, p.y);
            ctx.lineTo(x + i * w * 0.28 - w * 0.02, p.y);
            ctx.closePath();
            ctx.fill();
          }
        } else if (o.type === 'gate') {
          const w = 110 * s;
          const h = 84 * s;
          ctx.fillStyle = 'rgba(255,92,138,.92)';
          ctx.fillRect(x - w / 2, p.y - h * 2.1, w, h * 0.5);
          ctx.fillStyle = '#2b1030';
          ctx.font = `800 ${Math.round(11 * s)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('SLIDE', x, p.y - h * 2.1 + h * 0.34);
          ctx.textAlign = 'left';
          ctx.strokeStyle = 'rgba(255,92,138,.9)';
          ctx.lineWidth = Math.max(2, 5 * s);
          ctx.beginPath();
          ctx.moveTo(x - w / 2, p.y);
          ctx.lineTo(x - w / 2, p.y - h * 1.6);
          ctx.moveTo(x + w / 2, p.y);
          ctx.lineTo(x + w / 2, p.y - h * 1.6);
          ctx.stroke();
        } else {
          // train
          const w = 118 * s;
          const h = 150 * s;
          ctx.fillStyle = '#26407a';
          ctx.strokeStyle = '#8fd3ff';
          ctx.lineWidth = Math.max(1, 2.5 * s);
          ctx.beginPath();
          ctx.roundRect(x - w / 2, p.y - h, w, h, 10 * s);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#8fd3ff';
          ctx.fillRect(x - w * 0.34, p.y - h * 0.86, w * 0.68, h * 0.22);
          ctx.fillStyle = '#0a1330';
          ctx.fillRect(x - w * 0.30, p.y - h * 0.82, w * 0.6, h * 0.13);
          ctx.fillStyle = '#ffd23f';
          ctx.fillRect(x - w * 0.44, p.y - h * 0.14, w * 0.88, h * 0.08);
        }
      }
    }

    function drawCoins(v) {
      for (const c of coins) {
        const p = proj(c.z, v);
        const x = laneToX(c.lane, c.z, v);
        const r = 13 * p.scale;
        const wob = Math.cos(c.spin);
        ctx.save();
        ctx.translate(x, p.y - r * 2.6);
        ctx.scale(Math.max(0.18, Math.abs(wob)), 1);
        const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
        g.addColorStop(0, '#fff3b0');
        g.addColorStop(0.55, '#ffd23f');
        g.addColorStop(1, '#d68a00');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPlayer() {
      // eased lane position on the bottom lane
      const cx = W / 2;
      const spread = W * 0.28;
      const x = cx + S.laneVisual * spread;
      const groundY = H * 0.9;
      const bodyH = 74;
      const slide = S.sliding > 0;
      const y = groundY - (slide ? bodyH * 0.52 : bodyH) - S.y * 110;

      // shadow
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 6, 30 - S.y * 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      const run = Math.sin(S.t * 16) * (S.state === 'run' ? 1 : 0);
      const h = slide ? bodyH * 0.5 : bodyH;

      // legs
      ctx.strokeStyle = '#1b2a4a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + h * 0.55);
      ctx.lineTo(x - 14 - run * 9, y + h);
      ctx.moveTo(x + 7, y + h * 0.55);
      ctx.lineTo(x + 14 + run * 9, y + h);
      ctx.stroke();

      // torso
      ctx.fillStyle = '#ff6b3d';
      ctx.beginPath();
      ctx.roundRect(x - 15, y + h * 0.18, 30, h * 0.44, 11);
      ctx.fill();

      // arms
      ctx.strokeStyle = '#ffd9c7';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x - 13, y + h * 0.26);
      ctx.lineTo(x - 24 - run * 8, y + h * 0.42);
      ctx.moveTo(x + 13, y + h * 0.26);
      ctx.lineTo(x + 24 + run * 8, y + h * 0.42);
      ctx.stroke();

      // head + goggles
      ctx.fillStyle = '#ffd9c7';
      ctx.beginPath();
      ctx.arc(x, y + h * 0.1, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6b3d';
      ctx.beginPath();
      ctx.arc(x, y + h * 0.04, 14, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#37e6c6';
      ctx.fillRect(x - 11, y + h * 0.07, 22, 5);
    }

    function drawHud() {
      ctx.save();
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(6,10,20,.5)';
      roundRect(12, 12, 178, 72, 12);
      ctx.fill();

      ctx.fillStyle = '#9fd9ff';
      ctx.fillText('METERS', 26, 22);
      ctx.fillStyle = '#fff';
      ctx.font = '800 20px ui-monospace, Menlo, monospace';
      ctx.fillText(Math.floor(S.dist / 10).toString().padStart(5, '0'), 26, 38);

      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('◉ ' + S.coins, 26, 62);

      // lives
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = i < S.hp ? 1 : 0.22;
        ctx.fillStyle = '#ff5c8a';
        ctx.beginPath();
        const hx = W - 30 - i * 22;
        const hy = 28;
        ctx.arc(hx - 5, hy, 5, 0, Math.PI * 2);
        ctx.arc(hx + 5, hy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hx - 10, hy + 1);
        ctx.lineTo(hx, hy + 12);
        ctx.lineTo(hx + 10, hy + 1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (S.state === 'paused') {
        ctx.fillStyle = 'rgba(4,8,16,.6)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.font = '800 28px system-ui, sans-serif';
        ctx.fillText('PAUSED', W / 2, H / 2 - 10);
        ctx.fillStyle = '#9fb1cf';
        ctx.font = '500 13px system-ui, sans-serif';
        ctx.fillText('Press P to resume', W / 2, H / 2 + 22);
        ctx.textAlign = 'left';
      }

      if (S.state === 'over') {
        ctx.fillStyle = 'rgba(4,8,16,.68)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff5c8a';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.fillText('RUN OVER', W / 2, H / 2 - 34);
        ctx.fillStyle = '#fff';
        ctx.font = '800 18px ui-monospace, monospace';
        ctx.fillText(Math.floor(S.dist / 10) + ' m  ·  ' + S.coins + ' coins', W / 2, H / 2 + 4);
        ctx.fillStyle = '#9fb1cf';
        ctx.font = '500 13px system-ui, sans-serif';
        ctx.fillText('Press R or tap to run again', W / 2, H / 2 + 34);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // ---------------------------------------------------------------- loop
    let raf = 0;
    let last = performance.now();

    function frame(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)) || 0;
      last = now;
      update(dt);

      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 8 * shake);
      }
      sky();
      const v = drawTrack();
      drawCoins(v);
      drawObstacles(v);
      drawPlayer();
      ctx.restore();
      drawHud();

      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchend', onTouchEnd);
      },
      pause() { if (S.state === 'run') S.state = 'paused'; }
    };
  }

  window.GameRuntimes = window.GameRuntimes || {};
  window.GameRuntimes.runner = makeRuntime;
})();
