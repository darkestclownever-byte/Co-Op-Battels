/* DOM integration smoke test using jsdom */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

let fails = 0;
const ok = (c, m) => { if(!c){ fails++; console.log('FAIL:', m); } else console.log('  ok:', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', (...a) => errors.push(a.join(' ')));

  const dom = await JSDOM.fromFile(__dirname + '/index.html', {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const { window } = dom;
  const doc = window.document;
  const $ = id => doc.getElementById(id);

  await new Promise(r => window.addEventListener('load', r));
  await wait(100);

  ok(errors.length === 0, 'no script errors on load' + (errors.length ? ' → ' + errors[0] : ''));

  /* ---- board structure ---- */
  ok(doc.querySelectorAll('.cell').length === 225, '225 cells rendered');
  ok(doc.querySelectorAll('.base').length === 4, '4 base yards');
  ok(doc.querySelectorAll('.centre .tri').length === 4, '4 centre triangles');
  ok(doc.querySelectorAll('.token').length === 0, 'no tokens before game start');
  ok(doc.querySelectorAll('.cell.start').length === 4, '4 start cells');
  ok(doc.querySelectorAll('.glyph.star').length === 4, '4 star cells');
  ok(doc.querySelectorAll('.glyph.arrow').length === 4, '4 arrow cells');
  ok(doc.querySelectorAll('.cell.lane').length === 20, '20 home-lane cells');
  ok(!$('setupModal').classList.contains('hidden'), 'setup modal shown');

  /* dice pips */
  ok(doc.querySelectorAll('#diceBtn .pip').length === 9, 'dice face has 9 pip slots');
  ok(doc.querySelectorAll('#diceBtn .pip.on').length === 6, 'initial face shows 6 pips');

  /* deterministic dice: biased toward 6s so bots deploy tokens quickly */
  let n = 0;
  window.Math.random = () => {
    const seq = [0.99, 0.3, 0.99, 0.55, 0.85, 0.99, 0.2, 0.7];
    return seq[(n++) % seq.length];
  };

  /* ---- start game (seat0 human, rest bots) ---- */
  $('startBtn').click();
  await wait(60);

  ok($('setupModal').classList.contains('hidden'), 'setup modal closed after start');
  ok(doc.querySelectorAll('.token').length === 16, '16 tokens created');
  ok(doc.querySelectorAll('.token svg').length === 16, 'each token renders a pin SVG');
  ok(doc.querySelectorAll('.token .pn-dot').length === 16, 'each pin has a sphere');
  ok(doc.querySelectorAll('.token .pn-body').length === 16, 'each pin has a cone body');
  ok(doc.querySelectorAll('.corner').length === 4, '4 corner UI boxes');
  ok(doc.querySelectorAll('.corner .pin-badge svg').length === 4, '4 corner pin badges');
  ok(doc.querySelectorAll('.socket').length === 16, '16 base sockets');
  ok(doc.querySelector('.name-tag.red').textContent === 'daniel', 'red base shows name daniel');
  ok(doc.querySelector('.name-tag.yellow').textContent === 'john', 'yellow base shows name john');
  ok(doc.querySelectorAll('.corner.active').length === 1, 'exactly one active corner');
  ok(!!doc.querySelector('.corner.active .dice') || !!doc.querySelector('.corner.tl .dice'),
     'dice is docked in a corner');
  ok(!!$('settingsBtn') && !!$('settingsMenu'), 'settings menu exists (top-right gear)');
  ok(!$('settingsMenu').classList.contains('open'), 'settings menu hidden by default');
  ok(!!$('newGameBtn') && $('settingsMenu').contains($('newGameBtn')), 'New Game lives inside settings menu');
  ok(window.eval('state.seats.length') === 4, '4 seats');

  /* ---- human move: highlight + click ---- */
  window.eval(`
    state.seats[0].tokens = [10, -1, -1, -1];
    state.turn = 0; state.phase = 'choose'; state.roll = 3; state.moves = [0];
    renderAll();
  `);
  await wait(30);
  const tok = doc.querySelector('.token.movable');
  ok(!!tok, 'movable token highlighted');
  const before = window.eval('state.seats[0].tokens[0]');
  tok.click();
  await wait(1000);
  const after = window.eval('state.seats[0].tokens[0]');
  ok(after === before + 3, `token click moved token ${before} → ${after}`);
  ok(window.eval('state.phase') === 'idle' || window.eval('state.phase') === 'rolling',
     'turn advanced after move (phase=' + window.eval('state.phase') + ')');

  /* stop any bot timer races: park turn on human before capture test */
  await wait(100);
  window.eval(`
    state.seats[0].type = 'human';
    state.seats[1].type = 'human';   // neutralise bots for deterministic test
    state.seats[2].type = 'human';
    state.seats[3].type = 'human';
  `);

  /* ---- capture test: red rel13 rolls 1 → rel14 (abs14) hits green rel1 ---- */
  window.eval(`
    state.seats[0].tokens = [13, -1, -1, -1];
    state.seats[1].tokens = [1, -1, -1, -1];
    state.seats[2].tokens = [-1, -1, -1, -1];
    state.seats[3].tokens = [-1, -1, -1, -1];
    state.turn = 0; state.phase = 'choose'; state.roll = 1; state.moves = [0];
    state.sixes = 0;
    renderAll();
  `);
  await wait(30);
  const moveEl = doc.querySelector('.token.movable');
  ok(!!moveEl, 'capture-test token highlighted');
  moveEl.click();
  await wait(1200);
  const g = window.eval('state.seats[1].tokens[0]');
  const r = window.eval('state.seats[0].tokens[0]');
  ok(g === -1 && r === 14, `capture works: red → ${r}, green back to base → ${g}`);

  /* ---- safe-square: landing on start does NOT capture ---- */
  window.eval(`
    state.seats[0].tokens = [12, -1, -1, -1];   // → rel13 = abs13 (green start, safe)
    state.seats[1].tokens = [0, -1, -1, -1];    // green standing on its start
    state.turn = 0; state.phase = 'choose'; state.roll = 1; state.moves = [0];
    renderAll();
  `);
  await wait(30);
  doc.querySelector('.token.movable').click();
  await wait(1200);
  const g2 = window.eval('state.seats[1].tokens[0]');
  const r2 = window.eval('state.seats[0].tokens[0]');
  ok(r2 === 13 && g2 === 0, `safe cell: both coexist (red ${r2}, green ${g2})`);

  /* ---- edge-of-board pins must never be cut by the clip ---- */
  window.eval(`
    state.seats[0].tokens[0] = 11;   // red  → (0,7) top row
    state.seats[3].tokens[0] = 10;   // blue → (8,0) left column
    state.seats[1].tokens[1] = 24;   // green→ (14,7) bottom row
    renderTokens();
  `);
  const tokR = window.eval('tokenEls[0][0]');
  const tokB = window.eval('tokenEls[3][0]');
  const tokG = window.eval('tokenEls[1][1]');
  ok($('tokensLayer').parentElement === $('board'), 'tokens layer outside .clip — edge pins never cut');
  ok(Math.abs(parseFloat(tokR.style.top) - 100/30) < 0.01, 'row-0 pin at natural position: ' + tokR.style.top);
  ok(Math.abs(parseFloat(tokB.style.left) - 100/30) < 0.01, 'col-0 pin at natural position: ' + tokB.style.left);
  ok(Math.abs(parseFloat(tokG.style.top) - (14.5/15*100)) < 0.01, 'row-14 pin at natural position: ' + tokG.style.top);

  /* ---- auto-play: flip everyone to bots and let it run ---- */
  window.eval(`
    state.seats.forEach(s => s.type = 'bot');
    state.phase = 'idle'; state.turn = 0; state.roll = null;
    maybeBotTurn();
  `);
  await wait(14000);

  const st = window.eval('state');
  ok(['idle','rolling','choose','moving'].includes(st.phase), 'valid phase after auto-play: ' + st.phase);
  ok(st.seats.some(s => s.tokens.some(t => t > -1)), 'tokens active during auto-play: ' +
     JSON.stringify(st.seats.map(s => s.tokens)));
  window.eval("document.getElementById('settingsBtn').click()");
  ok($('settingsMenu').classList.contains('open'), 'settings menu opens on gear click');
  window.eval("document.getElementById('settingsBtn').click()");
  ok(!$('settingsMenu').classList.contains('open'), 'settings menu toggles closed');
  ok(doc.querySelectorAll('.corner:not(.off)').length === st.seats.length, 'active corners match seats');
  ok(doc.querySelectorAll('.token').length === 16, 'still 16 token elements');

  ok(errors.length === 0, 'no runtime errors during run' + (errors.length ? ' → ' + errors[0] : ''));

  console.log(fails === 0 ? 'DOM TESTS PASSED ✔' : `${fails} DOM failures`);
  window.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
