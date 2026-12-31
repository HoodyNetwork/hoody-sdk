// Vitest: the Bot's header and the list rows. The header's Stop and Bot
// settings take little room; its meta is one line, the server and the realm behind "+N"; the Bot's ⋯ holds its
// address and its computer and every conversation verb, and the row menu keeps one destructive verb; the paused
// banner says how many actions were used; a Fix button says why beside it; the header's Give it a link
// is not said twice on the Link tab; a row's state is its pill, no dot; "More Bots than the list can show"
// is said only on the last page, with no search and with rows; a running Bot's Stop is the activity line's on the
// Activity tab (the header's main button stays put) and the header's on the other tabs, with Bot settings and Fix
// leading its ⋯ there. The 1350 px row count is measured in a browser (header.rows.spec.ts).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { localSetting } from '@core';
import { viewOf } from './data';
import page from './page';
import strings from './strings.en.json';
import chatWords from '@kit/chat/chat.strings.en.json';
import copyWords from '@kit/overlays/copyEntry.strings.en.json';
import K from '@kit/strings.en.json';

// The page opens on cards; List (the remembered choice) is the dense table. Set once the page is up: a render starts with
// clean storage.
const asTable = () => act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));
beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state?: string, extra = '') => renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const header = async () => (await screen.findByRole('heading', { level: 2, name: 'Chief' })).closest('header') as HTMLElement;
/** What the Bot is set to, behind its job in the head line. */
const about = async () => {
  const name = strings['place.about'].replace('{{bot}}', 'Chief');
  await userEvent.click(within(await header()).getByRole('button', { name: new RegExp(`^${name}`) }));
  return screen.findByRole('dialog', { name });
};
/** The header's button for the panel at the side, Details among its parts. */
const DETAILS = chatWords['chat.panel'];
/** Settings is the last of the Bot's places, in the line under the header, on every tab and whatever the header holds. */
const settingsPlace = () => {
  const all = screen.getAllByRole('button', { name: strings['bot.settingsButton'] });
  expect(all).toHaveLength(1);
  expect(all[0]!.closest('[data-sticky-tabs]')).not.toBeNull();
  return all[0]!;
};
/** Opening a Bot puts the keyboard in its message box, once and a moment later (parts/openingFocus.ts). A case that moves the
 *  keyboard itself starts after that. */
const openingOver = () => waitFor(() => expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveFocus());

describe('the Bot header', () => {
  it('Stop says "Stop" while running (the activity line\'s on the Activity tab, the header\'s on the others), and an idle Bot shows Settings on the header', async () => {
    const r = await open('working', '&tab=work');
    const h = await header();
    expect(within(h).getByRole('button', { name: strings['bot.stop'] })).toHaveTextContent(/^Stop/);
    expect(strings['bot.stop']).toBe('Stop');
    r.unmount();
    // The Activity tab: the header's main button stays Settings while turns come and go; Stop sits on the activity line.
    const a = await open('working');
    const hA = await header();
    expect(within(hA).queryByRole('button', { name: strings['bot.stop'] })).toBeNull();
    expect(settingsPlace()).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toHaveTextContent(/^Stop$/);
    a.unmount();
    await open('idle');
    await header();
    expect(settingsPlace()).toHaveTextContent(strings['bot.settings']);
  });

  it('shows the computer; the model, Auto-approve, the server and the realm stand behind its job', async () => {
    await open('working');
    const h = await header();
    expect(within(h).getByRole('link', { name: 'atlas' })).toBeInTheDocument();
    expect(within(h).queryByText(/Swift Otter/)).toBeNull();
    expect(within(h).queryByText(/Acme client/)).toBeNull();
    const pop = await about();
    expect(pop).toHaveTextContent('Hoody Free');
    // Allow everything: the button named by the setting and its state (it opens the setting; no pressed state).
    expect(within(pop).getByRole('button', { name: `${strings['allow.chipOff']}. Open settings.` })).not.toHaveAttribute('aria-pressed');
    expect(within(pop).getByText(/Swift Otter/)).toBeInTheDocument();
    expect(within(pop).getByText(/Acme client/)).toBeInTheDocument();
    expect(within(pop).getByText((_, el) => el?.tagName === 'P' && /^This Bot runs on atlas\./.test(el.textContent ?? ''))).toBeInTheDocument();
  });
});

describe('a Bot that follows the AI page names its model', () => {
  it('what it is set to names the model the AI page gives, never a blank', async () => {
    await open('followsAiPage');
    await header();
    const pop = await about();
    await waitFor(() => expect(pop).toHaveTextContent('Hoody Free (AI page)'));
  });
  it('the list cell names it too', async () => {
    await renderPage(page, { state: 'followsAiPage', path: '/bots?view=all' });
    await asTable();
    const cell = await screen.findByRole('cell', { name: 'Hoody Free (AI page) Speed: 2 of 5' });
    expect(cell).toBeInTheDocument();
  });
  it('with the agents read failed, it says the Bots default', async () => {
    await open('followsAiPageUnread');
    await header();
    expect(await about()).toHaveTextContent('Bots default (AI page)');
    expect(screen.queryByText('Hoody Free (AI page)')).toBeNull();
  });
  it('the list cell says the Bots default when the agents read failed', async () => {
    await renderPage(page, { state: 'followsAiPageUnread', path: '/bots?view=all' });
    await asTable();
    expect(await screen.findByRole('cell', { name: 'Bots default (AI page)' })).toBeInTheDocument();
  });
});

describe('the Bot ⋯ menu and the row menu', () => {
  it('the Bot ⋯ offers Copy address above the conversation verbs and Delete, at most eight rows', async () => {
    // A running Bot off the Activity tab: Stop is the header's main button, Bot settings stays beside it.
    await open('working', '&tab=work');
    const h = await header();
    await userEvent.click(within(h).getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu');
    const names = within(menu).getAllByRole('menuitem').map((m) => m.textContent?.trim() ?? '');
    const at = (label: string) => names.findIndex((n) => n.startsWith(label));
    // Settings is a place of its own on every tab, so Copy address leads the ⋯.
    expect(at(strings['bot.settingsButton'])).toBe(-1);
    expect(at(strings['row.copyLink'])).toBe(0);
    // Its IDs and its name are behind the one row Copy, right below; the computer is a link in the head and not said again here.
    expect(names[1]).toBe('Copy');
    expect(at(copyWords.botId)).toBe(-1);
    expect(at(strings['row.openComputer'])).toBe(-1);
    expect(within(h).getByRole('link', { name: 'atlas' })).toBeInTheDocument();
    for (const verb of [strings['conv.reset'], strings['conv.forget'], strings['conv.purge']]) expect(at(verb)).toBeGreaterThan(at(strings['row.copyLink']));
    expect(at(strings['danger.delete'].replace('…', ''))).toBe(names.length - 1);
    // Copy address keeps its place in sight beside Copy: a Bot's link is what one hands on most.
    expect(names.length).toBeLessThanOrEqual(8);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Copy' }));
    for (const word of [copyWords.botId, copyWords.botName, copyWords.computerId]) expect(await screen.findByRole('menuitem', { name: `Copy ${word}` })).toBeInTheDocument();
  });

  it('the Bot ⋯ has no Copy address while the Bot has no link', async () => {
    await open('noLink');
    const h = await header();
    await userEvent.click(within(h).getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: new RegExp(strings['row.copyLink']) })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: new RegExp(strings['danger.delete'].replace('…', '')) })).toBeInTheDocument();
  });

  it('the row menu keeps Open first and Delete last, and none of the conversation verbs (Copy address is its hover icon)', async () => {
    await renderPage(page, { path: '/bots?view=all' });
    const row = (await screen.findAllByRole('button', { name: 'Row actions' }))[1]!;
    await userEvent.click(row);
    const menu = await screen.findByRole('menu');
    const names = within(menu).getAllByRole('menuitem').map((m) => m.textContent?.trim() ?? '');
    for (const verb of [strings['conv.reset'], strings['conv.forget'], strings['conv.purge']]) expect(names.some((n) => n.startsWith(verb))).toBe(false);
    expect(names[0]).toMatch(new RegExp(`^${strings['action.open']}`));
    expect(names.at(-1)).toMatch(/^Delete this Bot/);
  });
});

describe('the paused banner, the Fix reason and the Link tab', () => {
  it('a Bot paused at its limit says how many of its actions it used', async () => {
    await open('paused');
    expect(await screen.findByText(/It used 20 of 20 actions on its own/)).toBeInTheDocument();
  });

  it('a chat app with no owner says so on the name\'s line, with Fix in Chat apps on the header when idle', async () => {
    const { queryClient } = await open('chatAppAttention');
    const h = await header();
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], turnRunning: false, turnId: null } }));
    });
    const fix = await within(h).findByRole('button', { name: strings['bot.primary.fixApps'] });
    // The button says only "Fix" beside the reason; its name still says where it goes.
    expect(fix).toHaveTextContent(new RegExp(`^${strings['bot.primary.fixShort']}$`));
    const why = within(h).getByText(strings['bot.why.awaiting_owner']);
    // On the line of the name (the status slot), not in the meta below it.
    expect(why.closest('h2')).toBeNull();
  });

  it('a model whose provider needs a key says so, with Fix in settings when idle', async () => {
    await open('needsKeyChatsPausedBot');
    const h = await header();
    expect(within(h).getByRole('button', { name: strings['bot.primary.fix'] })).toBeInTheDocument();
    expect(within(h).getByText(strings['bot.why.provider'])).toBeInTheDocument();
  });

  it('groups asking to join name themselves on the button, counted, with no second line', async () => {
    await open('chatsWaiting');
    const h = await header();
    const two = strings['bot.primary.groupWaiting_other'].replace('{{count}}', '2');
    expect(within(h).getByRole('button', { name: two })).toHaveTextContent(two);
    for (const k of ['bot.why.auth_failed', 'bot.why.awaiting_owner', 'bot.why.provider', 'bot.why.checker'] as const) expect(within(h).queryByText(strings[k])).toBeNull();
  });

  it('the header offers Give it a link on Activity, and leaves it to the Link tab there', async () => {
    await open('noLink');
    expect(within(await header()).getByRole('button', { name: strings['link.give'] })).toBeInTheDocument();
  });

  it('on the Link tab only the tab offers Give it a link', async () => {
    await open('noLink', '&tab=link');
    const h = await header();
    await screen.findByText(strings['link.none']);
    expect(within(h).queryByRole('button', { name: strings['link.give'] })).toBeNull();
  });
});

describe('a running Bot that needs a fix', () => {
  const menuOf = async (h: HTMLElement) => {
    await userEvent.click(within(h).getByRole('button', { name: K['action.more'] }));
    return screen.findAllByRole('menuitem');
  };
  it('off the Activity tab keeps Settings and Stop on the header; Fix leads its ⋯', async () => {
    await open('needsKey', '&tab=work');
    const h = await header();
    expect(within(h).getByRole('button', { name: strings['bot.stop'] })).toBeInTheDocument();
    expect(within(h).queryByRole('button', { name: strings['bot.primary.fix'] })).toBeNull();
    expect(settingsPlace()).toBeInTheDocument();
    const items = await menuOf(h);
    expect(items[0]).toHaveTextContent(strings['bot.primary.fix']);
    expect(items.some((i) => (i.textContent ?? '').startsWith(strings['bot.settingsButton']))).toBe(false);
    expect(items.some((i) => i.textContent === strings['details.open'])).toBe(false);
  });

  it('on the Activity tab: Fix and Details on the header, Stop on the activity line; Fix opens the settings, so no second button does', async () => {
    await open('needsKey');
    const h = await header();
    expect(within(h).queryByRole('button', { name: strings['bot.stop'] })).toBeNull();
    expect(within(h).getByRole('button', { name: DETAILS })).toHaveAttribute('data-details-toggle');
    expect(within(h).getByRole('button', { name: strings['bot.primary.fix'] })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toBeInTheDocument();
    expect(within(h).queryByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) })).toBeNull();
    const items = await menuOf(h);
    expect(items.some((i) => i.textContent === strings['details.open'])).toBe(false);
  });

  it('Bot settings on the header of a Bot that needs a fix opens the settings', async () => {
    const { router } = await open('chatAppAttention');
    await header();
    await userEvent.click(settingsPlace());
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).settings).toBe('model'));
  });

  it('Details on the header opens the panel with the keyboard in it; pressed again it closes it and keeps the keyboard', async () => {
    const { router } = await open('chatAppAttention');
    const h = await header();
    await openingOver();
    const toggle = () => within(h).getByRole('button', { name: DETAILS });
    await userEvent.click(toggle());
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    expect((router.state.location.search as Record<string, unknown>).details).toBe('1');
    await waitFor(() => expect(side).toHaveFocus());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(toggle());
    await waitFor(() => expect(screen.queryByRole('complementary', { name: strings['rail.details'] })).toBeNull());
    await waitFor(() => expect(toggle()).toHaveFocus());
  });

  // Settings and Details sit on the header whatever else it holds: neither folds as the Bot starts to need a fix.
  it('Settings with the keyboard on it stays on the header, keyboard and all, as the Bot starts to need a fix', async () => {
    const { queryClient } = await open('idle');
    const h = await header();
    await openingOver();
    const settings = settingsPlace;
    const button = settings();
    act(() => button.focus());
    expect(button).toHaveFocus();
    // The live read turns: the Bot's chat app now waits for an owner (the page's own `view` read).
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] } }));
    });
    await screen.findByText(strings['bot.why.awaiting_owner']);
    expect(settings()).toHaveFocus();
  });

  it('Details with the keyboard on it stays on the header, keyboard and all, as a running Bot starts to need a fix', async () => {
    const { queryClient } = await open('working');
    const h = await header();
    await openingOver();
    const button = within(h).getByRole('button', { name: DETAILS });
    act(() => button.focus());
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] } }));
    });
    await screen.findByText(strings['bot.why.awaiting_owner']);
    expect(within(h).getByRole('button', { name: DETAILS })).toHaveFocus();
  });

  it('Settings the keyboard left for no element does not pull it back as the Bot starts to need a fix', async () => {
    const { queryClient } = await open('idle');
    const h = await header();
    await openingOver();
    const button = settingsPlace();
    act(() => button.focus());
    expect(button).toHaveFocus();
    // A click on plain text: the keyboard leaves the button for the page body, and no focusin follows.
    await act(async () => {
      button.blur();
      await Promise.resolve();
    });
    expect(document.body).toHaveFocus();
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] } }));
    });
    await screen.findByText(strings['bot.why.awaiting_owner']);
    // Settled: the commit after the change has run its effects.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(within(h).getByRole('button', { name: K['action.more'] })).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it('a running Bot with nothing to fix keeps Settings and Details on its header on the Activity tab (Stop is the activity line\'s)', async () => {
    await open('working');
    const h = await header();
    expect(within(h).queryByRole('button', { name: strings['bot.stop'] })).toBeNull();
    expect(within(h).getByRole('button', { name: DETAILS })).toHaveAttribute('data-details-toggle');
    expect(settingsPlace()).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toBeInTheDocument();
    const names = (await menuOf(h)).map((i) => i.textContent ?? '');
    expect(names.some((n) => n.startsWith(strings['bot.settingsButton']))).toBe(false);
    expect(names.some((n) => n === strings['details.open'])).toBe(false);
  });
});

describe('the list', () => {
  it('a row shows its state as its pill, with no dot beside the name', async () => {
    await renderPage(page, { path: '/bots?view=all' });
    const name = await screen.findByText('Chief', { selector: 'span' });
    const cell = name.closest('[role="cell"], [role="gridcell"], li, tr') ?? name.parentElement!;
    expect(cell.querySelector('[data-tone][aria-hidden="true"]:empty')).toBeNull();
  });

  it('"more Bots than the list can show" waits for the last page, and leaves while a search runs', async () => {
    await renderPage(page, { path: '/bots?view=all' });
    await screen.findByText('Chief', { selector: 'span' });
    // The base world lists 23 Bots in pages of 20: page 1 still has rows to give.
    expect(screen.queryByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(await screen.findByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeInTheDocument();
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, 'Ledger');
    await waitFor(() => expect(screen.queryByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeNull());
  });

  it('is never said for a computer with no rows (an empty world)', async () => {
    await renderPage(page, { state: 'empty', path: '/bots?view=all' });
    await screen.findByText(strings['empty.title']);
    expect(screen.queryByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeNull();
  });
});

describe('the Bot read (data.ts)', () => {
  const raw = (over: Record<string, unknown>) => ({ id: 'b', uid: 'u', name: 'B', model: 'hoody/free', ...over });
  it('carries the autonomy count and limit when a limit is set, and nothing without one', () => {
    expect(viewOf(raw({ autonomy: { used: 7, max: 20 } }) as never, 'k').autonomy).toEqual({ used: 7, max: 20 });
    expect(viewOf(raw({ autonomy: { used: 0, max: 0 } }) as never, 'k').autonomy).toBeUndefined();
    expect(viewOf(raw({}) as never, 'k').autonomy).toBeUndefined();
  });
  it('says what a chat app needs: a refused sign-in before a missing owner', () => {
    const both = viewOf(raw({ channels: [{ state: 'awaiting_owner' }, { state: 'auth_failed' }] }) as never, 'k');
    expect(both.attention).toEqual([{ row: 'channels', key: 'chatapp', why: 'auth_failed' }]);
    const owner = viewOf(raw({ channels: [{ state: 'awaiting_owner' }] }) as never, 'k');
    expect(owner.attention[0]?.why).toBe('awaiting_owner');
    const wait = viewOf(raw({ channels: [{ state: 'active', requested_chats: 3 }] }) as never, 'k');
    expect(wait.attention).toEqual([{ row: 'channels', key: 'chatwait' }]);
  });
});
