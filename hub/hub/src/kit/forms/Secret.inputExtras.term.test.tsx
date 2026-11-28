// SecretInput's sign-up extras in the terminal (as the web field has them, Secret.inputExtras.test.tsx): `labelAction`
// drawn on the label's row, `isInvalid` marks the field with no error line, and a `maskKey` change masks a shown value
// again in the same render, so no frame draws a value the page wrote while it was shown.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { Button } from '../controls/Button';
import { SecretInput } from './Secret';

const W = { width: 100, height: 14 };

test('labelAction sits on the label row, after the label', async () => {
  const t = await drawTest(
    <FocusRoot>
      <SecretInput label="Password" value="" onChange={() => {}} labelAction={<Button size="sm" variant="ghost" onPress={() => {}}>Generate</Button>} />
    </FocusRoot>,
    W,
  );
  const f = await t.settle();
  const row = f.split('\n').find((l) => l.includes('Password'));
  expect(row).toBeDefined();
  expect(row).toContain('Generate');
  expect(row!.indexOf('Generate')).toBeGreaterThan(row!.indexOf('Password'));
});

test('isInvalid draws no error line of its own', async () => {
  const t = await drawTest(<FocusRoot><SecretInput label="Password" value="" onChange={() => {}} isInvalid /></FocusRoot>, W);
  const f = await t.settle();
  expect(f).not.toContain('✗');
});

test('a maskKey change with a new value: no frame shows it', async () => {
  let write: (v: string) => void = () => {};
  function P() {
    const [value, setValue] = useState('hand1');
    const [key, setKey] = useState(0);
    write = (v) => { setValue(v); setKey((k) => k + 1); };
    return <FocusRoot><SecretInput label="Password" value={value} onChange={setValue} maskKey={key} /></FocusRoot>;
  }
  const t = await drawTest(<P />, W);
  t.mockInput.pressTab();
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  let f = await t.settle();
  expect(f).toContain('hand1');
  write('page22');
  f = await t.settle();
  expect(f).not.toContain('page22');
  expect(f).toContain('Show');
});
