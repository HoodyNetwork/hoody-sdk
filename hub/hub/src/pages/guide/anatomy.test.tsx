// Vitest: how the Guide's reference reads. Every part is one area named by its h2, and stands alone; Skills and Build are
// split into kit sub-sections instead of loose h3s; the keyboard list never shows a group title with no keys under it.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { PARTS, type PartId } from './parts/parts';
import page from './page';
import strings from './strings.en.json';

// One shell group with rows and one the shell left empty (every page it jumps to hidden).
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useShortcuts: () => [
    { id: 'all', title: 'Everywhere', rows: [{ keys: ['Ctrl K'], label: 'Search or jump to anything' }] },
    { id: 'go', title: 'Go to', rows: [] },
  ],
}));

/** Opens one part. The first render of a file loads the page cold: up to 30 s (the cold load can be slow on a busy machine). */
async function part(id: PartId): Promise<HTMLElement> {
  document.body.innerHTML = '';
  await renderPage(page, { path: `/guide#${id}` });
  return screen.findByRole('region', { name: strings[`${id}.title`] }, { timeout: 30_000 });
}
const subs = (el: HTMLElement) => [...el.querySelectorAll('[data-hub-section="sub"]')].map((s) => s.querySelector('[data-hub-heading]')?.textContent);

describe('guide part anatomy', () => {
  it('every part is one area with its title as the h2, and stands alone', async () => {
    for (const id of PARTS.filter((p) => p !== 'topics')) {
      const el = await part(id);
      expect(el.id, id).toBe(`guide-${id}`);
      expect(within(el).getByRole('heading', { level: 2, name: strings[`${id}.title`] }), id).toBeInTheDocument();
      expect(PARTS.filter((other) => document.getElementById(`guide-${other}`)), id).toEqual([id]);
    }
  }, 90_000);

  it('Skills and Build are kit sub-sections, each part with its own heading', async () => {
    expect(subs(await part('skills'))).toEqual([strings['skills.install'], strings['skills.check'], strings['skills.update'], strings['skills.signIn']]);
    expect(subs(await part('build'))).toHaveLength(3);
  });

  it('the keyboard list shows no group title without keys', async () => {
    const keys = await part('keys');
    expect(within(keys).getByRole('heading', { name: 'Everywhere' })).toBeInTheDocument();
    expect(within(keys).queryByRole('heading', { name: 'Go to' })).toBeNull();
  });

  it('the first screen offers the agent in its head, with its shortcut in the name', async () => {
    await renderPage(page);
    const aims = await screen.findByRole('region', { name: strings['aims.title'] });
    const open = screen.getByRole('button', { name: strings['ask.withKey'].replace('{{keys}}', strings['ask.shortcut']) });
    expect(aims).not.toContainElement(open);
    expect(open.compareDocumentPosition(aims) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Tools is a kit card list: each card a list item whose title is a heading', async () => {
    await part('tools');
    const tools = screen.getByRole('list', { name: strings['tools.title'] });
    expect(within(tools).getByRole('heading', { name: strings['tool.more'] })).toBeInTheDocument();
    expect(tools.querySelector('[data-action-card="more"]')?.tagName).toBe('LI');
  });

  it('the six recipes of the old "Try this" are steps of the aims', async () => {
    const places = { browser: [1], team: [2, 3], openai: [5], around: [4, 6] } as const;
    for (const [aim, recipes] of Object.entries(places)) {
      document.body.innerHTML = '';
      await renderPage(page, { path: `/guide?do=${aim}` });
      const steps = await screen.findByRole('region', { name: strings[`aim.${aim as keyof typeof places}`] });
      for (const n of recipes) expect(within(steps).getByRole('heading', { name: strings[`recipe.${n}`] }), `recipe ${n}`).toBeInTheDocument();
    }
  });
});
