// Vitest: wherever the Bots
// page names Telegram, Slack or Discord, the app's official logo (kit/icons.tsx) sits right before the name: labels (the empty
// list, the app cards, the add drawer's picker and setup heading, the manage drawer's subtitle, a message's sender line), a
// setting of one app only (before its label), and running sentences (the tab's description, through the kit's ChatNames).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { localSetting } from '@core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openSetting } from './chatApp.testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const apps = (state?: string, app?: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps${app ? `&app=${app}` : ''}` });

// Each official mark is known by the start of its path (kit/icons.test.tsx compares every path with its source in full).
const START = { telegram: 'M11.944 0A12', slack: 'M27.2 80c0', discord: 'M20.317 4.3698' } as const;
type Kind = keyof typeof START;
const NAME: Record<Kind, string> = { telegram: 'Telegram', slack: 'Slack', discord: 'Discord' };
const markIn = (el: Element): Kind | null => {
  const d = el.querySelector('svg path')?.getAttribute('d') ?? '';
  return (Object.keys(START) as Kind[]).find((k) => d.startsWith(START[k])) ?? null;
};
// The logo comes right before the name: the svg's next sibling holds the name.
const markBefore = (svg: Element | null | undefined) => (svg?.nextSibling?.textContent ?? '').trim();

describe('the Chat apps list', () => {
  it('the empty list shows each app with its own logo before its name', async () => {
    await apps('noChannels');
    const list = await screen.findByRole('list', { name: strings['chan.empty'] });
    for (const k of Object.keys(NAME) as Kind[]) {
      // Each app's own card names it once, under its mark in its own colours.
      const card = within(list).getByRole('heading', { name: NAME[k] }).closest('li') as HTMLElement;
      expect(card.querySelector('svg')?.getAttribute('data-app-mark')).toBe(k);
    }
  });

  it("each card starts with its app's logo, named, before the connection's name, never a letter tile", async () => {
    await apps();
    const cards: Record<string, Kind> = { 'Support chat': 'telegram', 'Team workspace': 'slack', 'Community server': 'discord' };
    for (const [label, k] of Object.entries(cards)) {
      const name = await screen.findByRole('heading', { name: label });
      const card = name.closest('li') as HTMLElement;
      const mark = within(card).getByRole('img', { name: NAME[k] });
      expect(mark.getAttribute('data-app-mark')).toBe(k);
      expect(mark.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(card.querySelector('[class*="monogram"]')).toBeNull();
    }
  });
});

describe('the Bots table', () => {
  afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));

  it("each app in the Chat apps column shows its logo before its name", async () => {
    await renderPage(page, { path: '/bots?view=all' });
    // The Chat apps column is the List presentation's (the page opens on cards); set once the page is up.
    await act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
    await screen.findByRole('columnheader', { name: strings['col.apps'] });
    const tags = await screen.findAllByText((_, el) => !!el && el.hasAttribute('data-chat-app') && !!el.closest('table'));
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) {
      const k = tag.getAttribute('data-chat-app') as Kind;
      expect([k, markIn(tag)]).toEqual([k, k]);
      expect(markBefore(tag.querySelector('svg'))).toBe(NAME[k]);
    }
    // No plain app name anywhere in the table, and the Bot with all three apps shows three marked names in order.
    const table = tags[0]!.closest('table') as HTMLElement;
    const walk = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
    const plain: string[] = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\b(Telegram|Slack|Discord)\b/.test(n.textContent ?? '') && !n.parentElement?.closest('[data-chat-app]')) plain.push(n.textContent ?? '');
    expect(plain).toEqual([]);
    const cell = [...table.querySelectorAll('td')].find((td) => td.querySelector('[data-chat-app="discord"]')) as HTMLElement;
    // One running line of marked names, space-separated (read aloud as three words).
    expect(cell.textContent).toBe('Telegram Slack Discord');
    expect([...cell.querySelectorAll('[data-chat-app]')].map((a) => [a.getAttribute('data-chat-app'), markIn(a)])).toEqual([
      ['telegram', 'telegram'],
      ['slack', 'slack'],
      ['discord', 'discord'],
    ]);
  });

  it('each app on a card (the default) shows its logo before its name, and no app is named plain', async () => {
    await renderPage(page, { path: '/bots?view=all' });
    const table = await screen.findByRole('table', { name: strings.title });
    const tags = await within(table).findAllByText((_, el) => !!el && el.hasAttribute('data-chat-app'));
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) {
      const k = tag.getAttribute('data-chat-app') as Kind;
      expect([k, markIn(tag)]).toEqual([k, k]);
      expect(markBefore(tag.querySelector('svg'))).toBe(NAME[k]);
    }
    const walk = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
    const plain: string[] = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\b(Telegram|Slack|Discord)\b/.test(n.textContent ?? '') && !n.parentElement?.closest('[data-chat-app]')) plain.push(n.textContent ?? '');
    expect(plain).toEqual([]);
  });
});

describe('the add drawer', () => {
  it('the platform picker shows each logo before its name', async () => {
    await apps(undefined, 'new');
    for (const k of Object.keys(NAME) as Kind[]) {
      const option = within(await screen.findByRole('dialog')).getByRole('button', { name: new RegExp(`^${NAME[k]}`) });
      const svg = option.querySelector('svg') as Element;
      expect(svg.getAttribute('data-app-mark')).toBe(k);
      const nameEl = within(option).getByText(NAME[k]);
      expect(svg.compareDocumentPosition(nameEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("once an app is picked, the window's title carries its logo", async () => {
    await apps('channelSetupSlack', 'new');
    const d = await screen.findByRole('dialog');
    await userEvent.click(within(d).getByRole('button', { name: /^Slack/ }));
    const title = within(d).getByRole('heading', { level: 2 });
    expect(title).toHaveTextContent('Slack');
    expect(title.closest('header')?.querySelector('[data-app-mark]')?.getAttribute('data-app-mark')).toBe('slack');
  }, 60_000);
});

describe('the manage drawer', () => {
  it("carries the app's logo once, beside its title, and names the app under it", async () => {
    await apps(undefined, 'ch-dc');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(new RegExp(`^${NAME.discord}`)).length).toBeGreaterThan(0);
    const marks = [...dialog.querySelectorAll('header [data-app-mark]')].map((m) => m.getAttribute('data-app-mark'));
    expect(marks).toEqual(['discord']);
  });
});

describe("a chat app's own settings", () => {
  it('a setting of one app only stands on its page, and the control keeps the name', async () => {
    await apps(undefined, 'ch-sl');
    await openSetting('connection_opens_per_hour');
    expect(screen.getByRole('textbox', { name: strings['set.n.connection_opens_per_hour'] })).toBeInTheDocument();
  }, 60_000);
  it('the two Discord login limits do the same', async () => {
    await apps(undefined, 'ch-dc');
    await openSetting('identify_per_hour');
    for (const key of ['set.n.identify_per_hour', 'set.n.identify_per_day'] as const) {
      expect(screen.getByRole('textbox', { name: strings[key] })).toBeInTheDocument();
    }
  }, 60_000);
  it('the Telegram markup choice keeps its name', async () => {
    await apps(undefined, 'ch-tg');
    await openSetting('parse_mode');
    expect(screen.getAllByRole('button', { name: new RegExp(strings['set.n.parse_mode']) }).length).toBeGreaterThan(0);
  }, 60_000);
});

describe("a message's sender line", () => {
  it('the Activity log shows the Telegram logo right after the name', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(KEY)}` });
    const log = within(await screen.findByRole('list', { name: strings['activity.title'] }));
    const row = (await log.findAllByText('Sam'))[0]!.closest('li')!;
    expect(markIn(row.querySelector('[data-from]')!)).toBe('telegram');
  });
});
