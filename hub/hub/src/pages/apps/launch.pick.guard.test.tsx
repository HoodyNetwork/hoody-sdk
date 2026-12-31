// Vitest: See all in Run a program > An app chooses only what is drawn now, on the computer shown now.
// - A coding agent is asked for before it is chosen: of two pressed one after the other, the last one is chosen.
// - An agent that is not on the computer keeps its row and says so.
// - A search with no results while a source did not answer keeps the sources and their Try again in sight.
// - What was picked in the list on one computer is not picked on the next.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, userEvent, waitFor, within, renderPage as renderAny } from '@app/testing';
import { onMany } from './launch/renderMany';

const renderPage = onMany(renderAny);
import type * as Data from './data';
import type * as UseApps from './launch/useApps';
import type { Candidate } from './logic';

const H = vi.hoisted(() => ({
  /** Hold each coding agent's check until the test answers it (by program name). */
  hold: false,
  answer: {} as Record<string, (found: boolean) => void>,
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
    useAgentSearch: (...args: Parameters<typeof real.useAgentSearch>) => {
      const asks = real.useAgentSearch(...args);
      const [names] = args;
      return asks.map((x, i) => ({
        ...x,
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

const { harness: page } = await import('./launch/harness');
const { ops } = await import('./parts/ops');
const { default: strings } = await import('./strings.en.json');
const { default: run } = await import('./launch/run/strings.en.json');
const core = await import('@core');

const fill = (text: string, v: Record<string, string>): string => Object.entries(v).reduce((acc, [k, x]) => acc.replace(`{{${k}}}`, x), text);
const drawer = (): HTMLElement => screen.getByRole('dialog', { name: run['run.title'] });
const launched = (): string[] => ops.get().launches.map((l) => l.app ?? l.name);
const openName = (name: string) => within(drawer()).findByRole('button', { name: fill(run['run.openName'], { name }) });
async function seeAll() {
  await renderPage(page, { path: '/apps?launch=1' });
  await userEvent.click(await screen.findByRole('button', { name: run['run.all'] }));
  await within(drawer()).findByRole('table', { name: strings['agents.tab'] }, { timeout: 4000 });
}
async function category(option: keyof typeof strings) {
  await userEvent.click(within(drawer()).getByRole('button', { name: new RegExp(strings['cat.label']) }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: new RegExp(strings[option]) }));
}
const agentsTable = (): HTMLElement | null => within(drawer()).queryByRole('table', { name: strings['agents.tab'] });
const agentRow = (name: RegExp): HTMLElement | null => { const x = agentsTable(); return x ? within(x).queryByRole('row', { name }) : null; };

describe('Run a program, See all: only what is drawn now, on this computer', () => {
  beforeEach(() => {
    ops.reset();
    Object.assign(H, { hold: false, answer: {}, liveCid: false });
  });
  afterEach(() => void Object.assign(H, { hold: false, liveCid: false }));

  it('two coding agents pressed one after the other: the last one is chosen, and nothing opens', async () => {
    H.hold = true;
    await seeAll();
    await userEvent.click(agentRow(/Claude Code/)!);
    await waitFor(() => expect(H.answer.claude).toBeTypeOf('function'));
    await userEvent.click(agentRow(/Codex CLI/)!);
    await waitFor(() => expect(H.answer.codex).toBeTypeOf('function'));
    await act(async () => H.answer.claude!(true));
    await act(async () => H.answer.codex!(true));
    expect(await openName('Codex CLI')).toBeInTheDocument();
    expect(launched()).toEqual([]);
  });

  it('under On this computer, the agent pressed stays in sight while it is checked and says it is not installed', async () => {
    H.hold = true;
    await seeAll();
    await category('cat.installed');
    const claude = await waitFor(() => { const r = agentRow(/Claude Code/); if (!r) throw new Error('no Claude Code row'); return r; });
    await userEvent.click(claude);
    await waitFor(() => expect(H.answer.claude).toBeTypeOf('function'));
    expect(agentRow(/Claude Code/)).not.toBeNull();
    await act(async () => H.answer.claude!(false));
    await within(drawer()).findByText(fill(strings['agents.notInstalled'], { name: 'Claude Code' }), { exact: false });
    expect(agentRow(/Claude Code/)).not.toBeNull();
    expect(launched()).toEqual([]);
  });

  it('a search with no results while a source did not answer keeps the sources and their Try again in sight', async () => {
    await renderPage(page, { path: '/apps?launch=1&launchq=zzqqxx', state: 'search-mixed' });
    await screen.findByText(strings['find.noneSomeFailed'], {}, { timeout: 4000 });
    const sources = within(drawer()).getByRole('group', { name: strings['src.strip'] });
    await userEvent.click(within(sources).getByRole('button', { name: strings['src.retry'] }));
    expect(launched()).toEqual([]);
  });

  it('an app picked on one computer is not picked on the next', async () => {
    H.liveCid = true;
    const at = (name: string) => core.fixtureWorld.computers.find((c) => c.name === name)!;
    await renderPage(page, { path: '/apps?launch=1' });
    act(() => void core.chooseComputer(at('atlas') as never));
    await userEvent.click(await screen.findByRole('button', { name: run['run.all'] }));
    // It stands under Opened recently as well; the one that cannot be opened is the catalogue's.
    const list = await within(drawer()).findByRole('table', { name: strings['tab.find'] }, { timeout: 4000 });
    await userEvent.click(await within(list).findByRole('row', { name: /Open WebUI/ }));
    const cant = fill(strings['pick.cant'], { name: 'Open WebUI' });
    expect((await within(drawer()).findAllByText(cant)).length).toBeGreaterThan(0);
    act(() => void core.chooseComputer(at('borealis') as never));
    await waitFor(() => expect(within(drawer()).queryAllByText(cant)).toEqual([]));
    expect(within(drawer()).queryAllByRole('row', { selected: true })).toEqual([]);
  });
});
