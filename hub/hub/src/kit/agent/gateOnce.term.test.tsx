// GateCard.term: the approval of a timer that runs once says so above its entry, which stays on the card (the web's twin: gateOnce.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { onceTime } from '../onceTimer';
import { GateCard } from './GateCard';
import { withGateArm } from './gateArm';

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

const entry = {
  name: 'hoody-timer-call-mum', comment: 'once 2026-12-26T14:00:00Z', command: 'sh /home/user/.hoody/timers/call-mum-0a1b2c3d4e5f/timer.sh run',
  schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *', expires_at: '2027-01-02T16:00:00Z',
};

test.each([['a one-time timer', entry, true], ['an entry that says nothing of itself', { ...entry, comment: undefined }, false]] as const)('%s', async (_what, e, says) => {
  restore = withGateArm(0);
  const t = await drawTest(
    <FocusRoot><Box width={78}>
      <GateCard gate={{ kind: 'confirm', risk: '', tool: 'hoody_cron', params: { action: 'create', entry: e } }} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />
    </Box></FocusRoot>,
    { width: 80, height: 40 },
  );
  const f = await t.settle();
  const line = f.indexOf(`The timer says: once, ${onceTime(Date.UTC(2026, 11, 26, 14, 0))}`);
  expect(line > -1, f).toBe(says);
  expect(f).toContain('0,15,30,45');
  if (says) expect(line).toBeLessThan(f.indexOf('0,15,30,45'));
  t.renderer.destroy();
});
