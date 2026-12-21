// The terminal's DateTimeField and ColorPicker: Enter on a part that does not read yet (a date `2026-1`, a time `9:`, a
// colour `gg`) shows that part's error and submits nothing, as the web's (its native refusal reads the error the Enter
// just showed); a finished value submits on Enter. The same rule as DateField (DateField.enter.term.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { ColorPicker } from './ColorPicker';
import { DateTimeField } from './DateTimeField';
import { Form, FormFooter } from './more';
import cpStrings from './ColorPicker.strings.en.json';
import dtStrings from './DateTimeField.strings.en.json';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function When({ sent }: { sent: Array<number | null> }) {
  const [v, setV] = useState<number | null>(null);
  return (
    <FocusRoot>
      <Form onSubmit={() => sent.push(v)}>
        <DateTimeField label="Starts" value={v} onChange={setV} />
        <FormFooter dirty requireDirty={false} />
      </Form>
    </FocusRoot>
  );
}

function Colour({ sent }: { sent: string[] }) {
  const [v, setV] = useState('');
  return (
    <FocusRoot>
      <Form onSubmit={() => sent.push(v)}>
        <ColorPicker label="Colour" value={v} onChange={setV} />
        <FormFooter dirty requireDirty={false} />
      </Form>
    </FocusRoot>
  );
}

test('DateTimeField: Enter on an unfinished date shows the error and sends nothing', async () => {
  const sent: Array<number | null> = [];
  t = await drawTest(<When sent={sent} />, { width: 80, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-1');
  await t.settle();
  t.mockInput.pressEnter();
  const out = await t.settle();
  expect(sent).toEqual([]);
  expect(out).toContain(dtStrings['dt.dateInvalid']);
});

test('DateTimeField: Enter on an unfinished time shows the error and sends nothing', async () => {
  const sent: Array<number | null> = [];
  t = await drawTest(<When sent={sent} />, { width: 80, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-01-05');
  t.mockInput.pressTab();
  await t.mockInput.typeText('9:');
  await t.settle();
  t.mockInput.pressEnter();
  const out = await t.settle();
  expect(sent).toEqual([]);
  expect(out).toContain(dtStrings['dt.timeInvalid']);
});

test('DateTimeField: a finished date and time submit on Enter', async () => {
  const sent: Array<number | null> = [];
  t = await drawTest(<When sent={sent} />, { width: 80, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-01-05');
  t.mockInput.pressTab();
  await t.mockInput.typeText('09:30');
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent.length).toBe(1);
  expect(typeof sent[0]).toBe('number');
});

test('ColorPicker: Enter on a colour that does not read shows the error and sends nothing; a finished one submits', async () => {
  const sent: string[] = [];
  t = await drawTest(<Colour sent={sent} />, { width: 100, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  t.mockInput.pressTab();
  await t.mockInput.typeText('gg');
  await t.settle();
  t.mockInput.pressEnter();
  const out = await t.settle();
  expect(sent).toEqual([]);
  // The field's error wraps at this width; compare its words, not its line breaks.
  expect(out.replace(/\s+/g, ' ')).toContain(cpStrings['cp.hexInvalid']);
  for (let i = 0; i < 2; i++) t.mockInput.pressBackspace();
  await t.mockInput.typeText('#4CC');
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual(['#44CCCC']);
});
