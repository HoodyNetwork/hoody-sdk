// A Bot on cinder, whose agent is too old, while the top bar shows atlas: every place of its page offers the restart of cinder.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { answers, computerLifecycleRoute, computerStatsRoute, fixtureWorld, reply, resetRestarts, type FixtureAnswer } from '@core';
import { resetChanges } from '@core/changes';
import type { ShellData } from '@kit';
import restart from '@kit/states/RestartComputer.strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type BotView, type LinkOffer, type Workers } from './data';
import page from './page';
import access from './parts/link/Access.strings.en.json';
import peers from './parts/Peers.strings.en.json';
import type * as PeersSdk from './peers.sdk';
import ready from './ready/Ready.strings.en.json';
import strings from './strings.en.json';

// What cinder's agent answers instead of the fixture's own, whether it can limit a key to chat, and whether its Bots can ask others.
type Says = Record<string, (fixture: unknown) => unknown>;
const T = vi.hoisted(() => ({ says: {} as Says, said: new Map<unknown, unknown>(), limitsKeys: true, asksBots: true }));
vi.mock('@app/fixtures', async (orig) => {
  const real = await orig<typeof Fixtures>();
  return {
    ...real,
    fixtureSource: (id: string) => {
      const src = real.fixtureSource(id);
      return {
        ...src,
        useQuery: <R,>(key: string) => {
          const q = src.useQuery<R>(key);
          const change = T.says[key];
          if (q.data === undefined || !change) return q;
          // The same answer for the same read: a new object each time would be a new answer.
          if (!T.said.has(q.data)) T.said.set(q.data, change(q.data));
          return { ...q, data: T.said.get(q.data) as R };
        },
      };
    },
  };
});
vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), useKeyAccessCap: () => T.limitsKeys }));
vi.mock('./peers.sdk', async (orig) => {
  const real = await orig<typeof PeersSdk>();
  const old = Object.assign(new Error('too old'), { name: 'BotPeerError', code: 'AGENT_UPDATE_NEEDED' });
  return { ...real, getBotMessaging: (...a: Parameters<typeof real.getBotMessaging>) => (T.asksBots ? real.getBotMessaging(...a) : Promise.reject(old)) };
});

const cinder = { id: 'c-cinder', project_id: 'p-1', server_name: 'a2' };
const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }, { id: cinder.id, name: 'cinder', running: true }] };
const slow = { timeout: 20_000 };
const says = (key: keyof typeof restart, name = 'cinder'): string => restart[key].replaceAll('{{name}}', name);
const SCOUT = 'c-cinder~a1b2c3d4e5f60718293a4b5c~scout';

let sent: string[];
let answer: FixtureAnswer;
const show = async (path: string, state?: string): Promise<void> => {
  registerTargets([cinder]);
  await renderPage(page, { path, ...(state ? { state } : {}), shell, rules: [
    // atlas has no new version here: the page's own line about it is not what these tests count.
    reply(computerStatsRoute, answers.ok({ data: {} })),
    reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; }),
  ] });
};
const open = (rest: string, state?: string): Promise<void> => show(`/bots?sel=${encodeURIComponent(SCOUT)}${rest}`, state);
/** The line with these words and what stands behind them. */
const placeOf = async (own: string, name = 'cinder'): Promise<HTMLElement> => (await screen.findByText(`${own} ${says('brings', name)}`, undefined, slow)).parentElement!;
const restarts = (at: HTMLElement): (string | null)[] => within(at).queryAllByRole('button', { name: /^Restart (atlas|cinder)/ }).map((b) => b.textContent);
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };
const ask = async (at: HTMLElement, name = 'cinder'): Promise<HTMLElement> => {
  await press(at, `Restart ${name}`);
  return screen.findByRole('alertdialog', { name: `Restart ${name}?` });
};
/** One restart in this frame, of this computer; it asks first, and "Not now" sends nothing. */
const offers = async (own: string, name = 'cinder', frame: HTMLElement = document.body): Promise<HTMLElement> => {
  const line = await placeOf(own, name);
  expect(line).toBeVisible();
  expect(restarts(line)).toEqual([`Restart ${name}`]);
  expect(restarts(frame)).toEqual([`Restart ${name}`]);
  await press(await ask(line, name), 'Not now');
  expect(sent).toEqual([]);
  return line;
};

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
  Object.assign(T, { says: {}, limitsKeys: true, asksBots: true });
  T.said.clear();
});
afterEach(() => {
  resetChanges(); // cinder, still restarting from the test before, is offered no restart
  resetRestarts();
  registerTargets([]);
});

it('Model, a Bot that cannot answer with a plan there: asks first, then restarts cinder once, not atlas', async () => {
  await open('&settings=model', 'runsOld');
  const line = await offers(strings['model.membersOld'].replace('{{computer}}', 'cinder'));
  await press(await ask(line), 'Restart');
  expect(await screen.findByText(says('now.restarting'), undefined, slow)).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${cinder.id}/restart$`));
}, 60_000);

it('Keys that should only chat, the restart refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  T.limitsKeys = false;
  // Said only where it matters: one of the Bot's keys should only chat.
  T.says = { link: (all) => {
    const links = all as Record<string, { keys: { access: string }[] }>;
    const keys = Object.values(links).flatMap((l) => l?.keys ?? []).filter((k) => k.access === 'chat').slice(0, 1);
    return { ...links, [SCOUT]: { ...links[SCOUT], keys } };
  } };
  await open('&tab=link');
  const own = access['chat.agentOld'];
  await offers(own);
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await press(await ask(await placeOf(own)), 'Restart');
    const line = (await screen.findByText(`${own} ${words}`, undefined, slow)).parentElement!;
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts(document.body)).toEqual([]);
    await press(line, says('again'));
  }
  expect(sent).toHaveLength(2);
}, 60_000);

it('New key: the form says why a key cannot be limited to chat', async () => {
  T.limitsKeys = false;
  await open('&tab=link&drawer=key');
  const form = await screen.findByRole('dialog', undefined, slow);
  await offers(access['full.agentOld'], 'cinder', form);
}, 60_000);

it('Link, on an agent that cannot give one', async () => {
  const none: LinkOffer = { door: 'unsupported', suggestedLabel: 'scout', zone: '' };
  T.says = { link: (all) => ({ ...(all as object), [SCOUT]: null }), linkOffer: () => none };
  await open('&tab=link');
  await offers(strings['link.door.unsupported']);
}, 60_000);

it('Other Bots, on an agent whose Bots cannot ask others', async () => {
  T.asksBots = false;
  await open('&tab=link');
  await offers(peers['peers.capOff']);
}, 60_000);

it('Helpers, on an agent that cannot choose their model', async () => {
  const workers: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', follows: false };
  T.says = { view: (all) => { const views = all as Record<string, BotView>; return { ...views, [SCOUT]: { ...views[SCOUT], workers } }; } };
  await open('&settings=workers');
  await offers(strings['model.helperLegacy']);
}, 60_000);

it('a ready-made Bot is refused there: "Restart atlas", the computer it was to be made on', async () => {
  await show('/bots/ready/hoody/site-guard?drawer=add', 'readyAgentOld');
  await userEvent.type(await screen.findByRole('textbox', { name: /^Which website/ }, slow), 'shop.example');
  const form = screen.getByRole('dialog');
  await press(form, strings['newBot.create']);
  await offers(ready['add.why.agentOld'].replace('{{computer}}', 'atlas'), 'atlas', form);
}, 60_000);
