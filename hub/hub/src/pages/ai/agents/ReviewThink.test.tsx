// How hard a review model thinks (ReviewThink.tsx): a row right under its model, with only the levels that model takes; one pick names
// its member and its level. No row on an agent that does not know the setting, nor under Automatic, unless a level is held there.
// On real core (fixture transport).
import { answers, bootFixtureCore, providers, queryClient, reply, type Target } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the row, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { routes } from '../routes';
import type { MemberRead } from './autoReview';
import { ReviewThink } from './ReviewThink';
import levels from '@kit/agent/ThinkLevel.strings.en.json';

const TARGET = { project: { id: 'p-1' }, container: { id: 'c-atlas', server_name: 'srv' } } as unknown as Target;
const set = (value: string): MemberRead => ({ state: 'set', value });
const NONE: MemberRead = { state: 'default' };

let versions = 0;
function show(o: { knows?: boolean; spec?: string; read?: MemberRead }) {
  versions = 0;
  bootFixtureCore({
    rules: [
      reply(providers.providerRoutes.version, () => { versions++; return answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: o.knows === false ? [] : [{ name: 'review_effort', supported: true, available: true }] }); }),
      reply(routes.modelOfTwo, answers.ok({ model: { id: 'gpt-5', efforts: ['low', 'high'] } })),
    ],
  });
  const onPick = vi.fn();
  render(<QueryClientProvider client={queryClient}><ReviewThink member="verifier_effort" read={o.read ?? NONE} spec={o.spec ?? 'openai/gpt-5'} target={TARGET} of="Checker" onPick={onPick} /></QueryClientProvider>);
  return onPick;
}
const list = () => screen.queryByRole('button', { name: new RegExp(`${levels['tl.title']} · Checker`) });
/** A level in the open list, by its first word: each has a line about it under its name. */
const option = (name: string) => screen.getAllByRole('option').find((o) => o.textContent?.startsWith(name))!;

afterEach(() => { cleanup(); queryClient.clear(); });

it('offers the levels of its model and no other; a pick names its member once', async () => {
  const onPick = show({});
  await waitFor(() => expect(list()).toBeEnabled());
  await userEvent.click(list()!);
  expect((await screen.findAllByRole('option')).map((x) => x.textContent)).toEqual([levels['tl.default'], levels['tl.low'], levels['tl.high']].map((name) => expect.stringContaining(name)));
  await userEvent.click(option(levels['tl.high']));
  expect(onPick.mock.calls).toEqual([['verifier_effort', 'high']]);
});

it('is not there on an agent that does not know the setting', async () => {
  show({ knows: false, read: set('high') });
  await waitFor(() => expect(versions).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 50));
  expect(list()).toBeNull();
});

it('Automatic has none, but a level that is held there can be taken away', async () => {
  show({ spec: '' });
  await waitFor(() => expect(versions).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 50));
  expect(list()).toBeNull();
  cleanup();
  queryClient.clear();
  const onPick = show({ spec: '', read: set('high') });
  await waitFor(() => expect(list()).toHaveTextContent(levels['tl.high']));
  await userEvent.click(list()!);
  await screen.findAllByRole('option');
  await userEvent.click(option(levels['tl.default']));
  expect(onPick.mock.calls).toEqual([['verifier_effort', '']]);
});
