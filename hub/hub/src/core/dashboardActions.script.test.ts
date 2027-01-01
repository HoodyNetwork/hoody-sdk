// Vitest: how a dashboard's button of a script ends. An answer with hoody-exec's execution id is the script's own, so its 503 is
// "failed"; the same code without the id came from the way there, and a 504 may leave work running: both stay "unknown".
import { beforeEach, expect, it } from 'vitest';
import { setTarget } from './ctx';
import { carryOut, type ActionTarget } from './dashboardActions';
import { boot, onFetch, R1, TARGET } from './test/env';

const at = { connection: { shape: 'script', path: '/job', folder: 1 } as unknown as ActionTarget['connection'], target: TARGET };

beforeEach(() => { boot({ realm: R1 }); setTarget(TARGET); });

it.each([
  [200, true, 'done'], [500, true, 'failed'], [502, true, 'failed'], [503, true, 'failed'], [504, true, 'unknown'],
  [502, false, 'unknown'], [503, false, 'unknown'], [504, false, 'unknown'],
] as const)('%i, the script answered itself: %s, is %s', async (status, own, last) => {
  onFetch(() => ({ status, ...(own ? { headers: { 'x-execution-id': 'ex_1' } } : {}), text: 'x' }));
  expect(await carryOut('script.run', at)).toBe(last);
});
