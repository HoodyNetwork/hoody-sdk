// drawn: whether a terminal keeps a sentence whole and its link with it is only known from the drawn rows
// A paused key's details say what the pause does not close; a key stopped from above says which key stops it, and leads there.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { keys, stoppedMakers } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const paused = keys.find((k) => k.alias === 'laptop-cli')!;
/** The words of the pane: the list beside it and the frames are left out, the rows joined. */
const words = (frame: string, from: number): string => frame.split('\n').map((l) => l.slice(from).replace(/[^\p{L}\p{N}\p{P} ]/gu, ' ')).join(' ').replace(/\s+/g, ' ');

for (const cols of [120, 80]) {
  test(`${cols} columns: a paused key says what stays open`, async () => {
    s = await renderPage({ page: 'keys', cols, rows: 60, path: links.item(handleOf({ id: paused.id, prefix: paused.prefix!, name: paused.alias ?? '' })) });
    for (let i = 0; i < 20 && !s.frame.includes(web['insp.accessRules']!); i++) await s.settle();
    const row = s.frame.split('\n').find((l) => l.includes('It is paused')) ?? '';
    const said = words(s.frame, Math.max(0, row.indexOf('It is paused') - 1));
    expect(said, s.frame).toContain(web['insp.now.paused']!);
    expect(said, s.frame).toContain(`${web['insp.stillOpen']} ${web['insp.accessRules']}`);
  }, 240_000);
}

for (const cols of [120, 80]) {
  test(`${cols} columns: the key says which key stops it`, async () => {
    s = await renderPage({ page: 'keys', cols, rows: 50, fx: 'makerStopped', path: '/keys?state=off' });
    for (let i = 0; i < 20 && !s.frame.includes("Doesn't work"); i++) await s.settle();
    const row = s.frame.split('\n').find((l) => l.includes('build-nightly-logs')) ?? '';
    expect(row, s.frame).toContain("Doesn't work");
    s.close();
    const key = stoppedMakers.find((k) => k.alias === 'build-nightly-logs')!;
    s = await renderPage({ page: 'keys', cols, rows: 50, fx: 'makerStopped', path: `/keys?sel=${encodeURIComponent(handleOf({ id: key.id, prefix: key.prefix!, name: 'build-nightly-logs' }))}` });
    for (let i = 0; i < 20 && !s.frame.includes('Open build-main'); i++) await s.settle();
    const line = s.frame.split('\n').find((l) => l.includes("It doesn't work now")) ?? '';
    const said = words(s.frame, Math.max(0, line.indexOf("It doesn't work now") - 1));
    expect(said, s.frame).toContain("It doesn't work now: the key it comes from, build-main, is paused.");
    expect(said, s.frame).toContain('It works again when that key is resumed. Open build-main');
  }, 240_000);
}
