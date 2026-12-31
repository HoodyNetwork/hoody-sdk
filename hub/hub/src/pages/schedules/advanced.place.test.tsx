// drawn: whether a part of the opened schedule stands there before the runs above it have come is known only to the drawn page
// advanced.place.test.tsx: in an opened schedule Advanced stands under the runs. It comes with them, so they do not push it away;
// where they are slow it is there without them after a second, and once there it stays.
import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

type Read = 'awaited' | 'failed' | 'read';
const runs = vi.hoisted(() => ({ now: 'awaited' as string, told: new Set<() => void>() }));
vi.mock('./data', async (load) => {
  const { useSyncExternalStore } = await import('react');
  const listen = (tell: () => void) => { runs.told.add(tell); return () => { runs.told.delete(tell); }; };
  return {
    ...(await load<typeof import('./data')>()),
    useHistory: () => {
      const now = useSyncExternalStore(listen, () => runs.now);
      return { data: now === 'read' ? { runs: [] } : undefined, isPending: now === 'awaited', error: now === 'failed' ? new Error('no answer') : null, refetch: () => undefined };
    },
  };
});
const say = (now: Read) => act(() => { runs.now = now; for (const tell of runs.told) tell(); });

const heading = (words: string) => screen.queryByRole('heading', { name: words });
const advanced = () => heading(strings['detail.advanced']);
const open = async () => {
  await renderPage(page, { path: '/schedules' });
  const named = () => [...document.querySelectorAll<HTMLElement>('li p > button')].find((b) => b.textContent!.includes('ping-api'));
  await waitFor(() => expect(named()).toBeTruthy(), { timeout: 15000 });
  named()!.click();
  await waitFor(() => expect(heading(strings['detail.history'])).toBeTruthy(), { timeout: 8000, interval: 10 });
};
beforeEach(() => { runs.now = 'awaited'; });

it('while the runs are awaited Advanced is not there yet, after a second it is', async () => {
  await open();
  expect(advanced()).toBeNull();
  await waitFor(() => expect(advanced()).toBeTruthy(), { timeout: 5000 });
}, 40000);

it('runs that are there bring Advanced with them', async () => {
  runs.now = 'read';
  await open();
  expect(advanced()).toBeTruthy();
}, 40000);

it('runs that could not be read and are asked for again leave Advanced where it stands', async () => {
  runs.now = 'failed';
  await open();
  const there = advanced();
  expect(there).toBeTruthy();
  await say('awaited');
  expect(advanced() === there, 'the same Advanced').toBe(true);
}, 40000);
