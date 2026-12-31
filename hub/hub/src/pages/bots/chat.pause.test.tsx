// Vitest: Pause all / Resume all chat apps. The page reads the Bot's channel-wide settings (never "not paused"
// whatever the Bot's setting was); the toggle is a held change like every Bot change: a lost answer is read back (the
// setting now shows the wanted value) or dismissed, never sent again.
import { answers, bootFixtureCore, reply, type FixtureRequest } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, LOCK_KEYS, PROVES, ROUTES, channelSettingsOf, registerTargets, sendChannelsPause } from './data';
import page from './page';
import cardWords from './parts/apps/apps.strings.en.json';
import rowWords from './parts/TabRow.strings.en.json';
import strings from './strings.en.json';

const KEY = 'c-atlas~global~chief';

describe('channelSettingsOf reads the effective values', () => {
  it('takes the value that applies, with the Bot-level setting as fallback', () => {
    expect(channelSettingsOf({ settings: {}, effective: { channels_paused: { value: true, source: 'bot' }, max_channels: { value: 8, source: 'default' }, rate_bot_per_day: { value: 200, source: 'bot' } } })).toMatchObject({ ok: true, paused: true, maxChannels: 8, rateBotPerDay: 200 });
    expect(channelSettingsOf({ settings: { channels_paused: true }, effective: {} })).toMatchObject({ ok: false, paused: true });
    expect(channelSettingsOf({ settings: {}, effective: {} })).toEqual({ ok: false, paused: false, maxChannels: 0, rateBotPerDay: 0, view: { settings: {}, effective: {} } });
    expect(channelSettingsOf({ settings: { lang: 'de' }, effective: { lang: { value: 'de', source: 'bot' } } }).view).toEqual({ settings: { lang: 'de' }, effective: { lang: { value: 'de', source: 'bot' } } });
    expect(channelSettingsOf('nope').ok).toBe(false);
  });
});

describe('what proves a pause or resume', () => {
  // One refresh answers every read of the change in one flat list (settings, chat apps, the Bot view): the judge tells them apart by what they carry.
  const view = (uid: string, viewId: string | null = 'chief') => ({ [KEY]: { ok: true, ...(viewId === null ? {} : { id: viewId }), uid, name: 'Chief' } });
  const settings = (paused: boolean | null) => ({ [KEY]: paused === null ? undefined : { ok: true, paused, maxChannels: 4, rateBotPerDay: 0 } });
  const read = (paused: boolean | null, uid = 'u1', viewId: string | null = 'chief') => [[settings(paused), view(uid, viewId)]] as const;
  const id = { botKey: KEY, uid: 'u1', paused: true };
  it('a read showing the wanted value proves it; the other value or no read proves nothing', () => {
    expect(PROVES.channelsPause?.(id, read(true))).toBe('applied');
    expect(PROVES.channelsPause?.(id, read(false))).toBeUndefined();
    expect(PROVES.channelsPause?.(id, read(null))).toBeUndefined();
    expect(PROVES.channelsPause?.(id, [[]])).toBeUndefined();
    expect(PROVES.channelsPause?.({ ...id, paused: false }, [[{ [KEY]: { ok: false, paused: false, maxChannels: 0, rateBotPerDay: 0 } }, view('u1')]])).toBeUndefined();
  });
  it('a replacement Bot (another uid) or a read without the Bot view proves nothing', () => {
    expect(PROVES.channelsPause?.(id, read(true, 'u2'))).toBeUndefined();
    expect(PROVES.channelsPause?.(id, [[settings(true)]])).toBeUndefined();
    // The view must name this Bot: no id, or another Bot's id with the same uid, proves nothing.
    expect(PROVES.channelsPause?.(id, read(true, 'u1', null))).toBeUndefined();
    expect(PROVES.channelsPause?.(id, read(true, 'u1', 'other'))).toBeUndefined();
    expect(PROVES.channelsPause?.(id, read(true, 'u1', 'chief'))).toBe('applied');
    expect(PROVES.channelsPause?.({ botKey: KEY, paused: true }, read(true))).toBeUndefined();
  });
  it('Pause and Resume share one lock, and the identity names the Bot, its uid and the wanted state', () => {
    expect(LOCK_KEYS.channelsPause?.({ botKey: KEY, uid: 'u1', paused: false, extra: 'x' })).toEqual({ botKey: KEY });
    expect(LOCK_KEYS.channelsPause?.({ botKey: KEY, uid: 'u1', paused: true })).toEqual(LOCK_KEYS.channelsPause?.({ botKey: KEY, uid: 'u1', paused: false }));
    expect(IDENTITIES.channelsPause?.({ botKey: KEY, uid: 'u1', paused: false, extra: 'x' })).toEqual({ botKey: KEY, uid: 'u1', paused: false });
  });
});

describe('the live send', () => {
  it('is one PATCH of channels_paused to the Bot, and nothing else', async () => {
    const bodies: unknown[] = [];
    registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
    bootFixtureCore({
      rules: [
        reply(ROUTES.chanSettingsPatch, (req: FixtureRequest) => {
          bodies.push(req.body);
          return answers.ok({ settings: { channels_paused: true }, effective: { channels_paused: { value: true, source: 'bot' } }, applied: 'live', warnings: [] });
        }),
      ],
    });
    await sendChannelsPause({ botKey: KEY, paused: true });
    await sendChannelsPause({ botKey: KEY, paused: false });
    expect(bodies).toEqual([{ channels_paused: true }, { channels_paused: false }]);
  });
});

describe('the Chat apps tab', () => {
  const tab = (state?: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(`${KEY.replace('global', 'a1b2c3d4e5f60718293a4b5c')}`)}&tab=apps` });
  beforeEach(() => undefined);
  /** The head's menu, which holds Pause all. */
  const openMenu = async () => userEvent.click(await screen.findByRole('button', { name: cardWords.menuAll }));

  it('offers Pause all while the apps run, and Resume all when the Bot has paused them', async () => {
    await tab();
    await openMenu();
    expect(await screen.findByRole('menuitem', { name: strings['chan.pauseAll'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['chan.resumeAll'] })).toBeNull();
  });

  it('a paused Bot says so and offers Resume all', async () => {
    await tab('channelsPaused');
    expect(await screen.findByRole('button', { name: strings['chan.resumeAll'] })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['apps.meta.appsPaused_other'].replace('{{count}}', '3')))).toBeInTheDocument();
  });

  /** No app's card says that anything waits, and its button is Open, never a fix (owner, privacy, requested groups, webhook...). */
  const asksNothing = (list: HTMLElement) => {
    const cards = [...list.querySelectorAll<HTMLElement>('[data-app-card]')];
    expect(cards).toHaveLength(3);
    const sentences = [rowWords.noOwner, ...Object.entries(strings).filter(([k]) => k.startsWith('flow.wait.') && !k.startsWith('flow.wait.go.')).map(([, v]) => v.replace('{{count}} ', ''))];
    for (const c of cards) {
      for (const w of sentences) expect(c).not.toHaveTextContent(w);
      expect(within(c).getByRole('button', { name: new RegExp(`^${cardWords.open}: `) })).toBeInTheDocument();
    }
  };

  // A paused app asks nothing (no badge, no waiting lines), as does every app while the Bot has them paused.
  const waits = () => screen.getByRole('tab', { name: new RegExp(`^${strings['tab.apps']}`) }).querySelectorAll('[data-mark][data-dot="warn"]').length;

  it('paused apps mark nothing as waiting on the Chat apps tab and in their rows', async () => {
    await tab('channelsPaused');
    await screen.findByRole('button', { name: strings['chan.resumeAll'] });
    expect(waits()).toBe(0);
    asksNothing(await screen.findByRole('list', { name: strings['apps.table'].replace('{{name}}', 'Chief') }));
  });

  it('while the Bot has its chat apps paused, apps that still read as running ask nothing either', async () => {
    await tab('channelsPausedBot');
    await screen.findByRole('button', { name: strings['chan.resumeAll'] });
    expect(waits()).toBe(0);
    asksNothing(await screen.findByRole('list', { name: strings['apps.table'].replace('{{name}}', 'Chief') }));
  });

  it('the same apps, not paused, are marked as waiting on the tab and say what waits in their rows', async () => {
    await tab();
    await screen.findByRole('button', { name: cardWords.menuAll });
    // Slack has no owner. Telegram's privacy is a choice: said on its card, not marked on the tab.
    expect(waits()).toBe(1);
    expect(await screen.findByText(strings['flow.wait.privacy'])).toBeInTheDocument();
  });

  it('an empty list of a paused Bot still offers Resume all', async () => {
    await tab('noChannelsPaused');
    expect(await screen.findByRole('button', { name: strings['chan.resumeAll'] })).toBeInTheDocument();
  });

  it('an empty list of a Bot that is not paused offers no Pause all', async () => {
    await tab('noChannels');
    await screen.findByRole('list', { name: strings['chan.empty'] });
    expect(screen.queryByRole('button', { name: cardWords.menuAll })).toBeNull();
  });

  it('a lost answer says the pause may have gone through, with Check again, and holds the button', async () => {
    await tab('pauseUnknown');
    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['chan.pauseAll'] }));
    expect(await screen.findByText(strings['chan.pause.maybe'])).toBeInTheDocument();
    // Pause all is held in the menu, with its reason.
    await openMenu();
    await waitFor(() => expect(screen.getByRole('menuitem', { name: new RegExp(`^${strings['chan.pauseAll']}`) })).toHaveAttribute('aria-disabled', 'true'));
  });
});
