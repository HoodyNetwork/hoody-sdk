// The state of the translations: `bun hub/scripts/lang-status.ts [--prune]`.
// Per language: files, keys, keys not translated yet (they read in English), and problems (the gate in
// src/app/languages.conformance.test.ts fails on these). --prune rewrites each translated file without the keys its
// English file no longer has, and removes nothing else. Exit 1 while problems remain.
// Also per language: how many plural forms use the placeholder rule's one exception (lang-check.ts slotsVerdict):
// Arabic zero, one and two forms that leave {{count}} out because the word says the number.
import fs from 'node:fs';
import path from 'node:path';
import { missingKeys, slotsVerdict, tableProblems, expectedKeys, type Table } from './lang-check.ts';
import { englishOf, languageTags, tableFiles } from './lang-tables.ts';

const SRC = path.join(import.meta.dirname, '..', 'src');
const prune = process.argv.includes('--prune');
const read = (rel: string): Record<string, string> => JSON.parse(fs.readFileSync(path.join(SRC, rel), 'utf8')) as Record<string, string>;
let problems = 0;
for (const tag of languageTags(SRC)) {
  let files = 0, keys = 0, missing = 0, pruned = 0, inWord = 0;
  const bad: string[] = [];
  for (const file of tableFiles(SRC, tag)) {
    const enFile = englishOf(file, tag);
    if (!fs.existsSync(path.join(SRC, enFile))) {
      bad.push(`${file}: no ${enFile}`);
      continue;
    }
    const en = read(enFile) as Table;
    let its = read(file);
    if (prune) {
      const want = new Set(expectedKeys(en, tag));
      const kept = Object.fromEntries(Object.entries(its).filter(([k]) => want.has(k)));
      const gone = Object.keys(its).length - Object.keys(kept).length;
      if (gone > 0) {
        fs.writeFileSync(path.join(SRC, file), JSON.stringify(kept, null, 2) + '\n');
        pruned += gone;
        its = kept;
      }
    }
    files++;
    keys += Object.keys(its).length;
    missing += missingKeys(en, its, tag).length;
    for (const p of tableProblems(en, its, tag)) bad.push(`${file}: ${p}`);
    for (const [key, value] of Object.entries(its)) {
      const verdict = typeof value === 'string' ? slotsVerdict(en, key, value, tag) : null;
      if (verdict?.ok && verdict.exception === 'count-in-the-word') inWord++;
    }
  }
  console.log(`${tag}: ${files} files, ${keys} keys, ${missing} not translated yet, ${bad.length} problems${prune ? `, ${pruned} pruned` : ''}; placeholder exceptions: ${inWord} count in the word`);
  for (const b of bad.slice(0, 50)) console.log(`  ${b}`);
  if (bad.length > 50) console.log(`  … and ${bad.length - 50} more`);
  problems += bad.length;
}
process.exit(problems ? 1 : 0);
