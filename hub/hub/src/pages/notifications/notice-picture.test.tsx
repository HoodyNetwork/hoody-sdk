// Vitest: Hoody's campaign notices (fixture state `campaign`). The picture is drawn in
// the detail only, above the words: one <img> for the drawn theme (its dark variant in the dark theme), its address
// from core, its words in its place when it does not load; news with a picture shows no drawn banner, news without
// one keeps it; the two links are the footer's two buttons (Hoody's official pages, named by their site when the notice
// gives no words), and an address in the words opens in a new tab with nofollow.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { bootFixtureCore, noticeImageSrc, reply } from '@core';
import kitStrings from '@kit/strings.en.json';
import { CAMPAIGN, CAMPAIGN_PICTURES, resetFixtureServer } from './fixtures';
import { inboxTestkit } from './inbox.testkit';
import { routes } from './data';
import page from './page';
import { SIGN } from './sign';
import strings from './strings.en.json';

const { openNotice: detail, rowOf } = inboxTestkit(kitStrings);
const T = { timeout: 8000 };
const html = document.documentElement;
const open = async (id: string) => {
  await renderPage(page, { state: 'campaign', path: `/notifications?sel=${id}` });
  return detail();
};
const ALT = 'Hoody is on X: follow @Hoody_AI for new releases and server stock';

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
});
afterEach(() => {
  html.removeAttribute('data-hx-theme');
});

describe('the picture', () => {
  it('no picture while browsing: the list draws none, and its row has the notice\'s own words', async () => {
    await renderPage(page, { state: 'campaign', path: '/notifications' });
    const row = await rowOf(CAMPAIGN.both);
    expect(within(row).getByText(/^Follow @Hoody_AI for new releases/)).toBeInTheDocument();
    // The reading pane beside it shows the newest notice by itself, and that one's picture with it.
    expect(screen.getByRole('table').querySelectorAll('img')).toHaveLength(0);
  });

  it('news in the list has Hoody\'s H in front of it, and no other kind has that sign', async () => {
    await renderPage(page, { state: 'campaign', path: '/notifications' });
    expect((await rowOf(CAMPAIGN.both)).querySelector('[data-sign="hoody"]')).not.toBeNull();
    expect(Object.entries(SIGN).filter(([, sign]) => sign === 'hoody').map(([kind]) => kind)).toEqual(['news']);
  });

  it('is drawn above the words, from its id, with its words, its size and no referrer', async () => {
    html.setAttribute('data-hx-theme', 'light');
    const pane = await open(CAMPAIGN.both);
    const img = await within(pane).findByRole('img', { name: ALT }, T);
    expect(img.getAttribute('src')).toBe(noticeImageSrc(CAMPAIGN_PICTURES.light));
    expect(img).toHaveAttribute('width', '1500');
    expect(img).toHaveAttribute('height', '500');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(img).toHaveAttribute('draggable', 'false');
    expect(img).not.toHaveAttribute('tabindex');
    // One picture, before the words.
    expect(pane.querySelectorAll('img')).toHaveLength(1);
    const words = within(pane).getByText(/fresh server stock/);
    expect(img.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the dark theme draws the dark variant, and follows a theme change', async () => {
    html.setAttribute('data-hx-theme', 'dark');
    const pane = await open(CAMPAIGN.both);
    const img = await within(pane).findByRole('img', { name: ALT }, T);
    expect(img.getAttribute('src')).toBe(noticeImageSrc(CAMPAIGN_PICTURES.dark));
    await act(async () => {
      html.setAttribute('data-hx-theme', 'light');
      await new Promise((r) => setTimeout(r, 0));
    });
    await waitFor(() => expect(within(pane).getByRole('img', { name: ALT }).getAttribute('src')).toBe(noticeImageSrc(CAMPAIGN_PICTURES.light)));
    expect(pane.querySelectorAll('img')).toHaveLength(1);
  });

  it('with no dark variant the dark theme draws the light picture', async () => {
    html.setAttribute('data-hx-theme', 'dark');
    const pane = await open(CAMPAIGN.noDark);
    const img = await within(pane).findByRole('img', { name: 'The Hoody SDK, CLI and Hub on GitHub' }, T);
    expect(img.getAttribute('src')).toBe(noticeImageSrc(CAMPAIGN_PICTURES.other));
  });

  it('a picture that does not load leaves its words in its place, muted, and no broken picture', async () => {
    const pane = await open(CAMPAIGN.broken);
    const img = await within(pane).findByRole('img', { name: 'A map of the new server locations' }, T);
    fireEvent.error(img);
    const words = await within(pane).findByText(strings['notice.picture'].replace('{{alt}}', '⁨A map of the new server locations⁩'), undefined, T);
    expect(words.tagName).toBe('P');
    expect(pane.querySelectorAll('img')).toHaveLength(0);
    // The notice is whole: its words and its link.
    expect(within(pane).getByText(/New servers in Frankfurt/)).toBeInTheDocument();
    expect(within(pane).getByRole('link', { name: 'Hoody on Telegram' })).toHaveAttribute('href', 'https://t.me/hoody/5');
  });

  it('news with a picture has no drawn banner; news without one keeps it', async () => {
    const pane = await open(CAMPAIGN.both);
    await within(pane).findByRole('img', { name: ALT }, T);
    expect(pane.querySelector('[data-world-art]')).toBeNull();
  });

  it('news without a picture keeps the drawn banner (as before)', async () => {
    const pane = await open(CAMPAIGN.plain);
    await within(pane).findByRole('link', { name: /Release notes/ }, T);
    expect(pane.querySelector('[data-world-art]')).not.toBeNull();
    expect(pane.querySelectorAll('img')).toHaveLength(0);
  });
});

describe('the two links', () => {
  it('the footer: the second link quiet, then the first as the accent, each opening outside in a new tab', async () => {
    const pane = await open(CAMPAIGN.both);
    const first = await within(pane).findByRole('link', { name: 'Follow @Hoody_AI' }, T);
    const second = within(pane).getByRole('link', { name: 'Join us on Telegram' });
    expect(first).toHaveAttribute('href', 'https://x.com/Hoody_AI');
    expect(second).toHaveAttribute('href', 'https://t.me/hoody');
    expect(first).toHaveAttribute('data-variant', 'primary');
    expect(second).toHaveAttribute('data-variant', 'secondary');
    for (const l of [first, second]) {
      expect(l).toHaveAttribute('target', '_blank');
      expect(l.getAttribute('rel')).toContain('noopener');
      expect(l.getAttribute('rel')).toContain('noreferrer');
    }
    // Secondary first, then the accent, in the footer's reading order.
    expect(second.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the addresses in the words are links too, opened in a new tab with nofollow", async () => {
    const pane = await open(CAMPAIGN.both);
    const x = await within(pane).findByRole('link', { name: 'https://x.com/Hoody_AI' }, T);
    const tg = within(pane).getByRole('link', { name: 'https://t.me/hoody' });
    for (const l of [x, tg]) {
      expect(l).toHaveAttribute('target', '_blank');
      expect(l.getAttribute('rel')?.split(' ').sort()).toEqual(['nofollow', 'noopener', 'noreferrer']);
    }
  });

  /** Opens one notice with two links, served alone (the rest of the row as `extra` says). */
  const openTwo = async (extra: Record<string, unknown>) => {
    const id = '5e0499000000000000000000';
    const row = {
      id, title: 'Two Telegram posts', message: 'Read both.', severity: 'INFO', type: 'ANNOUNCEMENT', created_at: new Date().toISOString(), is_read: false, is_global: true,
      link_url: 'https://t.me/hoody', secondary_link_url: 'https://t.me/hoody/5', ...extra,
    };
    const rules = [reply(routes.list, (req) => ({ status: 200, body: { data: req.query.unread_only === 'true' ? [row] : [], pagination: { total: req.query.unread_only === 'true' ? 1 : 0, totalPages: 1 } } }))];
    await renderPage(page, { state: 'campaign', path: `/notifications?sel=${id}`, rules });
    return detail();
  };

  it('two links of one site with no words of their own never share a name: the second is named by its address', async () => {
    const pane = await openTwo({});
    expect(await within(pane).findByRole('link', { name: 'Hoody on Telegram' }, T)).toHaveAttribute('href', 'https://t.me/hoody');
    expect(within(pane).getByRole('link', { name: 'Open t.me/hoody/5' })).toHaveAttribute('href', 'https://t.me/hoody/5');
  });

  it("words the notice gave its buttons are shown as written, even when both say the same", async () => {
    const pane = await openTwo({ link_label: 'Read the announcement', secondary_link_label: 'Read the announcement' });
    await within(pane).findAllByRole('link', { name: 'Read the announcement' }, T);
    const links = within(pane).getAllByRole('link', { name: 'Read the announcement' });
    expect(links.map((a) => a.getAttribute('href')).sort()).toEqual(['https://t.me/hoody', 'https://t.me/hoody/5']);
    expect(within(pane).queryByRole('link', { name: /^Open / })).toBeNull();
  });

  it('a second link with no words, named like a first that has its own, keeps the name the Hub made for it', async () => {
    const pane = await openTwo({ link_label: 'Hoody on Telegram' });
    await within(pane).findAllByRole('link', { name: 'Hoody on Telegram' }, T);
    // The first's words are the notice's own; the second's were made by the Hub, so it is the one renamed.
    expect(within(pane).getByRole('link', { name: 'Open t.me/hoody/5' })).toHaveAttribute('href', 'https://t.me/hoody/5');
  });

  it("an official page with no words of its own is named by its site", async () => {
    const pane = await open(CAMPAIGN.noDark);
    expect(await within(pane).findByRole('link', { name: 'Hoody on GitHub' }, T)).toHaveAttribute('href', 'https://github.com/HoodyNetwork');
  });
});
