/* =========================================================================
   Co-Op Battels — game catalogue
   -------------------------------------------------------------------------
   `src`     : browser-playable game entry (loaded into the stage iframe)
   `repo`    : folder inside /games that contains the original source
   `status`  : 'live'  -> plays inside the app right now
               'source'-> original C++/Unity source ships with the repo,
                          Play panel explains how to build & run it
               'soon'  -> planned
   ========================================================================= */
window.GAMES = [
  {
    id: 'chess',
    title: '3D Chess',
    kicker: 'Chess',
    tagline: 'Full 3D chess set — drag & drop, 4 board themes.',
    description:
      'The classic 3D Hartwig chess set, rebuilt as a chrome-free page so it can run inside this hub. ' +
      'Drag pieces with the mouse, orbit the board by dragging the background, undo moves and switch ' +
      'between classic / marble / flat / wireframe themes from the in-game menu. Full legal-move ' +
      'validation is powered by chess.js.',
    src: './public/games/chess/shell.html',
    repo: 'games/3D-Hartwig-chess-set',
    repoUrl: 'https://github.com/juliangarnier/3D-Hartwig-chess-set',
    licenses: ['MIT'],
    tech: ['HTML', 'CSS 3D', 'JavaScript'],
    players: 'Hot-seat 2 player',
    controls: 'Mouse / touch to drag pieces, drag background to rotate',
    thumb: './assets/thumb-chess.jpg',
    status: 'live',
    accent: '#7c8cff',
    embeddable: true
  },
  {
    id: 'racing',
    title: 'Chor Police — Car Racing',
    kicker: 'Racing',
    tagline: 'Pseudo-3D highway racer with cops, traffic and bullets.',
    description:
      'A browser remake of vijayphoenix\'s C++/SFML "Chor Police" racer, using the original sprite ' +
      'artwork (cars, cops, roadside objects, tachometer font). Outrun-style segmented road with ' +
      'curves and hills, traffic to dodge, police cars chasing you, bullets, score, health and ' +
      'increasing speed. The original C++ single-player AND multiplayer source ships in ' +
      'games/Car-racing-game for a full native build.',
    src: null,
    runtime: 'car',
    repo: 'games/Car-racing-game',
    repoUrl: 'https://github.com/vijayphoenix/Car-racing-game',
    licenses: ['MIT'],
    tech: ['Canvas 2D', 'JavaScript', 'original SFML art'],
    players: 'Single player (native source: up to 4 online)',
    controls: '↑/W accelerate · ↓/S brake · ←→/AD steer · Space fire · P pause',
    thumb: './assets/thumb-car.jpg',
    status: 'live',
    accent: '#ff5c8a',
    embeddable: true
  },
  {
    id: 'runner',
    title: 'Endless Runner',
    kicker: 'Runner',
    tagline: 'Subway-Surfer style 3-lane sprint — collect, dodge, survive.',
    description:
      'A 3-lane endless runner in the spirit of Unity\'s official "Trash Dash" sample (included in ' +
      'games/EndlessRunnerSampleGame). Jump over barriers, slide under gates, grab coins and power-ups ' +
      'while the speed keeps climbing. The full Unity 2021.3 project is in the repo if you want to ' +
      'open the original 3D version in Unity Hub.',
    src: null,
    runtime: 'runner',
    repo: 'games/EndlessRunnerSampleGame',
    repoUrl: 'https://github.com/Unity-Technologies/EndlessRunnerSampleGame',
    licenses: ['No license file upstream'],
    tech: ['Canvas 2D', 'JavaScript', 'Unity project included'],
    players: 'Single player',
    controls: '←/→ or A/D change lane · ↑/W/Space jump · ↓/S slide · P pause',
    thumb: './assets/thumb-runner.jpg',
    status: 'live',
    accent: '#3fd3ff',
    embeddable: true
  },
  {
    id: 'football',
    title: 'Gameplay Football',
    kicker: 'Football',
    tagline: 'Full 3D football sim — C++ desktop build in the repo.',
    description:
      'BazkieBumpercar\'s "Gameplay Football": a complete 3D football game with its own multithreaded ' +
      'engine (Blunted2). It is a native C++/CMake application, so it cannot be sandboxed into a web ' +
      'page — the Play panel gives you the exact clone + build commands, plus the notes from the ' +
      'author about the codebase.',
    src: null,
    repo: 'games/GameplayFootball',
    repoUrl: 'https://github.com/BazkieBumpercar/GameplayFootball',
    licenses: ['Unlicense'],
    tech: ['C++', 'CMake', 'Blunted2 engine'],
    players: 'Local match (native app)',
    controls: 'Keyboard / gamepad once built natively',
    thumb: './assets/thumb-football.jpg',
    status: 'source',
    accent: '#8be36a',
    embeddable: false,
    build: [
      'cd games/GameplayFootball',
      'cmake -B build .',
      'cmake --build build -j',
      './build/gameplayfootball   # binary name depends on generator'
    ],
    note:
      'Upstream README warns the codebase is discontinued and awkward to compile. Its CMake files are ' +
      'the easiest way in; useful if you want to study a sports-game engine rather than ship it.'
  }
];

window.GAME_BY_ID = Object.fromEntries(window.GAMES.map((g) => [g.id, g]));
