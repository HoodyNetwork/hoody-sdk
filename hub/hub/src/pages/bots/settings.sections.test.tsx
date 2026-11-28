// Vitest: Settings keeps each section's edits to its own Save. The drawer's close guard counts an edit in any
// section (closing from Model warns about Behaviour edits), while a section's Save is offered only for that section's own edits:
// an untouched section never sends because another one is dirty.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle } from '@core/test/env';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, SavedSettings, SettingsPatch } from './data';
import { registerTargets } from './data';
import type { SettingsSection } from './logic';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const bot = {
  key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
  provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
  pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
  guardrailRevision: 1, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
  speech: { enabled: false, ready: null, why: null, config: null }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' }, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
} as unknown as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
const change = (): Change<SavedSettings, Sent> =>
  ({ run: async (v: Sent) => { sent.push(v); return { outcome: 'done' }; }, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined }) as unknown as Change<SavedSettings, Sent>;
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

let go: (s: SettingsSection) => void = () => undefined;
let closed = 0;
function Host() {
  const [section, setSection] = useState<SettingsSection | undefined>('behaviour');
  go = setSection;
  const save = useState(change)[0];
  return <SettingsDrawer section={section} onSection={setSection} onClose={() => { closed++; }} bot={bot} models={[]} computers={[]} save={save} saveRules={rules as never} />;
}
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};

beforeEach(async () => {
  boot({ realm: R1 });
  queryClient.clear();
  sent = [];
  closed = 0;
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(() => ({ status: 200, body: { data: {} } }));
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
  const name = screen.getByRole('textbox', { name: strings['behaviour.name'] });
  await userEvent.type(name, ' 2');
});
afterEach(() => cleanup());

describe('Settings sections and their own Save', () => {
  it('an untouched section cannot submit because Behaviour is dirty', async () => {
    await act(async () => go('voice'));
    await flush();
    const save = screen.getByRole('button', { name: /^Save/ });
    expect(save.hasAttribute('disabled') || save.getAttribute('aria-disabled') === 'true').toBe(true);
    await userEvent.click(save).catch(() => undefined);
    expect(sent).toEqual([]);
  });

  it('closing from Model warns about the Behaviour edits', async () => {
    await act(async () => go('model'));
    await flush();
    await userEvent.keyboard('{Escape}');
    await flush();
    // The kit's close guard (kit strings drawer.discardAsk).
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(closed).toBe(0);
  });

  it('Behaviour still saves its own edit', async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await flush();
    expect(sent[0]?.patch).toMatchObject({ name: 'Chief 2' });
  });
});
