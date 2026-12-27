// The games on the arcade page, in the order games.json lists them.
// A game is a folder of scripts here, unless it has `engine`, which names a sample folder that comes with the engine.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const engine = root + 'node_modules/8bit-quest-engine/';
export const games = JSON.parse(readFileSync(root + 'games.json', 'utf8')).map((g) => ({ ...g, source: g.engine || g.folder }));
