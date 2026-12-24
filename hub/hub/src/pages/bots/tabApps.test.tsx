// Vitest: which chat apps a Bot has and which it could have, at a glance (tabApps.ts, the Chat apps tab, its page). The tab
// shows every app the agent supports: connected ones first with their state, the others grey; the page behind it lists the
// same apps in the same order, each unconnected one with its own Set up, which opens the add flow on that app.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Channel } from './data';
import page from './page';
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

  it('marks what the page lists under Needs you, and nothing while the Bot has its apps paused', () => {
    const asks = chan('telegram', 'running', { notes: [{ code: 'telegram_privacy_on', field: 'mention_only' }] });
    expect(seen(appMarks([], [asks], false, t))[0]).toEqual(['telegram', 'warn']);
    expect(appMarks([], [asks], false, t).items[0]?.state).toBe(`${strings['chan.state.running']} · ${strings['apps.need.privacy']}`);
    expect(seen(appMarks([], [asks], true, t))[0]).toEqual(['telegram', 'still']);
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
    expect([...tab.querySelectorAll<HTMLElement>('[data-mark]')].map((m) => m.dataset.mark)).toEqual(['telegram', 'discord', 'slack']);
    expect(tab).toHaveAccessibleDescription('Connected: Telegram, Discord (Paused). Can be set up: Slack.');
  });

  it('the page lists the unconnected app under the table, and its Set up opens the add flow on it', async () => {
    await open('channelsSome');
    const card = (await screen.findByRole('heading', { name: strings['apps.free'] })).closest('section') as HTMLElement;
    const go = within(card).getAllByRole('button');
    expect(go.map((b) => b.getAttribute('aria-label'))).toEqual(['Set up Slack']);
    await userEvent.click(go[0] as HTMLElement);
    const drawer = await screen.findByRole('dialog');
    // On the connect step at once: Slack's two token fields, no question which app.
    expect(await within(drawer).findByLabelText(strings['chan.appToken'])).toBeInTheDocument();
    expect(within(drawer).queryByRole('radio')).toBeNull();
  }, 60_000);

  it('with all connected there is nothing left to set up; with none, every app has its Set up', async () => {
    const all = await open();
    await screen.findByRole('row', { name: /Support chat/ });
    expect(screen.queryByRole('heading', { name: strings['apps.free'] })).toBeNull();
    all.unmount();
    await open('noChannels');
    await screen.findByText(strings['chan.empty']);
    expect(screen.getAllByRole('button', { name: /^Set up (Telegram|Slack|Discord)$/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Set up Telegram', 'Set up Slack', 'Set up Discord']);
  }, 60_000);
});
