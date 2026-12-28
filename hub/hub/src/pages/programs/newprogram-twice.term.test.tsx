// New program in the terminal: two Enters that arrive in one read of the keyboard (a fast double press, or a paste
// that ends in two line ends) send once. The send's guard was the render's `busy`, which the second Enter of the same
// chunk still read as false; a Run once with no name gets a fresh generated name (and lock) per send, so two programs
// would start. The guard is now set at the press itself (NewProgram.tsx `sending`).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Run once, no name: "\r\r" in one chunk in Command starts one program, not two | 'two enters, one run' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { defaultAdds } from './sandbox/fixtures';
import np from './sandbox/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string => focusedNode(tree())?.name ?? '';
const NAME = np['np.name'], COMMAND = np['np.command'], ONCE = np['np.mode.once'], KEEP = np['np.mode.keep'];

async function tabTo(name: string, back = false): Promise<void> {
  for (let i = 0; i < 80 && focused() !== name; i++) await s!.keys.press('tab', back ? { shift: true } : undefined);
  expect(focused()).toBe(name);
}

test('two enters, one run', async () => {
  s = await renderPage({ page: 'programs', cols: 120, rows: 40 });
  await s.settle();
  for (let i = 0; i < 200 && focused() !== np['np.new']; i++) await s.keys.press('tab');
  expect(focused()).toBe(np['np.new']);
  await s.keys.press('enter');
  await s.settle();
  expect(s.frame).toContain(np['np.mode']);
  // How it runs: from Keep it to Run once (the choice sits after Name, Command and Run as).
  await tabTo(NAME);
  for (let i = 0; i < 10 && focused() !== KEEP && focused() !== ONCE; i++) await s.keys.press('tab');
  if (focused() === KEEP) await s.keys.press('down');
  if (focused() !== ONCE) await s.keys.press('right');
  expect(focused()).toBe(ONCE);
  await s.keys.press('space');
  await tabTo(COMMAND, true);
  await s.keys.type('sleep 30');
  const before = defaultAdds.length;
  // Both line ends in ONE chunk of input, as a terminal delivers a fast double press.
  (s.renderer as unknown as { stdin: { emit(e: string, d: Buffer): void } }).stdin.emit('data', Buffer.from('\r\r'));
  await s.settle();
  await s.releaseHeld();
  const sent = defaultAdds.slice(before);
  expect(sent.map((a) => a.route)).toEqual(['quickStart']);
}, 240_000);
