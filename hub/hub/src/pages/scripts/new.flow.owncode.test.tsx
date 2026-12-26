// Vitest (New script): code the person typed is never replaced by a build's script without a question. A build that ends while they
// write their own keeps both and asks which one to go on with; a first build over their code asks before it starts.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { outcome: string; data?: { reply: string }; code?: string };
const io = vi.hoisted(() => ({ starts: [] as number[], ends: new Map<number, (a: Answer) => void>(), check: null as Answer | null }));

vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1')]),
    useScriptsTarget: () => fx.targetOf(fx.ATLAS),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBuildApi: () => ({
      start: (_b: unknown, _d: string, n: number) => { io.starts.push(n); return new Promise((res) => io.ends.set(n, res)); },
      check: async () => io.check,
      cancel: async () => true,
      discard: async () => 'ok',
    }),
    useBoundSends: () => ({ shown: true, validate: async () => ({ outcome: 'done', data: { publishable: true, results: { dependencies: {} } } }) }),
    storedBuildReads: { state: async () => ({}), replay: async () => 'unreadable', receipt: async () => null, transcript: async () => null, session: async () => 'unreadable' },
  };
});

import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { clearScriptStore } from './new/flowfix';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const MINE = 'export default () => new Response("mine");';
const REPLY = 'Summary: Counts the sign-ups.\n```ts\nexport default () => new Response("42");\n```\n';
const btn = (key: keyof typeof strings) => screen.getByRole('button', { name: strings[key] });
const card = (key: 'flow.what.writeCard' | 'flow.what.aiCard') => screen.findByRole('button', { name: new RegExp(`^${strings[key]}`) }, SLOW);
const back = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /^Back/ }));
const end = async (n: number, a: Answer = { outcome: 'done', data: { reply: REPLY } }) => { await act(async () => { io.ends.get(n)?.(a); }); };
const editor = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['new.code'] }, SLOW);
const off = (el: HTMLElement) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';

async function open() {
  const user = userEvent.setup();
  const r = await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa' });
  const at = (step: string) => waitFor(() => expect(r.router.state.location.searchStr).toMatch(new RegExp(`step=${step}`)), SLOW);
  return { user, at };
}
type Open = Awaited<ReturnType<typeof open>>;
const fillAddress = async (user: Open['user']) => {
  const address = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
  await user.clear(address);
  await user.type(address, '/signups');
};
/** Describes the script and starts the build. */
async function build({ user, at }: Open) {
  await user.type(await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW), 'Count sign-ups');
  await user.click(btn('flow.continue'));
  await at('where');
  await fillAddress(user);
  await user.click(btn('flow.where.build'));
}
/** From the first step: Write it myself, then types their own code. */
async function writeMine({ user, at }: Open) {
  await user.click(await card('flow.what.writeCard'));
  await at('where');
  await fillAddress(user);
  await user.click(btn('flow.continue'));
  await at('write');
  const box = await editor();
  await user.clear(box);
  await user.type(box, MINE);
  expect(box).toHaveValue(MINE);
}
/** A build runs, the person goes back and writes their own code, then the build ends. */
async function builtMeanwhile(answer?: Answer) {
  const o = await open();
  await build(o);
  await o.at('build');
  await waitFor(() => expect(io.starts).toEqual([1]));
  await back(o.user);
  await o.at('where');
  await back(o.user);
  await writeMine(o);
  await end(1, answer);
  return o;
}
/** Back to the first step and forward again on the assistant's way, to its Build step. */
async function toBuildStep({ user, at }: Open) {
  await back(user);
  await at('where');
  await back(user);
  await user.click(await card('flow.what.aiCard'));
  await user.click(btn('flow.continue'));
  await at('where');
  await user.click(btn('flow.where.build'));
  await at('build');
}

beforeEach(async () => { clearDrafts(); mintDraft('aaaaaaaaaa'); await clearScriptStore(); io.starts.length = 0; io.ends.clear(); io.check = null; });

describe('a build that ends while the person writes their own code', () => {
  it('leaves their code as it is', async () => {
    await builtMeanwhile();
    expect(await editor()).toHaveValue(MINE);
  });

  it('on the Build step both are there, and nothing goes on until one is chosen; the assistant\'s script replaces theirs only then', async () => {
    const o = await builtMeanwhile();
    await toBuildStep(o);
    expect(await screen.findByText(strings['flow.built.own'], undefined, SLOW)).toBeTruthy();
    expect(screen.getByText('Counts the sign-ups.')).toBeTruthy();
    expect(off(btn('flow.built.checkIt'))).toBe(true);
    expect(screen.queryByRole('button', { name: strings['flow.built.again'] })).toBeNull();
    // See the code shows the script the question is about.
    await o.user.click(btn('flow.built.seeCode'));
    expect((await editor()).value).toContain('42');
    await o.user.click(btn('flow.built.useBuilt'));
    await waitFor(() => expect(off(btn('flow.built.checkIt'))).toBe(false));
    expect(screen.queryByText(strings['flow.built.own'])).toBeNull();
    expect((await editor()).value).toContain('42');
    expect(io.starts).toEqual([1]);
  });

  it('Keep my code goes on with theirs', async () => {
    const o = await builtMeanwhile();
    await toBuildStep(o);
    await screen.findByText(strings['flow.built.own'], undefined, SLOW);
    await o.user.click(btn('flow.own.keep'));
    await o.at('write');
    expect(await editor()).toHaveValue(MINE);
  });

  it('Keep my code after the address changed: the way on is open, theirs was not built with it', async () => {
    const o = await builtMeanwhile();
    await back(o.user);
    await o.at('where');
    const address = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
    await o.user.clear(address);
    await o.user.type(address, '/other');
    await o.user.click(btn('flow.continue'));
    await o.at('write');
    await toBuildStep(o);
    await screen.findByText(strings['flow.built.own'], undefined, SLOW);
    await o.user.click(btn('flow.own.keep'));
    await o.at('write');
    await o.user.click(btn('flow.continue'));
    await o.at('check');
    await waitFor(() => expect(off(btn('flow.continue'))).toBe(false), SLOW);
  });

  it('Build again, then Keep waiting for the last build: their code stays, and its script is offered beside it', async () => {
    const o = await builtMeanwhile({ outcome: 'pending', code: 'TURN_UNKNOWN' });
    await toBuildStep(o);
    // The first press says that a new build replaces their code, the second asks for it.
    await o.user.click(btn('flow.built.again'));
    await o.user.click(btn('flow.built.again'));
    const ask = await screen.findByRole('alertdialog', { name: strings['flow.built.replaceTitle'] }, SLOW);
    await o.user.click(within(ask).getByRole('button', { name: strings['flow.built.replaceStay'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    io.check = { outcome: 'done', data: { reply: REPLY } };
    await o.user.click(btn('flow.built.checkAgain'));
    expect(await screen.findByText(strings['flow.built.own'], undefined, SLOW)).toBeTruthy();
    await o.user.click(btn('flow.own.keep'));
    await o.at('write');
    expect(await editor()).toHaveValue(MINE);
    expect(io.starts).toEqual([1]);
  });
});

describe('the first build over code the person wrote', () => {
  /** Their code, then the assistant's way after all, and Build it. */
  async function buildOverMine() {
    const o = await open();
    await writeMine(o);
    await back(o.user);
    await o.at('where');
    await back(o.user);
    await o.user.click(await card('flow.what.aiCard'));
    await build(o);
    return { o, ask: await screen.findByRole('alertdialog', { name: strings['flow.own.title'] }, SLOW) };
  }

  it('asks first; Keep my code starts nothing and keeps it', async () => {
    const { o, ask } = await buildOverMine();
    expect(io.starts).toEqual([]);
    await o.user.click(within(ask).getByRole('button', { name: strings['flow.own.keep'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(io.starts).toEqual([]);
    await back(o.user);
    await o.user.click(await card('flow.what.writeCard'));
    await o.at('where');
    await o.user.click(btn('flow.continue'));
    await o.at('write');
    expect(await editor()).toHaveValue(MINE);
  });

  it('Build it starts the build, and its script takes the place of their code', async () => {
    const { o, ask } = await buildOverMine();
    await o.user.click(within(ask).getByRole('button', { name: strings['flow.where.build'] }));
    await o.at('build');
    await waitFor(() => expect(io.starts).toEqual([1]));
    await end(1);
    await screen.findByText(strings['flow.built.ready'], undefined, SLOW);
    expect(screen.queryByText(strings['flow.built.own'])).toBeNull();
    await o.user.click(btn('flow.built.seeCode'));
    expect((await editor()).value).toContain('42');
  });

  it('a build that fails leaves their code', async () => {
    const { o, ask } = await buildOverMine();
    await o.user.click(within(ask).getByRole('button', { name: strings['flow.where.build'] }));
    await o.at('build');
    await waitFor(() => expect(io.starts).toEqual([1]));
    await end(1, { outcome: 'failed', code: 'TURN_FAILED' });
    await screen.findByText(strings['flow.built.failed'], undefined, SLOW);
    await o.user.click(btn('flow.built.writeMyself'));
    await o.at('write');
    expect(await editor()).toHaveValue(MINE);
  });
});
