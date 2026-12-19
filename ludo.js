'use strict';
/* ============================================================
   Ludo — pure HTML/CSS/JS implementation
   Board: 15×15 grid, 52-cell track, 5-cell home lanes, centre goal.
   Positions per token:  -1 base | 0..50 track | 51..55 lane | 56 home
   ============================================================ */

/* ---------- board data ---------- */
const PATH = [
  /* 0- 4 */ [6,1],[6,2],[6,3],[6,4],[6,5],               // left arm → right
  /* 5-10 */ [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],        // top arm ↑
  /*11-12 */ [0,7],[0,8],                                 // top edge →
  /*13-17 */ [1,8],[2,8],[3,8],[4,8],[5,8],               // top arm ↓
  /*18-22 */ [6,9],[6,10],[6,11],[6,12],[6,13],           // right arm →
  /*23-25 */ [6,14],[7,14],[8,14],                        // right edge ↓
  /*26-30 */ [8,13],[8,12],[8,11],[8,10],[8,9],           // right arm ←
  /*31-36 */ [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],    // bottom arm ↓
  /*37-38 */ [14,7],[14,6],                               // bottom edge ←
  /*39-43 */ [13,6],[12,6],[11,6],[10,6],[9,6],           // bottom arm ↑
  /*44-48 */ [8,5],[8,4],[8,3],[8,2],[8,1],               // left arm ←
  /*49-51 */ [8,0],[7,0],[6,0]                            // left edge ↑
];
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);     // 4 starts + 4 stars

const PLAYERS = [
  { name:'Red',    color:'red',    start:0,  lane:[[7,1],[7,2],[7,3],[7,4],[7,5]],
    base:[0,0],  arrow:[7,0,'→'],  star:[8,2]  },
  { name:'Green',  color:'green',  start:13, lane:[[1,7],[2,7],[3,7],[4,7],[5,7]],
    base:[0,9],  arrow:[0,7,'↓'],  star:[2,6]  },
  { name:'Yellow', color:'yellow', start:26, lane:[[7,13],[7,12],[7,11],[7,10],[7,9]],
    base:[9,9],  arrow:[7,14,'←'], star:[6,12] },
  { name:'Blue',   color:'blue',   start:39, lane:[[13,7],[12,7],[11,7],[10,7],[9,7]],
    base:[9,0],  arrow:[14,7,'↑'], star:[12,8] }
];
const CENTER_HOME = 56;

/* finished-token cluster inside each triangle (rowFloat, colFloat) */
const FIN_SPOTS = {
  red:   [[6.70,6.35],[7.30,6.35],[6.70,6.95],[7.30,6.95]],
  green: [[6.35,6.70],[6.35,7.30],[6.95,6.70],[6.95,7.30]],
  yellow:[[6.70,7.25],[7.30,7.25],[6.70,7.85],[7.30,7.85]],
  blue:  [[7.25,6.70],[7.25,7.30],[7.85,6.70],[7.85,7.30]]
};

/* token shape: map-pin — a sphere resting on a cone, with a soft shadow */
const PAWN_SVG = `
<svg viewBox="0 0 46 62" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse class="pn-shadow" cx="23" cy="57.5" rx="13" ry="4"/>
  <path class="pn-body" d="M9 19 C9 32 14 40 23 55 C32 40 37 32 37 19 A14 14 0 1 0 9 19 Z"/>
  <circle class="pn-dot" cx="23" cy="19" r="9.5"/>
  <ellipse class="pn-glint" cx="18.5" cy="14.5" rx="3.8" ry="2.7" transform="rotate(-20 18.5 14.5)"/>
</svg>`;

/* ---------- procedural sound effects (Web Audio API — no assets needed) ---------- */
const SFX = (() => {
  let ac = null, master = null, noiseBuf = null;

  function ctx(){
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    if(!ac){
      try{
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.85;
        master.connect(ac.destination);
        const len = Math.floor(ac.sampleRate * 0.5);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for(let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }catch(e){ ac = null; return null; }
    }
    if(ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }

  /* filtered noise burst — clicks, clacks, scrapes */
  function burst(t, o){
    const a = ctx(); if(!a) return;
    const src = a.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    const f = a.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.value = o.freq || 2000;
    f.Q.value = o.q || 1;
    const g = a.createGain();
    g.gain.setValueAtTime(o.vol || 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + o.dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + o.dur + 0.05);
  }

  /* pitched blip — taps, thuds */
  function tone(t, o){
    const a = ctx(); if(!a) return;
    const osc = a.createOscillator();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(o.f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + o.dur);
    const g = a.createGain();
    g.gain.setValueAtTime(o.vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + o.dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + o.dur + 0.05);
  }

  return {
    unlock(){ ctx(); },

    /* dice rattle in the cup, then the final clack as it lands */
    diceRoll(){
      const a = ctx(); if(!a) return;
      const t0 = a.currentTime + 0.02;
      for(let i = 0; i < 7; i++){
        burst(t0 + i * 0.095 + Math.random() * 0.05, {
          freq: 1700 + Math.random() * 2400,
          dur: 0.045,
          vol: 0.28 + Math.random() * 0.25,
          q: 1.4
        });
      }
      burst(t0 + 0.78, { freq: 1300, dur: 0.13, vol: 0.65, q: 0.9 });
      tone(t0 + 0.78, { f0: 170, f1: 65, dur: 0.11, vol: 0.4, type: 'sine' });
    },

    /* a pawn tapped onto a square */
    step(){
      const a = ctx(); if(!a) return;
      const t = a.currentTime;
      tone(t, { f0: 250, f1: 120, dur: 0.08, vol: 0.3 });
      burst(t, { freq: 3400, q: 0.8, dur: 0.03, vol: 0.22 });
    },

    /* sharp crack — one pawn knocking another off the board */
    capture(){
      const a = ctx(); if(!a) return;
      const t = a.currentTime;
      burst(t, { freq: 2600, dur: 0.09, vol: 0.7, q: 1.2 });
      tone(t, { f0: 340, f1: 60, dur: 0.18, vol: 0.5, type: 'triangle' });
      burst(t + 0.02, { freq: 900, q: 0.7, dur: 0.15, vol: 0.5 });
      burst(t + 0.13, { freq: 1600, dur: 0.07, vol: 0.38 });
    },

    /* continuous scrape while a captured pawn slides back home */
    slide(ms){
      const a = ctx(); if(!a) return;
      const t = a.currentTime;
      const dur = Math.max(0.25, ms / 1000);
      const src = a.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const f = a.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1050; f.Q.value = 0.55;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.07);
      const mid = t + Math.max(0.09, dur - 0.14);
      g.gain.setValueAtTime(0.12, mid);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + dur + 0.05);
    }
  };
})();

/* seat order for 2/3/4 players (indices into PLAYERS) */
const SEAT_SETS = { 2:[0,2], 3:[0,1,2], 4:[0,1,2,3] };

/* ---------- state ---------- */
let state = null;      // { seats:[{type,tokens:[4]}], turn, phase, roll, sixes, order:[] }
let seatCfg = null;    // setup-time config: [{type:'human'|'bot'}, ...] for 4 colors
let tokenEls = [];     // tokenEls[seat][i]

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ============================================================
   BOARD BUILD
   ============================================================ */
function buildBoard(){
  const grid = $('grid');
  grid.innerHTML = '';
  const trackSet = new Set(PATH.map(([r,c]) => r*15+c));
  const startAt = {}; PLAYERS.forEach(p => {
    const [sr,sc] = PATH[p.start];
    startAt[sr*15+sc] = p.color;
  });
  const laneAt = {};  PLAYERS.forEach(p => p.lane.forEach(([r,c]) => laneAt[r*15+c] = p.color));
  const arrowAt = {}; PLAYERS.forEach(p => arrowAt[p.arrow[0]*15+p.arrow[1]] = p);
  const starAt  = {}; PLAYERS.forEach(p => starAt[p.star[0]*15+p.star[1]]  = p);

  for(let r=0; r<15; r++){
    for(let c=0; c<15; c++){
      const i = r*15+c;
      const el = document.createElement('div');
      el.className = 'cell';
      const key = r*15+c;

      const inBase =
        (r<6  && c<6 ) || (r<6  && c>8) ||
        (r>8  && c<6 ) || (r>8  && c>8);
      const inCentre = r>=6 && r<=8 && c>=6 && c<=8;

      if(inCentre){
        el.className += ' blank';
      } else if(inBase){
        const color = r<6 ? (c<6 ? 'red' : 'green') : (c<6 ? 'blue' : 'yellow');
        el.className += ' base-cell ' + color;
        el.style.background = `var(--${color})`;
      } else if(laneAt[key]){
        el.className += ' lane ' + laneAt[key];
      } else if(startAt[key]){
        el.className += ' track start ' + startAt[key];
      } else if(trackSet.has(key)){
        el.className += ' track';
        if(arrowAt[key]){
          const g = document.createElement('span');
          g.className = 'glyph arrow ' + arrowAt[key].color;
          g.textContent = arrowAt[key].arrow[2];
          el.appendChild(g);
        } else if(starAt[key]){
          const g = document.createElement('span');
          g.className = 'glyph star ' + starAt[key].color;
          g.textContent = '★';
          el.appendChild(g);
        }
      } else {
        el.className += ' blank';
      }
      grid.appendChild(el);
    }
  }

  /* base yards: coloured block + white yard + sockets + name tag */
  PLAYERS.forEach(p => {
    const [br,bc] = p.base;
    const base = document.createElement('div');
    base.className = 'base ' + p.color;
    base.style.left  = (bc/15*100) + '%';
    base.style.top   = (br/15*100) + '%';

    const yard = document.createElement('div');
    yard.className = 'yard';
    /* 2×2 slot centres evenly spaced: yard spans board cells 0.9…5.1 */
    [2.0, 4.0].forEach(row => [2.0, 4.0].forEach(col => {
      const sock = document.createElement('div');
      sock.className = 'socket';
      sock.style.left = ((col - 0.9) / 4.2 * 100) + '%';
      sock.style.top  = ((row - 0.9) / 4.2 * 100) + '%';
      yard.appendChild(sock);
    }));
    base.appendChild(yard);

    const tag = document.createElement('div');
    tag.className = 'name-tag ' + p.color;
    base.appendChild(tag);

    $('clip').appendChild(base);
  });

  /* pin badges in the four corners (with the player's colours) */
  const cornerOf = { red:'tl', green:'tr', blue:'bl', yellow:'br' };
  PLAYERS.forEach(p => {
    const badge = document.querySelector(`.corner.${cornerOf[p.color]} .pin-badge`);
    if(badge){
      badge.classList.add('tok-' + p.color);
      badge.innerHTML = PAWN_SVG;
    }
  });

  /* centre */
  const centre = document.createElement('div');
  centre.className = 'centre';
  centre.innerHTML = ['green','yellow','blue','red']
    .map(c => `<div class="tri ${c}"></div>`).join('');
  $('clip').appendChild(centre);

  /* tokens layer */
  const layer = document.createElement('div');
  layer.className = 'tokens';
  layer.id = 'tokensLayer';
  $('clip').appendChild(layer);
}

/* ============================================================
   SETUP SCREEN
   ============================================================ */
let setupCount = 4;
let setupKinds  = ['human','bot','bot','bot'];                 // per colour index
let setupNames  = ['daniel','sandy','john','vinay'];           // red, green, yellow, blue

function buildSeats(){
  const wrap = $('seats');
  wrap.innerHTML = '';
  PLAYERS.forEach((p, i) => {
    const seat = document.createElement('div');
    seat.className = 'seat' + (SEAT_SETS[setupCount].includes(i) ? '' : ' off');
    seat.dataset.i = i;
    seat.innerHTML = `
      <span class="chip" style="background:var(--${p.color})"></span>
      <input class="nameIn" maxlength="12" value="${setupNames[i]}" aria-label="${p.name} name">
      <span class="kind">
        <button data-k="human" class="${setupKinds[i]==='human'?'on':''}">Human</button>
        <button data-k="bot"   class="${setupKinds[i]==='bot'?'on':''}">Bot</button>
      </span>`;
    seat.querySelector('.nameIn').addEventListener('input', e => {
      setupNames[i] = e.target.value;
      updateNames();
    });
    seat.querySelectorAll('.kind button').forEach(btn => {
      btn.addEventListener('click', () => {
        if(seat.classList.contains('off')) return;
        setupKinds[i] = btn.dataset.k;
        seat.querySelectorAll('.kind button').forEach(b => b.classList.toggle('on', b===btn));
      });
    });
    wrap.appendChild(seat);
  });
}

function initSetup(){
  buildSeats();
  $('setupModal').classList.remove('hidden');
  $('winModal').classList.add('hidden');
}

/* ============================================================
   GAME FLOW
   ============================================================ */
function newGame(){
  SFX.unlock();                       // audio context needs the user gesture
  const order = SEAT_SETS[setupCount];
  state = {
    order,
    seats: order.map(ci => ({
      color: PLAYERS[ci].color,
      name: (setupNames[ci] || '').trim() || PLAYERS[ci].name,
      type: setupKinds[ci],
      startIdx: PLAYERS[ci].start,
      tokens: [-1,-1,-1,-1]
    })),
    turn: 0,            // index into order
    phase: 'idle',      // idle | rolling | choose | moving | over
    roll: null,
    sixes: 0,
    moves: []
  };
  createTokenEls();
  log(`Game start — ${state.seats.length} players: ` +
      state.seats.map(s => `${s.name} (${s.type==='human'?'Human':'Bot'})`).join(', '));
  $('setupModal').classList.add('hidden');
  $('winModal').classList.add('hidden');
  renderAll();
  maybeBotTurn();
}

function createTokenEls(){
  const layer = $('tokensLayer');
  layer.innerHTML = '';
  tokenEls = state.seats.map((seat, si) =>
    seat.tokens.map((_, ti) => {
      const el = document.createElement('div');
      el.className = 'token tok-' + seat.color;
      el.dataset.seat = si; el.dataset.tok = ti;
      el.innerHTML = PAWN_SVG;
      el.addEventListener('click', () => onTokenClick(si, ti));
      layer.appendChild(el);
      return el;
    })
  );
}

const cur = () => state.seats[state.turn];
const curPlayer = () => PLAYERS[SEAT_SETS[setupCount][state.turn]];

/* ---------- dice ---------- */
const PIPS = {
  1:[4], 2:[0,8], 3:[0,4,8], 4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8]
};
function showFace(v){
  const f = $('diceBtn');
  f.innerHTML = '';
  for(let i=0;i<9;i++){
    const d = document.createElement('span');
    d.className = 'pip' + (PIPS[v].includes(i) ? ' on' : '');
    d.style.left = (4 + (i % 3) * 21) + 'px';
    d.style.top  = (4 + ((i / 3) | 0) * 21) + 'px';
    f.appendChild(d);
  }
}

async function rollDice(){
  if(state.phase !== 'idle') return;
  const seat = cur();
  state.phase = 'rolling';
  updatePanel();

  const dice = $('diceBtn');
  dice.disabled = true;
  dice.classList.remove('landed');
  dice.classList.add('rolling');
  SFX.diceRoll();
  for(let i=0;i<12;i++){ showFace(1 + Math.floor(Math.random()*6)); await sleep(65); }
  dice.classList.remove('rolling');

  const v = 1 + Math.floor(Math.random()*6);
  showFace(v);
  dice.classList.add('landed');
  setTimeout(() => dice.classList.remove('landed'), 260);
  state.roll = v;
  log(`${seat.name} rolled ${v}`);

  /* three sixes in a row → forfeit */
  if(v === 6){
    state.sixes++;
    if(state.sixes >= 3){
      log(`${seat.name} rolled a third 6 — turn forfeited!`);
      state.phase = 'moving';
      await sleep(900);
      nextTurn();
      return;
    }
  } else {
    state.sixes = 0;
  }

  const moves = legalMoves(state.turn, v);
  if(moves.length === 0){
    log(`${seat.name} has no legal move — turn passes`);
    state.phase = 'moving';
    await sleep(850);
    nextTurn();
    return;
  }

  state.moves = moves;
  state.phase = 'choose';
  renderAll();

  if(moves.length === 1){
    await sleep(380);
    doMove(moves[0]);
  } else if(seat.type === 'bot'){
    await sleep(650);
    doMove(pickBotMove(moves));
  }
}

/* ---------- rules ---------- */
function legalMoves(si, v){
  const t = state.seats[si].tokens;
  const out = [];
  t.forEach((p, i) => {
    if(p === -1){ if(v === 6) out.push(i); }
    else if(p < CENTER_HOME && p + v <= CENTER_HOME) out.push(i);
  });
  return out;
}

function absIndex(si, p){                       // absolute track index, or -1
  if(p < 0 || p > 50) return -1;
  return (state.seats[si].startIdx + p) % 52;
}
/* startIdx lives on seats after newGame: */
function ensureStartIdx(){
  state.seats.forEach((s, i) => { s.startIdx = PLAYERS[SEAT_SETS[setupCount][i]].start; });
}

function isSafeAbs(a){ return SAFE.has(a); }

async function doMove(ti){
  if(state.phase !== 'choose') return;
  const si = state.turn;
  const seat = state.seats[si];
  const from = seat.tokens[ti];
  const v = state.roll;
  state.phase = 'moving';
  clearHighlights();

  let captured = 0, finished = false;

  if(from === -1){
    seat.tokens[ti] = 0;
    log(`${seat.name} brings a token onto the board`);
    renderTokens();
    SFX.step();
    await sleep(320);
  } else {
    const target = from + v;
    /* step-by-step animation */
    for(let p = from + 1; p <= target; p++){
      seat.tokens[ti] = p;
      renderTokens();
      SFX.step();
      await sleep(p > 50 ? 230 : 135);   // lane steps a touch slower
    }
    if(target === CENTER_HOME){
      finished = true;
      log(`🎉 ${seat.name} gets a token home!`);
    } else if(target <= 50){
      const a = absIndex(si, target);
      if(!isSafeAbs(a)){
        const hits = [];
        state.seats.forEach((other, oi) => {
          if(oi === si) return;
          other.tokens.forEach((op, oj) => {
            if(op >= 0 && op <= 50 && absIndex(oi, op) === a) hits.push([oi, oj, op]);
          });
        });
        if(hits.length){
          captured = hits.length;
          hits.forEach(([oi]) =>
            log(`⚔️ ${seat.name} captured ${state.seats[oi].name}'s token!`));
          SFX.capture();
          /* the pawn walks BACK along the exact path it came from — no teleporting */
          const totalMs = hits.reduce((s, [, , op]) => s + (op + 1) * 62 + 130, 0);
          setTimeout(() => SFX.slide(totalMs), 150);
          for(const [oi, oj, op] of hits){
            for(let p = op; p >= -1; p--){
              state.seats[oi].tokens[oj] = p;
              renderTokens();
              if(p >= 0) await sleep(62);
            }
            await sleep(130);
          }
        }
      }
    }
  }

  renderAll();

  /* win check */
  if(state.seats[si].tokens.every(t => t === CENTER_HOME)){
    return showWin(si);
  }

  /* extra turn? */
  const extra = (state.roll === 6) || captured > 0 || finished;
  await sleep(340);
  if(extra){
    log(`${seat.name} plays again`);
    state.phase = 'idle';
    state.roll = null;
    renderAll();
    maybeBotTurn();
  } else {
    nextTurn();
  }
}

function nextTurn(){
  state.turn = (state.turn + 1) % state.seats.length;
  state.phase = 'idle';
  state.roll = null;
  state.sixes = 0;
  renderAll();
  maybeBotTurn();
}

function onTokenClick(si, ti){
  if(state.phase !== 'choose' || si !== state.turn) return;
  if(!state.moves.includes(ti)) return;
  doMove(ti);
}

/* ---------- bot AI ---------- */
function pickBotMove(moves){
  const si = state.turn;
  const seat = state.seats[si];
  const v = state.roll;
  let best = moves[0], bestScore = -Infinity;

  for(const ti of moves){
    const from = seat.tokens[ti];
    const to = from === -1 ? 0 : from + v;
    let s = Math.random() * 8;

    if(from === -1) s += 55;                       // deploy
    if(to === CENTER_HOME) s += 95;                // finish
    else if(to > 50) s += 45;                      // enter lane

    if(to <= 50){
      const a = absIndex(si, to);
      if(!isSafeAbs(a)){
        state.seats.forEach((other, oi) => {
          if(oi === si) return;
          other.tokens.forEach(op => {
            if(op >= 0 && op <= 50 && absIndex(oi, op) === a) s += 110; // capture
          });
        });
      } else s += 22;                              // safe haven

      /* threat: an opponent within 6 behind target? */
      if(!isSafeAbs(a)){
        state.seats.forEach((other, oi) => {
          if(oi === si) return;
          other.tokens.forEach(op => {
            if(op < 0 || op > 50) return;
            const oa = absIndex(oi, op);
            const dist = (a - oa + 52) % 52;
            if(dist >= 1 && dist <= 6) s -= 34;
          });
        });
      }
      s += to * 0.4;                               // progress
    }
    if(s > bestScore){ bestScore = s; best = ti; }
  }
  return best;
}

async function maybeBotTurn(){
  if(!state || state.phase !== 'idle') return;
  if(cur().type !== 'bot') return;
  await sleep(750);
  if(state.phase === 'idle' && cur().type === 'bot') rollDice();
}

/* ============================================================
   RENDERING
   ============================================================ */
function tokenPos(si, ti){
  const p = state.seats[si].tokens[ti];
  const pl = PLAYERS[SEAT_SETS[setupCount][si]];

  if(p === -1){
    const [br,bc] = pl.base;
    /* slot centres at board coords 2.0 / 4.0 — equal margins all round the yard */
    const slots = [[1.5,1.5],[1.5,3.5],[3.5,1.5],[3.5,3.5]];
    return [br + slots[ti][0], bc + slots[ti][1]];
  }
  if(p === CENTER_HOME){
    return FIN_SPOTS[pl.color][ti];
  }
  if(p <= 50){
    return PATH[(pl.start + p) % 52];
  }
  return pl.lane[p - 51];        // 51..55
}

function renderTokens(){
  /* group co-located on-board tokens for stacking offsets */
  const groups = {};
  state.seats.forEach((seat, si) => {
    seat.tokens.forEach((p, ti) => {
      if(p < 0 || p === CENTER_HOME) return;
      const [r,c] = tokenPos(si, ti);
      const k = r + ',' + c;
      (groups[k] = groups[k] || []).push([si,ti]);
    });
  });

  state.seats.forEach((seat, si) => {
    seat.tokens.forEach((_, ti) => {
      const el = tokenEls[si][ti];
      let [r,c] = tokenPos(si, ti);
      const p = state.seats[si].tokens[ti];
      const onBoard = p >= 0 && p <= 50;
      const group = onBoard ? groups[r + ',' + c] : null;
      const topRow = r === 0;

      if(group && group.length > 1){
        const idx = group.findIndex(([s,t]) => s===si && t===ti);
        const n = group.length;
        const ang = (idx / n) * Math.PI * 2 - Math.PI/2;
        const offCells = n === 2 ? 0.26 : 0.31;    // spread in cell units
        c += Math.cos(ang) * offCells;
        r += Math.sin(ang) * offCells;
      }
      /* keep the big pin fully inside the board — .clip cuts anything past the edge */
      const minY = topRow ? 2.94 : 8.14;           // pin top (top-row pin is scaled) stays in
      el.style.left = Math.min(95.8, Math.max(4.2, (c + 0.5) / 15 * 100)) + '%';
      el.style.top  = Math.min(95.7, Math.max(minY, (r + 0.5) / 15 * 100)) + '%';
      el.classList.toggle('stacked', !!(group && group.length > 1 && p !== CENTER_HOME));
      el.classList.toggle('finished', p === CENTER_HOME);
      el.classList.toggle('inbase', p === -1);
      el.classList.toggle('edgetop', topRow);
    });
  });
}

function clearHighlights(){
  tokenEls.flat().forEach(el => el.classList.remove('movable'));
}

function renderTokensHighlight(){
  clearHighlights();
  if(state.phase !== 'choose') return;
  state.moves.forEach(ti => tokenEls[state.turn][ti].classList.add('movable'));
}

/* name tags on the bases (setup defaults before the game, seat names during) */
function updateNames(){
  PLAYERS.forEach((p, i) => {
    const tag = document.querySelector('.name-tag.' + p.color);
    if(!tag) return;
    let show = true;
    let txt = (setupNames[i] || '').trim() || p.name;
    if(state){
      const si = state.order.indexOf(i);
      if(si === -1) show = false;
      else txt = state.seats[si].name;
    }
    tag.classList.toggle('hidden', !show);
    tag.textContent = txt;

    /* keep the corner info card in sync too */
    const corner = document.querySelector(`.corner[data-color="${p.color}"]`);
    if(corner){
      corner.querySelector('.nm').textContent = txt;
      if(!state) corner.classList.remove('off');
    }
  });
}

function updatePanel(){
  const dice = $('diceBtn');

  if(!state){
    updateNames();
    document.querySelectorAll('.corner').forEach(c => {
      c.classList.remove('active');
      const slot = c.querySelector('.slot');
      slot.classList.toggle('has-dice', dice.parentElement === slot);
    });
    $('status').textContent = 'Set up your game';
    return;
  }

  const seat = cur();

  /* corners: hide unused colours, mark active, home counts, dock the dice */
  document.querySelectorAll('.corner').forEach(corner => {
    const col = corner.dataset.color;
    const si = state.seats.findIndex(s => s.color === col);
    corner.classList.toggle('off', si === -1);
    if(si === -1) return;

    const home = state.seats[si].tokens.filter(t => t === CENTER_HOME).length;
    corner.querySelector('.hc').textContent = '🏠 ' + home + '/4';

    const active = si === state.turn && state.phase !== 'over';
    corner.classList.toggle('active', active);
    const slot = corner.querySelector('.slot');
    const shouldDock = active || (state.phase === 'over' && si === state.turn);
    if(shouldDock){
      if(dice.parentElement !== slot) slot.appendChild(dice);
      slot.classList.add('has-dice');
    } else if(dice.parentElement === slot){
      slot.classList.remove('has-dice');
    } else {
      slot.classList.remove('has-dice');
    }
  });

  /* status line */
  const subs = {
    idle:    seat.type === 'bot' ? 'Bot is thinking…' : '🎲 Roll the dice (or press Space)',
    rolling: 'Rolling…',
    choose:  seat.type === 'bot' ? 'Bot is choosing…' : '✨ Click a glowing token',
    moving:  '…',
    over:    '🏆 Game over'
  };
  $('status').textContent = `${seat.name}'s turn — ${subs[state.phase] || ''}`;

  dice.disabled = !(state.phase === 'idle' && seat.type === 'human');

  updateNames();
}

function renderAll(){
  if(!state) return;
  ensureStartIdx();
  renderTokens();
  renderTokensHighlight();
  updatePanel();
}

function log(msg){
  const el = $('log');
  if(!el) return;               // record panel removed — messages go nowhere
  const p = document.createElement('p');
  p.textContent = msg;
  el.prepend(p);
  while(el.children.length > 40) el.removeChild(el.lastChild);
}

function showWin(si){
  state.phase = 'over';
  const seat = state.seats[si];
  renderAll();
  $('winTitle').textContent = `${seat.name} wins! 🎉`;
  $('winTitle').style.color = `var(--${seat.color})`;
  $('winSub').textContent = 'brought all 4 tokens home.';
  $('winModal').classList.remove('hidden');
  log(`🏆 ${seat.name} wins the game!`);
}

/* ============================================================
   WIRING
   ============================================================ */
function wire(){
  showFace(6);
  updatePanel();          // docks the dice + default names before any game

  $('diceBtn').addEventListener('click', rollDice);
  document.addEventListener('keydown', e => {
    if((e.code === 'Space' || e.code === 'Enter') && state &&
       state.phase === 'idle' && cur().type === 'human'){
      e.preventDefault();
      rollDice();
    }
  });

  $('newGameBtn').addEventListener('click', () => { state = null; initSetup(); });
  $('playAgainBtn').addEventListener('click', initSetup);
  $('startBtn').addEventListener('click', newGame);

  /* settings menu (top-right corner) */
  const setBtn = $('settingsBtn'), setMenu = $('settingsMenu');
  setBtn.addEventListener('click', e => {
    e.stopPropagation();
    setMenu.classList.toggle('open');
  });
  document.addEventListener('click', e => {
    if(!setMenu.contains(e.target)) setMenu.classList.remove('open');
  });
  $('newGameBtn').addEventListener('click', () => setMenu.classList.remove('open'));

  $('playerCountSeg').querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => {
      setupCount = +b.dataset.n;
      $('playerCountSeg').querySelectorAll('button')
        .forEach(x => x.classList.toggle('on', x === b));
      buildSeats();
    });
  });
}

buildBoard();
wire();
initSetup();
