// Vitest: Launch an app (Programs' drawer) as a picker opens only what its footer names, as the lists draw it now.
// - A picked result the list stops drawing (a later source answer folds it into its installed copy) leaves nothing
//   picked: Open app is off, and nothing of the old row is sent.
// - A second coding agent confirmed while the first is still checked: only the agent the footer names opens.
// - A search with no results while a source did not answer keeps the sources and their Try again in sight, as the
//   empty list's words say.
// - The drawer closed by the browser's Back opens again on Find an app, never on the From GitHub step.
// - A pick lives only as long as its row is drawn, on the computer it was made on: a catalogue whose refresh fails, an
//   app opened recently pushed out of the five shown, an agent the On this computer list stops showing, and another
//   computer each leave nothing picked, and Open app sends nothing. The agent pressed keeps its row while it is checked.
// - An agent confirmed, then another row picked and the first picked again: the first check's answer opens nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import type * as Fx from './fixtures';
import type * as UseApps from './launch/useApps';
import type { Candidate } from './logic';

const H = vi.hoisted(() => ({
  /** Hold each coding agent's check until the test answers it (by program name). */
  hold: false,
  answer: {} as Record<string, (found: boolean) => void>,
  /** The catalogue's refresh failed (TanStack keeps the last data beside the error). */
  catErr: false,
  /** Agents whose list read now finds no program (by program name). */
  gone: new Set<string>(),
  /** The launcher's computer follows the one chosen, as it does live (the fixtures leave it unset). */
  liveCid: false,
}));

vi.mock('./launch/useApps', async (orig) => {
  const real = await orig<typeof UseApps>();
  const core = await import('@core');
  return {
    ...real,
    useApps: (...x: Parameters<typeof real.useApps>) => {
      const a = real.useApps(...x);
      const cur = core.useCurrentComputer();
      return H.liveCid ? { ...a, cid: cur?.container.id } : a;
    },
  };
});

vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const row = (exe: string): Candidate => ({ candidateId: `system:/usr/local/bin/${exe}`, title: exe, provider: 'system', path: `/usr/local/bin/${exe}`, source: 'system', app: '', setId: 'set-1', description: '', kind: 'any', version: '', attr: '', tags: [] });
  return {
    ...real,
    useCatalog: (...args: Parameters<typeof real.useCatalog>) => {
      const r = real.useCatalog(...args);
      return H.catErr ? ({ ...r, error: new Error('the catalogue could not be read again'), isError: true } as typeof r) : r;
    },
    useAgentSearch: (...args: Parameters<typeof real.useAgentSearch>) => {
      const asks = real.useAgentSearch(...args);
      const [names] = args;
      return asks.map((x, i) => ({
        ...x,
        ...(H.gone.has(names[i]!) ? { data: { rows: [], partial: false, warming: false, failed: false }, error: null, isFetching: false, dataUpdatedAt: Date.now() } : {}),
        refetch: () =>
          H.hold
            ? new Promise((res) => {
                const exe = names[i]!;
                H.answer[exe] = (found) => res({ data: { rows: found ? [row(exe)] : [], partial: false, warming: false, failed: false }, error: null });
              })
            : x.refetch(),
      }));
    },
  };
});

// One more fixture state: the Nix "jupyter" answers at once, the installed program of the same name late, so the Nix
// row is folded into it while the drawer is open.
vi.mock('./fixtures', async (orig) => {
  const real = await orig<typeof Fx>();
  const many = real.default.states.many as unknown as Record<string, { data: { rows: Candidate[] } }>;
  const sys = many['search.system']!.data;
  const twin: Candidate = { ...sys.rows[0]!, candidateId: 's2', title: 'jupyter', path: '/usr/bin/jupyter', description: 'Jupyter, a command-line tool' };
  return {
    ...real,
    default: {
      ...real.default,
      states: {
        ...real.default.states,
        'fold-late': { ...many, 'search.nix': { data: many['search.nix']!.data, delayMs: 50 }, 'search.system': { data: { ...sys, rows: [...sys.rows, twin] }, delayMs: 1500 } },
      },
    },
  };
});

const { harness: page } = await import('./launch/harness');
const { ops } = await import('./parts/ops');
const { default: strings } = await import('./strings.en.json');
const core = await import('@core');

const fill = (text: string, v: Record<string, string>): string => Object.entries(v).reduce((acc, [k, x]) => acc.replace(`{{${k}}}`, x), text);
const drawer = (): HTMLElement => screen.getByRole('dialog', { name: strings['launch.title'] });
const primary = (): HTMLElement => within(drawer()).getByRole('button', { name: strings['pick.open'] });
const launched = (): string[] => ops.get().launches.map((l) => l.app ?? l.name);
const checked = (): HTMLElement[] => within(drawer()).queryAllByRole('radio', { checked: true });
/** Draws the page again (a list read or a launch elsewhere would). */
const nudge = () => act(() => ops.patch('test-nudge', {}));
async function category(option: keyof typeof strings) {
  await userEvent.click(within(drawer()).getByRole('button', { name: new RegExp(strings['cat.label']) }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: new RegExp(strings[option]) }));
}
const agentsTable = (): HTMLElement | null => within(drawer()).queryByRole('table', { name: strings['agents.tab'] });
const agentRow = (name: RegExp): HTMLElement | null => { const x = agentsTable(); return x ? within(x).queryByRole('row', { name }) : null; };
/** The starter JupyterLab's row in Find apps, once drawn with its radio. */
async function starterRow(): Promise<HTMLElement> {
  const table = await within(drawer()).findByRole('table', { name: strings['tab.find'] }, { timeout: 4000 });
  return waitFor(() => {
    const r = table.querySelector<HTMLElement>('[data-row-id="starter:jupyterlab"]');
    if (!r || !within(r).queryByRole('radio')) throw new Error('no starter JupyterLab row yet');
    return r;
  });
}
/** Open app is off, says nothing is picked, and a press sends nothing. */
async function nothingPicked() {
  await waitFor(() => expect(primary()).toHaveAttribute('aria-disabled', 'true'));
  expect(primary()).toHaveAccessibleDescription(strings['pick.none']);
  expect(checked()).toEqual([]);
  const before = launched();
  await userEvent.click(primary());
  await new Promise((r) => setTimeout(r, 100));
  expect(launched()).toEqual(before);
}

describe('Launch an app: what opens is what the footer names', () => {
  let opened: string[] = [];
  beforeEach(() => {
    ops.reset();
    H.hold = false;
    H.answer = {};
    H.catErr = false;
    H.gone = new Set();
    H.liveCid = false;
    opened = [];
    vi.spyOn(window, 'open').mockImplementation(((u: string) => { opened.push(String(u)); return null; }) as never);
  });
  afterEach(() => {
    H.hold = false;
    H.catErr = false;
    H.liveCid = false;
    vi.restoreAllMocks();
  });

  it('a picked result folded into its installed copy is no longer picked: Open app is off and sends nothing', async () => {
    await renderPage(page, { path: '/apps?launch=1&launchq=jupyter', state: 'fold-late' });
    const table = await screen.findByRole('table', { name: strings['tab.find'] });
    const nixRow = await waitFor(() => {
      const r = table.querySelector<HTMLElement>('tr[data-row-id="row:n1"]');
      if (!r) throw new Error('no Nix jupyter row yet');
      return r;
    });
    await userEvent.click(within(nixRow).getByRole('radio'));
    expect(primary()).not.toHaveAttribute('aria-disabled');
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'jupyter' }))).toBeInTheDocument();
    // The installed jupyter answers: the Nix row is folded into it.
    await waitFor(() => expect(table.querySelector('tr[data-row-id="row:s2"]')).not.toBeNull(), { timeout: 4000 });
    expect(table.querySelector('tr[data-row-id="row:n1"]')).toBeNull();
    await waitFor(() => expect(primary()).toHaveAttribute('aria-disabled', 'true'));
    expect(primary()).toHaveAccessibleDescription(strings['pick.none']);
    expect(within(table).queryAllByRole('radio', { checked: true })).toEqual([]);
    await userEvent.click(primary());
    expect(launched()).toEqual([]);
  });

  it('a second coding agent confirmed while the first is checked: only the one the footer names opens', async () => {
    H.hold = true;
    const { router } = await renderPage(page, { path: '/apps?launch=1' });
    const agents = await within(drawer()).findByRole('table', { name: strings['agents.tab'] });
    const claude = await within(agents).findByRole('row', { name: /Claude Code/ });
    claude.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(H.answer.claude).toBeTypeOf('function'));
    const codex = within(agents).getByRole('row', { name: /Codex CLI/ });
    codex.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(H.answer.codex).toBeTypeOf('function'));
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'Codex CLI' }))).toBeInTheDocument();
    // Claude Code's check answers first: it is installed, but the drawer's pick is Codex CLI now.
    await act(async () => H.answer.claude!(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(launched()).toEqual([]);
    expect(drawer()).toBeInTheDocument();
    await act(async () => H.answer.codex!(true));
    await waitFor(() => expect(launched()).toEqual(['codex']));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('launch'));
  });

  it('a search with no results while a source did not answer keeps the sources and their Try again in sight', async () => {
    await renderPage(page, { path: '/apps?launch=1&launchq=zzqqxx', state: 'search-mixed' });
    await within(drawer()).findByText(strings['find.noneSomeFailed'], {}, { timeout: 4000 });
    const sources = within(drawer()).getByRole('group', { name: strings['src.strip'] });
    const retry = within(sources).getByRole('button', { name: strings['src.retry'] });
    await userEvent.click(retry);
    expect(launched()).toEqual([]);
  });

  it('closed by the browser\'s Back on the From GitHub step, Launch an app opens again on Find an app', async () => {
    const { router } = await renderPage(page, { path: '/apps' });
    await userEvent.click((await screen.findAllByRole('button', { name: strings['launch.action'] }))[0]!);
    await userEvent.click(await within(drawer()).findByRole('button', { name: strings['launch.github.action'] }));
    expect(await within(drawer()).findByRole('button', { name: strings['pick.back'] })).toBeInTheDocument();
    await act(async () => router.history.back());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['launch.title'] })).toBeNull());
    await userEvent.click((await screen.findAllByRole('button', { name: strings['launch.action'] }))[0]!);
    expect(await within(drawer()).findByRole('searchbox', { name: strings['launch.search'] })).toBeInTheDocument();
    expect(within(drawer()).queryByRole('button', { name: strings['pick.back'] })).toBeNull();
  });

  it('a picked app of the catalogue whose refresh fails is no longer picked: Open app is off and sends nothing', async () => {
    await renderPage(page, { path: '/apps?launch=1' });
    await userEvent.click(within(await starterRow()).getByRole('radio'));
    expect(primary()).not.toHaveAttribute('aria-disabled');
    H.catErr = true;
    await nudge();
    // The table gives way to the catalogue's error state.
    await waitFor(() => expect(within(drawer()).queryByRole('table', { name: strings['tab.find'] })).toBeNull());
    expect(within(drawer()).getByText(strings['error.catalog.title'])).toBeInTheDocument();
    await nothingPicked();
    expect(screen.queryByRole('dialog', { name: /JupyterLab/ })).toBeNull();
  });

  it('an app opened recently pushed out of the five shown is no longer picked, and its coming back does not pick it again', async () => {
    await renderPage(page, { path: '/apps?launch=1' });
    const recent = await within(drawer()).findByRole('table', { name: fill(strings['launch.recent'], { computer: core.fixtureWorld.current.name }) }, { timeout: 4000 });
    const jupyter = () => within(recent).queryAllByRole('row').find((r) => /JupyterLab/.test(r.textContent ?? ''));
    await userEvent.click(within(jupyter()!).getByRole('radio'));
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'JupyterLab' }))).toBeInTheDocument();
    const newer = (key: string, name: string) => ({ key, name, app: name, opensIn: 'web', state: 'ready', terminal: null, handle: '', urls: { web: `https://x-${key}.example.invalid/` }, command: '', settings: [], source: 'Installed', startedAt: Date.now(), by: 'server' }) as never;
    // Two newer launches (another tab's) push JupyterLab to sixth place.
    await act(async () => {
      ops.addLaunch(newer('newer-1', 'newer-one'));
      ops.addLaunch(newer('newer-2', 'newer-two'));
    });
    await waitFor(() => expect(jupyter()).toBeUndefined());
    await nothingPicked();
    expect(opened).toEqual([]);
    await act(async () => {
      ops.forget('newer-1');
      ops.forget('newer-2');
    });
    await waitFor(() => expect(jupyter()).toBeDefined());
    expect(within(jupyter()!).getByRole('radio')).not.toBeChecked();
    expect(primary()).toHaveAttribute('aria-disabled', 'true');
  });

  it('under On this computer, the agent pressed stays in sight while it is checked and says it is not installed', async () => {
    H.hold = true;
    await renderPage(page, { path: '/apps?launch=1' });
    await within(drawer()).findByRole('table', { name: strings['agents.tab'] }, { timeout: 4000 });
    await category('cat.installed');
    const claude = await waitFor(() => { const r = agentRow(/Claude Code/); if (!r) throw new Error('no Claude Code row'); return r; });
    await userEvent.click(within(claude).getByRole('radio'));
    await userEvent.click(primary());
    await waitFor(() => expect(H.answer.claude).toBeTypeOf('function'));
    // Its badge says Checking, yet the row stays, picked.
    expect(agentRow(/Claude Code/)).not.toBeNull();
    expect(within(agentRow(/Claude Code/)!).getByRole('radio')).toBeChecked();
    await act(async () => H.answer.claude!(false));
    await within(drawer()).findByText(fill(strings['agents.notInstalled'], { name: 'Claude Code' }), { exact: false });
    expect(agentRow(/Claude Code/)).not.toBeNull();
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'Claude Code' }))).toBeInTheDocument();
    expect(launched()).toEqual([]);
  });

  it('under On this computer, a picked agent the list stops showing (its badge changed) is no longer picked', async () => {
    await renderPage(page, { path: '/apps?launch=1' });
    await within(drawer()).findByRole('table', { name: strings['agents.tab'] }, { timeout: 4000 });
    await category('cat.installed');
    const claude = await waitFor(() => { const r = agentRow(/Claude Code/); if (!r) throw new Error('no Claude Code row'); return r; });
    await userEvent.click(within(claude).getByRole('radio'));
    expect(primary()).not.toHaveAttribute('aria-disabled');
    // The list's own read now finds no Claude Code program.
    H.gone.add('claude');
    await nudge();
    await waitFor(() => expect(agentRow(/Claude Code/)).toBeNull());
    await nothingPicked();
  });

  for (const what of ['a coding agent', 'an app of the catalogue'] as const) {
    it(`${what} picked on one computer is not picked on the next: Open app is off and sends nothing`, async () => {
      H.liveCid = true;
      const atlas = core.fixtureWorld.computers.find((c) => c.name === 'atlas')!;
      const other = core.fixtureWorld.computers.find((c) => c.name === 'borealis')!;
      await renderPage(page, { path: '/apps?launch=1' });
      act(() => void core.chooseComputer(atlas as never));
      if (what === 'a coding agent') {
        await within(drawer()).findByRole('table', { name: strings['agents.tab'] }, { timeout: 4000 });
        await userEvent.click(within(agentRow(/Claude Code/)!).getByRole('radio'));
      } else {
        await userEvent.click(within(await starterRow()).getByRole('radio'));
      }
      expect(primary()).not.toHaveAttribute('aria-disabled');
      await act(async () => {
        core.chooseComputer(other as never);
      });
      // The drawer stays open on the computer chosen now (the shell keeps the page), with nothing picked.
      await nothingPicked();
    });
  }

  it('an agent confirmed, then another row picked and the first picked again: the first check\'s answer opens nothing', async () => {
    H.hold = true;
    await renderPage(page, { path: '/apps?launch=1' });
    await within(drawer()).findByRole('table', { name: strings['agents.tab'] }, { timeout: 4000 });
    agentRow(/Claude Code/)!.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(H.answer.claude).toBeTypeOf('function'));
    await userEvent.click(within(agentRow(/Codex CLI/)!).getByRole('radio'));
    await userEvent.click(within(agentRow(/Claude Code/)!).getByRole('radio'));
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'Claude Code' }))).toBeInTheDocument();
    await act(async () => H.answer.claude!(true));
    await new Promise((r) => setTimeout(r, 100));
    expect(launched()).toEqual([]);
    expect(drawer()).toBeInTheDocument();
  });
});
