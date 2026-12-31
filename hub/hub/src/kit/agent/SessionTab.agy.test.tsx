// SessionTab (Details → Session) for an Antigravity chat: the model switch offers only the Antigravity models the computer's agent
// lists (GET /acp/agents `antigravity.models`), never the Hoody catalogue, sends the Antigravity id once at the press,
// and the effort offers only Antigravity's own levels. Claude Code's tab is SessionTab.test.tsx.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import type { Target } from '@core';
import { SessionTab } from './SessionTab';
import { forgetApprovalAttempts } from './useApproval';
import { forgetLiveAttempts } from './useLiveSession';
import { forgetFieldAttempts } from './useAgentSettings';
import strings from './SessionTab.strings.en.json';
import levelStrings from './ThinkLevel.strings.en.json';

type Settled = { ok: true; body: unknown } | { ok: false; err: { kind: 'failed'; code: string; status: number; retryAfter: null; details: Record<string, never> } };
const W = vi.hoisted(() => ({
  row: {} as Record<string, unknown>,
  acp: null as null | Record<string, unknown>,
  acpFail: false,
  sent: [] as string[],
  /** A fresh chat: the agent's summary never carries delegated_model, so a switch never shows in the read. */
  fresh: false,
  /** The model the switch's answer names (default: the one sent). */
  receipt: undefined as string | undefined,
}));

vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  const ok = (body: unknown): Promise<Settled> => Promise.resolve({ ok: true, body });
  const fail = (code: string, status: number): Promise<Settled> => Promise.resolve({ ok: false, err: { kind: 'failed', code, status, retryAfter: null, details: {} } });
  const session = () => ok({ session: { ...W.row } });
  const fakeAgent = {
    session,
    approval: () => ok({ mode: 'default', locked: false, revision: 0, yolo: false }),
    setEffort: (_id: string, e: string) => {
      W.sent.push(`effort=${e}`);
      W.row.effort = e;
      return ok({ status: 'ok' });
    },
    setVerbosity: () => ok({ status: 'ok' }),
    setYolo: () => ok({ status: 'ok' }),
    acp: () => (W.acpFail ? fail('boom', 500) : W.acp ? ok(W.acp) : fail('unknown_agent', 404)),
  };
  const fakeLive: CoreMod.agent.LiveApi = {
    session,
    setModel: (_id, m) => {
      W.sent.push(`model=${m}`);
      if (!W.fresh) W.row.delegated_model = m;
      return ok({ status: 'ok', model: W.receipt ?? m, persisted: true, scope: 'session' }) as never;
    },
    setAgent: () => ok({ status: 'ok' }) as never,
  };
  const fakeApproval: CoreMod.agent.ApprovalApi = {
    approval: () => ok({ mode: 'default', locked: false, revision: 0, yolo: false }),
    setMode: () => ok({ status: 'ok' }) as never,
    setYolo: () => ok({ status: 'ok' }) as never,
  };
  return {
    ...real,
    agent: { ...real.agent, agentApi: () => fakeAgent as never, liveApi: () => fakeLive, approvalApi: () => fakeApproval },
    providers: {
      ...real.providers,
      providersApi: () => ({
        // The list's own read of the computer.
        providers: () => ok({ providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: 'ready', via: 'included', methods: [] } }] }),
        models: () => ok({ models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }] }),
        model: () => ok({ model: { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' } }),
        auth: () => ok({ auth: { ready: true } }),
        catalogue: () => ok(real.providers.catalogue({
          providers: { providers: [{ id: 'hoody-ai', display_name: 'Hoody AI', status: { state: 'ready' } }] },
          models: { models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }] },
          ready: { models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }] },
        })),
      }),
    },
  };
});

const TARGET = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'srv' } } as unknown as Target;
const S = strings as Record<string, string>;
const T = levelStrings as Record<string, string>;
const AGY_ACP = {
  status: 'ok',
  report: { agents: [{ name: 'claude', enabled: true, startable: true }, { name: 'antigravity', installed: true, enabled: true, startable: true }] },
  claude_code: { models: [{ id: 'sonnet', label: 'Sonnet' }], efforts: ['low', 'high', 'max'] },
  antigravity: { models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }, { id: 'gemini-3-flash', display_name: 'Gemini 3 Flash' }], efforts: ['low', 'medium', 'high', 'xhigh'], tier: null, quota: null, importable: false },
};

beforeEach(() => {
  W.row = { id: 's1', backend_kind: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-3-pro', model: '', agent: 'general', verbosity: 'normal', effort: 'high', state: 'idle', cwd: '/home/u', dir_scope: 'home', realm: 'global' };
  W.acp = AGY_ACP;
  W.acpFail = false;
  W.sent = [];
  W.fresh = false;
  W.receipt = undefined;
  forgetApprovalAttempts();
  forgetLiveAttempts();
  forgetFieldAttempts();
});

const view = () => render(<SessionTab realmId="r-work" target={TARGET} session="s1" computer="atlas" claudeCode />);
const field = (label: string) => screen.getByRole('button', { name: new RegExp(label) });
/** The open list of models, once the computer's own are read. */
const openModels = async () => {
  await userEvent.click(field(S['st.model']!));
  const list = await screen.findByRole('dialog');
  await within(list).findByRole('option', { name: /Gemini 3 Flash/ });
  return list;
};
const levelsOf = (list: HTMLElement) => within(list).getByRole('group', { name: T['tl.title'] });

describe('Details → Session: an Antigravity chat', () => {
  it('offers only the Antigravity models the computer lists, and sends the picked id once from its next turn', async () => {
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    expect(field(S['st.model']!)).toHaveTextContent('Gemini 3 Pro');
    const list = await openModels();
    expect(within(list).getAllByRole('option')).toHaveLength(2);
    expect(within(list).getByRole('option', { name: /Gemini 3 Pro/ })).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: /Hoody Free|Sonnet/ })).toBeNull();
    await userEvent.click(screen.getByRole('option', { name: /Gemini 3 Flash/ }));
    await waitFor(() => expect(screen.getByText(S['st.saved']!)).toBeInTheDocument());
    expect(W.sent).toEqual(['model=gemini-3-flash']);
    expect(screen.getByText(S['st.nextTurn']!)).toBeInTheDocument();
    expect(screen.getByText(S['st.backend.antigravity']!)).toBeInTheDocument();
  });

  it('its effort offers Antigravity\'s own levels only (never max) and sends the one picked', async () => {
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    const levels = levelsOf(await openModels());
    expect(within(levels).getAllByRole('button').map((b) => b.textContent)).toEqual([T['tl.default'], T['tl.low'], T['tl.medium'], T['tl.high'], T['tl.xhigh']]);
    await userEvent.click(within(levels).getByRole('button', { name: T['tl.xhigh'] }));
    await waitFor(() => expect(W.sent).toEqual(['effort=xhigh']));
  });

  it('a chat on Antigravity\'s default names it, and the list still offers the models to switch to', async () => {
    W.row = { ...W.row, delegated_model: undefined };
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    expect(field(S['st.model']!)).toHaveTextContent(S['st.agyDefault']!);
  });

  it('no models listed yet: the words say the chat keeps its model, and nothing is sent', async () => {
    W.acp = { ...AGY_ACP, antigravity: { ...AGY_ACP.antigravity, models: null } };
    view();
    await waitFor(() => expect(screen.getByText(S['st.modelAgyNone']!)).toBeInTheDocument());
    expect(field(S['st.model']!)).toHaveTextContent('gemini-3-pro');
    expect(W.sent).toEqual([]);
  });

  it('a chat created with an effort keeps it (its create fixed it, and that wins over a live change): shown, never offered', async () => {
    W.row = { ...W.row, effort: 'high', model_settings: { thinking: { type: 'enabled', effort: 'high' } } };
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    expect(field(S['st.effort']!)).toBeDisabled();
    expect(field(S['st.effort']!)).toHaveTextContent(S['st.effort.high']!);
    expect(screen.getByText(S['st.effortFixed']!)).toBeInTheDocument();
    await userEvent.click(field(S['st.effort']!));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(W.sent).toEqual([]);
  });

  it('a fresh chat (no turn yet) never claims Antigravity\'s default: its model is unknown', async () => {
    W.row = { ...W.row, delegated_model: undefined, started: false };
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    expect(field(S['st.model']!)).not.toHaveTextContent(S['st.agyDefault']!);
    expect(field(S['st.model']!)).toHaveTextContent(S['st.unknown']!);
  });

  it('on a fresh chat the switch\'s own answer naming the model sent confirms it (the read has no model to show)', async () => {
    W.row = { ...W.row, delegated_model: undefined, started: false };
    W.fresh = true;
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    await openModels();
    await userEvent.click(screen.getByRole('option', { name: /Gemini 3 Flash/ }));
    await waitFor(() => expect(screen.getByText(S['st.saved']!)).toBeInTheDocument());
    expect(W.sent).toEqual(['model=gemini-3-flash']);
  });

  it('an answer naming another model confirms nothing', async () => {
    W.row = { ...W.row, delegated_model: undefined, started: false };
    W.fresh = true;
    W.receipt = 'gemini-3-pro';
    view();
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    await openModels();
    await userEvent.click(screen.getByRole('option', { name: /Gemini 3 Flash/ }));
    await waitFor(() => expect(W.sent).toEqual(['model=gemini-3-flash']));
    await waitFor(() => expect(screen.getByRole('button', { name: /Check again/ })).toBeInTheDocument());
    expect(screen.queryByText(S['st.saved']!)).toBeNull();
  });

  it('models not read yet: Try again reads the list again, and the models it brings are offered', async () => {
    W.acp = { ...AGY_ACP, antigravity: { ...AGY_ACP.antigravity, models: null } };
    view();
    await waitFor(() => expect(screen.getByText(S['st.modelAgyNone']!)).toBeInTheDocument());
    W.acp = AGY_ACP;
    await userEvent.click(screen.getByRole('button', { name: S['st.modelClaudeRetry'] }));
    await waitFor(() => expect(field(S['st.model']!)).not.toBeDisabled());
    expect(within(await openModels()).getAllByRole('option')).toHaveLength(2);
  });

  it('an unreadable answer says so and offers Try again', async () => {
    W.acpFail = true;
    view();
    await waitFor(() => expect(screen.getByText(S['st.modelAgyUnread']!)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: S['st.modelClaudeRetry'] })).toBeInTheDocument();
    expect(W.sent).toEqual([]);
  });
});
