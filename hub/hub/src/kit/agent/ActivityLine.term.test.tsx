// ActivityLine in the terminal: the status region holds the words only (a changing count after them is not read out, as
// on the web), the facts follow after a "·", joined by " · ", and an empty line draws nothing.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box } from '@term/prim';
import { getByRole, semanticsOf, semText, within, type SemRoot } from '../../term/prim/semantics';
import { ActivityLine } from './ActivityLine';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const draw = async (node: React.ReactNode) => {
  t = await drawTest(<Box dir="column" width={80} height={3}>{node}</Box>, { width: 80, height: 3 });
  return t.settle();
};

test('the status region holds the words; the facts are drawn after it, joined', async () => {
  const f = await draw(<ActivityLine words="1 task needs approval" tone="wait" meta={['Bot working', '1 task running']} />);
  expect(f).toContain('◷ 1 task needs approval · Bot working · 1 task running');
  const status = semText(within(getByRole(tree(), 'status')));
  expect(status).toContain('1 task needs approval');
  expect(status).not.toContain('task running');
});

test('an empty line draws nothing, its facts included', async () => {
  const f = await draw(<ActivityLine words={null} meta="3 queued" />);
  expect(f.trim()).toBe('');
});
