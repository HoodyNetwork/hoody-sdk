// A page keeps up with the fixture side (core/fixture-seam.ts pageFixtures). bun loads app/fixtures.ts anew after a test file
// that replaced a module (mock.module) and keeps the seam: the page went on asking the first copy, whose state no later
// test sets, and Billing drew the sample answer of an earlier file (servers/order-sum.term.test.tsx after
// server-request.term and kit/states/Handoff.leak.term).
import { afterAll, expect, test } from 'bun:test';
import { fixtureSource, fixtureStore } from '@app/fixtures';
import { installFixtureSeam, pageFixtures } from '@core/fixture-seam';
import type { FallbackSource } from '@core/source';

const answering = (word: string): FallbackSource => ({ useQuery: () => ({ data: word }), useMutation: () => ({ data: word }) }) as unknown as FallbackSource;
const asked = (): unknown[] => {
  const page = pageFixtures('seam-again')!;
  return [page.useQuery('list').data, (page.useMutation('save') as unknown as { data: unknown }).data];
};

// The real parts are put back as app/fixtures.ts installs them: every later file of the process draws from them.
afterAll(() => {
  installFixtureSeam({ page: (id) => fixtureSource(id) as unknown as FallbackSource, latency: () => fixtureStore.get().latency });
});

test('a page asks the fixture side installed last, and builds its source once for each', () => {
  let built = 0;
  installFixtureSeam({ page: () => { built++; return answering('first'); } });
  const page = pageFixtures('seam-again');
  expect(asked()).toEqual(['first', 'first']);
  expect(asked()).toEqual(['first', 'first']);
  expect(built).toBe(1);

  installFixtureSeam({ page: () => { built++; return answering('second'); } });
  expect(asked()).toEqual(['second', 'second']);
  expect(built).toBe(2);
  // The page's own object stays the same: a page data module holds it from its load.
  expect(pageFixtures('seam-again')).toBe(page!);

  // Another part installed later (the world's computers) changes nothing for the page.
  installFixtureSeam({ latency: () => 'instant' });
  expect(asked()).toEqual(['second', 'second']);
  expect(built).toBe(2);
});
