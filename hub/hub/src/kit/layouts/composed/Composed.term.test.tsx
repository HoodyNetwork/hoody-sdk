// <Composed> in the terminal: the same engine draws the terminal twins of the templates (Layouts.term.tsx,
// ListDetailPage.term.tsx), so a composed Home, a composed detail nest and a composed table page draw their blocks in
// the arrangement's order there too, and a theme's order reaches the terminal.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { Text } from '@term/prim';
import { copyJson, type Json } from '../../theme/v3/walk';
import { routed } from '../termHarness';
import { __resetKeptScroll } from '../termScroll';
import { Widget } from '../Layouts';
import { fullArrangements } from './arrangement';
import { Composed, type Blocks } from './Composed';
import { ThemeLayoutContext } from './ThemeLayout';

type O = Record<string, Json>;
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });
const draw = async (node: () => React.ReactNode, w = 120, h = 40) => {
  t = await drawTest(routed(node).element, { width: w, height: h });
  return (await t.settle()).split('\n').map((l) => l.trimEnd()).join('\n');
};
const card = (title: string) => ({ node: () => <Widget title={title} size="s"><Text>{`${title} body`}</Text></Widget> });
const HOME: Blocks = {
  'home.header': { header: { title: 'Home' } },
  'home.chooser': { node: () => <Text>the chooser</Text> },
  'home.actions': card('Quick actions'),
  'home.realms': card('Realms'),
};

test('Home under FULL: header, lead, cards in catalogue order', async () => {
  const out = await draw(() => <Composed page="home" view="main" screen="dashboard" blocks={HOME} />);
  expect(out).toContain('Home');
  expect(out.indexOf('the chooser')).toBeGreaterThan(-1);
  expect(out.indexOf('the chooser')).toBeLessThan(out.indexOf('Quick actions'));
  expect(out.indexOf('Quick actions')).toBeLessThan(out.indexOf('Realms'));
});

test("a theme's card order reaches the terminal", async () => {
  const pages = copyJson(fullArrangements()) as O;
  const dash = (((pages.home as O).views as O).main as O).dashboard as O;
  const cards = (dash.slots as O).cards as O[];
  (dash.slots as O).cards = [cards.find((c) => c.block === 'home.realms')!, cards.find((c) => c.block === 'home.actions')!];
  const out = await draw(() => (
    <ThemeLayoutContext.Provider value={{ pages, density: 'default', preview: false }}>
      <Composed page="home" view="main" screen="dashboard" blocks={HOME} />
    </ThemeLayoutContext.Provider>
  ));
  expect(out.indexOf('Realms')).toBeGreaterThan(-1);
  expect(out.indexOf('Realms')).toBeLessThan(out.indexOf('Quick actions'));
});

test('a detail nest and a table page draw their blocks', async () => {
  const blocks: Blocks = {
    'programs.header': { header: { title: 'Programs' } },
    'programs.running-list': { node: () => <Text>the running list</Text> },
    'programs.program-header': { header: { title: 'atlas' } },
    'programs.program-main': { node: () => <Text>the program body</Text> },
  };
  const out = await draw(() => <Composed page="programs" view="running" screen="main" blocks={blocks} listDetail={{ detailOpen: true, selected: 'p1' }} />, 160, 40);
  expect(out).toContain('atlas');
  expect(out).toContain('the program body');
  t?.renderer.destroy();
  t = null;
  const table = await draw(() => (
    <Composed page="computers" view="computers" screen="table" blocks={{ 'computers.header': { header: { title: 'Computers' } }, 'computers.stats': { node: () => <Text>the stats</Text> }, 'computers.table': { node: () => <Text>the rows</Text> } }} />
  ));
  expect(table).toContain('Computers');
  expect(table.indexOf('the stats')).toBeGreaterThan(-1);
  expect(table.indexOf('the stats')).toBeLessThan(table.indexOf('the rows'));
});
