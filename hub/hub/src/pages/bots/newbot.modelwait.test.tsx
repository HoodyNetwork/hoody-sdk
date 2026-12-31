// A Create (New Bot) made, or the list of Settings > Model opened, while the computer's models are still being read. Create
// waits for that read and goes on by itself once it settles; it never leaves a "checking" line behind that nothing clears. A
// read that failed says so with Try again (and Create it anyway for a model the page may use without a read), never
// "checking". A press that waits sends nothing until its read settles, and nothing at all once the form changed or the
// drawer closed.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import type * as Core from '@core';
import { type providers } from '@core';
import kitStrings from '@kit/overlays/strings.en.json';
import type { ModelRow } from './data';
import { modelField as settingsField, openModels } from './modelField.testing';
import { jobField, modelField, openModels as openNewModels } from './newbot.testkit';
import page from './page';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const fail = (status = 502): Settled => ({ ok: false, err: { kind: 'failed', code: 'bad_gateway', status, retryAfter: null, details: {} } });

const FREE = 'hoody-ai/hoody-free';
const ROWS: ModelRow[] = [
  { spec: FREE, label: 'Hoody Free', provider: 'hoody-ai', providerLabel: 'Hoody AI', source: 'provider', ready: 'unknown', computerDefault: true },
  { spec: 'acme/model-1', label: 'Acme One', provider: 'acme', providerLabel: 'Acme', source: 'provider', ready: 'unknown', computerDefault: false },
];
const R_MAIN = 'a1b2c3d4e5f60718293a4b5c';
const SCOUT = `c-cinder~${R_MAIN}~scout`;

// `hold`: the computer's answers wait until `release()` (each then answers as `catalogueFails` says at that moment).
// `keyed`: Acme has its key on the computer, so its model is ready. `noKey`: it is not connected and takes no key.
const W = vi.hoisted(() => ({ keyed: false, noKey: false, catalogueFails: false, readyFails: false, hold: false, held: [] as (() => void)[], sent: [] as { model: unknown; route: string }[], reads: 0 }));
const release = async () => {
  const go = W.held.splice(0);
  await act(async () => {
    for (const f of go) f();
    await new Promise((res) => setTimeout(res, 0));
  });
};

const BODIES = {
  providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: 'ready', via: 'included', methods: [] } }, { id: 'acme', prefix: 'acme/', display_name: 'Acme', status: { state: 'needs_key', methods: ['api_key'] } }] },
  models: { models: ROWS.map((r) => ({ spec: r.spec, display_name: r.label })) },
  ready: { models: [{ spec: FREE }] },
};
const NO_KEY = { providers: BODIES.providers.providers.map((p) => (p.id === 'acme' ? { ...p, status: { state: 'needs_key', methods: [] } } : p)) };
const KEYED = {
  ...BODIES,
  providers: { providers: BODIES.providers.providers.map((p) => (p.id === 'acme' ? { ...p, status: { state: 'ready', via: 'api_key', methods: ['api_key'] } } : p)) },
  ready: { models: ROWS.map((r) => ({ spec: r.spec, display_name: r.label })) },
};

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const none = () => Promise.resolve(fail());
  const answer = (r: () => Settled): Promise<Settled> => (W.hold ? new Promise<Settled>((res) => W.held.push(() => res(r()))) : Promise.resolve(r()));
  const api = (): providers.ProvidersApi => ({
    version: () => Promise.resolve(ok({ capabilities: [] })),
    providers: () => {
      W.reads++;
      return answer(() => (W.catalogueFails ? fail() : ok(W.keyed ? KEYED.providers : W.noKey ? NO_KEY : BODIES.providers)));
    },
    models: (q: { ready?: boolean } = {}) => answer(() => (W.catalogueFails || (q.ready && W.readyFails) ? fail() : ok(q.ready ? (W.keyed ? KEYED : BODIES).ready : BODIES.models))),
    provider: none, auth: () => Promise.resolve(ok({ auth: { ready: false } })),
    catalogue: none as never,
    oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none, pkceCancel: none,
    keyPut: none, keyDelete: none, authTest: none, authDefault: none, oauthStart: none, oauthCancel: none, signOut: none,
  });
  return { ...real, providers: { ...real.providers, providersApi: () => api() } };
});

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const r = real.useQuery<T>(key);
          return pageId === 'bots' && key === 'models' && r.data ? { ...r, data: ROWS as unknown as T } : r;
        },
        // Fixture mode runs a change through the page source's mutation: record the model a create or a save carries.
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId !== 'bots' || (key !== 'createBot' && key !== 'saveSettings')) return mu;
          const note = (vars: unknown): void => {
            const v = vars as { model?: unknown; patch?: { model?: unknown } } | undefined;
            if (key === 'createBot' && v && 'model' in v) W.sent.push({ model: v.model, route: 'POST /bots' });
            if (key === 'saveSettings' && v?.patch && 'model' in v.patch) W.sent.push({ model: v.patch.model, route: 'PATCH /bots/:id' });
          };
          return { ...mu, mutateAsync: (vars: V, o?: unknown) => { note(vars); return (mu.mutateAsync as (a: V, b?: unknown) => Promise<unknown>)(vars, o); } } as typeof mu;
        },
      };
    },
  };
});

beforeEach(() => {
  W.keyed = false;
  W.noKey = false;
  W.catalogueFails = false;
  W.readyFails = false;
  W.hold = false;
  W.held = [];
  W.sent = [];
  W.reads = 0;
});

const creates = () => W.sent.filter((s) => s.route.startsWith('POST'));
const patches = () => W.sent.filter((s) => s.route.startsWith('PATCH'));
const waitingText = (computer: string) => strings['newBot.model.waiting'].replace('{{computer}}', computer);
/** The one line about models that could not be checked, with "Try again" beside it. */
const failedText = (computer: string) => words['model.uncheckedFree'].replace('{{computer}}', computer).replace('{{free}}', 'Hoody Free');
const again = (d: HTMLElement) => within(d).getByRole('button', { name: words['model.again'] });
// The words a press must never leave behind once nothing is being read.
const CHECKING = /Checking models/;

/** The window with something to do written in it: without that Create only asks for it. */
async function openNewBot() {
  await renderPage(page, { path: '/bots?drawer=new&initial=c-atlas' });
  const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 8000 });
  await userEvent.type(await waitFor(() => jobField(dialog)), 'Read new issues');
  return dialog;
}
const createButton = (d: HTMLElement) => within(d).getByRole('button', { name: strings['newBot.create'] });
/** The same button once the window has said that the models could not be checked. */
const anyway = (d: HTMLElement) => within(d).findByRole('button', { name: words['job.anyway'] }, { timeout: 8000 });
/** The computer's models were read: the picker is there instead of its place. */
const settled = (d: HTMLElement) => waitFor(() => modelField(d), { timeout: 8000 });

describe('New Bot: Create pressed while the computer\'s models are being read', () => {
  it('waits for the read (busy, and says what it waits on), then creates by itself with Hoody Free once it settles', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    expect(await within(dialog).findByText(waitingText('atlas'))).toBeInTheDocument();
    // Busy, yet the drawer may still be closed: nothing is in flight that needs its place.
    expect(createButton(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog).getByRole('button', { name: 'Close' })).not.toBeDisabled();
    expect(creates()).toHaveLength(0);
    await release();
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
    expect(creates()[0]?.model).toBe(FREE);
    expect(within(dialog).queryByText(waitingText('atlas'))).toBeNull();
    expect(within(dialog).queryByText(CHECKING)).toBeNull();
  });

  it('a press made before the read starts settling never leaves a line that nothing clears: once read, no checking words remain', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    await release();
    // The read settled (Hoody Free Included): the press goes through, and no "Checking models… Try again in a moment."
    // words remain.
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
    expect(within(dialog).queryByText(CHECKING)).toBeNull();
    expect(within(dialog).queryByText(waitingText('atlas'))).toBeNull();
  });

  it('a form changed while waiting sends nothing when the read settles; Create then goes at once', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(waitingText('atlas'));
    await userEvent.type(jobField(dialog), ' every morning');
    expect(within(dialog).queryByText(waitingText('atlas'))).toBeNull();
    await release();
    await settled(dialog);
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(creates()).toHaveLength(0);
    await userEvent.click(createButton(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1));
  });

  it('closing the drawer while waiting: nothing is created when the read settles later', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(waitingText('atlas'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    // What was written would be lost, so it asks first.
    await userEvent.click(await screen.findByRole('button', { name: kitStrings.discard }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.title'] })).toBeNull());
    await release();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(creates()).toHaveLength(0);
  });

  it('a read that fails says the check failed (Try again, Create it anyway), never "checking"; Try again that reads creates by itself', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(waitingText('atlas'));
    W.catalogueFails = true;
    await release();
    expect(await within(dialog).findByText(failedText('atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(within(dialog).queryByText(CHECKING)).toBeNull();
    expect(creates()).toHaveLength(0);
    W.catalogueFails = false;
    W.hold = false;
    await userEvent.click(again(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
    expect(creates()[0]?.model).toBe(FREE);
  });

  it('a read that fails before the press is said with Try again; Create asks once more, and Create it anyway creates', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    expect(await within(dialog).findByText(failedText('atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(again(dialog)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Details' })).toBeInTheDocument(); // why the check failed
    await userEvent.click(createButton(dialog));
    await anyway(dialog);
    expect(creates()).toHaveLength(0);
    await userEvent.click(await anyway(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0]?.model).toBe(FREE);
  });
});

describe('New Bot: Try again after a failed check', () => {
  it('with the form changed since the refusal, Try again only reads again: nothing is created until Create is pressed', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(failedText('atlas'), undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    await anyway(dialog);
    await userEvent.type(jobField(dialog), ' every morning');
    W.catalogueFails = false;
    const before = W.reads;
    await userEvent.click(again(dialog));
    await waitFor(() => expect(W.reads).toBeGreaterThan(before));
    // The failed check's words go with the read that replaced it.
    await waitFor(() => expect(within(dialog).queryByText(failedText('atlas'))).toBeNull(), { timeout: 8000 });
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(creates()).toHaveLength(0);
    await userEvent.click(createButton(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1));
  });

  it('a read-only Try again that fails again keeps saying the check failed, with Try again', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(failedText('atlas'), undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    await anyway(dialog);
    await userEvent.type(jobField(dialog), 'x');
    const before = W.reads;
    await userEvent.click(again(dialog));
    await waitFor(() => expect(W.reads).toBeGreaterThan(before));
    expect(await within(dialog).findByText(failedText('atlas'))).toBeInTheDocument();
    expect(again(dialog)).toBeInTheDocument();
    expect(creates()).toHaveLength(0);
  });

  it('only the ready list failed: Create still names the failed check with Try again, not the bare consent words', async () => {
    W.readyFails = true;
    const dialog = await openNewBot();
    await settled(dialog);
    await userEvent.click(createButton(dialog));
    expect(await within(dialog).findByText(failedText('atlas'))).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['model.useAnyway'] })).toBeNull();
    W.readyFails = false;
    await userEvent.click(again(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
  });
});

describe('New Bot: a chosen model whose provider is no longer connected and takes no key', () => {
  it('Create sends nothing and names the button that finishes it, by the word that button has in the open list', async () => {
    W.keyed = true;
    const dialog = await openNewBot();
    await settled(dialog);
    // Not in the short list: the search goes over every model.
    await openNewModels();
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(words.model) }), 'Acme');
    await userEvent.click(await screen.findByRole('option', { name: /Acme One/ }));
    await waitFor(() => expect(modelField(dialog)).toHaveTextContent('Acme One'));
    // Its access goes, and it has no key to type here; coming back to the tab reads the computer again.
    W.keyed = false;
    W.noKey = true;
    const before = W.reads;
    act(() => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(W.reads).toBeGreaterThan(before));
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    await userEvent.click(createButton(dialog));
    const said = await within(dialog).findByText(/^Acme One is not ready on atlas yet\./, undefined, { timeout: 8000 });
    expect(creates()).toHaveLength(0);
    const named = /press “([^”]+)”/.exec(said.textContent ?? '')?.[1] ?? '';
    await openNewModels();
    expect(await screen.findByRole('button', { name: named })).toBeInTheDocument();
  });
});

/** Settings with its list open while the computer's answers are still out. */
async function openWhileReading() {
  W.hold = true;
  await renderPage(page, { path: `/bots?sel=${encodeURIComponent(SCOUT)}&settings=model` });
  await waitFor(() => settingsField(strings['model.title']), { timeout: 8000 });
  await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
  return openModels(strings['model.title']);
}

describe('Settings > Model: the list opened while the computer\'s models are being read', () => {
  it('closed again before the read settles: nothing is saved then or later', async () => {
    await openWhileReading();
    await userEvent.keyboard('{Escape}');
    await release();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(patches()).toHaveLength(0);
  });

  it('offers no other model before the read, fills by itself once it settled, and a press then saves at once', async () => {
    const list = await openWhileReading();
    expect(within(list).queryByRole('option', { name: /^Hoody Free/ })).toBeNull();
    await release();
    await userEvent.click(await within(list).findByRole('option', { name: /^Hoody Free/ }, { timeout: 8000 }));
    await waitFor(() => expect(patches()).toHaveLength(1), { timeout: 8000 });
    expect(patches()[0]?.model).toBe('hoody-ai/hoody-free');
    expect(screen.queryByText(CHECKING)).toBeNull();
  });
});
