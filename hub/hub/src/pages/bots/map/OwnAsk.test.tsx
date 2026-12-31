// Vitest: on the map a press meant for one request of the Bot never answers the next one, nor the one a press on Answer has just opened.
import { act, render, screen, userEvent, waitFor } from '@app/testing';
import { withGateArm } from '@kit/agent/gateArm';
import K from '@kit/agent/Conversation.strings.en.json';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BotView } from '../data';
import { OwnAsk } from './OwnAsk';

const run = vi.fn(() => new Promise(() => {}));
const change = {
  run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as ComponentProps<typeof OwnAsk>['change'];
const card = (id: string) => (
  <OwnAsk askKey={id} change={change} bot={{ gate: { id, generation: 1, type: 'confirm', summary: `bash: run ${id}`, tool: null, advanced: null } } as unknown as BotView} />
);

let now = 0;
let back = () => {};
beforeEach(() => { now = 10_000; run.mockClear(); back = withGateArm(600, () => now); });
afterEach(() => back());

/** The guard counts from a drawn frame. */
const drawn = () => act(() => new Promise((r) => { window.setTimeout(r, 300); }));
const deny = () => userEvent.click(screen.getByRole('button', { name: new RegExp(`^${K['agent.deny']}`) }));
const firstMomentHolds = async () => {
  await drawn();
  now += 100;
  await deny();
  expect(run, 'a press in the first moment').not.toHaveBeenCalled();
  now += 600;
  await deny();
  await waitFor(() => { expect(run, 'a later press').toHaveBeenCalledTimes(1); });
};

it('the second press of a double press on Answer answers nothing', async () => {
  render(card('one'));
  await firstMomentHolds();
});

it('a request that takes the place of another waits its own moment', async () => {
  const { rerender } = render(card('one'));
  await drawn();
  now += 60_000;
  rerender(card('two'));
  await firstMomentHolds();
});
