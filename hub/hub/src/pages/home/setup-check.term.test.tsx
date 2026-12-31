// Home's free-server check panel in a terminal (parts/SetupPanel.tsx through the terminal kit), All-realms view. The
// check runs in a browser, so the terminal shows each state's line and, where the check is the next step, the line
// that says how to start it from the command line, never a Start the check press it could not keep.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Invited, ahead of stock, the phone step: the state's line, the terminal line, no Start or I don't have a phone | 'invited …' |
// | 2 | Not invited, a pass, a review, refused: the state's line, no press of the check | 'the other states …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import handoff from '../../kit/states/Handoff.term.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const pressable = (name: string): boolean => flat(tree()).some((n) => n.name === name && n.actions.includes('press'));
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 8 && !ok(); i++) await s!.settle(); }
const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};
async function open(fx: string, title: string): Promise<void> {
  s = await renderPage({ page: 'home', fx, cols: 120, rows: 40, afterBoot: allRealms });
  await s.settle();
  await until(() => says(title));
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
  expect(s.frame).not.toContain('could not be drawn');
  expect(s.frame).not.toContain('{{');
}
const noCheckPress = (): void => {
  for (const k of ['setup.check.start', 'setup.check.openAgain', 'setup.check.tryAgain', 'setup.check.noPhone'] as const) expect(pressable(strings[k])).toBe(false);
};

test('invited, ahead of stock, the phone step: the line, the terminal line, no press the terminal could not keep', async () => {
  for (const [fx, kind] of [['checkRequired', 'checkRequired'], ['checkAhead', 'checkAhead'], ['checkPhone', 'checkPhone']] as const) {
    await open(fx, strings[`setup.${kind}.title`]);
    expect(says(strings[`setup.${kind}.body`])).toBe(true);
    expect(says(strings['setup.check.terminal'])).toBe(true);
    // The line is a hand-off: the web Hub's own address is on the screen, with the key that copies it.
    expect(s!.frame).toContain('https://hub.example.test/');
    expect(s!.frame).toContain('#/overview');
    expect(pressable(handoff['handoff.copy'])).toBe(true);
    expect(says(strings['setup.check.whyAsk'])).toBe(kind === 'checkPhone');
    noCheckPress();
    s!.close(); s = null;
  }
}, 600_000);

test('the other states: their line, no press of the check, no terminal line', async () => {
  for (const [fx, kind] of [['checkWaiting', 'checkWaiting'], ['checkPassed', 'checkPassed'], ['checkReview', 'checkReview'], ['checkRefusedMessage', 'checkRefused']] as const) {
    await open(fx, strings[`setup.${kind}.title`]);
    expect(says(strings[`setup.${kind}.body`])).toBe(true);
    expect(says(strings['setup.check.terminal'])).toBe(false);
    noCheckPress();
    if (fx === 'checkRefusedMessage') expect(says('Only one free server per person.')).toBe(true);
    s!.close(); s = null;
  }
}, 600_000);
