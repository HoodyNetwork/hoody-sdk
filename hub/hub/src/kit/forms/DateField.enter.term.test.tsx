// DateField in the terminal: the first Enter on an unfinished date shows its error and submits nothing, as the web's
// does (there the native refusal reads the error the Enter just showed). A finished date submits on Enter.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DateField } from './DateField';
import { Form, FormFooter } from './more';
import strings from './DateTimeField.strings.en.json';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function P({ sent, start }: { sent: string[]; start: string }) {
  const [v, setV] = useState(start);
  return (
    <FocusRoot>
      <Form onSubmit={() => sent.push(v)}>
        <DateField label="Starts" value={v} onChange={setV} />
        <FormFooter dirty requireDirty={false} />
      </Form>
    </FocusRoot>
  );
}

test('an unfinished date: the first Enter shows the error and sends nothing', async () => {
  const sent: string[] = [];
  t = await drawTest(<P sent={sent} start="" />, { width: 70, height: 12 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-1');
  await t.settle();
  t.mockInput.pressEnter();
  const out = await t.settle();
  expect(sent).toEqual([]);
  expect(out).toContain(strings['dt.dateInvalid']);
});

test('a finished date submits on Enter', async () => {
  const sent: string[] = [];
  t = await drawTest(<P sent={sent} start="" />, { width: 70, height: 12 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-01-05');
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual(['2026-01-05']);
});
