// Knowledge → Skills → Bring over, on real core (fixture transport). The scan reads no realm; two tiles say how many skills each tool
// has, and every skill is one row with a tick and at most one short mark. What it would bring (commands, files, files that look like
// secrets) stands in the row that is opened. Bringing over sends ONE request per ticked skill, once, into this realm (no path: the
// agent finds the folder again); each lands off and not trusted and is turned on by its own press only. A lost answer is held until
// the list shows that folder with this import's record and a new install time; a 400 is failed. A skill you already have is
// replaced only after a choice and a warning.
import { bootFixtureCore, fixtureWorld, queryClient, realmsView, type FixtureRequest } from '@core';
import { interpolate } from '@kit';
// eslint-disable-next-line no-restricted-imports -- provide the computer list in the test
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the view's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { forgetPresses } from './data';
import { skillRules, type SkillOpts } from './fixtures';
import SkillsView from './List';
import add from './add.strings.en.json';
import own from './bring.strings.en.json';
import strings from './strings.en.json';
import { pressOffline } from '@app/testing.offline';

let sent: FixtureRequest[] = [];
const posts = () => sent.filter((r) => r.method === 'POST');
const imports = () => posts().filter((r) => r.path === '/skills/import/apply');
const gets = (path: string) => sent.filter((r) => r.method === 'GET' && r.path === path);
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));

async function show(o: SkillOpts = {}) {
  sent = [];
  bootFixtureCore({ rules: skillRules({ ...o, onSend: (r) => sent.push(r) }) });
  const router = createRouter({ routeTree: createRootRoute({ component: SkillsView }), history: createMemoryHistory({ initialEntries: ['/ai/knowledge/skills'] }) });
  await act(async () => {
    render(<ShellDataProvider value={{ realms: [], realmId: 'all', computers: fixtureWorld.computers.map(({ id, name }) => ({ id, name })) }}>
      <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
    </ShellDataProvider>);
    await router.load();
  });
  await screen.findByRole('table', { name: strings.title });
}
const drawer = () => screen.getByRole('dialog', { name: strings['imp.title'] });
const openIt = async () => {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${add.add}`) }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(add['way.import']) }));
  await screen.findByRole('dialog', { name: strings['imp.title'] });
};
const tile = (tool: 'claude' | 'codex') => within(drawer()).getByRole('button', { name: new RegExp(`^${strings[`imp.tool.${tool}`]}`) });
async function scan(o: SkillOpts = {}, tool: 'claude' | 'codex' = 'claude') {
  await show(o);
  await openIt();
  await waitFor(() => expect(tile('claude').textContent).toContain('6 skills'));
  await userEvent.click(tile(tool));
  await waitFor(() => expect(within(drawer()).getByRole('list', { name: own[`list.${tool}`] })).toBeVisible());
}
/** The row of one skill, by the folder it has in its tool. */
const row = (rel: string, tool = 'claude') => {
  const li = drawer().querySelector<HTMLElement>(`[data-skill="${tool}/${rel}"]`);
  if (!li) throw new Error(`no row ${tool}/${rel}`);
  return li;
};
const box = (rel: string, name = rel) => within(row(rel)).getByRole('checkbox', { name: fill(own.tick, { name }) });
const press = (rel: string) => userEvent.click(within(row(rel)).getAllByRole('button').find((b) => b.hasAttribute('aria-expanded'))!);
const go = () => within(drawer()).getByRole('button', { name: /^Bring over( \d+)? skills?$/ });
/** Ticks one skill and brings it over. */
const bring = async (rel: string) => { await userEvent.click(box(rel)); await userEvent.click(go()); };
/** Back to choosing, in the same window. */
const again = async () => userEvent.click(await within(drawer()).findByRole('button', { name: own['after.back'] }));
const stopTracking = async (rel: string) => {
  await userEvent.click(within(row(rel)).getByRole('button', { name: strings['use.dismiss'] }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['use.dismiss'] }));
};

afterEach(() => {
  forgetPresses();
  cleanup();
  queryClient.clear();
});

describe('Bring over: what is there', () => {
  it('reads both tools without a realm, says how many each has, and sends nothing', async () => {
    await scan();
    expect(gets('/skills/import/scan').map((q) => q.query)).toEqual([{ source: 'claude' }, { source: 'codex' }]);
    expect(tile('codex').textContent).toContain('1 skill');
    expect(tile('claude')).toHaveAttribute('aria-pressed', 'true');
    expect(within(drawer()).getAllByText(own.lands)).toHaveLength(1);
    expect(drawer()).toHaveTextContent(interpolate(own.why, { name: 'atlas' }));
    expect(posts()).toHaveLength(0);
  });

  it('every skill is one row with at most one short mark; nothing is explained before a row is opened', async () => {
    await scan();
    const marks = Object.fromEntries(['review', 'api-docs', 'pdf-tools', 'notes', 'half'].map((r) => [r, [own['mark.check'], own['mark.here'], own['mark.broken']].filter((m) => row(r).textContent?.includes(m))]));
    expect(marks).toEqual({ review: [own['mark.check']], 'api-docs': [], 'pdf-tools': [own['mark.here']], notes: [own['mark.here']], half: [own['mark.broken']] });
    expect(drawer().textContent).not.toContain('credentials.json');
    expect(within(row('review')).getByText('Review a change before it lands.')).toBeInTheDocument();
  });

  it('an opened row shows the commands it would run and every file, the ones that look like secrets first and marked, and how to leave one out', async () => {
    await scan();
    await press('review');
    const r = within(row('review'));
    // Its words are colored one by one, so it is read from the whole row.
    expect(row('review')).toHaveTextContent('wc -l CHANGELOG.md');
    const files = within(r.getByRole('list', { name: strings['imp.filesLabel'] })).getAllByRole('listitem').map((x) => x.textContent);
    expect(files).toEqual([`credentials.json${own['files.secret']}`, 'SKILL.md', 'checklist.md']);
    expect(r.getByText(own['files.whole'])).toBeInTheDocument();
    // One row is open at a time.
    await press('api-docs');
    expect(within(row('review')).queryByText(own['files.whole'])).toBeNull();
    expect(within(row('api-docs')).queryByText(own['files.whole'])).toBeNull();
  });

  it('a tick on a skill to check opens it', async () => {
    await scan();
    await userEvent.click(box('review'));
    expect(within(row('review')).getByText(own['files.whole'])).toBeInTheDocument();
  });

  it('a skill whose SKILL.md cannot be read says so by its folder’s name and cannot be ticked', async () => {
    await scan();
    expect(within(row('half')).getByText('half')).toBeInTheDocument();
    expect(within(row('half')).getByText(strings['imp.broken'])).toBeInTheDocument();
    // The parser's own text is not shown.
    expect(within(drawer()).queryByText(/missing frontmatter/)).toBeNull();
    expect(box('half')).toBeDisabled();
  });

  it('a name held somewhere this copy cannot replace: no tick, and the row says where and what to do', async () => {
    await scan();
    expect(box('notes', 'release-notes')).toBeDisabled();
    await press('notes');
    expect(within(row('notes')).getByText(fill(own['other.body'], { name: 'release-notes', where: strings['where.project'] }))).toBeInTheDocument();
    expect(within(row('notes')).queryByRole('radio')).toBeNull();
  });

  it('Codex’s built-in skills are marked', async () => {
    await scan({}, 'codex');
    expect(within(row('plan', 'codex')).getByText(own['mark.builtIn'])).toBeInTheDocument();
  });
});

describe('Bring over: one request per skill', () => {
  it('without a tick nothing can be sent; several ticks go one after the other, each once, into this realm with no path', async () => {
    await scan();
    await userEvent.click(go());
    expect(posts()).toHaveLength(0);
    await userEvent.click(box('review'));
    await userEvent.click(box('api-docs'));
    expect(tile('claude').textContent).toContain('2 ticked');
    await userEvent.click(within(drawer()).getByRole('button', { name: fill(own.go_other, { count: 2 }) }));
    expect(await within(drawer()).findByText(fill(own['after.all_other'], { count: 2 }))).toBeInTheDocument();
    expect(imports().map((r) => r.body)).toEqual(['review', 'api-docs'].map((rel_dir) => ({ source: 'claude', items: [{ source: 'claude', rel_dir }], overwrite: false })));
    const realm = imports()[0]!.query.realm;
    if (realm !== undefined) expect(realm).toBe(realmsView().selected);
    // Only what was sent is listed, off: nothing was turned on or trusted by itself.
    expect(row('migrations')).not.toBeVisible();
    expect(posts()).toHaveLength(2);
  });

  it('Turn on and trust: its own press for each skill, after a look at what it runs; trust first, then on', async () => {
    await scan();
    await bring('review');
    await userEvent.click(await within(row('review')).findByRole('button', { name: own['use.go'] }));
    const ask = await screen.findByRole('alertdialog');
    expect(ask).toHaveTextContent(interpolate(own['use.bodyRuns'], { name: 'atlas' }));
    expect(posts()).toHaveLength(1);
    await userEvent.click(within(ask).getByRole('button', { name: own['use.go'] }));
    expect(await within(row('review')).findByText(strings['state.on'])).toBeInTheDocument();
    expect(posts().slice(1).map((r) => r.path)).toEqual(['/skills/trust', '/skills/toggle']);
    expect(posts()[1]!.body).toMatchObject({ rel_dir: 'review', trusted: true, verify_unchanged: true });
    expect(posts()[2]!.body).toEqual({ name: 'review', disabled: false });
  });

  it('the agent’s own failure for a skill is told in fixed words, never its own text', async () => {
    for (const [fate, words, never] of [
      ['itemFails', strings['imp.failedPlain'], /copy failed/],
      ['itemDup', strings['imp.dupInBatch'], /maps to the same name/],
      ['itemExists', fill(strings['imp.exists'], { folder: 'review' }), /enable overwrite/],
    ] as const) {
      await scan({ imports: fate });
      await bring('review');
      expect(await within(row('review')).findByText(words)).toBeInTheDocument();
      expect(within(drawer()).getByText(fill(own['after.some'], { done: 0, count: 1 }))).toBeInTheDocument();
      expect(within(drawer()).queryByText(never)).toBeNull();
      cleanup();
      queryClient.clear();
      forgetPresses();
    }
  });

  it('a 200 without its result, but imported: the list read after it proves it, nothing is sent again', async () => {
    await scan({ imports: 'noResult' });
    await bring('review');
    expect(await within(drawer()).findByText(own['after.all_one'])).toBeInTheDocument();
    expect(within(row('review')).queryByText(strings['imp.noResult'])).toBeNull();
    expect(posts()).toHaveLength(1);
  });

  it('a 200 without its result that the list does not prove stays unknown: no tick, Check again only reads, Stop tracking after a warning', async () => {
    await scan({ imports: 'noResultNone' });
    await bring('review');
    expect(await within(row('review')).findByText(strings['imp.noResult'])).toBeInTheDocument();
    const reads = gets('/skills').length;
    await userEvent.click(within(row('review')).getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(gets('/skills').length).toBeGreaterThan(reads));
    // Going back to choose keeps it unknown (nothing proved it).
    await again();
    expect(row('review').textContent).toContain(own['mark.unsure']);
    expect(box('review')).toBeDisabled();
    await press('review');
    await stopTracking('review');
    await waitFor(() => expect(box('review')).toBeEnabled());
    expect(row('review').textContent).not.toContain(own['mark.unsure']);
    expect(posts()).toHaveLength(1);
  });

  it('an item result without ok true/false is no result: unknown, never failed', async () => {
    await scan({ imports: 'badItem' });
    await bring('review');
    expect(await within(row('review')).findByText(strings['imp.noResult'])).toBeInTheDocument();
    expect(row('review').querySelector('[data-outcome="failed"]')).toBeNull();
    expect(posts()).toHaveLength(1);
  });

  it('a list that is only part of what it says sends nothing (an old install it left out could later look new)', async () => {
    await scan({ listPartial: true });
    await bring('review');
    expect(await within(row('review')).findByText(strings['add.readFirst'])).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  for (const shape of ['noTotal', 'noRelDir', 'negTotal', 'fracTotal', 'lowTotal'] as const) {
    it(`a list without what a proof reads (${shape}) sends nothing`, async () => {
      let bad = false;
      await scan({ listShape: () => (bad ? shape : undefined) });
      await userEvent.click(box('review'));
      bad = true;
      await userEvent.click(go());
      expect(await within(row('review')).findByText(strings['add.readFirst'])).toBeInTheDocument();
      expect(posts()).toHaveLength(0);
    });
  }

  it('a lost answer is proved by the list (that folder, this tool’s folder, a new install time); nothing is sent again', async () => {
    await scan({ imports: 'lost' });
    await bring('review');
    expect(await within(drawer()).findByText(own['after.all_one'])).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it('an answer that never came: held, no tick; Stop tracking frees it after a warning; another skill is not held', async () => {
    await scan({ imports: 'notApplied' });
    await bring('review');
    expect(await within(row('review')).findByText(fill(strings['imp.held'], { name: 'review' }))).toBeInTheDocument();
    await userEvent.click(within(row('review')).getByRole('button', { name: /check again/i }));
    expect(await within(row('review')).findByText(fill(strings['imp.held'], { name: 'review' }))).toBeInTheDocument();
    await again();
    expect(box('review')).toBeDisabled();
    expect(box('api-docs')).toBeEnabled();
    await press('review');
    await stopTracking('review');
    await waitFor(() => expect(box('review')).toBeEnabled());
    expect(posts()).toHaveLength(1);
  });

  it('a 400 refuses the request before any copy: failed, never unknown', async () => {
    await scan({ imports: 'refuse' });
    await bring('review');
    await waitFor(() => expect(row('review').querySelector('[data-outcome="failed"]')).not.toBeNull());
    expect(drawer().querySelector('[data-outcome="pending"]')).toBeNull();
  });

  it('while it sends, the window stays: the button says which one, and the rest waits', async () => {
    let open = () => {};
    const g = new Promise<void>((r) => { open = r; });
    await scan({ installGate: g });
    await userEvent.click(box('review'));
    await userEvent.click(box('api-docs'));
    await userEvent.click(go());
    await waitFor(() => expect(imports()).toHaveLength(1));
    expect(row('review').textContent).toContain(own['after.sending']);
    expect(row('api-docs').textContent).toContain(own['after.waits']);
    await userEvent.keyboard('{Escape}');
    expect(drawer()).toBeInTheDocument();
    await act(async () => { open(); });
    expect(await within(drawer()).findByText(fill(own['after.all_other'], { count: 2 }))).toBeInTheDocument();
    expect(imports()).toHaveLength(2);
  });

  it('without a connection nothing is sent, also not once the connection is back, and the row says so', async () => {
    await scan();
    await userEvent.click(box('review'));
    const said = await pressOffline(() => userEvent.click(go()), () => within(row('review')).queryAllByText(strings['add.readFirst']).length);
    expect(posts()).toHaveLength(0);
    expect(said).toBeGreaterThan(0);
  });
});

describe('Bring over: a skill you already have', () => {
  const choose = async () => {
    expect(box('pdf-tools')).toBeDisabled();
    await press('pdf-tools');
    expect(within(row('pdf-tools')).getByRole('radio', { name: own['same.keep'] })).toBeChecked();
    await userEvent.click(within(row('pdf-tools')).getByRole('radio', { name: own['same.replace'] }));
    expect(box('pdf-tools')).toBeChecked();
    await userEvent.click(go());
    return screen.findByRole('alertdialog');
  };

  it('is kept unless Replace is chosen, and replaced only after a warning, with overwrite', async () => {
    await scan();
    const dlg = await choose();
    expect(within(dlg).getByText(fill(own['replace.body'], { names: 'pdf-tools' }))).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await userEvent.click(within(dlg).getByRole('button', { name: own['replace.go'] }));
    expect(await within(drawer()).findByText(own['after.all_one'])).toBeInTheDocument();
    expect(posts().map((r) => r.body)).toEqual([{ source: 'claude', items: [{ source: 'claude', rel_dir: 'pdf-tools' }], overwrite: true }]);
  });

  it('Keep mine takes the tick away again', async () => {
    await scan();
    await press('pdf-tools');
    await userEvent.click(within(row('pdf-tools')).getByRole('radio', { name: own['same.replace'] }));
    await userEvent.click(within(row('pdf-tools')).getByRole('radio', { name: own['same.keep'] }));
    expect(box('pdf-tools')).not.toBeChecked();
  });

  it('a Replace confirmed after the folder stopped holding a skill sends nothing and says so', async () => {
    let drop: string | undefined = undefined;
    await scan({ listDrop: () => drop });
    const dlg = await choose();
    drop = 'pdf-tools';
    await userEvent.click(within(dlg).getByRole('button', { name: own['replace.go'] }));
    expect(await within(row('pdf-tools')).findByText(fill(strings['add.notTaken'], { folder: 'pdf-tools' }))).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });
});
