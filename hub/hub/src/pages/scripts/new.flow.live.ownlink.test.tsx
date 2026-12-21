// Vitest (New script, the whole flow): sharing turned on in this tab is spent only by this tab's own first send. Where another
// tab made the draft live (borealis, /private in folder 2, its sharing off), this tab asks for no link and says so; the
// receipt names the computer the record went live on, and Open opens that script in its own folder. An idea that a Check
// finds already there asks for none, and points to its Overview. Done, then the browser's Back, shows the first link again
// and asks for no second one; a Cancel mid-deploy, then Back, asks for none at all. A reloaded draft made live (its sharing
// choice is never stored) says the link may not be made and points to the Overview, never that none was made. The mocks are new.flow.live.test.tsx's.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Records from './new/records';

type R = { outcome: string; data?: unknown; code?: string };
const io = vi.hoisted(() => ({
  writes: [] as Array<{ compId: string; path: string }>,
  aliases: [] as Array<{ compId: string; target: string; alias?: string; exec: number }>,
  aliasAnswer: { outcome: 'done' } as R,
  inst: [] as Array<{ name: string; path: string }>,
  instAnswer: { outcome: 'done', data: { path: 'note.ts' } } as R,
  // Runs once just before this tab's reservation is taken: another tab wins the draft first.
  beforeBegin: null as null | (() => Promise<void>),
}));

vi.mock('./new/records', async (orig) => {
  const real = await orig<typeof Records>();
  return { ...real, beginDeploy: async (...a: Parameters<typeof real.beginDeploy>) => { const f = io.beforeBegin; io.beforeBegin = null; if (f) await f(); return real.beginDeploy(...a); } };
});

vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1'), fx.comp(fx.BOREALIS, 'borealis', 'b.00b2', 'n2')]),
    useScriptsTarget: () => (fx.shown.id ? fx.targetOf(fx.shown.id) : null),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBoundSends: (b: { target: { container: { id: string } } } | null) => {
      const at = b ? { compId: b.target.container.id } : {};
      return {
        shown: true,
        validate: async () => ({ outcome: 'done', data: { publishable: true, results: { dependencies: {} } } }),
        resolve: async () => ({ outcome: 'done', data: { matched: false } }),
        write: async (v: object) => { io.writes.push({ ...v, ...at } as never); return { outcome: 'done', data: { revision: 'r1' } }; },
        instantiate: async (v: object) => { io.inst.push({ ...v, ...at } as never); return io.instAnswer; },
        exists: async () => true,
        heldOf: async () => undefined,
        heldAt: async () => [],
        release: async () => true,
        clock: async () => 1000,
        settle: async () => ({ state: 'done', revision: 'r1' }),
      };
    },
    useAliasCreate: () => ({ mutateAsync: async (v: never) => { io.aliases.push(v); return io.aliasAnswer; } }),
  };
});

import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { BOREALIS, clearScriptStore, shown, targetOf } from './new/flowfix';
import { beginDeploy, finishDeploy, openRecord, readDraftRecord, rebindRecord } from './new/records';
import type { DraftRecord } from '@core';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const loc = (r: { router: { state: { location: { pathname: string; searchStr: string } } } }) => r.router.state.location.pathname + r.router.state.location.searchStr;
const codeBox = () => screen.getByRole('textbox', { name: strings['new.code'] }) as HTMLTextAreaElement;
const btn = (key: keyof typeof strings) => screen.getByRole('button', { name: strings[key] });
const fill = (key: keyof typeof strings, v: Record<string, string>) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{{${k}}}`, x), strings[key] as string);
const ATLAS_ID = 'c0a7150000000000000000a1';
const pause = () => new Promise((z) => setTimeout(z, 150));

beforeEach(async () => {
  vi.useRealTimers();
  clearDrafts(); mintDraft('aaaaaaaaaa');
  shown.id = ATLAS_ID;
  io.beforeBegin = null;
  await clearScriptStore();
  io.writes.length = 0;
  io.aliases.length = 0;
  io.inst.length = 0;
  io.aliasAnswer = { outcome: 'done' };
  io.instAnswer = { outcome: 'done', data: { path: 'note.ts' } };
});

/** The write way up to Make it live, sharing on, at `address`. */
async function writeToLive(address: string) {
  const user = userEvent.setup();
  const r = await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa' });
  await user.click(await screen.findByRole('button', { name: new RegExp(strings['flow.what.writeCard']) }, SLOW));
  const box = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
  await user.clear(box);
  await user.type(box, address);
  await user.click(screen.getByRole('switch', { name: strings['link.also'] }));
  await user.click(btn('flow.continue'));
  await waitFor(() => expect(loc(r)).toMatch(/step=write/));
  await user.clear(codeBox());
  await user.type(codeBox(), 'export default () => new Response("notes");');
  await user.click(btn('flow.continue'));
  await screen.findByText(strings['flow.check.ready'], undefined, SLOW);
  await user.click(btn('flow.continue'));
  await waitFor(() => expect(loc(r)).toMatch(/step=live/));
  return { r, user };
}

describe('New script flow: the public link follows this tab\'s own send', () => {
  it('another tab made it live on borealis at /private in folder 2: no link, the receipt names borealis, Open opens it there', async () => {
    const { r, user } = await writeToLive('/notes');
    io.beforeBegin = async () => {
      const open = readDraftRecord('aaaaaaaaaa') as DraftRecord;
      const moved = await rebindRecord(open, { target: { ...targetOf(BOREALIS), container: { id: BOREALIS, server_name: 'n2' } }, realm: 'global', owner: 'fp1', exec: 2 } as never);
      expect(moved.ok).toBe(true);
      const now = readDraftRecord('aaaaaaaaaa') as DraftRecord;
      const m = await beginDeploy(now, { kind: 'write', path: 'default/2/private.ts', opId: 'f'.repeat(32), sentAfter: 1000, attempt: now.current });
      if (m.ok) await finishDeploy(m.record);
    };
    await user.click(btn('flow.live.go'));
    // The record is borealis's: with borealis shown, the receipt shows.
    shown.id = BOREALIS;
    expect(await screen.findByText(strings['flow.live.done'], undefined, SLOW)).toBeTruthy();
    expect(io.writes).toHaveLength(0);
    expect(screen.getByText(fill('flow.live.madeAt', { route: '/private', computer: 'borealis' }))).toBeTruthy();
    await pause();
    expect(io.aliases).toEqual([]);
    expect(screen.getByText(strings['flow.live.linkNotHere'])).toBeTruthy();
    // Open the script: borealis's script, its Overview, in its own folder.
    await user.click(btn('flow.live.open'));
    await waitFor(() => expect(loc(r)).toMatch(/^\/scripts\?sel=/));
    expect(decodeURIComponent(loc(r))).toContain('b.00b2~private.ts');
    expect(loc(r)).toMatch(/[?&]tab=overview(&|$)/);
    expect(loc(r)).toMatch(/[?&]exec=2(&|$)/);
  });

  it('an idea held on its send (it may be there already): a Check that finds it makes it live, asks for no link, and says why', async () => {
    io.instAnswer = { outcome: 'pending', code: 'script_exists' };
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa?idea=kv-note' });
    await screen.findByRole('radio', { name: new RegExp(strings['idea.kv-note']) }, SLOW);
    await user.click(btn('flow.continue'));
    const box = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
    await user.clear(box);
    await user.type(box, '/note');
    await user.click(screen.getByRole('switch', { name: strings['link.also'] }));
    await user.click(btn('flow.continue'));
    await waitFor(() => expect(loc(r)).toMatch(/step=check/));
    await user.click(btn('flow.continue'));
    await waitFor(() => expect(loc(r)).toMatch(/step=live/));
    await user.click(btn('flow.live.go'));
    await screen.findByText(strings['flow.live.held.title'], undefined, SLOW);
    await user.click(btn('flow.live.act.checkAgain'));
    expect(await screen.findByText(strings['flow.live.done'], undefined, SLOW)).toBeTruthy();
    expect(io.inst).toHaveLength(1);
    await pause();
    expect(io.aliases).toEqual([]);
    expect(screen.getByText(strings['flow.live.linkNotHereIdea'])).toBeTruthy();
  });

  it('Done, then the browser\'s Back: the receipt comes back with the first link, and no second link is asked for', async () => {
    const LINK = 'https://quiet-river-k3x9.links.example.test';
    io.aliasAnswer = { outcome: 'done', data: { url: LINK } };
    const { r, user } = await writeToLive('/notes');
    await user.click(btn('flow.live.go'));
    expect(await screen.findByText(strings['flow.live.linkMade'], undefined, SLOW)).toBeTruthy();
    expect(io.aliases).toHaveLength(1);
    expect(io.aliases[0]).toMatchObject({ compId: ATLAS_ID, target: '/notes', exec: 1 });
    await user.click(btn('flow.live.finish'));
    await waitFor(() => expect(loc(r)).toMatch(/^\/scripts\?sel=/));
    r.router.history.back();
    expect(await screen.findByText(strings['flow.live.done'], undefined, SLOW)).toBeTruthy();
    await pause();
    expect(io.aliases).toHaveLength(1);
    expect(screen.getByText(strings['flow.live.linkMade'])).toBeTruthy();
  });

  it('Cancel while the deploy is out, the deploy answers, then the browser\'s Back: no link, then or on the receipt', async () => {
    const { r, user } = await writeToLive('/notes');
    let open = () => undefined as void;
    const held = new Promise<void>((z) => { open = z; });
    io.beforeBegin = () => held;
    await user.click(btn('flow.live.go'));
    await user.click(btn('new.cancel'));
    // The leave guard may ask first: the person leaves.
    const leave = await screen.findByRole('button', { name: strings['flow.leave.go'] }, { timeout: 3000 }).catch(() => null);
    if (leave) await user.click(leave);
    await waitFor(() => expect(loc(r)).toMatch(/^\/scripts(\?|$)/));
    open();
    await waitFor(() => expect(io.writes).toHaveLength(1));
    await pause();
    expect(io.aliases).toEqual([]);
    r.router.history.back();
    expect(await screen.findByText(strings['flow.live.done'], undefined, SLOW)).toBeTruthy();
    await pause();
    expect(io.aliases).toEqual([]);
  });

  // A reload loses the page's memory: whether the page before it made a link, was still making one or made none, this page
  // holds no ask for the draft (here: a draft this page never sent). The receipt never says no: it points to the Overview.
  it('a reload of a draft made live, its link made, pending or never asked: the receipt says it may not be made, never no', async () => {
    // The record is the signed-in account's: the page is shown first, then the record is made, then the draft's URL opens.
    const r = await renderPage(page, { state: 'many', path: '/scripts' });
    await screen.findByRole('heading', { level: 1 }, SLOW);
    const HOME = { target: { project: { id: '6a0000000000000000000001' }, container: { id: ATLAS_ID } }, realm: 'global', owner: 'fp1', exec: 1 };
    const o = await openRecord('cccccccccc', 'write', HOME as never);
    if (!o.ok) throw new Error('no record');
    const m = await beginDeploy(o.record, { kind: 'write', path: 'default/1/notes.ts', opId: 'c'.repeat(32), sentAfter: 1000, attempt: 0 });
    if (!m.ok) throw new Error('not reserved');
    await finishDeploy(m.record);
    await act(async () => { r.router.history.push('/scripts/new/cccccccccc'); });
    expect(await screen.findByText(strings['flow.live.done'], undefined, SLOW)).toBeTruthy();
    expect(screen.getByText(strings['flow.live.linkTitle'])).toBeTruthy();
    expect(screen.queryByText(strings['flow.live.linkNotHere'])).toBeNull();
    expect(screen.getByText(strings['flow.live.linkUnknown'])).toBeTruthy();
    expect(io.aliases).toEqual([]);
  });
});
