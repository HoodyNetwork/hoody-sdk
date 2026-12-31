// drawn: a terminal sends no key-down before Enter submits a form, which only the terminal's own form shows
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Button } from './Button';
import { Form } from '../forms/Form';
import { TextField } from '../forms/fields';
import { routed } from '../layouts/termHarness';
import { useQuotePress } from './useQuotePress';

test('Enter in a terminal form submits the armed quote once without a browser keydown', async () => {
  const sent: Array<number | undefined> = [];
  function Order() {
    const order = useQuotePress('month', 3500, false, () => true, (total) => sent.push(total));
    return <Form ref={order.formRef} onSubmit={order.submit}><TextField label="Name" defaultValue="Ada" /></Form>;
  }
  const t = await drawTest(routed(() => <Order />).element, { width: 50, height: 8 });
  try {
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    t.mockInput.pressEnter();
    await t.settle();
    expect(sent).toEqual([3500]);
  } finally {
    t.renderer.destroy();
  }
});

test('one terminal key without a press start sends the displayed total once', async () => {
  const sent: Array<number | undefined> = [];
  function Order() {
    const order = useQuotePress('month', 3500, false, () => true, (total) => sent.push(total));
    return <Button {...order.button}>Order</Button>;
  }
  const t = await drawTest(routed(() => <Order />).element, { width: 40, height: 3 });
  try {
    await t.settle();
    t.mockInput.pressTab();
    t.mockInput.pressEnter();
    await t.settle();
    expect(sent).toEqual([3500]);
  } finally {
    t.renderer.destroy();
  }
});
