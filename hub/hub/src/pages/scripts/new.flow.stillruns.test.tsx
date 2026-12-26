// Vitest (New script): a build that takes long, or that the person left, is followed until it ends. A read that ran out of its time
// while the turn goes on shows the build running; coming back to the draft looks by itself; a draft moved to another computer keeps
// reading, stopping and ending its build on the computer where it began.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type B = { target: { container: { id: string } } };
type Answer = { outcome: string; data?: { reply: string }; code?: string };
type Read = { on: string; away: boolean; running?: () => void; end: (a: Answer | null) => void };
const io = vi.hoisted(() => ({ starts: [] as string[], ends: new Map<number, (a: Answer) => void>(), reads: [] as Read[], cancels: [] as string[], discards: [] as string[] }));

vi.mock('./new/record', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useBuildRun: () => null }));
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const id = (b: B) => b.target.container.id;
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1'), fx.comp(fx.BOREALIS, 'borealis', 'b.00b2', 'n2')]),
    useScriptsTarget: () => fx.targetOf(fx.shown.id),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBuildApi: () => ({
      start: (b: B, _d: string, n: number) => { io.starts.push(`${id(b)}#${n}`); return new Promise((res) => io.ends.set(n, res)); },
      check: (b: B, _d: string, _n: number, o?: { away?: boolean; running?: () => void }) => new Promise((end) => { io.reads.push({ on: id(b), away: o?.away === true, running: o?.running, end }); }),
      cancel: async (b: B, _d: string, n: number, o?: { away?: boolean }) => { io.cancels.push(`${id(b)}#${n}${o?.away ? ' away' : ''}`); return true; },
      discard: async (b: B, _d: string, n: number) => { io.discards.push(`${id(b)}#${n}`); return 'ok'; },
    }),
    useBoundSends: () => ({ shown: true, validate: async () => ({ outcome: 'done', data: { publishable: true, results: { dependencies: {} } } }) }),
    storedBuildReads: { state: async () => ({}), replay: async () => 'unreadable', receipt: async () => null, transcript: async () => null, session: async () => 'unreadable' },
  };
});

import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { ATLAS, BOREALIS, clearScriptStore, shown } from './new/flowfix';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const ID = 'aaaaaaaaaa';
const REPLY = 'Summary: Counts the sign-ups.\n```ts\nexport default () => new Response("42");\n```\n';
const DONE: Answer = { outcome: 'done', data: { reply: REPLY } };
const RUNS: Answer = { outcome: 'pending', code: 'TURN_RUNNING' };
const say = (key: keyof typeof strings, vars: Record<string, string> = {}) => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{{${k}}}`, v), strings[key] as string);
const btn = (key: keyof typeof strings) => screen.findByRole('button', { name: strings[key] }, SLOW);
const sees = (text: string) => screen.findByText(text, undefined, SLOW);
const run = async (f: () => void) => { await act(async () => { f(); }); };
const readNow = (n: number) => waitFor(() => expect(io.reads).toHaveLength(n), SLOW);

async function toBuild() {
  const user = userEvent.setup();
  const r = await renderPage(page, { state: 'many', path: `/scripts/new/${ID}` });
  const at = (step: string) => waitFor(() => expect(r.router.state.location.searchStr).toMatch(new RegExp(`step=${step}`)), SLOW);
  await user.type(await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW), 'Count sign-ups');
  await user.click(await btn('flow.continue'));
  await at('where');
  const address = screen.getByRole('textbox', { name: strings['new.address'] });
  await user.clear(address);
  await user.type(address, '/signups');
  await user.click(await btn('flow.where.build'));
  await at('build');
  await waitFor(() => expect(io.starts).toEqual([`${ATLAS}#1`]), SLOW);
  return { r, user, at };
}
/** Leaves the draft for the list of scripts, then opens its Build step again. */
async function leaveAndReturn({ r, user }: Awaited<ReturnType<typeof toBuild>>) {
  await run(() => { void r.router.navigate({ href: '/scripts' } as never); });
  // The stand-in cannot read the stored prompt back, so the page asks before it goes; the draft stays in this tab.
  await user.click(await btn('flow.leave.go'));
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/scripts'), SLOW);
  await run(() => { void r.router.navigate({ href: `/scripts/new/${ID}?step=build` } as never); });
}

beforeEach(async () => {
  clearDrafts(); mintDraft(ID); await clearScriptStore();
  shown.id = ATLAS;
  io.starts.length = 0; io.reads.length = 0; io.cancels.length = 0; io.discards.length = 0; io.ends.clear();
});

describe('a build that takes longer than one read waits', () => {
  it('stays shown as running with Stop, and its script arrives without a press', async () => {
    await toBuild();
    await run(() => io.ends.get(1)?.(RUNS));
    await readNow(1);
    expect(screen.getAllByText(strings['flow.built.running']).length).toBeGreaterThan(0);
    expect(await btn('flow.built.stop')).toBeTruthy();
    expect(screen.queryByText(say('flow.built.unknown', { computer: 'atlas' }))).toBeNull();
    // Another whole read passes: the page reads on.
    await run(() => io.reads[0]!.end(RUNS));
    await readNow(2);
    await run(() => io.reads[1]!.end(DONE));
    expect(await sees(strings['flow.built.ready'])).toBeTruthy();
    expect(io.starts).toHaveLength(1);
  });
});

describe('coming back to a build', () => {
  it('that still runs: the page looks by itself, says so, then shows it running', async () => {
    const o = await toBuild();
    await leaveAndReturn(o);
    await readNow(1);
    expect(await sees(strings['flow.built.reading'])).toBeTruthy();
    const again = await btn('flow.built.checkAgain');
    expect((again as HTMLButtonElement).disabled || again.getAttribute('aria-disabled') === 'true' || again.getAttribute('aria-busy') === 'true').toBe(true);
    await run(() => io.reads[0]!.running?.());
    expect((await screen.findAllByText(strings['flow.built.running'], undefined, SLOW)).length).toBeGreaterThan(0);
    await run(() => io.reads[0]!.end(DONE));
    expect(await sees(strings['flow.built.ready'])).toBeTruthy();
  });

  it('whose answer reaches the page that was left and this one at once: this one takes it, and names no other tab', async () => {
    const o = await toBuild();
    await leaveAndReturn(o);
    await readNow(1);
    await run(() => { io.ends.get(1)?.(DONE); io.reads[0]!.end(DONE); });
    expect(await sees(strings['flow.built.ready'])).toBeTruthy();
    await o.user.click(await btn('flow.built.seeCode'));
    expect((await screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['new.code'] }, SLOW)).value).toContain('42');
  });

  it('that cannot be read: it says that it can\'t tell, and Check again looks once more', async () => {
    const o = await toBuild();
    await leaveAndReturn(o);
    await readNow(1);
    await run(() => io.reads[0]!.end(null));
    expect(await sees(say('flow.built.unknown', { computer: 'atlas' }))).toBeTruthy();
    expect(io.reads).toHaveLength(1);
    await o.user.click(await btn('flow.built.checkAgain'));
    await readNow(2);
  });

  it('that had ended, its script changed by the person since: the changes stay and nothing is asked', async () => {
    const o = await toBuild();
    await run(() => io.ends.get(1)?.(DONE));
    await o.user.click(await btn('flow.built.checkIt'));
    await o.at('check');
    await o.user.click(screen.getByRole('button', { name: new RegExp(strings['flow.built.seeCode']) }));
    const box = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['new.code'] }, SLOW);
    if (box.readOnly) await o.user.click(await btn('flow.check.edit'));
    const edit = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['new.code'] }, SLOW);
    await o.user.clear(edit);
    await o.user.type(edit, 'export default () => new Response("43 mine");');
    await leaveAndReturn(o);
    await readNow(1);
    await run(() => io.reads[0]!.end(DONE));
    expect(await sees(strings['flow.built.ready'])).toBeTruthy();
    expect(screen.queryByText(strings['flow.built.own'])).toBeNull();
    await o.user.click(await btn('flow.built.seeCode'));
    expect((await screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['new.code'] }, SLOW)).value).toContain('43 mine');
  });
});

describe('a draft moved to another computer while its build runs', () => {
  async function moved() {
    const o = await toBuild();
    await run(() => { shown.id = BOREALIS; });
    await run(() => io.ends.get(1)?.({ outcome: 'pending', code: 'NOT_SHOWN' }));
    await o.user.click(await screen.findByRole('button', { name: say('flow.pause.use', { name: 'borealis' }) }, SLOW));
    await readNow(1);
    return o;
  }

  it('is read where it runs, by itself, and names that computer', async () => {
    const o = await moved();
    expect(io.reads[0]).toMatchObject({ on: ATLAS, away: true });
    await run(() => io.reads[0]!.end(null));
    expect(await sees(say('flow.built.unknown', { computer: 'atlas' }))).toBeTruthy();
    await o.user.click(await btn('flow.built.checkAgain'));
    await readNow(2);
    await run(() => io.reads[1]!.running?.());
    await o.user.click(await btn('flow.built.stop'));
    await waitFor(() => expect(io.cancels).toEqual([`${ATLAS}#1 away`]));
  });

  it('a new build starts on the new computer, and the old one is stopped and ended where it runs', async () => {
    const o = await moved();
    await run(() => io.reads[0]!.end(null));
    await o.user.click(await btn('flow.built.again'));
    await o.user.click(await btn('flow.built.replaceGo'));
    await waitFor(() => expect(io.starts).toEqual([`${ATLAS}#1`, `${BOREALIS}#2`]), SLOW);
    expect(io.cancels).toEqual([`${ATLAS}#1 away`]);
    expect(io.discards).toEqual([`${ATLAS}#1`]);
    // From now on the build is the new computer's.
    await run(() => io.ends.get(2)?.(RUNS));
    await readNow(2);
    expect(io.reads[1]).toMatchObject({ on: BOREALIS, away: false });
  });

  it('back at the first computer, its build is looked at again by itself', async () => {
    await toBuild();
    await run(() => { shown.id = BOREALIS; });
    await run(() => io.ends.get(1)?.({ outcome: 'pending', code: 'NOT_SHOWN' }));
    expect(io.reads).toHaveLength(0);
    await run(() => { shown.id = ATLAS; });
    await readNow(1);
    expect(io.reads[0]).toMatchObject({ on: ATLAS, away: false });
  });
});
