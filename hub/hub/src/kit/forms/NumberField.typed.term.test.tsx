// NumberField in the terminal reads what a person types as the field's parser reads it (NumberField.typed.test.tsx is
// the web side): zeros in front and a point at the end are read the same way, and a Form around it sends the number.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { Form, NumberField, NumberTextField } from './more';

/** Bytes as one read of the terminal. */
const read = (t: TestTerm, bytes: string): void => {
  (t.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): unknown } }).stdin.emit('data', Buffer.from(bytes));
};

/** A Form around an empty NumberField: what each change and each Enter sends. */
function Sent({ got, sent }: { got: number[]; sent: number[] }) {
  const [n, setN] = useState(Number.NaN);
  return (
    <FocusRoot>
      <Form onSubmit={() => sent.push(n)}>
        <NumberField label="Memory" value={n} minValue={0} maxValue={99999} step={0.5} onChange={(v) => { got.push(v); setN(v); }} autoFocus />
      </Form>
    </FocusRoot>
  );
}

for (const [typed, n] of [['030', 30], ['12.', 12]] as const) {
  test(`"${typed}" typed and Enter: the field reads ${n} and the form sends it`, async () => {
    const got: number[] = [];
    const sent: number[] = [];
    const t = await drawTest(<Sent got={got} sent={sent} />, { width: 60, height: 10 });
    await t.mockInput.typeText(typed);
    let f = await t.settle();
    expect(f).toContain(typed);
    t.mockInput.pressEnter();
    f = await t.settle();
    expect(got).toEqual([n]);
    expect(sent).toEqual([n]);
    expect(f).toContain(String(n));
    t.renderer.destroy();
  });

  test(`"${typed}" and Enter in one read: the same number is sent`, async () => {
    const got: number[] = [];
    const sent: number[] = [];
    const t = await drawTest(<Sent got={got} sent={sent} />, { width: 60, height: 10 });
    read(t, `${typed}\r`);
    await t.settle();
    expect(got).toEqual([n]);
    expect(sent).toEqual([n]);
    t.renderer.destroy();
  });
}

/** A NumberTextField whose page follows every key, and what the page was told. */
function Follows({ from, decimals, got }: { from: string; decimals?: 2; got: string[] }) {
  const [v, setV] = useState(from);
  return <FocusRoot><NumberTextField label="Days" value={v} minValue={1} maxValue={99} {...(decimals ? { decimals } : {})} onChange={(x) => { got.push(x); setV(x); }} autoFocus /></FocusRoot>;
}

test('an arrow back to the number from before the typing: the page hears it', async () => {
  const got: string[] = [];
  const t = await drawTest(<Follows from="5" got={got} />, { width: 60, height: 10 });
  t.mockInput.pressBackspace();
  await t.settle();
  await t.mockInput.typeText('6');
  await t.settle();
  t.mockInput.pressArrow('down');
  const f = await t.settle();
  expect(got.at(-1)).toBe('5');
  expect(f).toMatch(/\[−\] 5 /);
  t.renderer.destroy();
});

test('digits after the point are deleted and typed anew as on the web', async () => {
  const got: string[] = [];
  const t = await drawTest(<Follows from="1.05" decimals={2} got={got} />, { width: 60, height: 10 });
  t.mockInput.pressBackspace();
  expect(await t.settle()).toContain('1.0 ');
  await t.mockInput.typeText('7');
  expect(await t.settle()).toContain('1.07');
  expect(got).toEqual(['1', '1.07']);
  t.renderer.destroy();
});
