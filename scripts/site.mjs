// Builds the arcade into dist/site: the front page, a page to play each game, and each game's .qpkg.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gameFiles } from '8bit-quest-engine/scripts/files.mjs';
import { compile } from '8bit-quest-engine/quest/compile.js';
import { VERSION } from '8bit-quest-engine/quest/version.js';
import { fileName, writePack } from '8bit-quest-engine/quest/pack.js';
import { engine, games, root } from './games.mjs';

const out = root + 'dist/site/';
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Changes one piece of a page, and stops if a newer engine no longer has it.
function swap(html, from, to) {
  if (html.split(from).length !== 2) throw new Error(`The engine's page has changed: it should have one ${from}`);
  return html.replace(from, () => to);
}

// What a phone needs to keep the arcade on its Home Screen and open it like an app. Added from a game's page, it still opens the arcade.
const homeScreen = (up) => `<link rel="manifest" href="${up}app.webmanifest">
<link rel="apple-touch-icon" href="${up}icon-180.png">
<meta name="apple-mobile-web-app-title" content="8-Bit Quest">
<meta name="theme-color" content="#7b1730">`;

// The engine builds a page that stands alone. This gives it a way back to the arcade and its own description.
// The page starts the last game played in this browser, which could be another one, so it is told which one it is for.
function playPage(html, title, blurb) {
  const description = /<meta name="claude:search" content="[^"]*">/.exec(html)?.[0];
  if (!description) throw new Error('The engine\'s page has changed: it has no description');
  html = swap(html, description, `<meta name="description" content="${escape(blurb)}">\n<link rel="icon" href="../icon.svg">\n${homeScreen('../')}`);
  html = swap(html, '<button id="shelf-open"', `<a class="arcade" href="../">Arcade</a>\n        <button id="shelf-open"`);
  html = swap(html, '</style>', `.arcade { font: 600 15px/44px "Work Sans", system-ui, sans-serif; padding: 0 14px; border-radius: 8px; background: var(--ground); color: #fff; text-decoration: none; }\n@media (max-width: 600px) { .arcade { padding: 0 10px; font-size: 14px; } }\n</style>`);
  const last = JSON.stringify(JSON.stringify(title)).replace(/</g, '\\u003c');
  return swap(html, '<script>globalThis.QUEST_GAMES', `<script>try { localStorage.setItem('quest-last', ${last}); } catch { /* not kept, so it can't be wrong */ }</script>\n<script>globalThis.QUEST_GAMES`);
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const cards = [];
for (const g of games) {
  const files = await gameFiles(g.source), { game, warnings } = compile(files);
  if (warnings.length) throw new Error(`${game.title}: ${warnings.join('\n')}`);
  const pack = fileName(game.title), bytes = await writePack(files);
  execFileSync(process.execPath, ['scripts/build.mjs', g.source], { cwd: engine, stdio: 'inherit' });
  await mkdir(out + g.folder);
  await writeFile(`${out}${g.folder}/index.html`, playPage(await readFile(`${root}dist/${g.source}.html`, 'utf8'), game.title, g.blurb));
  await writeFile(`${out}${g.folder}/${pack}`, bytes);
  await copyFile(`${root}covers/${g.folder}.png`, `${out}${g.folder}/cover.png`);
  const title = escape(game.title);
  cards.push(`    <li class="cart" style="--label: ${escape(g.color)}" data-game="${title}">
      <a class="cover" href="${g.folder}/" tabindex="-1" aria-hidden="true"><img src="${g.folder}/cover.png" width="256" height="192" alt=""></a>
      <div class="label">
        <h2>${title}</h2>
        <p>${escape(g.blurb)}</p>
        <ul class="facts">${g.facts.map((f) => `<li>${escape(f)}</li>`).join('')}</ul>
        <div class="go">
          <a class="play" href="${g.folder}/" aria-label="Play ${title}">Play</a>
          <a class="get" href="${g.folder}/${pack}" download aria-label="Download ${title}">Download .qpkg <small>${Math.ceil(bytes.length / 1024)} KB</small></a>
        </div>
      </div>
    </li>`);
}
const front = swap(swap(await readFile(root + 'site/index.html', 'utf8'), '<!-- games -->', cards.join('\n').trimStart()), '<!-- home screen -->', homeScreen(''));
await writeFile(out + 'index.html', swap(front, '<!-- version -->', VERSION));
for (const f of ['style.css', 'icon.svg', 'icon-180.png', 'icon-512.png', 'app.webmanifest']) await copyFile(`${root}site/${f}`, out + f);
console.log(`dist/site, with ${games.length} games`);
