// Settings > Your own programs: what counts for programs that call the Bot. The MCP hints switch (agent mcp_hints): shown only when the Bot read carries the setting
// (an older agent does not: no switch, and Behaviour's save never sends it); a change makes the form dirty and Save sends it.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, settle } from '@core/test/env';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, ModelRow, SavedSettings, SettingsPatch, Workers } from './data';
import type { SettingsSection } from './logic';
import { registerTargets, viewOf } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const llmOnly: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' };
const botAt = (extra: Partial<BotView> = {}): BotView =>
  ({
    key: `c1~${R1}~chief`, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: 'Be brief.', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers: llmOnly, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
    ...extra,
  }) as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
let outcome = 'idle';
let refusal: { code: string; details: { field: string } } | undefined;
/** The Bot is read again: the drawer gets the new view. */
let read: (b: BotView) => void = () => undefined;
const answerWith = async (answer?: number) => ({ outcome: 'done' as const, data: answer !== undefined ? { revision: answer } : undefined });
const rules = { run: async (v: Sent) => { sent.push(v); return answerWith(); }, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;
const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
let models: ModelRow[] = [];
function Host({ first, answer, section: from = 'behaviour' }: { first: BotView; answer?: number; section?: SettingsSection }) {
  const [bot, setBot] = useState<BotView>(first);
  read = setBot;
  const [section, setSection] = useState<SettingsSection>(from);
  const change = {
    run: async (v: Sent) => { sent.push(v); return answerWith(answer); },
    outcome, data: undefined, code: refusal?.code, details: refusal?.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<SavedSettings, Sent>;
  return <SettingsDrawer section={section} onSection={setSection} onClose={() => undefined} bot={bot} models={models} computers={[]} save={change} saveRules={rules as never} />;
}
async function host(first: BotView, answer?: number, section?: SettingsSection): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host first={first} answer={answer} section={section} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  sent = [];
  outcome = 'idle';
  refusal = undefined;
  models = [];
  registerTargets([]);   // module state: a test that registers computers must not change the next one's
});

describe('Settings: MCP hints', () => {
  const sw = () => screen.queryByRole('switch', { name: 'Tell connected apps what is waiting' });
  const save = () => screen.getByRole('button', { name: /^Save/ });
  it('an older agent (no mcp_hints in the read): no switch, and a Behaviour save sends no mcp_hints', async () => {
    await host(botAt({ name: 'Chief' }));
    expect(sw()).toBeNull();
    await userEvent.clear(screen.getByRole('textbox', { name: strings['behaviour.name'] }));
    await userEvent.type(screen.getByRole('textbox', { name: strings['behaviour.name'] }), 'Boss');
    await userEvent.click(save());
    await flush();
    expect(sent).toHaveLength(1);
    expect('mcp_hints' in (sent[0]?.patch ?? {})).toBe(false);
  });
  it('on by default: turning it off makes the form dirty and Save sends mcp_hints false', async () => {
    await host(botAt({ mcpHints: true }), undefined, 'advanced');
    expect(sw()).toBeChecked();
    expect(screen.getByText(strings['behaviour.mcpHintsOn'])).toBeInTheDocument();
    await userEvent.click(sw()!);
    expect(sw()).not.toBeChecked();
    expect(screen.getByText(strings['behaviour.mcpHintsOff'])).toBeInTheDocument();
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch.mcp_hints).toBe(false);
  });
  it('off: one press turns it back on, and Save sends true', async () => {
    await host(botAt({ mcpHints: false }), undefined, 'advanced');
    expect(sw()).not.toBeChecked();
    await userEvent.click(sw()!);
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch.mcp_hints).toBe(true);
  });
});

describe('Settings: for your own programs', () => {
  const wait = () => screen.queryByRole('textbox', { name: strings['program.wait'] });
  const live = () => screen.getByRole('textbox', { name: strings['program.live'] });
  const async = () => screen.getByRole('switch', { name: strings['program.async'] });
  const save = () => screen.getByRole('button', { name: /^Save/ });
  const type = async (field: HTMLElement, text: string) => {
    await userEvent.clear(field);
    await userEvent.type(field, text);
    await userEvent.tab();
    await flush();
  };
  const programs = { waitSeconds: 30, realtimeMaxItems: 200, realtimeUsed: 12 };

  it('a Behaviour save sends nothing of them, also while one is edited here', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await type(wait()!, '45');
    await userEvent.click(within(screen.getByRole('navigation', { name: strings['settings.rail'] })).getByRole('button', { name: new RegExp(`^${strings['behaviour.title']}`) }));
    await type(screen.getByRole('textbox', { name: strings['behaviour.name'] }), 'Boss');
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toMatchObject({ name: 'Boss' });
    expect(sent[0]?.patch).not.toHaveProperty('wait_seconds');
  });
  it('an agent that reports none of them: only the way to connect one', async () => {
    await host(botAt(), undefined, 'advanced');
    expect(screen.getByRole('group', { name: strings['program.group'] })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: strings['program.title'] })).toBeNull();
  });
  it('the seconds alone are sent when only they changed', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await type(wait()!, '45');
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ wait_seconds: 45 });
  });
  it('answering at once takes the seconds away and sends async alone', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await userEvent.click(async());
    expect(wait()).toBeNull();
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ async: true });
  });
  it('the most messages never goes below those taken, which the row names', async () => {
    await host(botAt(programs), undefined, 'advanced');
    expect(live()).toHaveAccessibleDescription(strings['program.liveHelp'].replace('{{used}}', '12'));
    await type(live(), '5');
    expect(live()).toHaveValue('5');
    expect(live()).toHaveAttribute('aria-invalid', 'true');
    await userEvent.click(save());
    await flush();
    expect(sent).toHaveLength(0);
    await type(live(), '12');
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch.realtime_max_items).toBe(12);
  });
  it('a read without the count, or with null, leaves it unknown; a count of none stays 0', () => {
    const used = (realtime_items: Record<string, unknown>) => viewOf({ realtime_items }, 'k').realtimeUsed;
    expect(used({ max: 200 })).toBeUndefined();
    expect(used({ max: 200, used: null })).toBeUndefined();
    expect(used({ max: 200, used: 0 })).toBe(0);
    expect(used({ max: 200, used: 12 })).toBe(12);
  });
  it('a count the agent has not read yet is not shown as none', async () => {
    await host(botAt({ ...programs, realtimeUsed: undefined }), undefined, 'advanced');
    expect(live()).toHaveAccessibleDescription(strings['program.liveHelpUnread']);
  });
  it('after a save the Bot is read again: a read with the same values says nothing', async () => {
    await host(botAt(programs), 7, 'advanced');
    await type(wait()!, '45');
    await userEvent.click(save());
    await flush();
    await act(async () => read(botAt({ ...programs, waitSeconds: 45, guardrailRevision: 7 })));
    expect(wait()).toHaveValue('45');
    expect(screen.queryByText(strings['program.differs'])).toBeNull();
  });
  it('after a save the read values are shown, and where they differ from the sent ones the group says so until the next change', async () => {
    await host(botAt(programs), 7, 'advanced');
    await type(wait()!, '45');
    await userEvent.click(save());
    await flush();
    await act(async () => read(botAt({ ...programs, guardrailRevision: 6, role: 'an older read' })));
    expect(wait()).toHaveValue('45');
    await act(async () => read(botAt({ ...programs, guardrailRevision: 7 })));
    expect(wait()).toHaveValue('30');
    expect(screen.getByText(strings['program.differs'])).toBeVisible();
    await type(wait()!, '20');
    expect(screen.queryByText(strings['program.differs'])).toBeNull();
  });
  it('a refused number is named at its field, and the typed value stays', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await type(live(), '100');
    outcome = 'failed';
    refusal = { code: 'bad_request', details: { field: 'realtime_max_items' } };
    await userEvent.click(save());
    await flush();
    await act(async () => read(botAt(programs)));
    expect(live()).toHaveAccessibleDescription(expect.stringContaining(strings['program.refused']));
    expect(live()).toHaveValue('100');
  });
  it('a lost answer: the footer says it may have gone through and offers the check, and the typed value stays', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await type(wait()!, '45');
    outcome = 'pending';
    await userEvent.click(save());
    await flush();
    await act(async () => read(botAt(programs)));
    expect(screen.getAllByText(/may have gone through/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Check again/ })).toBeVisible();
    expect(wait()).toHaveValue('45');
  });
  it('an emptied number keeps Save off and says so at its field', async () => {
    await host(botAt(programs), undefined, 'advanced');
    await type(wait()!, '{Backspace}');
    expect(screen.getByText(strings['program.number'])).toBeVisible();
    expect(save()).toBeDisabled();
  });
});
