// Vitest: the card "Where people write to it" beside a Bot's chat. What it names can be pressed: each chat app opens its own setup
// over the chat, the web address its form, a connected app the step that is missing. Who may not give an address reads why.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import words from './parts/place/reach.strings.en.json';
import strings from './strings.en.json';

beforeAll(async () => {
  await Promise.all([import('./view'), import('./parts/ChatAppsTab'), import('./parts/LinkDrawers')]);
}, 30000);

const at = (id: string) => `/bots?sel=${encodeURIComponent(`c-atlas~a1b2c3d4e5f60718293a4b5c~${id}`)}`;
const card = async (id: string, state?: string) => {
  const shown = await renderPage(page, { path: at(id), ...(state ? { state } : {}) });
  return { ...shown, list: await screen.findByRole('list', { name: strings['place.reach'] }) };
};

describe('a Bot nobody can write to yet', () => {
  it.each(['Telegram', 'Slack', 'Discord'])('%s opens the setup of that app over the chat', async (name) => {
    const { list } = await card('digest');
    await userEvent.click(within(list).getByRole('button', { name }));
    const setup = await screen.findByRole('dialog');
    expect(within(setup).getByRole('heading', { level: 2 }).textContent).toContain(name);
    await waitFor(() => expect(screen.queryByText(strings['chan.empty'])).toBeNull());
  });

  it('its own web address says what one gets, not a name that does not work yet, and opens the form', async () => {
    const { list } = await card('digest');
    expect(list.textContent).toContain(words['address.get']);
    expect(list.textContent).not.toContain('quiet-amber-heron-bot');
    await userEvent.click(within(list).getByRole('button', { name: words.address }));
    expect((await screen.findByRole('dialog')).textContent).toContain('quiet-amber-heron-bot');
  });

  it('the question mark explains it and opens no form', async () => {
    const { list } = await card('digest');
    await userEvent.click(within(list).getByRole('button', { name: words.help }));
    const help = await screen.findByRole('dialog');
    expect(help.textContent).toContain(words['help.key']);
    expect(help.textContent).toContain(words['help.off']);
    expect(help.textContent).not.toContain(strings['giveLink.create']);
  });

  it("on another account's computer the address says who can give one, and is no button", async () => {
    const { list } = await card('digest', 'reachNotMine');
    expect(await within(list).findByText(words.notYours)).toBeTruthy();
    expect(within(list).queryByRole('button', { name: words.address })).toBeNull();
    expect(within(list).getByRole('button', { name: 'Telegram' })).toBeTruthy();
  });
});

describe('a Bot with ways to it', () => {
  it('the app that waits for its owner stands first and opens on that step', async () => {
    const { list } = await card('chief');
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]?.textContent).toContain('Team workspace');
    await userEvent.click(within(list).getByRole('button', { name: 'Team workspace' }));
    expect((await screen.findByRole('dialog')).textContent).toContain('Team workspace');
  });

  it('the @name of the running Telegram app opens it there, the address can be copied', async () => {
    const { list } = await card('chief');
    expect(within(list).getByRole('link', { name: 'Open @atlas_support_bot in Telegram' }).getAttribute('href')).toBe('https://t.me/atlas_support_bot');
    expect(within(list).getByRole('button', { name: strings['row.copyLink'] })).toBeTruthy();
  });

  it('what is not connected waits behind "Add another"', async () => {
    const { list } = await card('chief', 'channelsSome');
    expect(within(list).queryByRole('button', { name: 'Slack' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.more }));
    expect(within(list).getByRole('button', { name: 'Slack' })).toBeTruthy();
  });
});

it('apps that cannot be read are said so, and no app is offered as new', async () => {
  const { list } = await card('digest', 'reachUnread');
  expect(await screen.findByText(words.unread)).toBeTruthy();
  expect(within(list).queryByRole('button', { name: 'Telegram' })).toBeNull();
});

it('a web address that cannot be read is said so and leads to its page', async () => {
  const { list } = await card('chief', 'linkReadFailed');
  const row = within(list).getByRole('link', { name: words.address });
  expect(row.getAttribute('href')).toContain('tab=link');
  expect(list.textContent).toContain(words['address.unread']);
});

it('the window of an app over the chat stands again after a reload', async () => {
  await renderPage(page, { path: `${at('chief')}&app=ch-tg` });
  expect((await screen.findByRole('dialog')).textContent).toContain('Support chat');
});
