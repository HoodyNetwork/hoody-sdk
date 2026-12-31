// botAlert.many.test.tsx: with hundreds of computers every answer brings the whole list again. Only the new answer is dealt with: whether
// alerts are on is read from the browser, which costs it a new look at the page's styles, and was read for each computer each time.
import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { BotWaits } from '@core/shell';
import type * as CoreShell from '@core/shell';

const world = vi.hoisted(() => ({ alerts: 0, asked: 0, state: 'on' }));
vi.mock('./alert', () => ({ notifyAlert: async () => { world.alerts += 1; return true; } }));
vi.mock('./botWatch', () => ({ otherHubShown: async () => false, startBotWatch: () => () => undefined, watchName: () => 'w' }));
vi.mock('@core/shell', async (orig) => ({ ...(await orig<typeof CoreShell>()), currentStatus: () => { world.asked += 1; return { state: world.state }; } }));

const { useBotWaitingAlert } = await import('./botAlert');
const { setChoice } = await import('@core/shell');

const MANY = 120;
const answer = (i: number, at: number, waiting = false): BotWaits => ({ computer: `c${i}`, at, bots: new Set([`c${i}~global~b1`]), states: new Map(waiting ? [[`c${i}~global~b1~gate:g:1`, 1]] : []) });
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
beforeEach(() => { world.alerts = 0; world.asked = 0; world.state = 'on'; setChoice('u1', 'bots', '[]'); });

/** The computers answer one after another; each time the hook gets the whole list so far, made anew. */
async function allAnswer() {
  const h = renderHook(({ w }: { w: readonly BotWaits[] }) => useBotWaitingAlert(w, 's', 'u1', 'w'), { initialProps: { w: [] as readonly BotWaits[] } });
  for (let n = 1; n <= MANY; n++) h.rerender({ w: Array.from({ length: n }, (_, i) => answer(i, 100 + i)) });
  await settle();
  // The page draws again and again with nothing new.
  world.asked = 0;
  for (let k = 0; k < 20; k++) h.rerender({ w: Array.from({ length: MANY }, (_, i) => answer(i, 100 + i)) });
  await settle();
  return h;
}

it.each(['on', 'default'])('alerts %s: a list with nothing new asks once, not once for each computer', async (state) => {
  world.state = state;
  await allAnswer();
  expect(world.asked).toBeLessThanOrEqual(20);
});

it('the one new answer among many is still said', async () => {
  const h = await allAnswer();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  h.rerender({ w: Array.from({ length: MANY }, (_, i) => (i === 77 ? answer(i, 900, true) : answer(i, 100 + i))) });
  await settle();
  expect(world.alerts).toBe(1);
  vi.restoreAllMocks();
});
