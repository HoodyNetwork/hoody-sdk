// Vitest: the list keeps failed reads together above the rows. Ordinary group metadata stays in the table.
// Bots paused after a
// sign-in change are the Paused group's: one line per computer (its count, the reason, its Resume), first in the table; a
// computer whose Bots are all paused has no group of its own. A computer group keeps its paused count in its header.
// A search matching no Bot keeps the paused lines above the table.
import { act, renderPage as renderPageRaw, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localSetting } from '@core';
import page from './page';
import strings from './strings.en.json';
import K from '@kit/data/GroupNotes.strings.en.json';

// The page's changes as sent (fixture mode sends a change through the source's mutation, not the network).
const W = vi.hoisted(() => ({ sent: [] as Array<{ key: string; vars: unknown }> }));
vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          return {
            ...mu,
            mutateAsync: (vars: V, o?: unknown) => {
              W.sent.push({ key, vars });
              return (mu.mutateAsync as (a: V, b?: unknown) => Promise<unknown>)(vars, o);
            },
          } as typeof mu;
        },
      };
    },
  };
});
beforeEach(() => {
  W.sent = [];
});
// The groups are the List presentation's (cards are one grid with the notes above it: list.cards.test.tsx).
// These tests read the dense table: the page opens on cards, so each render picks List (the remembered choice; a
// render starts with clean storage, so it is set once the page is up).
const present = () => localSetting('hub.v3.table.present.bots');
const renderPage = async (...a: Parameters<typeof renderPageRaw>) => {
  const r = await renderPageRaw(...a);
  await act(async () => void present().set('list'));
  return r;
};
afterEach(() => void present().set(null));

const why = strings['paused.why'];
const resumeName = (name: string) => strings['paused.resumeOn'].replace('{{name}}', name);
const chip = (n: number) => strings[n === 1 ? 'group.paused_one' : 'group.paused_other'].replace('{{count}}', String(n));
const rowsText = () => [...document.querySelectorAll('table tbody tr')].map((tr) => tr.textContent?.replace(/\s+/g, ' ').trim() ?? '').filter(Boolean);
// A group header's collapse button (Resume also names its computer, so it is left out). A computer with paused Bots has
// two: its line in the Paused group (first) and its own group (last).
const headerOf = (name: string, which: 'paused' | 'computer' = 'computer') => {
  const heads = screen.getAllByRole('button', { name: new RegExp(name) }).filter((b) => b.textContent !== strings['notice.resume']);
  expect(heads.length).toBeGreaterThanOrEqual(1);
  expect(heads.length).toBeLessThanOrEqual(2);
  return which === 'paused' ? heads[0]! : heads[heads.length - 1]!;
};

describe('the Bots list: each computer\'s notes in its own group', () => {
  it('the Paused group comes first, one line per computer (its count, the reason), never a named strip above the table', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const texts = rowsText();
    expect(texts[0]).toContain(strings['status.paused']);
    expect(texts[0]).toContain(countWords(3));
    // sunny-red-lemur also has a Bot in the list, so its paused ones are "2 more Bots": none reads as the listed (Idle) one.
    expect(texts[1]).toContain('sunny-red-lemur');
    expect(texts[1]).toContain(strings['paused.more_other'].replace('{{count}}', '2'));
    expect(texts[1]).toContain(why);
    expect(texts[1]).toContain(strings['notice.resume']);
    expect(texts[2]).toContain('glad-silver-falcon');
    expect(texts[2]).toContain(countWords(1));
    // The name is in the header only: no "<computer>: …" note anywhere on the page.
    expect(document.body.textContent).not.toMatch(/(sunny-red-lemur|glad-silver-falcon|daring-mint-walrus): /);
    expect(screen.getAllByText(why)).toHaveLength(2);
  });

  it('a computer with every Bot paused and none listed is a line of the Paused group, with no group of its own', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const texts = rowsText();
    const falcon = texts.filter((x) => x.includes('glad-silver-falcon'));
    expect(falcon).toHaveLength(1);
    expect(falcon[0]).toContain(why);
    expect(screen.getAllByRole('button', { name: /glad-silver-falcon/ }).filter((b) => b.textContent !== strings['notice.resume'])).toHaveLength(1);
  });

  it('a computer group keeps its paused count; collapsing the Paused group hides its lines and keeps that count', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const head = headerOf('sunny-red-lemur').closest('tr') as HTMLElement;
    // In the count's own words, after it: "1 Bot · 2 paused".
    expect(within(head).getByText(`${countWords(1)} · ${chip(2)}`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${strings['status.paused']}`) }));
    expect(screen.queryByText(why)).toBeNull();
    expect(screen.queryByRole('button', { name: resumeName('sunny-red-lemur') })).toBeNull();
    expect(within(headerOf('sunny-red-lemur').closest('tr') as HTMLElement).getByText(`${countWords(1)} · ${chip(2)}`)).toBeInTheDocument();
    // A computer with no paused Bots has no chip.
    expect(within(headerOf('daring-mint-walrus').closest('tr') as HTMLElement).queryByText(/paused/)).toBeNull();
  });

  it('Resume on a paused line resumes that computer\'s Bots, and sits right after its line in the tab order', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const head = headerOf('sunny-red-lemur', 'paused');
    head.focus();
    await userEvent.tab();
    const resume = document.activeElement as HTMLElement;
    expect(resume.textContent).toBe(strings['notice.resume']);
    expect(resume.closest('tr')?.textContent).toContain(why);
    // Its name says which computer it acts on; the other computer's Resume says its own.
    expect(resume).toHaveAccessibleName(resumeName('sunny-red-lemur'));
    expect(screen.getByRole('button', { name: resumeName('glad-silver-falcon') })).toBeInTheDocument();
    // Pressing it resumes that computer's Bots: one resume change, for sunny-red-lemur's computer (c-atlas) alone.
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(W.sent.filter((x) => x.key === 'botAction').map((x) => x.vars)).toEqual([{ action: 'resume', computerId: 'c-atlas', suspended: 2 }]));
    // The next stop is the next computer's paused line.
    head.focus();
    await userEvent.tab();
    await userEvent.tab();
    expect((document.activeElement as HTMLElement).closest('tr')?.textContent).toContain('glad-silver-falcon');
  });

  it('a search that matches no Bot keeps the paused lines above the table, each computer named, and Resume still works', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, 'no-such-bot-anywhere');
    await waitFor(() => expect(document.querySelector('table tbody tr')).toBeNull());
    const lines = [...document.querySelectorAll('[data-hub-item]')];
    expect(lines.map((l) => l.textContent)).toEqual([expect.stringContaining('sunny-red-lemur'), expect.stringContaining('glad-silver-falcon')]);
    for (const l of lines) expect(l.textContent).toContain(why);
    expect(screen.getAllByRole('button', { name: new RegExp(`^${strings['notice.resume']}`) })).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: resumeName('glad-silver-falcon') }));
    await waitFor(() => expect(W.sent.filter((x) => x.key === 'botAction').map((x) => x.vars)).toEqual([{ action: 'resume', computerId: 'c-boreal', suspended: 1 }]));
  });

  it('keeps loaded rows beside one disclosure for the failed read and the starting computer', async () => {
    await renderPage(page, { state: 'partial', path: '/bots' });
    const summary = await screen.findByRole('button', { name: /1 computer is starting.*1 computer didn’t answer in time/ });
    expect(rowsText().some((text) => text.includes('Chief'))).toBe(true);
    expect(rowsText().join(' ')).not.toMatch(/cinder|boreal/);
    await userEvent.click(summary);
    expect(screen.getByText('cinder: ' + K['read.timeout'])).toBeInTheDocument();
    expect(screen.getByText('boreal: ' + K['read.starting'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: K['groupNotes.actionOn'].replace('{{action}}', strings['action.tryAgain']).replace('{{name}}', 'cinder') })).toHaveTextContent(strings['action.tryAgain']);
  });

  it('does not drop the sixth stop action or offer a bulk Start', async () => {
    await renderPageRaw(page, { state: 'readStoppedMany' });
    const summary = await screen.findByRole('button', { name: /6 computers are stopped/ });
    await userEvent.click(summary);
    expect(screen.getAllByRole('button', { name: /^Start this computer on / })).toHaveLength(6);
    expect(screen.queryByRole('button', { name: K['read.retryAll'] })).toBeNull();
  });

  it('ten unavailable computers have one notice for the reads that failed, a truthful empty list, and a retry per computer', async () => {
    await renderPageRaw(page, { state: 'readOutage' });
    // Seven running computers did not answer; the three stopped ones are not listed beside them (no read of theirs failed).
    const summary = await screen.findByRole('button', { name: /^7 computers didn’t answer/ });
    expect(screen.queryByText(/computers are stopped/)).toBeNull();
    expect(screen.getByText(strings['list.unavailable'])).toBeInTheDocument();
    expect(screen.queryByText(strings['empty.title'])).toBeNull();
    expect(document.querySelector('[data-skeleton]')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Try again on / })).toBeNull();
    await userEvent.click(summary);
    expect(screen.getAllByRole('button', { name: /^Try again on / })).toHaveLength(7);
    expect(screen.queryAllByRole('button', { name: /^Start this computer on / })).toHaveLength(0);
    expect(screen.getByRole('button', { name: K['read.retryAll'] })).toBeInTheDocument();
  });

});

// Bots list grouped by computer: the computer's header names it, so the rows under it do not
// repeat it in a COMPUTER column, and the header says in words how many Bots it holds ("2 Bots", "No Bots" for a group
// that only has its note), words that stay in the header button's name.
const countWords = (n: number) => (n === 0 ? strings['group.countNone'] : strings[n === 1 ? 'list.count_one' : 'list.count_other'].replace('{{count}}', String(n)));
/** A group header row: one cell across the table holding the collapse button (a Bot row's menu button is no header). */
const headerBtn = (tr: Element) => (tr.children.length === 1 && tr.children[0]!.getAttribute('colspan') !== null && !tr.querySelector('[data-group-note]') ? tr.querySelector<HTMLElement>('button[aria-expanded]') : null);
/** Each group header button with the number of Bot rows drawn under it (its note row is not a Bot). */
const groupsDrawn = () => {
  const out: Array<{ btn: HTMLElement; rows: number }> = [];
  for (const tr of document.querySelectorAll('table tbody tr')) {
    const btn = headerBtn(tr);
    if (btn) out.push({ btn, rows: 0 });
    else if (!tr.querySelector('[data-group-note]') && tr.querySelector('td') && out.length > 0 && tr.getAttribute('aria-hidden') !== 'true') out[out.length - 1]!.rows++;
  }
  return out;
};

describe('the Bots list grouped by computer reads as computer, then its Bots', () => {
  it('each header says how many Bots it holds in words, in its button name; a group with rows says how many', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const gs = groupsDrawn();
    expect(gs.length).toBeGreaterThan(1);
    expect(gs.some((g) => g.rows === 0)).toBe(true);
    expect(gs.some((g) => g.rows > 0)).toBe(true);
    for (const g of gs.filter((x) => x.rows > 0)) {
      // The count ends the header, its paused Bots after it in the same words ("1 Bot · 2 paused").
      expect(g.btn.textContent?.trim()).toMatch(new RegExp(`${countWords(g.rows)}( · \\d+ paused)?$`));
      expect(g.btn).toHaveAccessibleName(expect.stringContaining(countWords(g.rows)));
    }
  });

  it('a computer whose only Bots are paused shows no count: "No Bots" beside "1 paused" would be false', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    const pausedOnly = groupsDrawn().filter((g) => g.rows === 0);
    expect(pausedOnly.length).toBeGreaterThan(0);
    for (const g of pausedOnly) expect(g.btn.textContent).not.toContain(strings['group.countNone']);
  });

  it('a computer whose Bots could not be read gets one notice, never "No Bots"', async () => {
    await renderPage(page, { state: 'railLong', path: '/bots' });
    expect(await screen.findByText('cinder-production-worker-eu-central-01: ' + K['read.unknown'])).toBeInTheDocument();
    expect(groupsDrawn().some((g) => g.btn.textContent?.includes('cinder-production'))).toBe(false);
    for (const g of groupsDrawn()) expect(g.btn.textContent).not.toContain(strings['group.countNone']);
  });

  it('the table has no COMPUTER column while it groups by computer: each row sits under its computer\'s name', async () => {
    await renderPage(page, { state: 'railPaused', path: '/bots' });
    await screen.findAllByText(why);
    expect(groupsDrawn().length).toBeGreaterThan(1);
    expect(screen.queryByRole('columnheader', { name: strings['col.computer'] })).toBeNull();
    // A Bot row names no computer: the names appear in the headers only.
    for (const tr of document.querySelectorAll('table tbody tr')) {
      if (headerBtn(tr) || tr.querySelector('[data-group-note]') || tr.getAttribute('aria-hidden') === 'true') continue;
      expect(tr.textContent ?? '').not.toMatch(/sunny-red-lemur|glad-silver-falcon|daring-mint-walrus/);
    }
  });
});
