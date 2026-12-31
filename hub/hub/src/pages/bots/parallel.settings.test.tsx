// Vitest on a live page: Settings > Helpers, "helpers inside a task". A choice says whether the helpers inside each task the Bot hands
// out run as the helper's agent says (unset), at the same time (auto) or one at a time (off), and a number how many at once (empty:
// the agent's own setting; 0: no limit).
// The save sends only what changed, fenced like the rest of the section; a refusal is told under the group from the field the agent names.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, settle } from '@core/test/env';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, SavedSettings, SettingsPatch, Workers } from './data';
import { registerTargets } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const unset: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', parallel: { mode: '', max: null } };
const botWith = (workers: Workers): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
  }) as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
let shown: { outcome: 'idle' | 'failed' | 'pending'; code?: string; details?: Record<string, unknown> } = { outcome: 'idle' };
const saveChange = (): Change<SavedSettings, Sent> =>
  ({
    run: async (v: Sent) => { sent.push(v); return { outcome: 'done' as const }; },
    outcome: shown.outcome, data: undefined, code: shown.code, details: shown.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<SavedSettings, Sent>;
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
async function show(bot: BotView): Promise<void> {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <SettingsDrawer section="workers" onSection={() => undefined} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={saveChange()} saveRules={rules as never} /> }),
    history: createMemoryHistory({ initialEntries: ['/bots'] }),
  });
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
  shown = { outcome: 'idle' };
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

const modeButton = () => screen.getByRole('button', { name: new RegExp(strings['workers.parallel.mode']) });
const queryMode = () => screen.queryByRole('button', { name: new RegExp(strings['workers.parallel.mode']) });
const pickMode = async (label: string) => {
  await userEvent.click(modeButton());
  await userEvent.click(await screen.findByRole('option', { name: label }));
  await flush();
};
const limit = () => screen.getByRole('button', { name: new RegExp(strings['workers.parallel.max']) });
const queryLimit = () => screen.queryByRole('button', { name: new RegExp(strings['workers.parallel.max']) });
const save = () => screen.getByRole('button', { name: /^Save/ });
const querySave = () => screen.queryByRole('button', { name: /^Save/ });
const setLimit = async (label: string) => {
  await userEvent.click(limit());
  await userEvent.click(await screen.findByRole('option', { name: label }));
  await flush();
};

// A drawer whose save answers as the test says (a refusal is a failed outcome after the press, as the page's change gives it).
function Host({ first, answer }: { first: BotView; answer: () => { outcome: 'done' | 'failed'; code?: string; details?: Record<string, unknown> } }) {
  const [shownNow, setShownNow] = useState<{ outcome: 'idle' | 'failed'; code?: string; details?: Record<string, unknown> }>({ outcome: 'idle' });
  const change = {
    run: async (v: Sent) => {
      sent.push(v);
      const r = answer();
      setShownNow(r.outcome === 'failed' ? { outcome: 'failed', code: r.code, details: r.details } : { outcome: 'idle' });
      return { outcome: r.outcome, code: r.code };
    },
    outcome: shownNow.outcome, data: undefined, code: shownNow.code, details: shownNow.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<SavedSettings, Sent>;
  return <SettingsDrawer section="workers" onSection={() => undefined} onClose={() => undefined} bot={first} models={[]} computers={[]} save={change} saveRules={rules as never} />;
}
async function host(first: BotView, answer: Parameters<typeof Host>[0]['answer']): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host first={first} answer={answer} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}

describe('the setting', () => {
  it('unset reads as the helper\'s agent deciding, with no limit of the Bot\'s own, and is nothing to save', async () => {
    await show(botWith(unset));
    expect(screen.getByRole('group', { name: strings['helpers.g.limits'] })).toBeInTheDocument();
    expect(modeButton()).toHaveTextContent(strings['workers.parallel.agent']);
    expect(limit()).toHaveTextContent(strings['workers.parallel.agent']);
    expect(querySave()).toBeNull();
  });

  it('one at a time sends off alone, fenced by the uid and revision the form read', async () => {
    await show(botWith(unset));
    await pickMode(strings['workers.parallel.off']);
    // One at a time: the limit is kept, unused, and not offered.
    expect(queryLimit()).toBeNull();
    await userEvent.click(save());
    await flush();
    expect(sent).toEqual([{ patch: { parallel_helpers: 'off' }, uid: 'u-chief', revision: 6 }]);
  });

  it('at the same time is sent as auto even from unset (an explicit choice over the helper\'s agent)', async () => {
    await show(botWith(unset));
    await pickMode(strings['workers.parallel.auto']);
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ parallel_helpers: 'auto' });
  });

  it('a set mode goes back to unset with null', async () => {
    await show(botWith({ ...unset, parallel: { mode: 'off', max: 3 } }));
    expect(modeButton().textContent).toContain(strings['workers.parallel.off']);
    await pickMode(strings['workers.parallel.agent']);
    expect(limit()).toHaveTextContent('3');
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ parallel_helpers: null });
  });

  it('a limit picked is sent as a number; "No limit" as 0; the agent\'s own setting as null', async () => {
    await show(botWith(unset));
    await setLimit('4');
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ max_parallel_helpers: 4 });
    cleanup();
    sent = [];
    await show(botWith(unset));
    await setLimit(strings['workers.parallel.max.none']);
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ max_parallel_helpers: 0 });
    cleanup();
    sent = [];
    await show(botWith({ ...unset, parallel: { mode: 'auto', max: 5 } }));
    await setLimit(strings['workers.parallel.agent']);
    await userEvent.click(save());
    await flush();
    expect(sent[0]?.patch).toEqual({ max_parallel_helpers: null });
  });

  it('the numbers go from 1 to 16; a held one outside them stays in the list', async () => {
    await show(botWith({ ...unset, parallel: { mode: 'auto', max: 40 } }));
    expect(limit()).toHaveTextContent('40');
    expect(querySave()).toBeNull();
    await userEvent.click(limit());
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([strings['workers.parallel.agent'], strings['workers.parallel.max.none'], ...Array.from({ length: 16 }, (_, i) => String(i + 1)), '40']);
  });

  it('the limit and the mode are described by their rows\' help', async () => {
    await show(botWith(unset));
    expect(limit()).toHaveAccessibleDescription(strings['workers.parallel.max.help']);
    expect(modeButton()).toHaveAccessibleDescription(strings['workers.parallel.applies']);
  });
});

describe('what the agent may not do', () => {
  it('a setting the Bot read does not carry is said, and cannot be changed', async () => {
    await show(botWith({ ...unset, parallel: undefined }));
    expect(screen.getByText(strings['workers.parallel.unknown'])).toBeInTheDocument();
    expect(queryMode()).toBeNull();
    expect(queryLimit()).toBeNull();
  });

  it('a refused limit is told at the field the agent named, never in its text, and the edit is kept', async () => {
    await host(botWith(unset), () => ({ outcome: 'failed', code: 'bad_request', details: { field: 'max_parallel_helpers' } }));
    await setLimit('2');
    await userEvent.click(save());
    await flush();
    expect(screen.getByText(strings['workers.refused.max_parallel_helpers'])).toBeVisible();
    expect(limit()).toHaveAccessibleDescription(expect.stringContaining(strings['workers.refused.max_parallel_helpers']));
    expect(limit()).toHaveTextContent('2');
  });
});
