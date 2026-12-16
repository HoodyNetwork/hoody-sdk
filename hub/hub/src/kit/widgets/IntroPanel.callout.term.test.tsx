// IntroPanel's callout in the terminal: the line and its one action, as the web draws them while no computer is shown
// (the Welcome panel's "Star on GitHub", also during setup). The terminal panel dropped both, so a terminal user never
// saw it. The action is a terminal hyperlink (OSC 8) to the whole address, so a terminal over SSH (no browser here)
// opens it in one click. It shows with a computer too: the terminal draws no map or computer card in its place.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { LinkButton } from '../controls/Button';
import { IntroPanel } from './IntroPanel';

const REPO = 'https://github.com/HoodyNetwork/hoody-sdk';
const LINE = 'Like Hoody? A star helps others find it.';
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

/** Every OSC 8 link target the renderer holds (OpenTUI keeps a text's link on its span nodes, `_link`). */
function linksOf(node: unknown, out: string[] = []): string[] {
  const spans = (x: unknown): void => {
    const s = x as { _link?: { url?: unknown }; _children?: unknown[] } | null;
    if (!s || typeof s !== 'object') return;
    if (typeof s._link?.url === 'string') out.push(s._link.url);
    for (const c of s._children ?? []) spans(c);
  };
  const n = node as { rootTextNode?: unknown; getChildren?: () => unknown[] };
  try { spans(n.rootTextNode); } catch { /* not a text */ }
  for (const k of n.getChildren?.() ?? []) linksOf(k, out);
  return out;
}

async function draw(width: number, computer?: { name: string; state: string; tiles: [] }) {
  t = await drawTest(
    <FocusRoot><OverlayHost><Box dir="column" width={width}>
      <IntroPanel labelId="intro" eyebrow="Welcome" lead="Your computer is on its way." actions={<LinkButton href="/guide">Explore the guide</LinkButton>} hide={null}
        computer={computer as never} calloutLine={LINE} calloutAction={<LinkButton variant="secondary" icon="github" href={REPO}>Star on GitHub</LinkButton>} />
    </Box></OverlayHost></FocusRoot>, { width, height: 24 });
  return (await t.settle()).split('\n').map((r) => r.trimEnd());
}

for (const width of [80, 40]) {
  test(`at ${width} columns the callout's line and its action show, the action a hyperlink to the whole address`, async () => {
    const rows = await draw(width);
    const text = rows.join('\n');
    expect(text).toContain('A star helps');
    expect(text).toContain('Star on GitHub');
    for (const r of rows) expect(r.length).toBeLessThanOrEqual(width);
    expect(rows.findIndex((r) => r.includes('Star on GitHub'))).toBeGreaterThan(rows.findIndex((r) => r.includes('Explore the guide')));
    expect(linksOf(t!.renderer.root)).toContain(REPO);
    expect(getByRole(semanticsOf(t!.renderer as unknown as SemRoot), 'link', { name: 'Star on GitHub' })).toBeTruthy();
  });
}

test('with a computer shown (ready) the callout is still drawn and linked: no card takes its place here', async () => {
  const text = (await draw(80, { name: 'atlas', state: 'running', tiles: [] })).join('\n');
  expect(text).toContain('Star on GitHub');
  expect(linksOf(t!.renderer.root)).toContain(REPO);
});

test('a Hub route is never a terminal hyperlink; an address holding an id is never one either', async () => {
  t = await drawTest(<FocusRoot><Box dir="column" width={60}>
    <LinkButton href="/guide">Guide</LinkButton>
    <LinkButton href="https://example.test/c/0123456789abcdef0123456789abcdef/files">Key</LinkButton>
  </Box></FocusRoot>, { width: 60, height: 6 });
  await t.settle();
  expect(linksOf(t.renderer.root)).toEqual([]);
});
