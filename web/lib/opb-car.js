/* =========================================================================
   Co-Op Battels — "Chor Police" car racing (Canvas port)
   -------------------------------------------------------------------------
   Browser port of vijayphoenix/Car-racing-game (C++ / SFML, MIT).
   Uses the ORIGINAL artwork from games/Car-racing-game/res.

   The road renderer follows the same pseudo-3D approach as the original
   C++ code (libs/GameMap.cpp): a list of road segments with a curve value,
   each projected to screen space, painter's-algorithm from back to front.

   Controls:  ↑/W gas · ↓/S brake · ←→/AD steer · Space fire · P pause
   ========================================================================= */
(function () {
  'use strict';

  const RES = 'public/games/racing/res/';

  const SEG_LEN = 200;          // same as SEGMENT_LENGTH in DEFINITIONS.hpp
  const ROAD_W = 2000;          // ROAD_WIDTH
  const CAM_DEPTH = 0.84;       // CAMERA_DEPTH
  const CAM_HEIGHT = 1200;
  const DRAW_DIST = 260;        // segments ahead
  const LANES = 3;
  const PLAYER_Z = 0;
  const TRACK_SEGMENTS = 1600;  // same track length as the original GameMap

  const IMAGES = {
    cars: ['CarImage0.png', 'CarImage1.png', 'CarImage2.png'],
    botCars: ['PCarImage3.png', 'PCarImage4.png', 'PCarImage5.png'],
    road: ['1.png', '2.png', '3.png', '4.png', '5.png', '6.png', '7.png', '8.png', '9.png'],
    bullet: 'bullet.png',
    busted: 'busted.png',
    bg: 'cy.png'
  };

  function makeRuntime({ canvas, toast }) {
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;

    // ------------------------------------------------------------ assets
    const imgs = {};
    let pending = 0;
    let assetsReady = false;

    function load(key, file) {
      pending++;
      const im = new Image();
      im.onload = () => { pending--; if (!pending) assetsReady = true; };
      im.onerror = () => { pending--; if (!pending) assetsReady = true; };
      im.src = RES + file;
      imgs[key] = im;
    }

    IMAGES.cars.forEach((f, i) => load('car' + i, f));
    IMAGES.botCars.forEach((f, i) => load('bot' + i, f));
    load('bullet', IMAGES.bullet);
    load('busted', IMAGES.busted);
    load('bg', IMAGES.bg);
    // Roadside objects (same 9 sprites the original map scatters around).
    IMAGES.road.forEach((f, i) => load('obj' + (i + 1), f));

    // ------------------------------------------------------------ audio
    let audioCtx = null;
    let engineOsc = null;
    let engineGain = null;
    let muted = false;

    function ensureAudio() {
      if (muted) return;
      try {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          audioCtx = new AC();
          engineOsc = audioCtx.createOscillator();
          engineGain = audioCtx.createGain();
          engineOsc.type = 'sawtooth';
          engineOsc.frequency.value = 60;
          engineGain.gain.value = 0.02;
          engineOsc.connect(engineGain).connect(audioCtx.destination);
          engineOsc.start();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
      } catch (e) { /* audio is optional */ }
    }

    function beep(freq, dur, type) {
      if (muted || !audioCtx) return;
      try {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type || 'square';
        o.frequency.value = freq;
        g.gain.value = 0.06;
        o.connect(g).connect(audioCtx.destination);
        o.start();
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
        o.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    }

    // ------------------------------------------------------------- world
    const segs = [];
    function buildTrack() {
      for (let i = 0; i < TRACK_SEGMENTS; i++) {
        const s = {
          index: i,
          z: i * SEG_LEN,
          curve: 0,
          y: 0,
          sprite: null,
          spriteX: 0
        };
        // Mirror the curve/hill layout of the original GameMap::init()
        if (i > 300 && i < 700) s.curve = 0.5;
        if (i > 1100) s.curve = -0.7;
        if (i > 750) s.y = Math.sin(i / 30) * 900;

        if (i < 300 && i % 20 === 0) { s.sprite = 'obj5'; s.spriteX = -2.5; }
        if (i % 17 === 0) { s.sprite = 'obj3'; s.spriteX = 1.0; }
        if (i > 300 && i % 20 === 0) { s.sprite = 'obj4'; s.spriteX = -1.2; }
        if (i > 800 && i % 20 === 0) { s.sprite = 'obj1'; s.spriteX = -1.2; }
        segs.push(s);
      }
    }
    buildTrack();

    const N = segs.length;
    const trackLen = N * SEG_LEN;

    const player = {
      x: 0,               // -1 .. 1 across the road
      z: 0,
      speed: 0,
      maxSpeed: 6200,
      health: 100,
      score: 0,
      carIdx: 0,
      hitCooldown: 0
    };

    const bullets = [];
    const traffic = [];
    const police = [];

    function resetWorld() {
      player.x = 0;
      player.z = 0;
      player.speed = 0;
      player.health = 100;
      player.score = 0;
      player.hitCooldown = 0;
      bullets.length = 0;
      traffic.length = 0;
      police.length = 0;
      for (let i = 0; i < 26; i++) spawnTraffic(1200 + i * 420);
      for (let i = 0; i < 2; i++) spawnPolice(2600 + i * 3400);
    }

    function spawnTraffic(minAhead) {
      traffic.push({
        x: (Math.random() * 1.7 - 0.85),
        z: player.z + minAhead + Math.random() * 3000,
        speed: 1200 + Math.random() * 1500,
        idx: Math.floor(Math.random() * 3),
        hit: false
      });
    }

    function spawnPolice(ahead) {
      police.push({
        x: (Math.random() * 1.4 - 0.7),
        z: player.z + ahead,
        speed: 3600 + Math.random() * 1200,
        idx: Math.floor(Math.random() * 3),
        fireAt: 0.8 + Math.random() * 2.5
      });
    }
    resetWorld();

    // ------------------------------------------------------------- input
    const keys = Object.create(null);
    const keyAliases = {
      ArrowUp: 'up', KeyW: 'up',
      ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      Space: 'fire', KeyP: 'pause', KeyM: 'mute'
    };

    function onKeyDown(e) {
      const k = keyAliases[e.code] || keyAliases[e.key];
      if (!k) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (keys[k]) return;
      keys[k] = true;
      ensureAudio();
      if (k === 'pause') togglePause();
      if (k === 'mute') {
        muted = !muted;
        if (engineGain) engineGain.gain.value = muted ? 0 : 0.02;
        if (toast) toast(muted ? 'Sound off' : 'Sound on', 1200);
      }
      if (k === 'fire') fire();
    }
    function onKeyUp(e) {
      const k = keyAliases[e.code] || keyAliases[e.key];
      if (k) keys[k] = false;
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Touch: tap left/right half to steer, top third to fire.
    function onPointer(e) {
      if (e.pointerType === 'mouse') return;
      ensureAudio();
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if (x < 0.4) keys.left = true; else if (x > 0.6) keys.right = true;
      setTimeout(() => { keys.left = keys.right = false; }, 320);
    }
    canvas.addEventListener('pointerdown', onPointer);

    // ---------------------------------------------------------- mechanics
    function fire() {
      if (state !== 'run') return;
      bullets.push({ x: player.x, z: player.z + 400, life: 1.6 });
      beep(880, 0.08, 'square');
    }

    let state = 'run'; // run | paused | busted
    let pausedFrom = 'run';

    function togglePause() {
      if (state === 'run') { state = 'paused'; pausedFrom = 'run'; }
      else if (state === 'paused') state = 'run';
    }

    function crash(power, label) {
      if (player.hitCooldown > 0) return;
      player.hitCooldown = 1.1;
      player.health = Math.max(0, player.health - power);
      player.speed *= 0.35;
      beep(120, 0.25, 'sawtooth');
      if (toast) toast(label, 900);
      if (player.health <= 0) {
        state = 'busted';
        beep(70, 0.8, 'sine');
      }
    }

    function update(dt) {
      if (state !== 'run') return;
      player.hitCooldown = Math.max(0, player.hitCooldown - dt);

      // ---- speed
      const accel = 3800;
      const brake = 6200;
      if (keys.up) player.speed += accel * dt;
      else if (keys.down) player.speed -= brake * dt;
      else player.speed -= 1400 * dt;

      if (state === 'busted') player.speed = 0;
      player.speed = Math.max(0, Math.min(player.maxSpeed + Math.min(player.z / 40, 2600), player.speed));

      // ---- steering (the faster you go, the stronger the drift)
      const steer = 1.9 * (0.35 + player.speed / player.maxSpeed);
      if (keys.left) player.x -= steer * dt;
      if (keys.right) player.x += steer * dt;
      player.x = Math.max(-1.05, Math.min(1.05, player.x));

      // ---- forward movement
      player.z += player.speed * dt;
      if (player.z >= trackLen) player.z -= trackLen;

      // ---- score: distance + near misses + kills
      player.score += (player.speed * dt) / 60;

      // ---- traffic
      for (const t of traffic) {
        t.z += t.speed * dt;
        const rel = ((t.z - player.z) % trackLen + trackLen) % trackLen;
        if (rel > trackLen - 2500) {
          // passed behind us → recycle far ahead (the original pools entities)
          t.z = player.z + 6000 + Math.random() * 8000;
          t.x = Math.random() * 1.7 - 0.85;
          t.speed = 1200 + Math.random() * 1500;
          player.score += 6;
        }
        if (rel < 380 && Math.abs(t.x - player.x) < 0.20) {
          crash(34, 'Traffic hit!');
          t.z = player.z + 9000;
        }
      }

      // ---- police
      for (const p of police) {
        p.z += p.speed * dt;
        const rel = ((p.z - player.z) % trackLen + trackLen) % trackLen;
        if (rel > trackLen - 2600) {
          p.z = player.z + 5000 + Math.random() * 5000;
          p.x = Math.random() * 1.4 - 0.7;
        }
        if (rel < 400 && Math.abs(p.x - player.x) < 0.18) {
          crash(46, 'Caught by police!');
          p.z = player.z + 7000;
        }
        // Police shoot when they get close behind the player.
        if (rel > trackLen - 5200 && rel < trackLen - 900) {
          p.fireAt -= dt;
          if (p.fireAt <= 0) {
            p.fireAt = 1.4 + Math.random() * 2.2;
            crash(8, 'Shot by police!');
            beep(240, 0.12, 'square');
          }
        }
      }

      // ---- bullets
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.z += 9000 * dt;
        b.life -= dt;
        if (b.life <= 0) { bullets.splice(i, 1); continue; }
        for (let j = 0; j < traffic.length; j++) {
          const t = traffic[j];
          const rel = ((t.z - b.z) % trackLen + trackLen) % trackLen;
          if (rel < 420 && Math.abs(t.x - b.x) < 0.22) {
            player.score += 25;
            traffic.splice(j, 1);
            spawnTraffic(5200);
            bullets.splice(i, 1);
            beep(520, 0.1, 'triangle');
            break;
          }
        }
      }

      // ---- engine sound follows speed
      if (engineOsc && engineGain && !muted) {
        const ratio = player.speed / (player.maxSpeed + 2600);
        engineOsc.frequency.value = 52 + ratio * 120;
        engineGain.gain.value = 0.012 + ratio * 0.02;
      }
    }

    // ---------------------------------------------------------- rendering
    let W = 0, H = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, Math.round(rect.width));
      H = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    function project(seg, camX, camY, camZ) {
      const scale = CAM_DEPTH / Math.max(seg.z - camZ, 1);
      return {
        scale,
        x: (1 + scale * (seg.x - camX)) * W * 0.5,
        y: (1 - scale * (seg.y + CAM_HEIGHT - camY)) * H * 0.5,
        w: scale * ROAD_W * W * 0.5
      };
    }

    function quad(p1, p2, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p1.x - p1.w, p1.y);
      ctx.lineTo(p2.x - p2.w, p2.y);
      ctx.lineTo(p2.x + p2.w, p2.y);
      ctx.lineTo(p1.x + p1.w, p1.y);
      ctx.closePath();
      ctx.fill();
    }

    function drawSprite(img, p, spriteX, scaleFactor, clipY) {
      if (!img || !img.width) return;
      const destW = (img.width * p.w) / (266 * 2.6);
      const destH = (img.height * p.w) / (266 * 2.6);
      const destX = p.x + p.w * spriteX - destW / 2;
      const destY = p.y - destH + Math.min(H * 0.06, 40);
      if (clipY !== undefined && destY + destH > clipY) return;
      ctx.drawImage(img, destX, destY, destW, destH);
    }

    function render() {
      const camY = player.speed * 0.0022 * Math.sin((player.z / SEG_LEN) * 0.7);
      const baseIdx = ((Math.floor(player.z / SEG_LEN) % N) + N) % N;
      const camZ = player.z;
      const camX = player.x * ROAD_W * 0.48;

      // sky / city backdrop (the original tiles res/cy.png behind everything)
      const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      grad.addColorStop(0, '#0a1330');
      grad.addColorStop(0.45, '#123a63');
      grad.addColorStop(1, '#2a5f7a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      if (imgs.bg && imgs.bg.width) {
        ctx.globalAlpha = 0.34;
        const bh = H * 0.6;
        const bw = (imgs.bg.width * bh) / imgs.bg.height;
        const off = -((camX / ROAD_W) * 240) % bw;
        for (let x = off - bw; x < W + bw; x += bw) ctx.drawImage(imgs.bg, x, H * 0.62 - bh * 0.72, bw, bh);
        ctx.globalAlpha = 1;
      }

      // hills (parallax)
      ctx.fillStyle = '#0d2b3f';
      ctx.beginPath();
      ctx.moveTo(0, H * 0.62);
      for (let x = 0; x <= W; x += 24) {
        const y = H * 0.62 - 60 - Math.sin((x + camX * 0.12) * 0.004) * 42 - Math.sin((x + camX * 0.2) * 0.011) * 18;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H * 0.62);
      ctx.closePath();
      ctx.fill();

      // ---- road: collect visible segments, draw far → near
      const visible = [];
      let x = 0;
      let maxY = H;
      for (let i = 0; i < DRAW_DIST; i++) {
        const seg = segs[(baseIdx + i) % N];
        if (!seg) continue;
        const p = project(seg, camX, camY, camZ);
        p.seg = seg;
        p.i = i;
        p.x += x;
        x += seg.curve * (i / DRAW_DIST) * 40;
        p.clip = maxY;
        if (p.y >= maxY) continue;
        maxY = p.y;
        visible.push(p);
      }

      for (let i = visible.length - 1; i >= 1; i--) {
        const p2 = visible[i - 1];
        const p1 = visible[i];
        const dark = (Math.floor(p1.seg.index / 3) % 2) === 0;
        const grass = dark ? '#0a5c25' : '#0b6b2b';
        const road = dark ? '#3a3a42' : '#414149';
        const rumble = dark ? '#e8e8ee' : '#c62828';
        const lane = dark ? '#f4f4f8' : '#a7a7b3';

        quad(p1, p2, grass);
        quad({ x: p1.x, y: p1.y, w: p1.w * 1.09 }, { x: p2.x, y: p2.y, w: p2.w * 1.09 }, rumble);
        quad(p1, p2, road);
        // centre dashes
        if (Math.floor(p1.seg.index / 3) % 2 === 0) {
          quad({ x: p1.x - p1.w * 0.012, y: p1.y, w: p1.w * 0.012 }, { x: p2.x - p2.w * 0.012, y: p2.y, w: p2.w * 0.012 }, lane);
          quad({ x: p1.x + p1.w * 0.34, y: p1.y, w: p1.w * 0.012 }, { x: p2.x + p2.w * 0.34, y: p2.y, w: p2.w * 0.012 }, lane);
          quad({ x: p1.x - p1.w * 0.34, y: p1.y, w: p1.w * 0.012 }, { x: p2.x - p2.w * 0.34, y: p2.y, w: p2.w * 0.012 }, lane);
        }
        // roadside sprites (original res/1..9.png)
        if (p1.seg.sprite) drawSprite(imgs[p1.seg.sprite], p1, p1.seg.spriteX, 1, p1.clip);
      }

      // ---- traffic & police (far → near so nearer cars overlap)
      const drawCar = (entity, img, isCop) => {
        const rel = ((entity.z - player.z) % trackLen + trackLen) % trackLen;
        if (rel > DRAW_DIST * SEG_LEN) return;
        const segIdx = Math.floor(rel / SEG_LEN);
        if (segIdx >= visible.length) return;
        const p = visible[segIdx];
        if (!p) return;
        const destW = Math.min(W * 0.42, (p.w / 2.6) * 2.6);
        const imgW = img && img.width ? img.width : 2200;
        const imgH = img && img.height ? img.height : 1600;
        const w = Math.min(W * 0.46, (p.w * 0.55));
        const h = (w * imgH) / imgW;
        const px = p.x + entity.x * p.w - w / 2;
        const py = p.y - h + Math.min(H * 0.1, 60);
        if (img && img.width) ctx.drawImage(img, px, py, w, h);
        else {
          ctx.fillStyle = isCop ? '#2e6fff' : '#d33';
          ctx.fillRect(px, py, w, h);
        }
        if (isCop) {
          // flashing light bar
          const t = performance.now() / 180;
          ctx.fillStyle = Math.floor(t) % 2 ? '#ff2d2d' : '#2d7bff';
          ctx.fillRect(px + w * 0.34, py - h * 0.02, w * 0.32, Math.max(3, h * 0.05));
        }
        void destW;
      };

      const objects = traffic.map((t) => ({ e: t, img: imgs['bot' + t.idx], cop: false }))
        .concat(police.map((p) => ({ e: p, img: imgs['car' + p.idx], cop: true })))
        .sort((a, b) => ((b.e.z - player.z + trackLen) % trackLen) - ((a.e.z - player.z + trackLen) % trackLen));
      objects.forEach((o) => drawCar(o.e, o.img, o.cop));

      // ---- bullets
      if (imgs.bullet && imgs.bullet.width) {
        for (const b of bullets) {
          const rel = ((b.z - player.z) % trackLen + trackLen) % trackLen;
          const segIdx = Math.floor(rel / SEG_LEN);
          const p = visible[segIdx];
          if (!p) continue;
          const w = Math.max(6, p.w * 0.05);
          ctx.drawImage(imgs.bullet, p.x + b.x * p.w - w / 2, p.y - w * 2, w, w);
        }
      }

      // ---- player car (drawn last, bottom centre)
      drawPlayer();

      // ---- HUD
      drawHud();

      if (state === 'paused') drawPause();
      if (state === 'busted') drawBusted();
    }

    function drawPlayer() {
      const img = imgs['car' + player.carIdx];
      const w = Math.min(W * 0.36, 420);
      const imgW = img && img.width ? img.width : 2259;
      const imgH = img && img.height ? img.height : 2176;
      const h = (w * imgH) / imgW;
      const bob = Math.sin(performance.now() / 90) * (player.speed / 9000) * 5;
      const px = W * 0.5 - w / 2 + player.x * W * 0.055;
      const py = H - h * 0.92 + bob;
      if (img && img.width) ctx.drawImage(img, px, py, w, h);
      else {
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(px, py, w, h);
      }
      // exhaust flames on gas
      if (keys.up && player.speed > 100) {
        const t = performance.now() / 60;
        for (let i = 0; i < 2; i++) {
          const fx = px + w * (0.28 + i * 0.36);
          const fy = py + h * 0.94;
          const s = 10 + Math.abs(Math.sin(t + i)) * 16;
          const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, s);
          g.addColorStop(0, 'rgba(255,240,160,.95)');
          g.addColorStop(1, 'rgba(255,90,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(fx, fy, s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawHud() {
      ctx.save();
      ctx.font = '600 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.textBaseline = 'top';

      // score / speed / health panel
      const pad = 14;
      ctx.fillStyle = 'rgba(6,10,20,.55)';
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      roundRect(pad, pad, 196, 84, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#9fd9ff';
      ctx.fillText('SCORE', pad + 14, pad + 11);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px ui-monospace, Menlo, monospace';
      ctx.fillText(Math.floor(player.score).toString().padStart(5, '0'), pad + 14, pad + 28);

      ctx.font = '600 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillStyle = '#9fd9ff';
      ctx.fillText('SPEED', pad + 116, pad + 11);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px ui-monospace, Menlo, monospace';
      ctx.fillText(Math.round((player.speed / 1000) * 3.6 * 5).toString(), pad + 116, pad + 28);

      // health bar
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = '#9fd9ff';
      ctx.fillText('HEALTH', pad + 14, pad + 60);
      const bw = 166, bh = 8;
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      roundRect(pad + 14, pad + 74, bw, bh, 4);
      ctx.fill();
      const hp = player.health / 100;
      const g = ctx.createLinearGradient(pad + 14, 0, pad + 14 + bw, 0);
      g.addColorStop(0, hp > 0.35 ? '#37e6c6' : '#ff5c5c');
      g.addColorStop(1, hp > 0.35 ? '#3fd3ff' : '#ff9a3f');
      ctx.fillStyle = g;
      roundRect(pad + 14, pad + 74, Math.max(2, bw * hp), bh, 4);
      ctx.fill();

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

    function drawPause() {
      ctx.fillStyle = 'rgba(4,8,16,.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = '800 30px system-ui, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 8);
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.fillStyle = '#9fb1cf';
      ctx.fillText('Press P to resume', W / 2, H / 2 + 24);
      ctx.textAlign = 'left';
    }

    function drawBusted() {
      if (imgs.busted && imgs.busted.width) {
        ctx.globalAlpha = 0.85;
        const bw = W, bh = (imgs.busted.height / imgs.busted.width) * bw;
        ctx.drawImage(imgs.busted, 0, H / 2 - bh / 2, bw, bh);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(4,8,16,.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5c5c';
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.fillText('BUSTED', W / 2, H / 2 - 10);
      ctx.fillStyle = '#fff';
      ctx.font = '700 18px ui-monospace, monospace';
      ctx.fillText('Score ' + Math.floor(player.score), W / 2, H / 2 + 26);
      ctx.fillStyle = '#9fb1cf';
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.fillText('Press R or click to race again', W / 2, H / 2 + 58);
      ctx.textAlign = 'left';
    }

    // restart on R / click while busted
    function onRestartKey(e) {
      if (state === 'busted' && (e.code === 'KeyR' || e.key === 'r')) {
        resetWorld();
        state = 'run';
      }
    }
    window.addEventListener('keydown', onRestartKey);
    function onCanvasClick() {
      ensureAudio();
      if (state === 'busted') { resetWorld(); state = 'run'; }
    }
    canvas.addEventListener('click', onCanvasClick);

    // -------------------------------------------------------------- loop
    let raf = 0;
    let last = performance.now();

    function frame(now) {
      // rAF timestamps can precede performance.now() on the first frame → clamp
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)) || 0;
      last = now;
      update(dt);
      render();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('keydown', onRestartKey);
        canvas.removeEventListener('pointerdown', onPointer);
        canvas.removeEventListener('click', onCanvasClick);
        if (engineOsc) { try { engineOsc.stop(); } catch (e) {} }
        if (audioCtx) { try { audioCtx.close(); } catch (e) {} }
      },
      pause() { if (state === 'run') { state = 'paused'; pausedFrom = 'run'; } }
    };
  }

  window.GameRuntimes = window.GameRuntimes || {};
  window.GameRuntimes.car = makeRuntime;
})();
