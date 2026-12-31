// Your own endpoint: what is typed there is told to the window, so closing it asks before anything is lost. Nothing typed, or
// the stored values put back, asks nothing.
import type { providers } from '@core';
import { render, screen, userEvent, waitFor } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import type { Api } from './api';
import { AiProvider, type AiCtx } from './parts/ctx';
import { EndpointCreate, EndpointEdit } from './parts/EndpointStep';
import strings from './strings.en.json';

type Settled = providers.Settled<unknown>;
const M = { computer: { id: 'c1' }, realm: null, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } };
const stored = { ok: true, body: { provider: { id: 'my-ep', display_name: 'My endpoint', definition_rev: 'rev-3', custom_definition: { base_url: 'https://x.example/v1', wire_format: 'chat_completions' }, models: [{ id: 'my-ep/m1' }] } } } as Settled;

function show(node: ReactNode) {
  const none = () => Promise.resolve({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } } as Settled);
  const api = new Proxy({ provider: () => Promise.resolve(stored) } as unknown as Api, { get: (t, k) => (k in t ? t[k as keyof Api] : none) });
  render(<AiProvider value={{ m: M, api, env: {}, reload: () => undefined, connect: () => undefined, goto: () => undefined } as unknown as AiCtx}>{node}</AiProvider>);
}
beforeEach(() => boot());
afterEach(() => resetAttempts());

describe('the window knows what would be lost', () => {
  it('a new endpoint: typed text is told, and emptied fields take it back', async () => {
    const told: boolean[] = [];
    show(<EndpointCreate onCreated={() => undefined} onDirty={(d) => told.push(d)} />);
    expect(told).toEqual([]);
    const name = screen.getByLabelText(new RegExp(`^${strings['ep.name']}`));
    await userEvent.type(name, 'Mine');
    expect(told).toEqual([true]);
    await userEvent.clear(name);
    expect(told).toEqual([true, false]);
  });

  it('an edited endpoint: only a changed value is told, Reset takes it back', async () => {
    const told: boolean[] = [];
    show(<EndpointEdit providerId="my-ep" onSaved={() => undefined} onDirty={(d) => told.push(d)} />);
    await screen.findByDisplayValue('https://x.example/v1');
    expect(told).toEqual([]);
    await userEvent.type(screen.getByRole('textbox', { name: /^Name/ }), ' two');
    expect(told).toEqual([true]);
    await userEvent.click(screen.getByRole('button', { name: strings['ep.reset'] }));
    await waitFor(() => expect(told.at(-1)).toBe(false));
  });
});
