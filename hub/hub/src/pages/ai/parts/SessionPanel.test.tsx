// SessionPanel: the kit's Session tab on this page's data. The tab itself is tested in kit/agent/SessionTab.test.tsx; this
// pins what the page gives it: the agents of the chat's own realm, a failed read as null, still reading as absent, the Claude Code
// flag and the way to set a provider up, and no ensemble flag.
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Target } from '@core';
import type { ConversationSource } from '@kit';
import { links } from '../links';
import { SessionPanel } from './SessionPanel';

const R = vi.hoisted(() => ({ page: { realm: 'r-own', deciding: false }, pinned: null as string | null }));
vi.mock('../aiRealm', () => ({ useAiRealm: () => R.page }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useRealms: () => ({ selected: 'all', pinned: R.pinned, rows: null }) }));
const seen = vi.hoisted(() => ({ own: null as Record<string, unknown> | null, went: [] as string[], props: null as Record<string, unknown> | null, asked: [] as Array<{ target: unknown; realm: string }>, names: undefined as string[] | null | undefined }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useGo: () => (to: string) => { seen.went.push(to); }, SessionTab: (p: Record<string, unknown>) => { seen.props = p; return null; } }));
vi.mock('./ChatSettings', () => ({ ChatSettings: (p: Record<string, unknown>) => { seen.own = p; return null; } }));
vi.mock('./sessionAgents', () => ({ useSessionAgents: (target: unknown, realm: string) => { seen.asked.push({ target, realm }); return { names: seen.names }; } }));

const TARGET = { project: { id: 'p1' }, container: { id: 'c1' } } as unknown as Target;
const panel = () => render(<SessionPanel target={TARGET} onTop session="s1" computer="atlas" realm="Personal" realmId="r-own" />);

beforeEach(() => { R.page = { realm: 'r-own', deciding: false }; R.pinned = null; seen.own = null; seen.went = []; seen.props = null; seen.asked = []; seen.names = undefined; });

describe('SessionPanel', () => {
  it('gives the tab the chat, its computer and realm names, the realm\'s wire id (the key of an unproven change), the Claude Code flag and a way to set a provider up, and no ensemble flag', () => {
    seen.names = ['general'];
    panel();
    expect(seen.props).toMatchObject({ target: TARGET, session: 's1', computer: 'atlas', realm: 'Personal', realmId: 'r-own', claudeCode: true });
    expect(typeof seen.props!.onSetup).toBe('function');
    expect('fusion' in seen.props!).toBe(false);
  });
  it('a provider that needs setting up leads to Models & keys at its key step; Claude Code to its own section', () => {
    panel();
    const setUp = seen.props!.onSetup as (m: { providerId: string }) => void;
    setUp({ providerId: 'openai' });
    setUp({ providerId: 'claude-code' });
    expect(seen.went).toEqual([links.connect('openai'), links.section('claude')]);
  });
  it('reads the agents of the chat\'s own realm on its computer', () => {
    panel();
    expect(seen.asked).toEqual([{ target: TARGET, realm: 'r-own' }]);
  });
  it('offers the names read', () => {
    seen.names = ['general', 'reviewer'];
    panel();
    expect(seen.props!.agents).toEqual(['general', 'reviewer']);
  });
  it('a failed read is null (cannot be changed here, says why)', () => {
    seen.names = null;
    panel();
    expect(seen.props!.agents).toBeNull();
  });
  it('a first read still running offers nothing yet', () => {
    panel();
    expect('agents' in seen.props!).toBe(false);
  });
});

describe('SessionPanel and a chat asleep on the computer', () => {
  it('gives the tab the chat\'s capability table, and draws it again when the chat\'s facts move (asleep → awake)', () => {
    let asleep = true;
    const subs = new Set<() => void>();
    let snap = { n: 0 };
    const source = {
      subscribe: (fn: () => void) => { subs.add(fn); return () => subs.delete(fn); },
      snapshot: () => snap,
      can: (a: string) => (asleep && a === 'setModel' ? { ok: false, reason: 'asleep' } : { ok: true }),
    } as unknown as ConversationSource;
    render(<SessionPanel target={TARGET} onTop session="s1" computer="atlas" realm="Personal" realmId="r-own" source={source} />);
    const chat = () => seen.props!.chat as { can(a: string): { ok: boolean; reason?: string } };
    expect(chat().can('setModel')).toEqual({ ok: false, reason: 'asleep' });
    const before = seen.props;
    asleep = false;
    act(() => { snap = { n: 1 }; subs.forEach((f) => f()); });
    expect(seen.props).not.toBe(before);
    expect(chat().can('setModel')).toEqual({ ok: true });
  });
  it('inside the tab (its declared extra slot), the chat\'s own review and helpers settings: the open chat, its computer and its realm\'s wire id', () => {
    const snap = {};
    const source = { subscribe: () => () => {}, snapshot: () => snap, can: () => ({ ok: true }) } as unknown as ConversationSource;
    render(<SessionPanel target={TARGET} onTop session="s1" computer="atlas" realm="Personal" realmId="r-own" source={source} />);
    const extra = seen.props!.extra as { props: Record<string, unknown> } | undefined;
    expect(extra?.props).toMatchObject({ target: TARGET, session: 's1', realm: 'r-own', source });
  });
  it('without a source the tab gets no table (it reads the chat itself, as before), and the chat\'s own settings are not drawn', () => {
    panel();
    expect('extra' in seen.props!).toBe(false);
    expect('chat' in seen.props!).toBe(false);
  });
});

describe('SessionPanel: New agent under the agent picker', () => {
  const REALM = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const offer = (realmId: string, onTop = true) => {
    render(<SessionPanel target={TARGET} onTop={onTop} session="s1" computer="atlas" realm="Personal" realmId={realmId} />);
    return seen.props!.onNewAgent as (() => void) | undefined;
  };
  it('a chat on another computer than the top bar\'s: no New agent, no provider setup (those pages act on the top bar\'s computer)', () => {
    expect(offer('r-own', false)).toBeUndefined();
    expect(seen.props!.onSetup).toBeUndefined();
    expect(seen.props!.onProviders).toBeUndefined();
    expect(seen.props!.onNewChat).toBeUndefined();
    // Its rows still connect a provider: they do it on the chat's own computer.
    expect(seen.props!.modelRows).toBe(true);
    // A model that needs setup says to pick the chat's computer first (the AI page sets up the top bar's).
    expect(seen.props!.setupElsewhere).toBe('atlas');
    // Its own reads and switches stay: the chat's target and realm.
    expect(seen.props).toMatchObject({ target: TARGET, session: 's1', realmId: 'r-own' });
  });
  it('a chat on the top bar\'s computer: provider setup leads to Models & keys', () => {
    offer('r-own');
    expect(typeof seen.props!.onSetup).toBe('function');
    expect('setupElsewhere' in seen.props!).toBe(false);
    (seen.props!.onProviders as () => void)();
    (seen.props!.onNewChat as () => void)();
    expect(seen.went).toEqual([links.connect(), links.newChat]);
  });
  it('the Agents page reads the chat\'s realm: New agent opens its New agent drawer there, no realm switch', () => {
    offer('r-own')!();
    expect(seen.went).toEqual([links.newAgent]);
  });
  it('a Global chat where the page reads Global: the same, no switch', () => {
    R.page = { realm: 'global', deciding: false };
    offer('global')!();
    expect(seen.went).toEqual(['/ai/agents?new=1']);
  });
  it('the page reads another realm: the link takes the chat\'s realm along', () => {
    R.page = { realm: 'all', deciding: false };
    offer(REALM)!();
    expect(seen.went).toEqual([`/ai/agents?new=1&open_realm=${REALM}`]);
  });
  it('no link can name the chat\'s realm (a Global chat the page would read as a realm or has not decided yet, a pinned session): not offered', () => {
    R.page = { realm: REALM, deciding: false };
    expect(offer('global')).toBeUndefined();
    R.page = { realm: 'global', deciding: true };
    expect(offer('global')).toBeUndefined();
    R.page = { realm: 'all', deciding: false };
    R.pinned = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    expect(offer(REALM)).toBeUndefined();
  });
  it('while the page has not decided, a chat in a realm still goes there by naming it', () => {
    R.page = { realm: REALM, deciding: true };
    offer(REALM)!();
    expect(seen.went).toEqual([`/ai/agents?new=1&open_realm=${REALM}`]);
  });
});
