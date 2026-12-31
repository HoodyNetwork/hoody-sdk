// Vitest: which chat apps a Bot has and which it could have, at a glance (tabApps.ts, the Chat apps tab, its page). The tab
// shows every app the agent supports: connected ones first with their state, the others grey; the page behind it lists the
// same apps in the same order, each unconnected one with its own Set up, which opens the add flow on that app.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Channel } from './data';
import page from './page';
import cardWords from './parts/apps/apps.strings.en.json';
import guideWords from './parts/apps/guide.strings.en.json';
import strings from './strings.en.json';
import { appKinds, appMarks } from './tabApps';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(() => installLanguage('en', null, []));

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state?: string, tab = '&tab=apps') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${tab}` });
const t = (key: string, vars?: Record<string, unknown>) => Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replace(`{{${k}}}`, String(v)), (strings as Record<string, string>)[key] ?? key);
const chan = (kind: Channel['kind'], state: Channel['state'], more: Partial<Channel> = {}): Channel => ({
  id: `ch-${kind}`, kind, label: kind, enabled: true, state, needsOwner: false, people: 1, chats: 1, homeChat: null, reason: '',
  principals: [{ id: 'p', platformUser: '1', name: 'Ana', rights: ['chat'], owner: true, lang: '' }], chatRows: [], view: { settings: {}, effective: {} }, notes: [], ...more,
});
const seen = (r: ReturnType<typeof appMarks>) => r.items.map((m) => [m.id, m.quiet === true ? 'grey' : (m.dot ?? 'on')]);

describe('appMarks', () => {
  it('puts the connected apps first, then the ones that can be set up', () => {
    expect(appKinds(['discord'])).toEqual({ on: ['discord'], free: ['telegram', 'slack'] });
    const r = appMarks([], [chan('discord', 'running')], false, t);
    expect(seen(r)).toEqual([['discord', 'on'], ['telegram', 'grey'], ['slack', 'grey']]);
    expect(r.says).toBe('Connected: Discord. Can be set up: Telegram, Slack.');
  });

  it('keeps every place while the states are still being read', () => {
    const early = appMarks(['telegram', 'discord'], undefined, false, t);
    const late = appMarks(['telegram', 'discord'], [chan('telegram', 'auth_failed'), chan('discord', 'paused')], false, t);
    expect(seen(early)).toEqual([['telegram', 'on'], ['discord', 'on'], ['slack', 'grey']]);
    expect(seen(late)).toEqual([['telegram', 'danger'], ['discord', 'still'], ['slack', 'grey']]);
    expect(late.says).toBe('Connected: Telegram (Sign-in failed), Discord (Paused). Can be set up: Slack.');
  });

  it('marks an app without an owner, says privacy in words alone (a choice, not a fault), and marks nothing while the Bot has its apps paused', () => {
    const quiet = chan('telegram', 'running', { notes: [{ code: 'telegram_privacy_on', field: 'mention_only' }] });
    expect(seen(appMarks([], [quiet], false, t))[0]).toEqual(['telegram', 'on']);
    expect(appMarks([], [quiet], false, t).items[0]?.state).toBe(`${strings['chan.state.running']} · ${strings['apps.need.privacy']}`);
    const asks = chan('slack', 'needs_owner', { needsOwner: true });
    expect(seen(appMarks([], [asks], false, t))[0]).toEqual(['slack', 'warn']);
    expect(seen(appMarks([], [asks], true, t))[0]).toEqual(['slack', 'still']);
  });

  it('lists the names as the language in use does, never with Latin commas in Japanese or Arabic', () => {
    const says = () => appMarks(['telegram'], undefined, false, t).says;
    installLanguage('ja', {}, ['ja']);
    expect(says()).toContain('Slack、Discord');
    installLanguage('ar', {}, ['ar']);
    expect(says()).toContain('Slack وDiscord');
  });

  it('two connections of one app are one mark: the one that needs the person speaks for it', () => {
    const r = appMarks([], [chan('slack', 'running'), chan('slack', 'auth_failed', { id: 'ch-2' })], false, t);
    expect(seen(r)).toEqual([['slack', 'danger'], ['telegram', 'grey'], ['discord', 'grey']]);
  });
});

describe('the Chat apps tab and its page', () => {
  it('the tab says which apps are connected and which can be set up', async () => {
    await open('channelsSome', '');
    const tab = await screen.findByRole('tab', { name: strings['tab.apps'] });
    expect([...tab.querySelectorAll<HTMLElement>('[data-mark]')].map((m) => m.dataset.mark)).toEqual(['telegram', 'discord']);
    expect(tab).toHaveAccessibleDescription('Connected: Telegram, Discord (Paused). Can be set up: Slack.');
  });

  it('the last card holds the unconnected app, and a press on it opens the add flow on it', async () => {
    await open('channelsSome');
    const card = (await screen.findByRole('heading', { name: cardWords['add.title'] })).closest('li') as HTMLElement;
    const go = within(card).getAllByRole('button');
    // The unconnected one, then the way to a second one of a connected app.
    expect(go.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Set up Slack', cardWords['add.other']]);
    await userEvent.click(go[0] as HTMLElement);
    const drawer = await screen.findByRole('dialog');
    // On Slack's first step at once, no question which app.
    expect(await within(drawer).findByRole('heading', { name: guideWords['slack.make'] })).toBeInTheDocument();
    expect(within(drawer).queryByRole('group', { name: guideWords.pick })).toBeNull();
    expect(within(drawer).queryByRole('radio')).toBeNull();
  }, 60_000);

  it('the title says what the place is for, and the (?) beside it explains it in 60 words at most', async () => {
    await open('noChannels');
    const head = (await screen.findByRole('heading', { name: strings['chan.title'] })).closest('header') as HTMLElement;
    expect(within(head).getByText(strings['apps.desc'])).toBeInTheDocument();
    await userEvent.click(within(head).getByRole('button', { name: strings['apps.help.label'] }));
    const help = await screen.findByRole('dialog', { name: strings['apps.help.label'] });
    for (const k of ['apps.desc', 'apps.help.text', 'apps.help.news', 'apps.help.who', 'apps.help.on'] as const) expect(within(help).getByText(strings[k])).toBeInTheDocument();
    expect([strings['apps.desc'], strings['apps.help.text'], strings['apps.help.news'], strings['apps.help.who'], strings['apps.help.on']].join(' ').split(' ').length).toBeLessThanOrEqual(60);
    expect(within(help).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['telegram', 'slack', 'discord'].map((k) => `https://docs.hoody.com/bots/${k}/`));
  }, 60_000);

  it('with all connected the last card offers the same app again; with none, every app has its Set up', async () => {
    const all = await open();
    await screen.findByRole('heading', { name: 'Support chat' });
    expect(screen.getByText(cardWords['add.again'])).toBeInTheDocument();
    all.unmount();
    await open('noChannels');
    await screen.findByRole('list', { name: strings['chan.empty'] });
    expect(screen.getAllByRole('button', { name: /^Set up (Telegram|Slack|Discord)$/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Set up Telegram', 'Set up Slack', 'Set up Discord']);
  }, 60_000);
});
