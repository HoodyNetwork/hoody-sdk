// DashboardPage: a grid child that is not a card (a notice, a strip) takes a line of its own at the grid's full width, as
// the web's `grid-column: 1 / -1`. The grid sets that width after a size change or a card claim, and on every layout pass of
// whichever box is the grid now: a notice that replaced a strip of the same height after both (Home's "Could not check
// your account's setup" after a late read) kept its max-content width and wrapped its sentence beside a blank half line
// (Home's setupFailed goldens, depending on what the session had drawn before). The grid box is a new one when the page's
// questions come or go (it moves into or out of QuestionsLast): the pass follows it.
// Each step is driven after the frame before it settled, never on a timer. The reproducers are the 80x24 `replace` and
// `faq-then-replace` cases (red without the layout-pass hook, and the latter red with a hook that does not follow a new grid
// box); at 120x40 the notice shares its first line with a card, so its arrival changes the grid's size: a control there.
import { afterEach, expect, test } from 'bun:test';
import { act, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { DashboardPage, Widget } from './Layouts';
import { Band } from '../states/Band';
import { TextButton } from '../controls/Link';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); drive = null; });

const words = "Could not check your account's setup";
const faq = { items: [{ id: 'a', q: 'First question?', a: 'Yes.' }] };
const card = (n: string) => <Widget key={n} title={n} size="s"><Text>{`${n} body`}</Text></Widget>;
const band = (k: string, busy: boolean) => (
  <Band key={k} tone="warn" actions={<TextButton busy={busy} onPress={() => {}}>Check again</TextButton>} /* noDetails: a layout fixture */>{words}</Band>
);
const strip = <Text key="strip">{'one\ntwo'}</Text>;

type How = 'remount' | 'redraw' | 'replace' | 'faq-then-replace';
/** The steps of each case: what the grid holds at step 0, 1 and 2. `replace`: a two-line strip (Home's state before its read
 *  failed), then the notice in its place, which lays out two lines tall at its own width: the grid's size does not change
 *  and no card is claimed. `faq-then-replace`: the page's questions arrive first (a new grid box), then the same swap. */
let drive: ((step: number) => void) | null = null;
function Later({ how }: { how: How }) {
  const [step, setStep] = useState(0);
  drive = setStep;
  const withFaq = how === 'faq-then-replace' && step >= 1 ? faq : undefined;
  const kids = how === 'replace' ? (step === 0 ? strip : band('n', false))
    : how === 'faq-then-replace' ? (step < 2 ? strip : band('n', false))
    : band(how === 'remount' ? `n${step}` : 'n', how === 'redraw' && step === 1);
  return <DashboardPage header={{ title: 'Home' }} faq={withFaq}>{[kids, card('A'), card('B')]}</DashboardPage>;
}

const draw = async (how: How, cols: number, rows: number): Promise<string> => {
  t = await drawTest(routed(() => <Later how={how} />, '/page').element, { width: cols, height: rows });
  await t.settle();
  for (const step of [1, 2]) {
    act(() => drive?.(step));
    await t.settle();
  }
  return await t.settle();
};

for (const [cols, rows] of [[80, 24], [120, 40]] as const) for (const how of ['remount', 'redraw', 'replace', 'faq-then-replace'] as const) {
  test(`at ${cols}x${rows}, ${how}: a notice drawn after the grid laid out takes the full width (its sentence on one line, its action at the end)`, async () => {
    const frame = await draw(how, cols, rows);
    const lines = frame.split('\n');
    const at = lines.findIndex((l) => l.includes("Could not check your account's"));
    expect(at, frame).toBeGreaterThanOrEqual(0);
    expect(lines[at], frame).toContain(words);
    expect(lines[at], frame).toContain('Check again');
    // the action stands at the line's end, not right after a cut sentence
    expect(lines[at]!.indexOf('Check again') - lines[at]!.indexOf(words), frame).toBeGreaterThan(words.length + 4);
  }, 30_000);
}
