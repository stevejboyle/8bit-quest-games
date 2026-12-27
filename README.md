# 8-bit quest games

Adventures in the style of the 8-bit consoles, made with [8bit-quest-engine](https://github.com/stevejboyle/8bit-quest-engine).

**Play them in your browser: https://stevejboyle.github.io/8bit-quest-games/**

> **Spoilers.** The games are plain text, so every secret, answer and ending can be read in this repository. Play first.

| Game | What it is |
|---|---|
| [Dwell Time](https://stevejboyle.github.io/8bit-quest-games/dwell-time/) | Every screen in the hospital has gone red, and you're the only security engineer on duty. About 45 minutes |
| [Lantern Hollow](https://stevejboyle.github.io/8bit-quest-games/lantern-hollow/) | The engine's short sample game. Its scripts are in the engine's repository |

The arcade page also has each game as a `.qpkg` file. To play one on your own copy of the engine, press **Games** there and open the file.

## Work on a game

```
npm install
npm start -- dwell-time         # then open the address it prints
npm run check -- dwell-time     # list every mistake in the scripts
npm run pack -- dwell-time      # writes dist/dwell-time.qpkg
npm run preview                 # builds the arcade and shows it at http://localhost:8080
npm test
```

The engine's [scripting guide](https://github.com/stevejboyle/8bit-quest-engine/blob/main/docs/SCRIPTING.md) explains the scripts. A game can use any file from the engine's `game/` folder, such as its art, sounds and tools.

## Add a game

1. Make a folder with its `main.quest`.
2. Add it to `games.json`, in the order you want it on the page. `facts` are the short notes under its description, and `color` is the color of its label, dark enough for white text.
3. Put a 256 by 192 picture of it in `covers/`, named after the folder.
4. Add its row to the table above.

Every pull request is tested. When a change reaches `main`, GitHub Actions rebuilds the arcade and publishes it. Each package on it is made fresh from the scripts, so there are no packed files to keep up to date.

## Files

| Path | Holds |
|---|---|
| `dwell-time/` | Dwell Time's scripts. `main.quest` lists the rest |
| `games.json` | The games on the page |
| `covers/` | Their pictures |
| `site/` | The arcade's front page |
| `scripts/` | `run.mjs` runs the engine's commands on a game, `site.mjs` builds the arcade, `preview.mjs` shows it |
| `test/` | Tests for the page, and for each game that needs its own |

## Using a newer engine

All the games share one exact version of the engine, until you move them to another by its commit's full id:

```
npm install 8bit-quest-engine@https://codeload.github.com/stevejboyle/8bit-quest-engine/tar.gz/COMMIT
npm test
```

## Rights

The engine and Lantern Hollow are under the engine's [MIT license](https://github.com/stevejboyle/8bit-quest-engine/blob/main/LICENSE). Dwell Time has no open license: you're welcome to play it and read it, but please ask before reusing it.
