// AccountModelSelect: a model from the Hoody AI catalogue (GET /api/v1/ai/models). These hold:
//   - the reader (accountModelsOf): the catalogue's shape or unknown; bad rows dropped, repeats kept once
//   - nothing is preselected: with value null no model shows as chosen, and onChange fires only on a pick
//   - loading, failed (the error's words and Try again, which reads again), empty, and a chosen id no longer offered
//   - the read is the account catalogue's: base scope, no computer, nothing sent but the GET
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiModelsRoute, answers, bootFixtureCore, queryClient, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { AccountModelSelect, type AccountModelSelectProps } from './AccountModelSelect';
import { accountModelsOf } from './AccountModelSelect.pure';

const CATALOGUE = {
  statusCode: 200,
  message: 'AI models retrieved successfully',
  data: {
    updated_at: '2026-12-01T00:00:00.000Z',
    models: [
      { id: 'minimax/minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', context_length: 1048576, pricing: { prompt: '0.00000015' } },
      { id: 'acme/small-1', name: 'Acme Small 1', context_length: null },
    ],
  },
};

describe('accountModelsOf', () => {
  it('reads the catalogue: id, name, maker, context', () => {
    expect(accountModelsOf(CATALOGUE)).toEqual([
      { id: 'minimax/minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', maker: 'minimax', context: 1048576 },
      { id: 'acme/small-1', name: 'Acme Small 1', maker: 'acme' },
    ]);
  });
  it.each([
    ['no body', null],
    ['no data', {}],
    ['data not an object', { data: [] }],
    ['models not a list', { data: { models: {} } }],
  ])('%s: unknown', (_, body) => expect(accountModelsOf(body)).toBeNull());
  it('drops a row without a usable id or name, and a repeated id', () => {
    const rows = [
      { id: 'a/one', name: 'One' },
      { id: '', name: 'Empty id' },
      { id: 7, name: 'Number id' },
      { id: 'a/two' },
      { id: 'a/three', name: '   ' },
      { id: 'has space/x', name: 'Space' },
      'not a row',
      { id: 'a/one', name: 'One again' },
      { id: 'a/four', name: 'Four', context_length: -3 },
    ];
    expect(accountModelsOf({ data: { models: rows } })).toEqual([
      { id: 'a/one', name: 'One', maker: 'a' },
      { id: 'a/four', name: 'Four', maker: 'a' },
    ]);
  });
});

let sent: FixtureRequest[] = [];
function boot(answer: FixtureAnswer | ((n: number) => FixtureAnswer)) {
  sent = [];
  bootFixtureCore({ rules: [reply(aiModelsRoute, (r) => { sent.push(r); return typeof answer === 'function' ? answer(r.n) : answer; })] });
}
async function show(props: Partial<AccountModelSelectProps> = {}) {
  const onChange = vi.fn();
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><AccountModelSelect label="Model" value={null} onChange={onChange} {...props} /></QueryClientProvider>);
  });
  return onChange;
}
const trigger = () => screen.getByRole('button', { name: /Model/ });

afterEach(() => { cleanup(); queryClient.clear(); });

describe('AccountModelSelect', () => {
  it('nothing preselected; a pick reports its id', async () => {
    boot(answers.ok(CATALOGUE));
    const onChange = await show();
    await waitFor(() => expect(trigger()).not.toBeDisabled());
    expect(trigger()).toHaveTextContent('Choose a model');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(trigger());
    await userEvent.click(await screen.findByRole('option', { name: /MiniMax M3\.1 Flash/ }));
    expect(onChange).toHaveBeenCalledWith('minimax/minimax-m3.1-flash');
  });

  it('reads the account catalogue only: one GET, no computer', async () => {
    boot(answers.ok(CATALOGUE));
    await show();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.method).toBe('GET');
    expect(aiModelsRoute.scope).toBe('base');
    expect(aiModelsRoute.path).toBe('/ai/models');
  });

  it('loading: off, and says so', async () => {
    boot({ status: 200, body: CATALOGUE, delayMs: 60_000 });
    await show();
    expect(trigger()).toBeDisabled();
    expect(trigger()).toHaveTextContent('Loading models…');
  });

  it('failed: the error words and Try again, which reads again', async () => {
    boot((n) => (n === 1 ? answers.refused(500, 'INTERNAL_ERROR') : answers.ok(CATALOGUE)));
    await show();
    expect(await screen.findByText("Couldn't load the models")).toBeInTheDocument();
    expect(trigger()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(trigger()).not.toBeDisabled());
    expect(sent.length).toBeGreaterThanOrEqual(2);
  });

  it('an answer that is not the catalogue: failed, never an empty list', async () => {
    boot(answers.ok({ data: { models: 'nope' } }));
    await show();
    expect(await screen.findByText("Couldn't load the models")).toBeInTheDocument();
  });

  it('an empty catalogue: off, one sentence', async () => {
    boot(answers.ok({ data: { updated_at: null, models: [] } }));
    await show();
    await waitFor(() => expect(trigger()).toHaveTextContent('No models are available right now.'));
    expect(trigger()).toBeDisabled();
  });

  it('a chosen id the catalogue no longer lists stays shown', async () => {
    boot(answers.ok(CATALOGUE));
    await show({ value: 'old/retired-2' });
    await waitFor(() => expect(trigger()).toHaveTextContent('old/retired-2'));
  });
});
