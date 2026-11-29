import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const dictDir = join(app, '..', 'Doc', 'Dictionary');
const out = join(app, 'src', 'data', 'md-dictionary.json');

const dictionary: Record<string, Record<string, string[]>> = {};
for (const file of readdirSync(dictDir).filter((name) => /^dict-.*\.md$/.test(name)).sort()) {
  let term = '';
  let reading = '';
  for (const line of readFileSync(join(dictDir, file), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) {
      const body = heading[1].trim();
      const bar = body.indexOf('|');
      const cut = bar >= 0 ? bar : body.indexOf(' ');
      term = cut >= 0 ? body.slice(0, cut).trim() : body;
      reading = cut >= 0 ? body.slice(cut + 1).trim() : '';
      continue;
    }
    if (!term) continue;
    const sense = line.match(/^\d+\.\s+(.+)$/);
    if (!sense) continue;
    const value = sense[1].replace(/^\[[^\]]+\]\s*/, '').trim();
    if (!value) continue;
    const readings = (dictionary[term] ??= {});
    const meanings = (readings[reading] ??= []);
    if (!meanings.includes(value)) meanings.push(value);
  }
}
writeFileSync(out, JSON.stringify(dictionary), 'utf8');
console.log(`md-dictionary: ${Object.keys(dictionary).length}`);
