// Vitest: a Bot's @name in a chat app opens the Bot there wherever the page names it: in the window's head, in the step that makes
// you the owner, on the app's card and inside a sentence of any language. Without a known name, or in an app that gives no address
// for a name (Slack, Discord), there is no link.
import { render, renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Channel } from './data';
import page from './page';
import { AppHandle, AppHandleCopy, HANDLE_SLOT, withHandle } from './parts/AppHandle';
import guideWords from './parts/apps/guide.strings.en.json';
import words from './parts/handle.strings.en.json';

beforeAll(async () => {
  await Promise.all([import('./view'), import('./parts/ChatAppsTab')]);
}, 30000);

const named = (kind: Channel['kind'], username: string): Pick<Channel, 'kind' | 'identity'> => ({ kind, identity: { name: 'Helper', username, inviteUrl: '' } });
const open = (state: string, app = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}&tab=apps${app && `&app=${app}`}` });
const HELPER = 'Open @atlas_helper_bot in Telegram';
const to = (el: HTMLElement) => ({ href: el.getAttribute('href'), target: el.getAttribute('target'), rel: el.getAttribute('rel') });

describe('the shared part', () => {
  it('Telegram: the name is a link in a new tab', () => {
    render(<AppHandle channel={named('telegram', 'helper_bot')} />);
    const a = screen.getByRole('link', { name: 'Open @helper_bot in Telegram' });
    expect(a.textContent).toBe('@helper_bot');
    expect(to(a)).toMatchObject({ href: 'https://t.me/helper_bot', target: '_blank' });
    expect(a.getAttribute('rel')).toContain('noopener');
  });

  it.each(['slack', 'discord'] as const)('%s gives no address for a name: it stays text', (kind) => {
    const { container } = render(<AppHandle channel={named(kind, 'helper')} />);
    expect(container.textContent).toBe('@helper');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('the name and its copy sign are one piece, so the sign never falls onto a line of its own', () => {
    render(<p>{'Pick '}<AppHandleCopy channel={named('telegram', 'helper_bot')} />{' there'}</p>);
    const pair = screen.getByRole('link', { name: 'Open @helper_bot in Telegram' }).parentElement!;
    expect(pair.className).toMatch(/pair/);
    expect(within(pair).getByRole('button', { name: words.copy })).toBeInTheDocument();
    expect(pair.closest('p')!.textContent).toMatch(/^Pick @helper_bot\s+there$/);
  });

  it.each(['', 'a b', '../x', 'x?start=1'])('no usable name (%j): nothing at all', (name) => {
    const { container } = render(<AppHandle channel={named('telegram', name)} />);
    expect(container.textContent).toBe('');
  });

  it('a sentence keeps its order, whichever side its language puts the name on', () => {
    const { container } = render(<>{withHandle(`Vor ${HANDLE_SLOT} nach`, named('telegram', 'helper_bot'))}</>);
    expect(container.textContent).toBe('Vor @helper_bot nach');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('on the page', () => {
  it('step 3 has the link in the head and a button that opens the Bot', async () => {
    await open('appTelegramOwner', 'ch-tg');
    const links = await within(await screen.findByRole('dialog')).findAllByRole('link', { name: HELPER });
    expect(links).toHaveLength(2);
    for (const a of links) expect(a.getAttribute('href')).toBe('https://t.me/atlas_helper_bot');
    expect(links.some((a) => a.textContent === HELPER)).toBe(true);
  });

  it('while the app is still connecting, the button waits and the known name is a link already', async () => {
    await open('appConnecting', 'ch-tg');
    expect(await within(await screen.findByRole('dialog')).findAllByRole('link', { name: HELPER })).toHaveLength(1);
  });

  it('Discord: no link to the bot by its name, and no button for one', async () => {
    await open('appDiscordOwner', 'ch-dc');
    const d = await screen.findByRole('dialog');
    expect(d.textContent).toContain('Discord');
    expect(within(d).queryByRole('link', { name: /@|t\.me/ })).toBeNull();
  });

  it("the app's card carries the link", async () => {
    await open('appTelegramWorks');
    const card = (await screen.findByRole('link', { name: HELPER })).closest('[data-app-card]');
    expect(card).not.toBeNull();
  });

  it('an app nobody named carries its name in Telegram, and its @name can be copied', async () => {
    await open('appTelegramUnnamed');
    const card = (await screen.findByRole('link', { name: 'Open @atlas_support_bot in Telegram' })).closest<HTMLElement>('[data-app-card]')!;
    expect(within(card).getByRole('heading').textContent).toBe('Atlas support');
    expect(within(card).getByRole('button', { name: words.copy })).toBeTruthy();
  });

  it('Slack names its workspace', async () => {
    await open('appSlackWorks');
    expect((await screen.findByRole('heading', { name: 'Atlas helper' })).closest('[data-app-card]')?.textContent).toContain('my-app');
  });

  it('a name nobody told yet is said so, with the reason once it cannot be read', async () => {
    await open('appNameless');
    expect(await screen.findByText('Reading its name from Telegram…')).toBeTruthy();
    expect(screen.getByText("Couldn't read its name from Discord: Sign-in failed")).toBeTruthy();
    expect(document.querySelector('[data-app-card] a')).toBeNull();
  });

  it('@BotFather in the first step is a link', async () => {
    await open('noChannels', 'new');
    const d = await screen.findByRole('dialog');
    (await within(d).findByRole('button', { name: /Telegram/ })).click();
    expect((await within(d).findByRole('link', { name: '@BotFather' })).getAttribute('href')).toBe('https://t.me/BotFather');
    expect(within(d).getByText(guideWords['telegram.make.open'])).toBeTruthy();
  });
});
