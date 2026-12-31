// Vitest: the list of all Bots as cards, the other choice beside its dense list. Each Bot is a card with its mark, name, status, a plain line of what it is doing,
// what it is for, where it lives and how to reach it; the summary above counts the Bots and shows those it names; a Bot
// that needs the person carries the one button that answers it; cards are one grid (no computer groups) with the
// computers' notes above it; List, which it opens on, is the grouped table.
import { act, renderPage as renderAt, screen, userEvent, waitFor, within } from '@app/testing';
import { localSetting } from '@core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import page from './page';
import team from './parts/Team.module.css';
import strings from './strings.en.json';

/** The list of all Bots; the page's plain address opens the latest chat. */
const ALL = '/bots?view=all';
// It opens as a list; Cards is the remembered choice. Set once the page is up: a render starts with clean storage.
const renderPage = async (p: Parameters<typeof renderAt>[0], o: Parameters<typeof renderAt>[1] = {}) => {
  const r = await renderAt(p, { path: ALL, ...o });
  await act(async () => void localSetting('hub.v3.table.present.bots').set('cards'));
  return r;
};
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));
beforeAll(async () => {
  await import('./view');
}, 30000);

const list = () => screen.findByRole('table', { name: strings.title }, { timeout: 5000 });
const card = async (name: RegExp) => within(await list()).findByRole('row', { name });
/** A tab over the list: its word, then how many Bots it shows. */
const tab = (label: string) => within(screen.getByRole('tablist', { name: strings['strip.label'] })).getByRole('tab', { name: new RegExp(`^${label}`) });
const searchOf = (router: { state: { location: { search: unknown } } }) => router.state.location.search as Record<string, unknown>;

describe('the Bots cards', () => {
  it('a card per Bot with what it is doing, what it is for and how to reach it', async () => {
    await renderPage(page);
    const support = await card(/Support/);
    expect(support.textContent).toContain(strings['status.working']);
    expect(support.textContent).toContain('Read deploy log');
    expect(support.textContent).toContain('Answers questions about my-app');
    expect(within(support).getByText(strings['chan.kind.discord'])).toBeInTheDocument();
    const chief = await card(/Chief/);
    expect(chief.textContent).toContain(strings['now.waiting']);
    expect(within(chief).getByText(strings['reach.link'])).toBeInTheDocument();
    // No filler: a Bot reached only from the Hub says so; no dash, no "Not yet".
    const digest = await card(/Digest/);
    expect(digest.textContent).toContain(strings['reach.hubOnly']);
    expect(digest.textContent).not.toMatch(/—|Not yet/);
    // No column headers in cards.
    expect(screen.queryByRole('columnheader', { name: strings['col.status'] })).toBeNull();
  });

  it('a message that waits behind a Bot\'s approval is said on its card, in place of the plain line', async () => {
    await renderPage(page, { state: 'waitingApproveMessage' });
    const chief = await card(/Chief/);
    expect(chief.textContent).toContain(strings['now.messageWaits']);
    expect(chief.textContent).not.toContain(strings['now.waiting']);
  });

  it('a Bot waiting for an answer carries Answer, which opens it; a Bot needing nothing has no such button', async () => {
    const { router } = await renderPage(page);
    const support = await card(/Support/);
    expect(within(support).queryByRole('button', { name: /^Answer|^Write to|^Let in/ })).toBeNull();
    const chief = await card(/Chief/);
    await userEvent.click(within(chief).getByRole('button', { name: `Answer Chief` }));
    await waitFor(() => expect(String(searchOf(router).sel)).toMatch(/~chief$/));
  });

  it('a Bot paused at its limit carries Write to, which opens it', async () => {
    const { router } = await renderPage(page);
    const ledger = await card(/Ledger/);
    expect(ledger.textContent).toContain(strings['now.paused']);
    await userEvent.click(within(ledger).getByRole('button', { name: 'Write to Ledger' }));
    await waitFor(() => expect(String(searchOf(router).sel)).toMatch(/~ledger$/));
  });

  it('groups asking to be let in are the card\'s "now" line (not a tag in the foot), with Let in; privacy stays a quiet note', async () => {
    await renderPage(page, { state: 'chatsWaiting' });
    const chief = await card(/Chief/);
    expect(within(chief).getAllByText('2 groups waiting')).toHaveLength(1);
    expect(chief.textContent).toMatch(/Telegram\s*privacy on/);
    expect(within(chief).getByRole('button', { name: strings['row.letInName'].replace('{{name}}', 'Chief') })).toBeInTheDocument();
  });

  it('the Bots that need the person come first', async () => {
    await renderPage(page);
    const rows = within(await list()).getAllByRole('row').filter((r) => r.hasAttribute('data-row-id'));
    const names = rows.map((r) => r.getAttribute('data-row-id')!.split('~')[2]);
    expect(names.slice(0, 2).sort()).toEqual(['chief', 'ledger']);
  });

  it('cards are one grid: no computer groups, each card names its computer; the Paused group holds the paused line with Resume', async () => {
    await renderPage(page, { state: 'suspendedNotice' });
    await list();
    // No computer group: the only header naming atlas is its line in the Paused group.
    await screen.findByText(strings['paused.why']);
    expect(screen.queryAllByRole('button', { name: /atlas.*Bots/ }).filter((h) => !h.closest('tr')?.textContent?.includes(strings['paused.why']))).toEqual([]);
    const scout = await card(/Scout/);
    expect(within(scout).getByRole('link', { name: /cinder/ })).toBeInTheDocument();
    expect(await screen.findByText(strings['paused.why'])).toBeInTheDocument();
    expect(screen.getByText(strings['paused.more_other'].replace('{{count}}', '2'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['paused.resumeOn'].replace('{{name}}', 'atlas') })).toBeInTheDocument();
  });

  it('every card foot keeps one row height so cards in a row end level (with an action or without)', async () => {
    await renderPage(page);
    const css = readFileSync(join(import.meta.dirname, 'parts/Team.module.css'), 'utf8');
    const rule = /\.foot\s*\{([^}]*)\}/.exec(css)?.[1]?.replace(/\s+/g, ' ').trim();
    // One control row plus its padding, items centred on it: a foot with a button and one with words only end level.
    expect(rule).toBe('display: flex; flex-wrap: nowrap; align-items: center; gap: var(--sp-3); min-block-size: calc(var(--ctl-h) + 2 * var(--sp-2));');
    for (const [name, text] of [[/Support/, strings['chan.kind.discord']], [/Digest/, strings['reach.hubOnly']]] as const) {
      const c = await card(name);
      expect(within(c).getByText(text).closest(`.${team.meta}`), String(name)).not.toBeNull();
      expect(c.querySelector(`.${team.foot}`), String(name)).not.toBeNull();
      // The foot's words (what the Bot is doing) sit in that box.
      expect(c.querySelector(`.${team.foot} .${team.sentence}`)?.textContent, String(name)).toBeTruthy();
    }
  });

  it('the Cards | List switch above the list: it opens on List, and Cards picks the cards', async () => {
    await renderAt(page, { path: ALL });
    await list();
    expect(screen.getByRole('radio', { name: /^List$/i })).toBeChecked();
    expect(await screen.findByRole('columnheader', { name: strings['col.status'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /^Cards$/i }));
    await waitFor(() => expect(screen.queryByRole('columnheader', { name: strings['col.status'] })).toBeNull());
  });

  it('List is the dense table, grouped by what the Bots need: the person first, then the paused ones of a computer', async () => {
    await renderAt(page, { state: 'suspendedNotice', path: ALL });
    await list();
    expect(await screen.findByRole('columnheader', { name: strings['col.status'] })).toBeInTheDocument();
    const heads = [...document.querySelectorAll('table tbody tr')].map((tr) => tr.textContent ?? '').filter((x) => /\d+ (more )?Bots?/.test(x));
    expect(heads[0]).toContain(strings['filter.needs.yes']);
    expect(heads.slice(1, 3).join(' ')).toMatch(/atlas/);
  });
});

describe('the tabs above the list', () => {
  it('count the Bots, the working ones, the ones that need you and the ones in chat apps', async () => {
    await renderPage(page);
    await list();
    expect(tab(strings['strip.bots']).textContent).toContain('23');
    expect(tab(strings['strip.bots'])).toHaveAttribute('aria-selected', 'true');
    expect(tab(strings['strip.working']).textContent).toContain('1');
    expect(tab(strings['strip.needs']).textContent).toContain('2');
    expect(tab(strings['strip.inChat']).textContent).toContain('3');
  });

  it('a tab shows its Bots (in the URL), the next one takes its place, and the first brings every Bot back', async () => {
    const { router } = await renderPage(page);
    await list();
    await userEvent.click(tab(strings['strip.working']));
    await waitFor(() => expect(searchOf(router).status).toBe('working'));
    await waitFor(() => expect(within(screen.getByRole('table', { name: strings.title })).queryByRole('row', { name: /Chief/ })).toBeNull());
    await userEvent.click(tab(strings['strip.inChat']));
    await waitFor(() => expect(searchOf(router)).toMatchObject({ apps: 'on' }));
    expect(searchOf(router).status).toBeUndefined();
    await waitFor(() => expect(tab(strings['strip.inChat'])).toHaveAttribute('aria-selected', 'true'));
    await userEvent.click(tab(strings['strip.bots']));
    await waitFor(() => expect(searchOf(router).apps).toBeUndefined());
  });

  it('Need you shows the Bots waiting on the person', async () => {
    const { router } = await renderPage(page);
    await list();
    await userEvent.click(tab(strings['strip.needs']));
    await waitFor(() => expect(searchOf(router).needs).toBe('yes'));
    await waitFor(() => {
      const ids = within(screen.getByRole('table', { name: strings.title }))
        .getAllByRole('row')
        .map((r) => r.getAttribute('data-row-id'))
        .filter(Boolean)
        .map((id) => id!.split('~')[2])
        .sort();
      expect(ids).toEqual(['chief', 'ledger']);
    });
  });

  it('the Bots paused after a sign-in change count as needing you', async () => {
    await renderPage(page, { state: 'suspendedNotice' });
    await list();
    expect(tab(strings['strip.needs']).textContent).toContain('4');
    expect(tab(strings['strip.needs'])).toHaveAccessibleDescription(strings['strip.suspended_other'].replace('{{count}}', '2'));
  });


  it('are not drawn on an empty list', async () => {
    await renderPage(page, { state: 'empty' });
    await screen.findByText(/A Bot is an assistant/);
    expect(screen.queryByRole('tablist', { name: strings['strip.label'] })).toBeNull();
  });
});
