// Tabs.term, a tab's marks (TabItem.marks): the terminal draws no logos, so each is a sign and its name; where the strip has
// no room for the names the signs stand alone, before any tab is folded away. The sentence is the tab's description.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Tabs, type TabItem } from './Tabs';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const SAYS = 'Connected: Telegram, Discord (Paused). Can be set up: Slack.';
const items: TabItem[] = [
  { id: 'a', label: 'Messages' },
  { id: 'b', label: 'Chat apps', marks: { says: SAYS, items: [
    { id: 'telegram', icon: 'telegram', name: 'Telegram', state: 'Running' },
    { id: 'discord', icon: 'discord', name: 'Discord', state: 'Paused', dot: 'still' },
    { id: 'slack', icon: 'slack', name: 'Slack', state: 'Can be set up', quiet: true },
  ] } },
  { id: 'c', label: 'Link and keys' },
];
const strip = async (width: number) => {
  t = await drawTest(<FocusRoot><Tabs label="Bot" items={items} value="a" onChange={() => {}} /></FocusRoot>, { width, height: 4 });
  return (await t.settle()).split('\n')[0] ?? '';
};

test('with room: a sign and the name of each app', async () => {
  const row = await strip(90);
  expect(row).toContain('Chat apps ●Telegram ‖Discord ○Slack');
  expect(row).toContain('Link and keys');
  expect(getByRole(semanticsOf(t!.renderer as unknown as SemRoot), 'tab', { name: 'Chat apps' }).description).toBe(SAYS);
});

test('without room for the names: the signs alone, and every tab still there', async () => {
  const row = await strip(50);
  expect(row).toContain('Chat apps ●‖○');
  expect(row).toContain('Link and keys');
  expect(row).not.toContain('Telegram');
});
