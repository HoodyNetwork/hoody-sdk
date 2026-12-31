// A tunnel's inspector in a terminal says its two moments as whole words: the note about a reserved address is one
// sentence with its time inside it (a time drawn as a box of its own breaks the sentence around itself and lands beside
// the note's link), and a snapshot's state names the time it was read.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import shots from './shots';
import strings from './strings.en.json';
import es from './strings.es.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** Opens a named shot of the page, its steps replayed as the page gate does. */
async function openShot(name: string, cols: number, rows: number): Promise<string> {
  const shot = shots.find((x) => x.name === name)!;
  s = await renderPage({ page: 'tunnels', cols, rows, path: `/tunnels${shot.path ?? ''}`, ...(shot.state ? { fx: shot.state } : {}) });
  expect(await replay(s as never, shotSteps(shot as ActingShot), replayEnvOf(s, cols, rows, sem as never))).toBe(null);
  return s.settle();
}

test('a reserved address: one sentence, its time inside it, apart from the link', async () => {
  const lines = (await openShot('reconnecting-detail', 120, 40)).split('\n').map((l) => l.split('│')[1] ?? '');
  const at = lines.findIndex((l) => l.includes('This address is held'));
  expect(at, s!.frame).toBeGreaterThan(0);
  // The link is there once, at the end of its line, with a gap before it where words stand beside it.
  const linked = lines.slice(at, at + 3).filter((l) => l.includes(strings['held.more']));
  expect(linked.length, s!.frame).toBe(1);
  expect(linked[0]!.trimEnd().endsWith(strings['held.more']), s!.frame).toBe(true);
  expect(linked[0]!.slice(0, linked[0]!.indexOf(strings['held.more'])), s!.frame).toMatch(/ $/);
  // The note's words read down, without its mark and the link at its end: they are the sentence.
  const said = lines.slice(at, at + 3).map((l) => l.replace(strings['held.more'], '').trim().replace(/^i /, '')).join(' ').trim();
  expect(said, s!.frame).toMatch(/^This address is held, as a rule for 60 seconds, while a device reconnects or the session closes\. First seen (now|.+ ago)\.$/);
}, 240_000);

test('a snapshot\'s state says when it was read', async () => {
  const frame = await openShot('stale-detail', 80, 24);
  expect(frame, frame).toMatch(/· As of (now|\d+ \w+ ago)/);
}, 240_000);

// The page has two wordings: one for a clock time ("A las {{time}}") and one that goes before a relative one ("Leído").
// The time here is relative, and "A las hace 2 minutos" is no Spanish. The terminal is English yet, where both read alike,
// so the two texts are put into the table for the draw.
test('a snapshot\'s state takes the words made for a relative time', async () => {
  const table = strings as Record<string, string>;
  const was = { at: table['status.asOf']!, before: table['status.asOfPrefix']! };
  try {
    table['status.asOf'] = es['status.asOf'];
    table['status.asOfPrefix'] = es['status.asOfPrefix'];
    const frame = await openShot('stale-detail', 80, 24);
    expect(frame, frame).toMatch(/· Leído (now|\d+ \w+ ago)/);
    expect(frame).not.toContain('A las');
  } finally {
    table['status.asOf'] = was.at;
    table['status.asOfPrefix'] = was.before;
  }
}, 240_000);
