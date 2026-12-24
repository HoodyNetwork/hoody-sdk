// LinkRows in the terminal: one line per row, the words a link, the note after them; each link is one Tab stop.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { getByRole, semanticsOf } from '../../term/prim/semantics';
import { LinkRows } from './LinkRows';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('a named list, a line per row in order, each a link, the note beside its words', async () => {
  t = await drawTest(
    <FocusRoot>
      <LinkRows label="First steps" rows={[
        { id: 'chat', icon: 'message', label: 'Connect a Bot', note: 'Telegram or Slack', href: '/bots' },
        { id: 'guide', icon: 'guide', label: 'Read the Guide', href: '/guide' },
      ]} />
    </FocusRoot>,
    { width: 60, height: 4 },
  );
  const f = (await t.settle()).split('\n');
  expect(f[0]).toMatch(/Connect a Bot Telegram or Slack/);
  expect(f[1]).toContain('Read the Guide');
  const tree = semanticsOf(t.renderer as never);
  getByRole(tree, 'list', { name: 'First steps' });
  getByRole(tree, 'link', { name: 'Connect a Bot' });
  getByRole(tree, 'link', { name: 'Read the Guide' });
});
