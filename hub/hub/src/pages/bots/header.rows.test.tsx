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
    expect(within(hA).getByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toHaveTextContent(/^Stop$/);
    a.unmount();
    await open('idle');
    const hIdle = await header();
    const settings = within(hIdle).getByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) });
    expect(settings).toHaveTextContent(strings['bot.settings']);
  });

  it('shows the computer, the model and Auto-approve in one meta line, the server and realm behind the info button', async () => {
    await open('working');
    const h = await header();
    // The meta is the header's second line: the container holding the computer group, model and behaviour link.
    const line = within(h).getByText(/atlas/).closest('a')!.parentElement!.parentElement as HTMLElement;
    expect(line).not.toBeNull();
    expect(line).toHaveTextContent('atlas');
    expect(line).toHaveTextContent('Hoody Free');
    // Allow everything: the button named by the setting and its state, in the meta line (it opens the setting; no pressed state).
    expect(within(line).getByRole('button', { name: `${strings['allow.chipOff']}. Open settings.` })).not.toHaveAttribute('aria-pressed');
    expect(within(line).queryByText(/Swift Otter/)).toBeNull();
    expect(within(line).queryByText(/Acme client/)).toBeNull();
    const info = within(line).getByRole('button', { name: strings['bot.hostingTitle'] });
    await userEvent.click(info);
    const pop = await screen.findByRole('dialog', { name: strings['bot.hostingTitle'] });
    expect(within(pop).getByText(/Swift Otter/)).toBeInTheDocument();
    expect(within(pop).getByText(/Acme client/)).toBeInTheDocument();
    expect(within(pop).getByText((_, el) => el?.tagName === 'P' && /^This Bot runs on atlas\./.test(el.textContent ?? ''))).toBeInTheDocument();
  });
});

describe('a Bot that follows the AI page names its model', () => {
  it('the header chip and the list cell name the model the AI page gives, never a blank', async () => {
    await open('followsAiPage');
    const h = await header();
    const line = within(h).getByText(/atlas/).closest('a')!.parentElement!.parentElement as HTMLElement;
    await waitFor(() => expect(line).toHaveTextContent('Hoody Free (AI page)'));
  });
  it('the list cell names it too', async () => {
    await renderPage(page, { state: 'followsAiPage', path: '/bots' });
    await asTable();
    const cell = await screen.findByRole('cell', { name: 'Hoody Free (AI page) Speed: 2 of 5' });
    expect(cell).toBeInTheDocument();
  });
  it('with the agents read failed, the chip says the Bots default', async () => {
    await open('followsAiPageUnread');
    const h = await header();
    const line = within(h).getByText(/atlas/).closest('a')!.parentElement!.parentElement as HTMLElement;
    expect(line).toHaveTextContent('Bots default (AI page)');
    expect(screen.queryByText('Hoody Free (AI page)')).toBeNull();
  });
  it('the list cell says the Bots default when the agents read failed', async () => {
    await renderPage(page, { state: 'followsAiPageUnread', path: '/bots' });
    await asTable();
    expect(await screen.findByRole('cell', { name: 'Bots default (AI page)' })).toBeInTheDocument();
  });
});

describe('the Bot ⋯ menu and the row menu', () => {
  it('the Bot ⋯ offers Copy address, Copy Bot ID and Open computer above the conversation verbs and Delete', async () => {
    // A running Bot off the Activity tab: Stop is the header's main button, so Bot settings leads the ⋯.
    await open('working', '&tab=work');
    const h = await header();
    await userEvent.click(within(h).getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu');
    const names = within(menu).getAllByRole('menuitem').map((m) => m.textContent?.trim() ?? '');
    const at = (label: string) => names.findIndex((n) => n.startsWith(label));
    // Bot settings leads a running Bot's ⋯; the three come right after it, in this order.
    expect(at(strings['bot.settingsButton'])).toBe(0);
    expect(at(strings['row.copyLink'])).toBe(1);
    expect(at(strings['bot.copyId'])).toBe(2);
    expect(at(strings['row.openComputer'])).toBe(3);
    for (const verb of [strings['conv.reset'], strings['conv.forget'], strings['conv.purge']]) expect(at(verb)).toBeGreaterThan(at(strings['row.openComputer']));
    expect(at(strings['danger.delete'].replace('…', ''))).toBe(names.length - 1);
  });

  it('the Bot ⋯ has no Copy address while the Bot has no link', async () => {
    await open('noLink');
    const h = await header();
    await userEvent.click(within(h).getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: new RegExp(strings['row.copyLink']) })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: new RegExp(strings['row.openComputer']) })).toBeInTheDocument();
  });

  it('the row menu keeps Open first and Delete last, and none of the conversation verbs (Copy address is its hover icon)', async () => {
    await renderPage(page, { path: '/bots' });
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
    const pill = why.closest('[data-hx-word]')?.parentElement; // a StatusPill's words stand in a span of their own
    expect(pill?.parentElement?.parentElement?.contains(within(h).getByRole('heading', { level: 2 }))).toBe(true);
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
  it('off the Activity tab keeps Stop on the header; Bot settings and Fix lead its ⋯', async () => {
    await open('needsKey', '&tab=work');
    const h = await header();
    expect(within(h).getByRole('button', { name: strings['bot.stop'] })).toBeInTheDocument();
    expect(within(h).queryByRole('button', { name: strings['bot.primary.fix'] })).toBeNull();
    expect(within(h).queryByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) })).toBeNull();
    const items = await menuOf(h);
    expect(items[0]).toHaveTextContent(new RegExp(`^${strings['bot.settingsButton']}`));
    expect(items[1]).toHaveTextContent(strings['bot.primary.fix']);
    expect(items.some((i) => i.textContent === strings['details.open'])).toBe(false);
  });

  it('on the Activity tab: Fix and Details on the header, Stop on the activity line, Bot settings leading its ⋯', async () => {
    await open('needsKey');
    const h = await header();
    expect(within(h).queryByRole('button', { name: strings['bot.stop'] })).toBeNull();
    expect(within(h).getByRole('button', { name: strings['details.open'] })).toHaveAttribute('data-details-toggle');
    expect(within(h).getByRole('button', { name: strings['bot.primary.fix'] })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toBeInTheDocument();
    const items = await menuOf(h);
    expect(items[0]).toHaveTextContent(new RegExp(`^${strings['bot.settingsButton']}`));
    expect(items.some((i) => i.textContent === strings['details.open'])).toBe(false);
  });

  it('Bot settings from the ⋯ opens the settings, as the button did', async () => {
    const { router } = await open('chatAppAttention');
    const items = await menuOf(await header());
    await userEvent.click(items[0]!);
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).settings).toBe('model'));
  });

  it('Details on the header opens the panel with the keyboard in it; pressed again it closes it and keeps the keyboard', async () => {
    const { router } = await open('chatAppAttention');
    const h = await header();
    await openingOver();
    const toggle = () => within(h).getByRole('button', { name: new RegExp(`^(${strings['details.open']}|${strings['details.close']})$`) });
    await userEvent.click(toggle());
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    expect((router.state.location.search as Record<string, unknown>).details).toBe('1');
    await waitFor(() => expect(side).toHaveFocus());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(toggle());
    await waitFor(() => expect(screen.queryByRole('complementary', { name: strings['rail.details'] })).toBeNull());
    await waitFor(() => expect(toggle()).toHaveFocus());
  });

  it("the panel's own Close details gives the keyboard to the header's Details button", async () => {
    await open('chatAppAttention', '&details=1');
    const h = await header();
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    await userEvent.click(within(side).getByRole('button', { name: strings['details.close'] }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: strings['rail.details'] })).toBeNull());
    await waitFor(() => expect(within(h).getByRole('button', { name: strings['details.open'] })).toHaveFocus());
  });

  // Settings sits on an idle Bot's header and folds into the ⋯ as the Bot starts to need a fix; Details never folds.
  const foldCase = (_which: 'settings') => ({ state: 'idle', name: new RegExp(`^${strings['bot.settingsButton']}`) });

  it.each(['settings'] as const)('a header button (%s) with the keyboard on it that folds as the Bot starts to need a fix leaves the keyboard on the ⋯', async (which) => {
    const c = foldCase(which);
    const { queryClient } = await open(c.state);
    const h = await header();
    await openingOver();
    const button = within(h).getByRole('button', { name: c.name });
    act(() => button.focus());
    expect(button).toHaveFocus();
    // The live read turns: the Bot's chat app now waits for an owner (the page's own `view` read).
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] } }));
    });
    await waitFor(() => expect(within(h).queryByRole('button', { name: c.name })).toBeNull());
    await waitFor(() => expect(within(h).getByRole('button', { name: K['action.more'] })).toHaveFocus());
  });

  it('Details with the keyboard on it stays on the header, keyboard and all, as a running Bot starts to need a fix', async () => {
    const { queryClient } = await open('working');
    const h = await header();
    await openingOver();
    const button = within(h).getByRole('button', { name: strings['details.open'] });
    act(() => button.focus());
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    act(() => {
      queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] } }));
    });
    await screen.findByText(strings['bot.why.awaiting_owner']);
    expect(within(h).getByRole('button', { name: strings['details.open'] })).toHaveFocus();
  });

  it.each(['settings'] as const)('a header button (%s) the keyboard left for no element before the fold does not pull the keyboard to the ⋯', async (which) => {
    const c = foldCase(which);
    const { queryClient } = await open(c.state);
    const h = await header();
    await openingOver();
    const button = within(h).getByRole('button', { name: c.name });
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
    await waitFor(() => expect(within(h).queryByRole('button', { name: c.name })).toBeNull());
    // Settled: the commit after the fold has run its effects.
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
    expect(within(h).getByRole('button', { name: strings['details.open'] })).toHaveAttribute('data-details-toggle');
    expect(within(h).getByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop Chief' })).toBeInTheDocument();
    const names = (await menuOf(h)).map((i) => i.textContent ?? '');
    expect(names.some((n) => n.startsWith(strings['bot.settingsButton']))).toBe(false);
    expect(names.some((n) => n === strings['details.open'])).toBe(false);
  });
});

describe('the list', () => {
  it('a row shows its state as its pill, with no dot beside the name', async () => {
    await renderPage(page, { path: '/bots' });
    const name = await screen.findByText('Chief', { selector: 'span' });
    const cell = name.closest('[role="cell"], [role="gridcell"], li, tr') ?? name.parentElement!;
    expect(cell.querySelector('[data-tone][aria-hidden="true"]:empty')).toBeNull();
  });

  it('"more Bots than the list can show" waits for the last page, and leaves while a search runs', async () => {
    await renderPage(page, { path: '/bots' });
    await screen.findByText('Chief', { selector: 'span' });
    // The base world lists 23 Bots in pages of 20: page 1 still has rows to give.
    expect(screen.queryByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(await screen.findByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeInTheDocument();
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, 'Ledger');
    await waitFor(() => expect(screen.queryByText(new RegExp(strings['notice.more'].replace('.', '\\.')))).toBeNull());
  });

  it('is never said for a computer with no rows (an empty world)', async () => {
    await renderPage(page, { state: 'empty', path: '/bots' });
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
