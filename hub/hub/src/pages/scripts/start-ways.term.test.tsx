// New script in a terminal: the way to start that is picked carries the mark every choice here carries, "(•)", and the
// others "( )": a terminal draws no outline round the picked card, so without the mark the three look alike.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import shots from './shots';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const WAYS = [strings['flow.what.aiCard'], strings['flow.what.ideaCard'], strings['flow.what.writeCard']] as const;
/** The ways the frame shows with this mark, one blank after it. Read by a title's first two words: a long one wraps. */
const marked = (mark: string): string[] => WAYS.filter((w) => s!.frame.includes(`${mark} ${w.split(' ').slice(0, 2).join(' ')}`));
/** The three buttons as a reader hears them: the name starts with the way's own words, and the picked one is pressed. */
const pressed = (): string[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const buttons = sem.queryAllByRole(sem.semanticsOf({ root: r.root, stdin: r.stdin }), 'button', {});
  return WAYS.filter((w) => buttons.some((b) => b.name.startsWith(w) && b.states.pressed === true));
};

/** A title as its card shows it: the words from the mark on, to the card's edge, and the line under them. */
function titleShown(w: string): string {
  const lines = s!.frame.split('\n');
  const start = w.split(' ').slice(0, 2).join(' ');
  for (let y = 0; y < lines.length; y++) {
    const x = Math.max(lines[y]!.indexOf(`(•) ${start}`), lines[y]!.indexOf(`( ) ${start}`));
    if (x < 0) continue;
    const cell = (l = ''): string => l.slice(x + 4).split('│')[0]!.trim();
    return `${cell(lines[y])} ${cell(lines[y + 1])}`;
  }
  return '(not on the frame)';
}

for (const [cols, rows] of [[80, 24], [80, 70], [100, 30], [120, 40]] as const) {
  test(`${cols}x${rows}: every way's title is whole; a long one wraps in its card`, async () => {
    s = await renderPage({ page: 'scripts', cols, rows, path: '/scripts/new' });
    for (let i = 0; i < 10 && !s.frame.includes('(•)'); i++) await s.settle();
    for (const w of WAYS) expect(titleShown(w), s.frame).toStartWith(w);
  }, 240_000);
}

test('the picked way is marked, and the mark moves with the choice', async () => {
  const shot = shots.find((x) => x.name === 's05-flow-idea-grid')!;
  s = await renderPage({ page: 'scripts', cols: 120, rows: 40, path: `/scripts${shot.path!}` });
  for (let i = 0; i < 10 && !s.frame.includes(WAYS[1]); i++) await s.settle();
  expect(marked('(•)'), s.frame).toEqual([WAYS[0]]);
  expect(marked('( )'), s.frame).toEqual([WAYS[1], WAYS[2]]);
  expect(pressed(), s.frame).toEqual([WAYS[0]]);

  expect(await replay(s as never, shotSteps(shot as ActingShot), replayEnvOf(s, 120, 40, sem as never))).toBe(null);
  await s.settle();
  expect(marked('(•)'), s.frame).toEqual([WAYS[1]]);
  expect(marked('( )'), s.frame).toEqual([WAYS[0], WAYS[2]]);
  expect(pressed(), s.frame).toEqual([WAYS[1]]);
}, 240_000);
