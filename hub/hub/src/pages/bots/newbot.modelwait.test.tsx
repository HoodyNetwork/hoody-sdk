// A Create (New Bot) or a pick (Settings > Model) made while the computer's models are still being read. The press waits
// for that read and goes on by itself once it settles; it never leaves a "checking" line behind that nothing clears. A
// read that failed says so with Try again (and Use it anyway for a model the page may use without a read), never
// "checking". A press that waits sends nothing until its read settles, and nothing at all once the form changed or the
// drawer closed.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import type * as Core from '@core';
import { type providers } from '@core';
import type { ModelRow } from './data';
import page from './page';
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
const W = vi.hoisted(() => ({ catalogueFails: false, readyFails: false, hold: false, held: [] as (() => void)[], sent: [] as { model: unknown; route: string }[], reads: 0 }));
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

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const none = () => Promise.resolve(fail());
  const answer = (r: () => Settled): Promise<Settled> => (W.hold ? new Promise<Settled>((res) => W.held.push(() => res(r()))) : Promise.resolve(r()));
  const api = (): providers.ProvidersApi => ({
    version: () => Promise.resolve(ok({ capabilities: [] })),
    providers: () => {
      W.reads++;
      return answer(() => (W.catalogueFails ? fail() : ok(BODIES.providers)));
    },
    models: (q: { ready?: boolean } = {}) => answer(() => (W.catalogueFails || (q.ready && W.readyFails) ? fail() : ok(q.ready ? BODIES.ready : BODIES.models))),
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
const failedText = (computer: string) => strings['newBot.model.readFailed'].replace('{{computer}}', computer).replace('{{model}}', 'Hoody Free');
// The words a press must never leave behind once nothing is being read.
const CHECKING = /Checking models/;

async function openNewBot() {
  await renderPage(page, { path: '/bots?drawer=new&initial=c-atlas' });
  return screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 8000 });
}
const createButton = (d: HTMLElement) => within(d).getByRole('button', { name: strings['newBot.create'] });

describe('New Bot: Create pressed while the computer\'s models are being read', () => {
  it('waits for the read (busy, and says what it waits on), then creates by itself with Hoody Free once it settles', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    expect(await within(dialog).findByText(waitingText('atlas'))).toBeInTheDocument();
    // Busy, yet the drawer may still be closed: nothing is in flight that needs its place.
    expect(createButton(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog).getByRole('button', { name: strings['ui.cancel'] })).not.toBeDisabled();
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
    const box = within(dialog).getByRole('textbox', { name: strings['newBot.name'] });
    await userEvent.clear(box);
    await userEvent.type(box, 'Quiet Heron');
    expect(within(dialog).queryByText(waitingText('atlas'))).toBeNull();
    await release();
    await within(dialog).findByText(strings['newBot.model.included'], undefined, { timeout: 8000 });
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
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ui.cancel'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.title'] })).toBeNull());
    await release();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(creates()).toHaveLength(0);
  });

  it('a read that fails says the check failed (details, Try again, Use it anyway), never "checking"; Try again that reads creates by itself', async () => {
    W.hold = true;
    const dialog = await openNewBot();
    await waitFor(() => expect(W.held.length).toBeGreaterThan(0));
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(waitingText('atlas'));
    W.catalogueFails = true;
    await release();
    expect(await within(dialog).findByText(failedText('atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(within(dialog).queryByText(CHECKING)).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Use it anyway' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Details/ })).toBeInTheDocument();
    expect(creates()).toHaveLength(0);
    W.catalogueFails = false;
    W.hold = false;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
    expect(creates()[0]?.model).toBe(FREE);
  });

  it('a read that fails before the press: Create names the failed check with Try again, and Use it anyway still creates', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(strings['newBot.model.cantTell'], undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    expect(await within(dialog).findByText(failedText('atlas'))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['action.tryAgain'] })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Use it anyway' }));
    await userEvent.click(createButton(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0]?.model).toBe(FREE);
  });
});

describe('New Bot: Try again after a failed check', () => {
  it('with the form changed since the refusal, Try again only reads again: nothing is created until Create is pressed', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(strings['newBot.model.cantTell'], undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(failedText('atlas'));
    const box = within(dialog).getByRole('textbox', { name: strings['newBot.name'] });
    await userEvent.clear(box);
    await userEvent.type(box, 'Quiet Heron');
    W.catalogueFails = false;
    const before = W.reads;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(W.reads).toBeGreaterThan(before));
    await within(dialog).findByText(strings['newBot.model.included'], undefined, { timeout: 8000 });
    // The failed check's words go with the read that replaced it.
    expect(within(dialog).queryByText(failedText('atlas'))).toBeNull();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(creates()).toHaveLength(0);
    await userEvent.click(createButton(dialog));
    await waitFor(() => expect(creates()).toHaveLength(1));
  });

  it('a read-only Try again that fails again keeps saying the check failed, with Try again', async () => {
    W.catalogueFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(strings['newBot.model.cantTell'], undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    await within(dialog).findByText(failedText('atlas'));
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['newBot.name'] }), 'x');
    const before = W.reads;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(W.reads).toBeGreaterThan(before));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: strings['action.tryAgain'] })).not.toHaveAttribute('aria-disabled', 'true'));
    expect(within(dialog).getByText(failedText('atlas'))).toBeInTheDocument();
    expect(creates()).toHaveLength(0);
  });

  it('only the ready list failed: Create still names the failed check with Try again, not the bare consent words', async () => {
    W.readyFails = true;
    const dialog = await openNewBot();
    await within(dialog).findByText(strings['newBot.model.cantTell'], undefined, { timeout: 8000 });
    await userEvent.click(createButton(dialog));
    expect(await within(dialog).findByText(failedText('atlas'))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['action.tryAgain'] })).toBeInTheDocument();
    // The ready read's own rejection is kept, so its details show too.
    expect(within(dialog).getByRole('button', { name: /Details/ })).toBeInTheDocument();
    W.readyFails = false;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 8000 });
  });
});

describe('Settings > Model: a pick made while the computer\'s models are being read', () => {
  it('closing Settings while the pick waits: nothing is saved when the read settles later', async () => {
    W.hold = true;
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(SCOUT)}&settings=model` });
    await userEvent.click(await screen.findByRole('option', { name: /Agent's default/ }, { timeout: 8000 }));
    await screen.findByText(strings['model.pickWaiting'].replace('{{computer}}', 'cinder'));
    await userEvent.keyboard('{Escape}');
    await release();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(patches()).toHaveLength(0);
  });

  it("waits for the read, then saves by itself (the Agent's default saves '')", async () => {
    W.hold = true;
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(SCOUT)}&settings=model` });
    const inherit = await screen.findByRole('option', { name: /Agent's default/ }, { timeout: 8000 });
    await userEvent.click(inherit);
    expect(await screen.findByText(strings['model.pickWaiting'].replace('{{computer}}', 'cinder'))).toBeInTheDocument();
    expect(patches()).toHaveLength(0);
    await release();
    await waitFor(() => expect(patches()).toHaveLength(1), { timeout: 8000 });
    expect(patches()[0]?.model).toBe('');
    expect(screen.queryByText(CHECKING)).toBeNull();
  });
});
