// SentMessage in the terminal: the author lines, a typed message as typed, and an Ask-the-Agent message as its one-line
// request with the sent text closed under "Context sent" and whole once opened.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { act, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { agentStartText } from '../ask';
import { Author, SentText } from './SentMessage';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const draw = async (node: React.ReactNode) => {
  t = await drawTest(<FocusRoot><Box dir="column" width={70} height={30}>{node}</Box></FocusRoot>, { width: 70, height: 30 });
  return t.settle();
};

test('author lines: You, and the Agent as the host names it', async () => {
  const f = await draw(<><Author who="you" /><Author who="agent" name="Reviewer on atlas" /><Author who="agent" /></>);
  const rows = f.split('\n').map((r) => r.trimEnd());
  expect(rows[0]).toBe('You');
  expect(rows[1]).toBe('✦ Reviewer on atlas');
  expect(rows[2]).toBe('✦ Agent');
});

test('a message somebody else wrote carries their name and where it came from, never You', async () => {
  const f = await draw(<Author who="you" by={{ name: 'Ada', door: { label: 'Slack' } }} />);
  expect(f.split('\n')[0]!.trimEnd()).toBe('Ada Slack');
});

test('somebody else without a door: their name alone, also for a message that came through a Bot', async () => {
  const f = await draw(<Author who="viaBot" name="Helper" by={{ name: 'Ada' }} />);
  expect(f.split('\n')[0]!.trimEnd()).toBe('Ada');
});

test('a person has the colour of You, anyone else the quiet one', async () => {
  await draw(<><Author who="you" /><Author who="you" by={{ name: 'Ada' }} /><Author who="you" by={{ name: 'Alerts', side: 'other' }} /><Author who="agent" name="Reviewer" /></>);
  const ink = (words: string) => t!.captureSpans().lines.flatMap((l) => l.spans).find((s) => s.text.includes(words))!.fg.toInts().join();
  expect(ink('Ada')).toBe(ink('You'));
  expect(ink('Alerts')).toBe(ink('Reviewer'));
  expect(ink('Alerts')).not.toBe(ink('You'));
});

test('a typed message shows as typed; folded, it keeps eight lines and says it is cut', async () => {
  const long = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join('\n');
  const f = await draw(<SentText text={long} fold />);
  expect(f).toContain('line 8…');
  expect(f).not.toContain('line 9');
  t!.renderer.destroy();
  const whole = await draw(<SentText text={long} />);
  expect(whole).toContain('line 12');
  expect(whole).not.toContain('Context sent');
});

test('an action message: the request, then Context sent closed; opened it is the sent text, whole', async () => {
  const sent = agentStartText('Read the rules below and say who can open each computer.', 'atlas: everyone\ncedar: only you', { title: 'Check who can open these computers', contextLabel: 'access rules of 2 computers' })!;
  const f = await draw(<SentText text={sent} />);
  expect(f).toContain('Check who can open these computers');
  expect(f).toContain('▸ Context sent: access rules of 2 computers');
  expect(f).not.toContain('cedar: only you');
  expect(f).not.toContain('Read the rules below');
  act(getByRole(tree(), 'button', { name: 'Context sent: access rules of 2 computers' }), 'press');
  const open = await t!.settle();
  for (const words of ['Check who can open these computers', 'Instructions', 'Read the rules below and say who can open each computer.', 'atlas: everyone', 'cedar: only you']) expect(open, words).toContain(words);
});

test('a typed message with page context: the words stay, the context alone is under the row', async () => {
  const sent = agentStartText('Why is this failing?', 'exit code 3')!;
  const f = await draw(<SentText text={sent} />);
  expect(f).toContain('Why is this failing?');
  expect(f).toContain('▸ Context sent');
  expect(f).not.toContain('exit code 3');
});

test('what a schedule sent is said in words, with the way to it; the same line from a person stays as typed', async () => {
  const line = '[timer hourly-date 1557e72b8bd0 20261230T1600Z]';
  const f = await draw(<SentText text={line} sender="system" />);
  expect(f).toContain('Started by the schedule hourly-date');
  expect(f).not.toContain('1557e72b8bd0');
  getByRole(tree(), 'link', { name: 'Open the schedule' });
  t!.renderer.destroy();
  expect(await draw(<SentText text={line} />)).toContain(line);
});
