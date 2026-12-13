# games/ — Cloned Game Repos

Yahan wo GitHub game repos hain jo Co-Op Battels ke reference/integration ke liye clone kiye gaye hain.
Har folder repo ka **working tree** hai (`.git` folder hata diya gaya hai — history hamare repo ki history me merge nahi hoti, sirf source code rakha hai).

| Folder | Source | License | Stack |
|---|---|---|---|
| `3D-Hartwig-chess-set/` | [juliangarnier/3D-Hartwig-chess-set](https://github.com/juliangarnier/3D-Hartwig-chess-set) | MIT | HTML/CSS/JS (Three.js style 3D chess) |
| `GameplayFootball/` | [BazkieBumpercar/GameplayFootball](https://github.com/BazkieBumpercar/GameplayFootball) | Unlicense | C++ / CMake |
| `Car-racing-game/` | [vijayphoenix/Car-racing-game](https://github.com/vijayphoenix/Car-racing-game) | MIT | C++ / SFML / CMake |
| `EndlessRunnerSampleGame/` | [Unity-Technologies/EndlessRunnerSampleGame](https://github.com/Unity-Technologies/EndlessRunnerSampleGame) | ⚠️ no license file | Unity (C#) — "Trash Dash" endless runner sample |

> ⚠️ **EndlessRunnerSampleGame** full clone hai (~97 MB). Isme upstream repo me **koi LICENSE file nahi** hai — code sirf reference/learning ke liye use karo, redistribution se pehle Unity ke terms check karo.

## Kya chalane ke liye
- `3D-Hartwig-chess-set/index.html` — seedha browser me kholo (koi build nahi).
- `Car-racing-game/` — CMake + SFML: `cmake . && make`
- `GameplayFootball/` — CMake + Qt/SDL deps: `cmake . && make`
- `EndlessRunnerSampleGame/` — Unity Hub se is folder ko project ki tarah open karo (Unity version `ProjectSettings/ProjectVersion.txt` me hai).

## License reminder
Repos ke original LICENSE files in folders me as-is rakhe gaye hain. Upstream code modify karte ho to license terms follow karo.
