// Vitest: the Inspector's actions sit in the sticky footer (Explain as the one primary, "Around this moment" beside it)
// and the header's ⋯ menu (the places, "This computer" first, plus "Copy for support"). A whole web address is a link
// with its ids masked; a path stays text.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@app/testing';
import { supportLine } from './logic';
import { asTx } from './parts/words';
import type { OutState } from './controller';
import type { DataItem } from './logic';
import { Inspector, InspectorFooter, type InspectorProps } from './parts/Inspector';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const visit = (url: string): DataItem => ({
  kind: 'kit',
  k: 'k1',
  t: 1_700_000_000_000,
  id: 1,
  row: { id: 1, serviceName: 'files', method: 'GET', url, status: 500, durationMs: 12, level: 'error' },
});
const helper: DataItem = { kind: 'helper', k: 'h1', t: 1_700_000_000_000, row: { level: 'error', message: 'x' } };

const place = (id: string, label: string) => ({ id, label: table[label] as string, onPress: vi.fn() });
const base = { t, out: undefined as OutState | undefined };
const renderPane = (props: InspectorProps) => render(<><Inspector {...props} /><div data-test-footer=""><InspectorFooter {...props} /></div></>);
const header = () => document.querySelector('header') as HTMLElement;
const footer = () => document.querySelector('[data-test-footer]') as HTMLElement;
/** Records what the page copies (the kit's copy goes through navigator.clipboard). */
const clipboard = () => {
  const written: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s: string) => (written.push(s), Promise.resolve()) } });
  return written;
};
const openMore = async () => {
  await act(async () => {
    fireEvent.click(within(header()).getByRole('button', { name: 'More actions' }));
  });
};

describe('Inspector actions', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Explain as the one primary, Around beside it in the footer, More actions and when it happened in the header', () => {
    const onExplain = vi.fn();
    const onAround = vi.fn();
    const links = [place('computer', 'lk.computer'), place('bots', 'lk.bots'), place('script', 'lk.script')];
    renderPane({ ...base, item: visit('/files/a.txt'), onExplain, onAround, links });
    const footerNames = within(footer()).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(footerNames).toEqual([table['act.around'], table['act.explain']]);
    expect(within(header()).getByRole('button', { name: 'More actions' })).toBeTruthy();
    // The title is the request; who answered, when, how long and where from: one quiet line under it, said once.
    expect(header().textContent).toContain('GET /files/a.txt');
    expect(document.body.textContent).toMatch(/Files · .*\d\d:\d\d.* · 12 ms · /);
    expect(document.body.textContent?.match(/ · 12 ms · /g)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: table['act.explain'] }));
    expect(onExplain).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: table['act.around'] }));
    expect(onAround).toHaveBeenCalledWith(1_700_000_000_000);
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('where an agent can be asked, that is the primary, and Explain stays in ⋯', async () => {
    const onExplain = vi.fn();
    const onAgent = vi.fn();
    const item = visit('/files/a.txt');
    render(<><Inspector {...base} item={item} onExplain={onExplain} onAround={() => {}} /><div data-test-footer=""><InspectorFooter {...base} item={item} onExplain={onExplain} onAround={() => {}} onAgent={onAgent} /></div></>);
    expect(within(footer()).getAllByRole('button').map((b) => b.textContent)).toEqual([table['act.around'], table['agent.look']]);
    fireEvent.click(within(footer()).getByRole('button', { name: table['agent.look'] }));
    expect(onAgent).toHaveBeenCalledWith(item);
    await openMore();
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: table['act.explain'] })); });
    expect(onExplain).toHaveBeenCalledWith(item);
  });

  it('keeps Explain, the places and Copy for support in ⋯, the copy last; each place runs its own handler', async () => {
    const links = [place('computer', 'lk.computer'), place('bots', 'lk.bots'), place('programs', 'lk.programs')];
    renderPane({ ...base, item: visit('/files/a.txt'), onExplain: () => {}, onAround: () => {}, links });
    await openMore();
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([table['act.explain'], table['lk.computer'], table['lk.bots'], table['lk.programs'], table['act.copy']]);
    for (const [i, label] of [[0, 'lk.computer'], [1, 'lk.bots'], [2, 'lk.programs']] as const) {
      if (!screen.queryByRole('menuitem', { name: table[label] })) await openMore();
      await act(async () => {
        fireEvent.click(screen.getByRole('menuitem', { name: table[label] }));
      });
      expect(links.map((l) => l.onPress.mock.calls.length)).toEqual(links.map((_, n) => (n <= i ? 1 : 0)));
    }
  });

  it('Copy for support copies the support line of the shown line, the same text the old control copied', async () => {
    const written = clipboard();
    const item = visit('/files/a.txt');
    renderPane({ ...base, item, onExplain: () => {}, onAround: () => {} });
    await openMore();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: table['act.copy'] }));
    });
    const line = supportLine(item, asTx(t));
    expect(line).toContain('GET');
    expect(written).toEqual([line]);
  });

  it('has only Explain and Copy for support in ⋯ and no Around for an AI helper line with no places', async () => {
    renderPane({ ...base, item: helper, onExplain: () => {}, onAround: () => {} });
    expect(screen.queryByRole('button', { name: table['act.around'] })).toBeNull();
    expect(screen.getByRole('button', { name: table['act.explain'] })).toBeTruthy();
    await openMore();
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([table['act.explain'], table['act.copy']]);
  });

  it('shows a whole program address as a link with its ids masked, still copyable; a path stays text', () => {
    const url = `https://${ID}-${ID}.example.test/files/a.txt`;
    const { container } = renderPane({ ...base, item: visit(url), onExplain: () => {}, onAround: () => {} });
    expect(container.textContent).not.toContain(ID);
    expect(container.innerHTML).not.toContain(ID);
    const fact = screen.getByText(table['det.address'] as string).closest('div') as HTMLElement;
    expect(fact.className).toMatch(/factWide/); // kit Facts spec layout: a wide fact spans the row
    expect(within(fact).getAllByRole('button').length).toBeGreaterThanOrEqual(2); // open (secret link) + copy
    cleanup();
    renderPane({ ...base, item: visit('/files/a.txt'), onExplain: () => {}, onAround: () => {} });
    const path = screen.getByText(table['det.address'] as string).closest('div') as HTMLElement;
    expect(path.textContent).toContain('/files/a.txt');
  });

  it('masks a web address whose secret is a token in the query, on a host with no id; open and copy use it whole', async () => {
    const TOKEN = 'tok_9f8e7d6c5b4a';
    const url = `https://downloads.example.test/get/a.txt?token=${TOKEN}`;
    const written = clipboard();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderPane({ ...base, item: visit(url), onExplain: () => {}, onAround: () => {} });
    expect(document.body.innerHTML).not.toContain(TOKEN);
    expect(document.body.innerHTML).not.toContain('downloads.example.test');
    for (const el of document.querySelectorAll('[aria-label], [title]')) {
      expect(`${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`).not.toContain(TOKEN);
    }
    expect(document.querySelector('a[href]')).toBeNull();
    const fact = screen.getByText(table['det.address'] as string).closest('div') as HTMLElement;
    const shown = within(fact).getByRole('button', { name: /^https:\/\/••••/ });
    await act(async () => {
      fireEvent.click(shown);
    });
    expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener');
    await act(async () => {
      fireEvent.click(within(fact).getByRole('button', { name: /copy/i }));
    });
    expect(written).toEqual([url]);
  });
});
