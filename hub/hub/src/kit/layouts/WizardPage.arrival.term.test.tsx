// A wizard's step change puts the arrival guard on what then has the focus: a second Enter right after Next never
// presses the next step's control, also when the step has no control and the footer's button stays focused in Next's
// place with a new action (Next turned Create on a review step).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { withArrival } from '../../term/prim/arrival';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { WizardFooter, WizardPage } from './Layouts';
import { Button } from '../controls/Button';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; __resetKeptScroll(); });

const steps = [{ id: 'pick', label: 'Pick' }, { id: 'review', label: 'Review' }];
function W({ log }: { log: string[] }) {
  const [i, set] = useState(0);
  const last = i === steps.length - 1;
  return (
    <WizardPage header={{ title: 'New realm' }} steps={steps} current={i}
      footer={<WizardFooter primary={<Button variant="primary" autoFocus onPress={() => { if (last) log.push('create'); else set(i + 1); }}>{last ? 'Create' : 'Next'}</Button>} />}>
      <Text>{last ? 'Name: atlas' : 'Pick a computer'}</Text>
    </WizardPage>
  );
}
async function enter(): Promise<void> { t!.mockInput.pressEnter(); await t!.settle(); await t!.settle(); }

test('Enter twice on Next: the review step opens and Create is not pressed; a later Enter creates', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  t = await drawTest(routed(() => <W log={log} />).element, { width: 100, height: 20 });
  await t.settle(); await t.settle();
  // Next has the focus (its autoFocus); the person presses Enter on it.
  expect(await t.settle()).toContain('Pick a computer');
  await enter();
  await new Promise((r) => setTimeout(r, 10));
  expect(await t.settle()).toContain('Name: atlas');
  now += 50;
  await enter();
  expect(log).toEqual([]);
  now += 400;
  await enter();
  expect(log).toEqual(['create']);
});
