// The arcade page, and what every game on it needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gameFiles } from '8bit-quest-engine/scripts/files.mjs';
import { compile } from '8bit-quest-engine/quest/compile.js';
import { VERSION } from '8bit-quest-engine/quest/version.js';
import { fileName, readPack } from '8bit-quest-engine/quest/pack.js';
import { games, root } from '../scripts/games.mjs';

test('every folder with a game in it is on the page', () => {
  const here = readdirSync(root).filter((d) => d !== 'node_modules' && d !== 'dist' && statSync(root + d).isDirectory() && existsSync(`${root}${d}/main.quest`));
  assert.deepEqual(here, games.filter((g) => !g.engine).map((g) => g.folder).sort());
});

test('every game compiles without warnings, and has a cover', async () => {
  for (const g of games) {
    assert.deepEqual(compile(await gameFiles(g.source)).warnings, [], g.folder);
    assert.ok(existsSync(`${root}covers/${g.folder}.png`), `covers/${g.folder}.png`);
  }
});

test('the site has a page and a working package for every game', async () => {
  execFileSync(process.execPath, [root + 'scripts/site.mjs'], { stdio: 'pipe' });
  const site = root + 'dist/site/', front = readFileSync(site + 'index.html', 'utf8');
  assert.ok(front.includes(`<p>Engine ${VERSION}</p>`));
  for (const [, link] of front.matchAll(/(?:href|src)="(?!https:)([^"]+)"/g)) assert.ok(existsSync(site + link), link);
  const app = JSON.parse(readFileSync(site + 'app.webmanifest', 'utf8'));
  for (const { src, sizes } of app.icons) { const png = readFileSync(site + src); assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes); }
  for (const g of games) {
    const { title } = compile(await gameFiles(g.source)).game, page = readFileSync(`${site}${g.folder}/index.html`, 'utf8');
    assert.ok(front.includes(`href="${g.folder}/"`) && page.includes(`<title>${title}</title>`) && page.includes('href="../"'));
    for (const [, link] of page.matchAll(/<link rel="(?:icon|manifest|apple-touch-icon)" href="([^"]+)"/g)) assert.ok(existsSync(`${site}${g.folder}/${link}`), link);
    const files = await readPack(readFileSync(`${site}${g.folder}/${fileName(title)}`));
    assert.equal(compile(files).game.title, title);
  }
});
