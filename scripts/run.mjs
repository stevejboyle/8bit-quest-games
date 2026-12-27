// Runs one of the engine's commands on a game here: node scripts/run.mjs serve|check|pack [game]
// The engine looks for games in its own folder, so this first links each game and dist/ into the installed copy.
import { spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, symlinkSync } from 'node:fs';
import { engine, games, root } from './games.mjs';

if (!existsSync(engine)) { console.error('The engine isn\'t here yet. Run: npm install'); process.exit(1); }
mkdirSync(root + 'dist', { recursive: true });
for (const dir of ['dist', ...games.filter((g) => !g.engine).map((g) => g.folder)]) {
  if (!lstatSync(engine + dir, { throwIfNoEntry: false })) symlinkSync('../../' + dir, engine + dir, 'dir');
}

const [command, folder = games[0].folder] = process.argv.slice(2);
if (command !== 'link') {
  const game = games.find((g) => g.folder === folder);
  if (!game) { console.error(`There's no game called ${folder} in games.json.`); process.exit(1); }
  if (command === 'serve') console.log(`${folder} is at http://localhost:${process.env.PORT || 8080}/?game=${game.source}`);
  spawn(process.execPath, [`scripts/${command}.mjs`, ...(command === 'serve' ? [] : [game.source])], { cwd: engine, stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 1));
}
