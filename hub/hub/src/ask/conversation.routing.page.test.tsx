// The routing rule, end to end: a chat of another computer than the top bar's, opened on the AI page through the real provider's
// path (openActive: the registry, its pinned engine, the engine's IO built for the computer the chat resolved to; only the
// browser's attachment and approver leases stubbed, as in conversation.page.test.tsx), sends
// every operation of the chat to THAT computer, never the top bar's. Two computers hold a session with the same id and different
// transcripts. In fixture mode the registry gives each computer its own scripted agent (registry.ts fakeFor, stamped with
// withFixtureDest for the computer it plays): each records what reached it. Every call the page makes through core's transport
// is recorded with its target too. The top bar shows atlas; the chat is cedar's. Lives under ask/ (it needs the engine's IO seam).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';

// The engine's approver handle is a stub (a default-mode chat needs none), as in conversation.page.test.tsx.
vi.mock('@kit/agent/approver-live', () => ({
  approvers: () => ({
    open: () => ({ sid: null, setStrict: () => undefined, mintTicket: () => null, decide: () => null, close: () => undefined }),
    state: () => ({ phase: 'none' }), subscribe: () => () => undefined, stamp: () => 0, noteEpoch: () => undefined,
  }),
  resetApproversForTests: () => undefined,
}));
/** Each computer's scripted agents (by the container id the registry stamped on them), and what a test sets on one at birth. */
const cfg = vi.hoisted(() => ({
  byId: new Map<string, any[]>(),
  over: new Map<string, Record<string, unknown>>(),
  cedarScript: 'approval' as 'approval' | 'working' | 'done',
}));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    withFixtureDest: <T extends object>(io: T, container: string): T => {
      cfg.byId.set(container, [...(cfg.byId.get(container) ?? []), io]);
      const o = cfg.over.get(container);
      if (o) Object.assign((io as any).o, o);
      return real.withFixtureDest(io, container);
    },
  };
});

import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, installFixtureChats, queryClient, reply } from '@core';
import { installTransport, transport, type CallMeta, type Transport } from '@core/transport';
import { provideActiveConversations, type ShellData } from '@kit';
import { ShellDataProvider } from '@shell/context';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@app/fixtures';
import { askActiveConversations, liveDeps, openActive, type ActiveDeps } from './active';
import { resetRegistryForTests } from './registry';
import AiTab from '../pages/ai/tab';
import { chatRules, chatWorld, type ChatWorld } from '../pages/ai/parts/fixtures.chats';
import { openMore } from '@kit/agent/slim/openMore.testing';
import kc from '@kit/agent/Conversation.strings.en.json';
import sv from '@kit/agent/SessionView.strings.en.json';
import mode from '@kit/agent/ApprovalMode.strings.en.json';
import conv from '../pages/ai/parts/Conversation.strings.en.json';
import { resetAttemptsForTests } from '@kit/agent/convComposer';

const atlas = fixtureWorld.computers[0]!;
const cedar = fixtureWorld.computer('cedar');
const handleOf = (c: { id: string; name: string }) => `${c.name}.${c.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-shared';
const ATLAS_ASK = 'Atlas only: tidy the logs';
const CEDAR_ASK = 'Cedar only: deploy the release';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
/** What a computer's agent is asked to change (never a read). */
const WRITES = new Set(['turn', 'command', 'interrupt', 'stop', 'confirm', 'answer', 'yolo', 'cancel', 'cancelTask', 'start', 'attach', 'create', 'withdraw', 'replaceLogin']);

// Both computers' agents hold the session SID, each with its own one turn: atlas's answered, cedar's as the test sets it.
installFixtureChats((id) => (id === cedar.id ? [{ id: SID, ask: CEDAR_ASK, script: cfg.cedarScript }] : id === atlas.id ? [{ id: SID, ask: ATLAS_ASK, script: 'done' }] : []));
/** The lists' world: atlas lists SID under its own title; cedar lists only SID, under cedar's (waiting when its turn does). */
function world(): ChatWorld {
  const w = chatWorld();
  const now = new Date().toISOString();
  return {
    ...w,
    sessions: [...w.sessions, { id: SID, first_message: ATLAS_ASK, last_request_at: now }],
    elsewhere: { [cedar.id]: [{ id: SID, realm: PERSONAL, first_message: CEDAR_ASK, last_request_at: now, state: cfg.cedarScript === 'working' ? 'running' : 'idle' }] },
    elsewhereGates: cfg.cedarScript === 'approval' ? { [cedar.id]: [{ session_id: SID, realm: PERSONAL }] } : {},
  };
}

afterEach(() => {
  cleanup(); resetAttemptsForTests(); provideActiveConversations(null); resetRegistryForTests(); queryClient.clear(); installTransport(null);
  cfg.byId.clear(); cfg.over.clear(); cfg.cedarScript = 'approval';
});

/** The provider pages reach (ask/active.ts askActiveConversations: the registry's openRef, its pinned engine and IO, the active
 *  adapter), with the two browser prerequisites a test DOM cannot hold stubbed as conversation.page.test.tsx does: the attachment
 *  lease is held and no approver lease is asked. Everything that picks the computer is the real one. */
const routed = {
  ...askActiveConversations,
  open(account: string, ref: Parameters<typeof askActiveConversations.open>[1], at: Parameters<typeof askActiveConversations.open>[2]) {
    if (!account) return null;
    const deps: ActiveDeps = {
      ...liveDeps(),
      approvers: { state: () => ({ phase: 'none' }), subscribe: () => () => undefined } as any,
      leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
    };
    const a = openActive(account, ref, at ?? undefined, () => ({ computer: at?.name || ref.computer, realm: ref.realm }), deps);
    return a ? { source: a, release: () => a.release() } : null;
  },
};

const logOf = (c: { id: string }): Array<[string, unknown[]]> => (cfg.byId.get(c.id) ?? []).flatMap((a) => a.log as Array<[string, unknown[]]>);
const writesOf = (c: { id: string }) => logOf(c).filter(([m]) => WRITES.has(m));
/** Anything of the chat (its session id) that reached atlas's agent. */
const chatOnAtlas = () => logOf(atlas).filter(([, a]) => a[0] === SID);

/** The AI page on the chat's link (cedar's), with the top bar on atlas; every transport call recorded with its target.
 *  cedar's agent runs unless `cedarAgent` says otherwise (the fixture world lists cedar stopped). */
async function openCedarChat(calls: CallMeta[] = [], cedarAgent: Record<string, unknown> = { computerStatus: 'running' }) {
  cfg.over.set(cedar.id, cedarAgent);
  bootFixtureCore({ rules: [
    ...chatRules({ world: world() }),
    reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })),
    // The chat's approvals as the page reads them (useApproval, keyed by the chat's computer), and Allow everything's switch.
    reply(agent.agentRoutes.approval, () => answers.ok({ mode: 'default', locked: false, revision: 1, yolo: false })),
    reply(agent.agentRoutes.yolo, () => answers.ok({ yolo: true })),
  ] });
  const inner = transport();
  installTransport({
    fixture: true,
    hoody: (m, u, b, o, meta) => { calls.push(meta); return inner.hoody(m, u, b, o, meta); },
    fetch: (u, i, meta) => { calls.push(meta); return inner.fetch(u, i, meta); },
    ...(inner.socket ? { socket: (u: string, p: readonly string[], meta: CallMeta, on: Parameters<NonNullable<Transport['socket']>>[3]) => { calls.push(meta); return inner.socket!(u, p, meta, on); } } : {}),
  });
  provideActiveConversations(routed);
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [`/ai/c/${SID}?computer=${handleOf(cedar)}&realm=${PERSONAL}`] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main></ShellDataProvider>);
    await router.load();
  });
  return router;
}
const log = () => within(screen.getByRole('log'));
const SLOW = { timeout: 8000 };
const cardOnCedar = () => screen.findByRole('heading', { level: 3, name: `${kc['agent.act.bash']} on cedar?` }, SLOW);
/** The card's Allow once, once the chat may decide (the card draws while the engine still reads the chat's state: disabled then). */
const allowOnce = async () => {
  const b = () => screen.getByRole('button', { name: new RegExp(kc['agent.allowOnce']) });
  await waitFor(() => expect(b()).toBeEnabled(), SLOW);
  return b();
};

describe('a chat of another computer, on the real provider: every operation reaches that computer', () => {
  it('opens cedar\'s transcript (the same id on atlas says something else); nothing of the chat is asked of atlas', async () => {
    cfg.cedarScript = 'done';
    const calls: CallMeta[] = [];
    await openCedarChat(calls);
    await waitFor(() => expect(log().getAllByText(CEDAR_ASK).length).toBeGreaterThan(0), SLOW);
    expect(log().queryByText(ATLAS_ASK)).toBeNull();
    expect(logOf(cedar).some(([, a]) => a[0] === SID)).toBe(true);
    expect(chatOnAtlas()).toEqual([]);
    // The page's own reads of the chat (its row, its usage) went to cedar.
    const ofChat = calls.filter((m) => m.path.includes(`/sessions/${SID}`));
    expect(ofChat.length).toBeGreaterThan(0);
    for (const m of ofChat) {
      expect(m.target?.container.id).toBe(cedar.id);
      expect(m.target?.project.id).toBe(cedar.project_id);
    }
  }, 30_000);

  it('Allow once on cedar\'s approval: the card names cedar; the decision reaches cedar\'s session once; atlas is asked nothing', async () => {
    await openCedarChat();
    await cardOnCedar();
    await act(async () => { fireEvent.click(await allowOnce()); });
    await waitFor(() => expect(writesOf(cedar).filter(([m]) => m === 'confirm')).toHaveLength(1), SLOW);
    expect(writesOf(cedar).find(([m]) => m === 'confirm')![1][0]).toBe(SID);
    expect(writesOf(atlas)).toEqual([]);
    expect(chatOnAtlas()).toEqual([]);
  }, 30_000);

  it('Allow everything: its confirm names cedar, and the switch reaches cedar\'s session; atlas is asked nothing', async () => {
    const calls: CallMeta[] = [];
    await openCedarChat(calls);
    await cardOnCedar();
    await allowOnce();
    act(() => openMore());
    const all = () => screen.getByRole('button', { name: mode['am.card.all'] });
    await waitFor(() => expect(all()).toBeEnabled(), SLOW);
    await act(async () => { fireEvent.click(all()); });
    await waitFor(() => expect(screen.getByText(mode['am.confirmBody'].replace('{{computer}}', 'cedar'))).toBeInTheDocument(), SLOW);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: mode['am.confirmGo'] })); });
    // The switch goes through the engine's agent or core's yolo route: either way to cedar's session, never atlas's.
    const viaCore = () => calls.filter((m) => m.route === agent.agentRoutes.yolo);
    await waitFor(() => expect(writesOf(cedar).some(([m, a]) => m === 'yolo' && a[0] === SID) || viaCore().length > 0).toBe(true), SLOW);
    for (const m of viaCore()) {
      expect(m.target?.container.id).toBe(cedar.id);
      expect(m.path).toContain(`/sessions/${SID}`);
    }
    expect(writesOf(atlas)).toEqual([]);
    expect(chatOnAtlas()).toEqual([]);
  }, 30_000);

  it('Stop on cedar\'s running turn: it reaches cedar\'s session at once (no confirm); atlas is asked nothing', async () => {
    cfg.cedarScript = 'working';
    await openCedarChat();
    const stop = await screen.findByRole('button', { name: sv['sv.work.stopName'] }, SLOW);
    await act(async () => { fireEvent.click(stop); });
    const stops = () => writesOf(cedar).filter(([m]) => m === 'cancel' || m === 'stop' || m === 'interrupt');
    await waitFor(() => expect(stops().length).toBeGreaterThan(0), SLOW);
    expect(stops().every(([, a]) => a[0] === SID)).toBe(true);
    expect(writesOf(atlas)).toEqual([]);
    expect(chatOnAtlas()).toEqual([]);
  }, 30_000);

  it('Send: the message reaches cedar\'s session once; atlas is asked nothing', async () => {
    cfg.cedarScript = 'done';
    await openCedarChat();
    const box = () => screen.getByRole('textbox', { name: conv['conv.composerOn'].replace('{{computer}}', 'cedar') }) as HTMLTextAreaElement;
    await waitFor(() => expect(screen.getByRole('button', { name: kc['agent.send'] })).toBeInTheDocument(), SLOW);
    fireEvent.change(box(), { target: { value: 'Now check the disk' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: kc['agent.send'] })); });
    const sent = () => writesOf(cedar).filter(([m, a]) => (m === 'turn' || m === 'command') && a[1] === 'Now check the disk');
    await waitFor(() => expect(sent()).toHaveLength(1), SLOW);
    expect(sent()[0]![1][0]).toBe(SID);
    expect(writesOf(atlas)).toEqual([]);
    expect(chatOnAtlas()).toEqual([]);
  }, 30_000);

  it('a stopped cedar: Start names cedar and reaches cedar by its id; atlas is never started', async () => {
    cfg.cedarScript = 'done';
    await openCedarChat([], { computerStatus: 'stopped', health: 'lost' });
    const start = await screen.findByRole('button', { name: conv['conv.at.start'].replace('{{computer}}', 'cedar') }, SLOW);
    await act(async () => { fireEvent.click(start); });
    await waitFor(() => expect(writesOf(cedar).filter(([m]) => m === 'start')).toHaveLength(1), SLOW);
    expect(writesOf(cedar).find(([m]) => m === 'start')![1][0]).toBe(cedar.id);
    // The band moves on to starting (the engine heard its own Start through the page's source).
    await waitFor(() => expect(screen.getByText(conv['conv.at.starting'].replace('{{computer}}', 'cedar'))).toBeInTheDocument(), SLOW);
    expect(writesOf(atlas)).toEqual([]);
  }, 30_000);

  it('cedar\'s agent does not answer: Try again (through the page\'s source) reads cedar again, and the chat comes back; atlas is asked nothing', async () => {
    cfg.cedarScript = 'done';
    await openCedarChat([], { computerStatus: 'running', health: 'lost' });
    const again = await screen.findByRole('button', { name: conv['conv.at.retry'] }, SLOW);
    expect(screen.getByText(conv['conv.at.unreachable'].replace('{{computer}}', 'cedar'))).toBeInTheDocument();
    const checks = () => logOf(cedar).filter(([m]) => m === 'health').length;
    const before = checks();
    for (const a of cfg.byId.get(cedar.id) ?? []) a.o.health = 'ok';
    await act(async () => { fireEvent.click(again); });
    await waitFor(() => expect(checks()).toBeGreaterThan(before), SLOW);
    await waitFor(() => expect(screen.queryByText(conv['conv.at.unreachable'].replace('{{computer}}', 'cedar'))).toBeNull(), SLOW);
    expect(writesOf(atlas)).toEqual([]);
    expect(chatOnAtlas()).toEqual([]);
  }, 30_000);

  it('the pause state shown for the chat is cedar\'s: its read goes to cedar', async () => {
    cfg.cedarScript = 'done';
    const calls: CallMeta[] = [];
    await openCedarChat(calls);
    await waitFor(() => expect(log().getAllByText(CEDAR_ASK).length).toBeGreaterThan(0), SLOW);
    await waitFor(() => expect(calls.some((m) => m.route === agent.pauseRoutes.get && m.target?.container.id === cedar.id)).toBe(true), SLOW);
  }, 30_000);
});
