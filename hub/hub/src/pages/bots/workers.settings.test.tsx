// Vitest on a live page: Settings > Helpers. One list says what the helpers run on; a second model beside it stands under "More for
// experts". The save sends only what changed, fenced by the Bot's uid and revision as the form read them, whoever else writes meanwhile.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, SavedSettings, SettingsPatch, Workers } from './data';
import { registerTargets } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const options = { model: '', thinking: '' as const, effort: '' as const };
/** An ordinary model only: the one of the AI page. */
const llmOnly: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options };
/** Claude first, and an ordinary model beside it. */
const claude: Workers = { known: true, backend: 'acp', allowed: ['llm', 'acp'], agent: 'claude', model: 'claude-sonnet-5-5', options };
/** The other way round: the ordinary model first, Claude beside it. */
const beside: Workers = { ...claude, backend: 'llm' };
/** Claude alone. */
const sole: Workers = { ...claude, allowed: ['acp'] };
const botWith = (workers: Workers, extra: Partial<BotView> = {}): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
    ...extra,
  }) as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
let shown: { outcome: 'idle' | 'failed' | 'stale' | 'pending'; code?: string; details?: Record<string, unknown> } = { outcome: 'idle' };
const saveChange = (): Change<SavedSettings, Sent> =>
  ({
    run: async (v: Sent) => { sent.push(v); return { outcome: 'done' as const }; },
    outcome: shown.outcome, data: undefined, code: shown.code, details: shown.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<SavedSettings, Sent>;
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

// The Bot's computer is signed in to Claude and offers two models.
const ACP = {
  report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', login_verified: true, enabled: true, startable: true }] },
  claude_code: { models: [{ id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' }, { id: 'claude-opus-5-5', label: 'Opus 5.5' }], aliases: [], efforts: ['low', 'high'] },
};
const serve = (c: Call): Reply => (/\/acp\/agents(\?|$)/.test(c.url) ? { status: 200, body: ACP } : { status: 200, body: { data: {} } });

const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
async function draw(page: () => React.ReactNode): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
const show = (bot: BotView): Promise<void> =>
  draw(() => <SettingsDrawer section="workers" onSection={() => undefined} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={saveChange()} saveRules={rules as never} />);
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  sent = [];
  shown = { outcome: 'idle' };
  onFetch(serve);
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

const save = () => screen.getByRole('button', { name: /^Save/ });
const querySave = () => screen.queryByRole('button', { name: /^Save/ });
const pressSave = async () => {
  await userEvent.click(save());
  await flush();
};
/** The model they run on, as the list shows it. */
const main = () => screen.getByRole('radio', { checked: true });
const openFold = async () => {
  const fold = screen.getByRole('button', { name: new RegExp(`^${strings['experts.title']}`) });
  if (fold.getAttribute('aria-expanded') === 'false') await userEvent.click(fold);
};
const second = () => screen.getByRole('button', { name: new RegExp(`${strings['helpers.second']}$`) });
const pickSecond = async (name: string | RegExp) => {
  await openFold();
  await userEvent.click(second());
  await userEvent.click(await screen.findByRole('option', { name }));
  await flush();
};
const NONE = strings['helpers.second.none'];

describe('the choices', () => {
  it('a Bot on one ordinary model: the list shows it, there is no second one, nothing to save', async () => {
    await show(botWith(llmOnly));
    expect(main()).toHaveAccessibleName(new RegExp(strings['helpers.aiPage']));
    await openFold();
    expect(second()).toHaveTextContent(NONE);
    expect(querySave()).toBeNull();
  });

  it('a Claude model as the second one saves the list, the agent and the model, fenced by the uid and revision the form read', async () => {
    await show(botWith(llmOnly));
    await pickSecond(/Sonnet 5\.5/);
    await pressSave();
    expect(sent).toEqual([{ patch: { allowed_worker_backends: ['llm', 'acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-sonnet-5-5' }, uid: 'u-chief', revision: 6 }]);
  });

  it('a stored Claude model the computer does not list is shown and kept as it is', async () => {
    await show(botWith({ ...beside, model: 'claude-weird-9' }));
    await openFold();
    expect(second()).toHaveTextContent(/weird/i);
    expect(querySave()).toBeNull();
    cleanup();
    await show(botWith({ ...sole, model: 'claude-weird-9' }));
    expect(main()).toHaveAccessibleName(/weird/i);
    expect(querySave()).toBeNull();
  });

  it('what is set in the fold is said on its closed line', async () => {
    await show(botWith(claude));
    expect(screen.getByText(strings['experts.set'].replace('{{list}}', strings['helpers.set.second']))).toBeInTheDocument();
  });
});

describe('the second model taken away', () => {
  it('sends the list only: the Claude model stays stored', async () => {
    await show(botWith(beside));
    await pickSecond(NONE);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['llm'] });
  });
});

// A drawer whose save answers as the test says and, when it succeeds, optionally shows the Bot as it is after the save (the page's refresh).
let setHostBot: (b: BotView) => void = () => undefined;
function Host({ first, answer }: { first: BotView; answer: (v: Sent, set: (b: BotView) => void) => { outcome: 'done' | 'failed'; code?: string; details?: Record<string, unknown>; revision?: number } }) {
  const [bot, set] = useState<BotView>(first);
  setHostBot = set;
  const [shownNow, setShownNow] = useState<{ outcome: 'idle' | 'failed'; code?: string; details?: Record<string, unknown> }>({ outcome: 'idle' });
  const change = {
    run: async (v: Sent) => {
      sent.push(v);
      const r = answer(v, set);
      setShownNow(r.outcome === 'failed' ? { outcome: 'failed', code: r.code, details: r.details } : { outcome: 'idle' });
      return { outcome: r.outcome, data: r.revision !== undefined ? { revision: r.revision } : undefined, code: r.code };
    },
    outcome: shownNow.outcome, data: undefined, code: shownNow.code, details: shownNow.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<SavedSettings, Sent>;
  return <SettingsDrawer section="workers" onSection={() => undefined} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={change} saveRules={rules as never} />;
}
const host = (first: BotView, answer: Parameters<typeof Host>[0]['answer']): Promise<void> => draw(() => <Host first={first} answer={answer} />);

describe('after a saved change', () => {
  it('the same second model again names the list only: its model is still stored, and the first one stays the first', async () => {
    // The Bot as the page shows it after the save: the agent took Claude away and kept its model.
    await host(botWith(beside), (_v, set) => {
      set(botWith({ ...beside, allowed: ['llm'] }, { guardrailRevision: 7 }));
      return { outcome: 'done', revision: 7 };
    });
    await pickSecond(NONE);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['llm'] });
    await pickSecond(/Sonnet 5\.5/);
    expect(main()).toHaveAccessibleName(new RegExp(strings['helpers.aiPage']));
    await pressSave();
    expect(sent[1]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'] });
    expect(sent[1]?.revision).toBe(7);
  });
});

describe('a second save before the Bot is read again', () => {
  it('is worked out against what the first save left: the list the first one changed is sent again when the form differs from it', async () => {
    // The first save is acknowledged but the page has not refreshed the Bot: the bot prop still holds the policy from before it.
    await host(botWith(claude), () => ({ outcome: 'done', revision: 7 }));
    await pickSecond(NONE);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['acp'] });
    await pickSecond(/Hoody Free/);
    expect(main()).toHaveAccessibleName(/Sonnet 5\.5/);
    await pressSave();
    expect(sent[1]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_model: 'hoody-ai/hoody-free' });
    // The fence follows the revision the first save answered with: a clean form is not rolled back to the older revision the page still shows.
    expect(sent[1]?.revision).toBe(7);
  });

  it('a form that is back to what the first save left has nothing to save', async () => {
    await host(botWith(claude), () => ({ outcome: 'done', revision: 7 }));
    await pickSecond(NONE);
    await pressSave();
    expect(querySave()).toBeNull();
  });
});

describe('the Bot\'s policy changes under the form', () => {
  it('a form with nothing to save takes the new policy and the new revision together, so its next save is based on both', async () => {
    await host(botWith(beside), () => ({ outcome: 'done', revision: 9 }));
    // Another writer leaves Claude alone (revision 7); the page reads the Bot again.
    await act(async () => setHostBot(botWith(sole, { guardrailRevision: 7 })));
    await flush();
    expect(main()).toHaveAccessibleName(/Sonnet 5\.5/);
    expect(querySave()).toBeNull();
    await pickSecond(/Hoody Free/);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_model: 'hoody-ai/hoody-free' });
    expect(sent[0]?.revision).toBe(7);
  });

  it('a form with edits keeps them and its older fence: its save is refused as stale, never applied on the other writer\'s policy', async () => {
    await host(botWith(beside), () => ({ outcome: 'done', revision: 9 }));
    await pickSecond(NONE);
    await act(async () => setHostBot(botWith(sole, { guardrailRevision: 7 })));
    await flush();
    expect(second()).toHaveTextContent(NONE);
    expect(main()).toHaveAccessibleName(new RegExp(strings['helpers.aiPage']));
    await pressSave();
    expect(sent[0]?.revision).toBe(6);
  });

  it('edits undone: the form takes the new policy and revision when it turns clean again, never a new revision over the old policy', async () => {
    await host(botWith(beside), () => ({ outcome: 'done', revision: 9 }));
    await pickSecond(NONE);
    await act(async () => setHostBot(botWith(sole, { guardrailRevision: 7 })));
    await flush();
    // The edit is undone: the form is clean, so it adopts what the Bot holds now (Claude alone) with the revision.
    await pickSecond(/Sonnet 5\.5/);
    expect(main()).toHaveAccessibleName(/Sonnet 5\.5/);
    await pickSecond(/Hoody Free/);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_model: 'hoody-ai/hoody-free' });
    expect(sent[0]?.revision).toBe(7);
  });
});

describe('a delayed read of the Bot after two saves', () => {
  it('is not adopted: the form keeps what the second save left, and its next save is worked out against it', async () => {
    let n = 6;
    await host(botWith(beside), () => ({ outcome: 'done', revision: (n += 1) }));
    await pickSecond(NONE);
    await pressSave();
    await pickSecond(/Sonnet 5\.5/);
    await pressSave();
    expect(sent.map((s) => s.patch)).toEqual([{ allowed_worker_backends: ['llm'] }, { allowed_worker_backends: ['llm', 'acp'] }]);
    // The read of the Bot that arrives now is the one after the first save (revision 7), not the second (8).
    await act(async () => setHostBot(botWith({ ...beside, allowed: ['llm'] }, { guardrailRevision: 7 })));
    await flush();
    expect(second()).toHaveTextContent(/Sonnet 5\.5/);
    await pickSecond(/Opus 5\.5/);
    await pressSave();
    expect(sent[2]?.patch).toEqual({ worker_delegated_model: 'claude-opus-5-5' });
    expect(sent[2]?.revision).toBe(8);
  });
});

describe('a newer read of a policy that an older read already showed', () => {
  it('is adopted: an ignored delayed read does not hide the same policy read again at a newer revision', async () => {
    let n = 6;
    const p1 = botWith({ ...beside, allowed: ['llm'] }, { guardrailRevision: 7 });
    await host(botWith(beside), () => ({ outcome: 'done', revision: (n += 1) }));
    await pickSecond(NONE);
    await pressSave();
    await pickSecond(/Sonnet 5\.5/);
    await pressSave();
    // The delayed read after the first save (revision 7) is ignored; then another writer sets that same policy again (revision 9).
    await act(async () => setHostBot(p1));
    await flush();
    expect(second()).toHaveTextContent(/Sonnet 5\.5/);
    await act(async () => setHostBot({ ...p1, guardrailRevision: 9 }));
    await flush();
    await openFold(); // a policy taken from the Bot draws the section anew, its fold closed
    expect(second()).toHaveTextContent(NONE);
    await pickSecond(/Sonnet 5\.5/);
    await pressSave();
    expect(sent[2]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'] });
    expect(sent[2]?.revision).toBe(9);
  });
});

describe('the same policy read again at a newer revision', () => {
  it('moves the baseline\'s revision, so an older read that arrives later is not adopted beneath it', async () => {
    await host(botWith(llmOnly), () => ({ outcome: 'done', revision: 99 }));
    // A write that did not touch the policy moved the Bot to revision 9; then a delayed read at revision 8 shows both kinds.
    await act(async () => setHostBot(botWith(llmOnly, { guardrailRevision: 9 })));
    await flush();
    await act(async () => setHostBot(botWith(claude, { guardrailRevision: 8 })));
    await flush();
    await openFold();
    expect(second()).toHaveTextContent(NONE);
    await pickSecond(/Sonnet 5\.5/);
    await pressSave();
    expect(sent[0]?.patch).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-sonnet-5-5' });
    expect(sent[0]?.revision).toBe(9);
  });
});

describe('what the agent may not do', () => {
  it('an agent that reports no policy: the section says so and offers nothing to change or save', async () => {
    await show(botWith({ known: false, backend: 'llm', allowed: ['llm'], agent: '', model: '' }));
    expect(screen.getByText(strings['workers.needsUpdate'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(querySave()).toBeNull();
  });

  it('a refused model is told in words from the code and field, never the agent\'s text', async () => {
    await host(botWith(claude), () => ({ outcome: 'failed', code: 'model_unavailable', details: { field: 'worker_delegated_model', reason: 'not_claude' } }));
    await pickSecond(NONE);
    await userEvent.click(save());
    expect(await screen.findByText(strings['workers.refused.model'])).toBeInTheDocument();
  });

  it('a refusal of another section\'s save (the Bot\'s model) is not told here', async () => {
    shown = { outcome: 'failed', code: 'model_unavailable', details: { field: 'model', reason: 'unknown_model' } };
    await show(botWith(claude));
    expect(screen.queryByText(strings['workers.refused.model'])).toBeNull();
    expect(screen.queryByText(strings['workers.refused.generic'])).toBeNull();
  });

  it('another writer\'s change (stale) shows the reload banner and the Helpers section does not send again by itself', async () => {
    shown = { outcome: 'stale' };
    await show(botWith(claude));
    expect(await screen.findByText(strings['settings.stale'])).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('the section is a rail entry', async () => {
    await show(botWith(llmOnly));
    expect(within(screen.getByRole('navigation', { name: strings['settings.rail'] })).getByText(strings['workers.title'])).toBeInTheDocument();
  });
});
