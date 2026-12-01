// Seeds a page allowance's first `sameAsDefault` rows (same-as-default.ts): bun scripts/term/same-as-default-seed.ts
// [--page <id>]. Writes the key into each page allowance that has none yet, never into one that has it: the states whose
// STORED goldens equal the default state's at both sizes. A green page gate means the stored goldens are the frames
// drawn, so run it on a tree whose page gates pass. Review the rows it writes like code.
// Its own entry (not a CLI inside same-as-default.ts): goldens.ts imports that module, so a run-time import of goldens
// from it would be an evaluation cycle (goldens-entry.term.test.ts), and an entry goes through the boundary first.
import './netns-first';
import fs from 'node:fs';
import path from 'node:path';
import { SIZES, allPageIds, casesOf, goldenDir } from './goldens';
import { sameAsDefault } from './same-as-default';

const i = process.argv.indexOf('--page');
const pages = i >= 0 && process.argv[i + 1] ? [process.argv[i + 1]!] : allPageIds();
const safe = (s: string): string => s.replace(/[^a-zA-Z0-9._-]/g, '_');
let n = 0;
for (const page of pages) {
  const dir = goldenDir(page);
  const f = path.join(dir, 'allowance.json');
  if (!fs.existsSync(f)) { process.stdout.write(`skip ${page}: no allowance file\n`); continue; }
  const a = JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, unknown>;
  if (Array.isArray(a.sameAsDefault)) { process.stdout.write(`skip ${page}: sameAsDefault already set\n`); continue; }
  const states = (await casesOf(page)).filter((c) => c.state);
  const read = (name: string): Map<string, string> => new Map(SIZES.flatMap(([c, r]) => { try { return [[`${c}x${r}`, fs.readFileSync(path.join(dir, `${safe(name)}.${c}x${r}.txt`), 'utf8')] as [string, string]]; } catch { return []; } }));
  const def = read(states[0]!.name);
  if (def.size !== SIZES.length) { process.stdout.write(`skip ${page}: its default state has no stored golden at both sizes\n`); continue; }
  const same = sameAsDefault(def, new Map(states.slice(1).map((c) => [c.name, read(c.name)])));
  if (!same.length) { process.stdout.write(`${page}: 0 rows\n`); continue; }
  const { untranslatable, ...rest } = a;
  fs.writeFileSync(f, JSON.stringify({ ...rest, sameAsDefault: same, untranslatable }, null, 2) + '\n');
  n += same.length;
  process.stdout.write(`${page}: ${same.length} rows\n`);
}
process.stdout.write(`seeded ${n} rows\n`);
process.exit(0);
