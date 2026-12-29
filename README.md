# 8-bit quest games

Adventures in the style of the 8-bit consoles, made with [8bit-quest-engine](https://github.com/stevejboyle/8bit-quest-engine).

**Play them in your browser: https://stevejboyle.github.io/8bit-quest-games/**

> **Spoilers.** The games are plain text, so every secret, answer and ending can be read in this repository. Play first.

**Stuck?** Each game's folder has a walkthrough: [Dwell Time](dwell-time/WALKTHROUGH.md), [The Conspiratorium](conspiratorium/WALKTHROUGH.md) and [Carlucci's](carluccis/WALKTHROUGH.md).

| Game | What it is |
|---|---|
| [Dwell Time](https://stevejboyle.github.io/8bit-quest-games/dwell-time/) | Every screen in the hospital has gone red, and you're the only security engineer on duty. About 45 minutes |
| [The Conspiratorium](https://stevejboyle.github.io/8bit-quest-games/conspiratorium/) | A little old lady's $100 a week is funding the Frog People. Put on a tin foil hat and wake up the world. About an hour, with three endings |
| [Carlucci's](https://stevejboyle.github.io/8bit-quest-games/carluccis/) | It's 1934, the Don is dead at his own birthday dinner, and he owed you forty bucks. A detective story in four acts, with six endings |
| [Lantern Hollow](https://stevejboyle.github.io/8bit-quest-games/lantern-hollow/) | The engine's short sample game. Its scripts are in the engine's repository |

The arcade page also has each game as a `.qpkg` file. To play one on your own copy of the engine, press **Games** there and open the file.

## How it fits together

The engine knows how to run a game, the games are scripts, and the arcade is built from both. Arrows show what goes into what.

```mermaid
flowchart TB
  subgraph E["8bit-quest-engine repository"]
    engine["<b>Engine</b><br>runs any game"]
    hollow["<b>Lantern Hollow</b><br>sample game"]
  end
  subgraph G["This repository"]
    pin["<b>package.json</b><br>names one exact<br>engine version"]
    games["<b>Official games</b><br>Dwell Time, and<br>each new one"]
    build["<b>Tests and build</b><br>on every merge to main"]
  end
  arcade["<b>Arcade</b><br>play in the browser,<br>or download a .qpkg"]
  other["<b>Any other game</b><br>a .qpkg from anywhere"]
  own["<b>Your own copy<br>of the engine</b>"]

  E -->|"only the version<br>named here"| pin
  pin --> build
  games --> build
  build -->|publishes| arcade
  other -.->|"opened with the<br>Games button"| arcade
  arcade -.->|".qpkg"| own
```

- **The engine depends on nothing here.** It never needs to know which games exist.
- **A game depends only on the engine.** It can live in this repository, in one of its own, or in a `.qpkg` file.
- **The arcade depends on both.** A new engine reaches it when someone [changes the version here](#using-a-newer-engine), the tests pass and the change is merged. Until then it stays on the version it has.
- **Opening another game** in the arcade keeps it in that browser only. It isn't added to the page or sent anywhere.

## Work on a game

```
npm install
npm start -- dwell-time         # then open the address it prints
npm run check -- dwell-time     # list every mistake in the scripts
npm run pack -- dwell-time      # writes dist/dwell-time.qpkg
npm run preview                 # builds the arcade and shows it at http://localhost:8080
npm test
npm run test:long               # plays the games over and over by itself, about two minutes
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
| `dwell-time/` | Dwell Time's scripts and walkthrough. `main.quest` lists the rest |
| `conspiratorium/` | The Conspiratorium's scripts and walkthrough |
| `carluccis/` | Carlucci's scripts and walkthrough |
| `games.json` | The games on the page |
| `covers/` | Their pictures |
| `site/` | The arcade's front page, and what a phone needs to keep it on its Home Screen |
| `scripts/` | `run.mjs` runs the engine's commands on a game, `site.mjs` builds the arcade, `preview.mjs` shows it |
| `test/` | Tests for the page, and for each game that needs its own. `test/routes/` plays Dwell Time to the end by pressing buttons, so it's full of spoilers |

## Using a newer engine

All the games share one exact version of the engine, until you move them to another by its commit's full id:

```
npm install 8bit-quest-engine@https://codeload.github.com/stevejboyle/8bit-quest-engine/tar.gz/COMMIT
npm test
npm run test:long
```

## Rights

The engine and Lantern Hollow are under the engine's [MIT license](https://github.com/stevejboyle/8bit-quest-engine/blob/main/LICENSE). Dwell Time has no open license: you're welcome to play it and read it, but please ask before reusing it.
