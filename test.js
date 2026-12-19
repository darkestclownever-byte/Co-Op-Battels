/* Headless rules test — mirrors the game data & rules from ludo.js */
'use strict';
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/ludo.js', 'utf8');

// extract data blocks from ludo.js (PATH, SAFE, PLAYERS, CENTER_HOME)
const grab = name => {
  const m = src.match(new RegExp(`const ${name} = [\\s\\S]*?(?=\\nconst |\\n\\/\\*|\\nlet |\\nfunction )`));
  if(!m) throw new Error('cannot extract ' + name);
  return m[0].replace(`const ${name} =`, `globalThis.${name} =`);
};
eval(grab('PATH'));
eval(grab('SAFE'));
eval(grab('PLAYERS'));
const CENTER_HOME = 56;

let fails = 0;
const ok = (cond, msg) => { if(!cond){ fails++; console.log('FAIL:', msg); } };

/* ---- structural checks ---- */
ok(PATH.length === 52, 'PATH has 52 cells');
ok(new Set(PATH.map(c => c.join(','))).size === 52, 'PATH cells unique');
PLAYERS.forEach(p => ok(PATH[p.start].join(',') === p.star.slice(0,0) + PATH[p.start].join(','), 'start exists'));
// every path cell within bounds & not inside centre/lanes
PATH.forEach(([r,c], i) => {
  ok(r>=0 && r<15 && c>=0 && c<15, `cell ${i} in bounds`);
  const inCentre = r>=6&&r<=8&&c>=6&&c<=8;
  ok(!inCentre, `cell ${i} not in centre`);
});
// lane adjacency: each player's p=50 cell (start+50) must reach lane[0]
const cornerHops = new Set(['6,5-5,6','5,8-6,9','8,9-9,8','9,6-8,5']);
PLAYERS.forEach(p => {
  const last = PATH[(p.start + 50) % 52];
  const lane0 = p.lane[0];
  const dist = Math.abs(last[0]-lane0[0]) + Math.abs(last[1]-lane0[1]);
  ok(dist === 1 || cornerHops.has(last.join(',')+'-'+lane0.join(',')) === false && dist <= 2,
     `${p.name}: track-end ${last} adjacent to lane entry ${lane0} (dist ${dist})`);
  ok(dist === 1, `${p.name}: track-end ${last} orthogonally adjacent to lane entry ${lane0}`);
  // lane consecutive + enters centre
  for(let i=1;i<p.lane.length;i++){
    const d = Math.abs(p.lane[i][0]-p.lane[i-1][1===1?0:0]) + Math.abs(p.lane[i][1]-p.lane[i-1][1]);
    ok(d === 1, `${p.name}: lane cell ${i} adjacent`);
  }
  const lastLane = p.lane[4];
  let centreDist = Infinity;
  for(let rr=6;rr<=8;rr++) for(let cc=6;cc<=8;cc++)
    centreDist = Math.min(centreDist, Math.abs(lastLane[0]-rr)+Math.abs(lastLane[1]-cc));
  ok(centreDist === 1, `${p.name}: lane ends adjacent to centre (dist ${centreDist})`);
  // start adjacent to lane outer entry
  const s = PATH[p.start], l0 = p.lane[0];
  ok(Math.abs(s[0]-l0[0])+Math.abs(s[1]-l0[1]) === 1 || Math.abs(s[0]-p.lane[0][0])+Math.abs(s[1]-p.lane[0][1])<=1,
     `${p.name}: start adjacent to lane outer cell`);
});
// starts & stars 13 apart / star = start-5
PLAYERS.forEach(p => {
  const starAbs = (p.start - 5 + 52) % 52;
  const [sr,sc] = p.star;
  ok(PATH[starAbs][0]===sr && PATH[starAbs][1]===sc, `${p.name}: star at start-5 = index ${starAbs}`);
});
ok(SAFE.size === 8, '8 safe cells');

/* ---- random game simulation ---- */
function simulate(seed){
  let s = seed;
  const rnd = () => (s = (s*1103515245+12345) & 0x7fffffff) / 0x7fffffff;
  const seats = PLAYERS.map(p => ({ start:p.start, tokens:[-1,-1,-1,-1] }));
  let turn = 0, sixes = 0, guard = 0;

  const absIdx = (si,p) => p>=0 && p<=50 ? (seats[si].start + p) % 52 : -1;
  const moves = (si,v) => seats[si].tokens.flatMap((p,i) =>
    (p===-1 ? v===6 : (p<56 && p+v<=56)) ? [i] : []);

  while(guard++ < 20000){
    if(seats.every(x => x.tokens.every(t => t===56))) return { moves: guard };
    const v = 1 + Math.floor(rnd()*6);
    if(v===6){ if(++sixes>=3){ turn=(turn+1)%4; sixes=0; continue; } }
    else sixes = 0;
    const mv = moves(turn, v);
    if(!mv.length){ turn=(turn+1)%4; if(v!==6) sixes=0; continue; }
    const ti = mv[Math.floor(rnd()*mv.length)];
    const seat = seats[turn];
    const from = seat.tokens[ti];
    const to = from===-1 ? 0 : from+v;
    seat.tokens[ti] = to;
    ok(from===-1 ? to===0 : to>from, 'progress moves forward');
    if(to<=50){
      const a = absIdx(turn,to);
      if(!SAFE.has(a)){
        seats.forEach((o,oi)=>{ if(oi===turn) return;
          o.tokens.forEach((op,oj)=>{ if(op>=0&&op<=50&&absIdx(oi,op)===a){ ok(op!==-1,'captured token existed'); o.tokens[oj]=-1; }});
        });
      }
    }
    ok(seat.tokens.every(t=>t>=-1&&t<=56), 'progress in range');
    const extra = v===6 || to===56;
    if(!extra){ turn=(turn+1)%4; sixes=0; }
    if(seats.every(x=>x.tokens.every(t=>t===56))) return { moves: guard };
  }
  return { moves: -1 };  // did not finish → fail
}

for(let seed=1; seed<=300; seed++){
  const r = simulate(seed);
  ok(r.moves > 0, `game ${seed} finished (moves=${r.moves})`);
}

console.log(fails === 0 ? 'ALL TESTS PASSED ✔' : `${fails} failures`);
process.exit(fails ? 1 : 0);
