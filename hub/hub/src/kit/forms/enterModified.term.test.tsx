// The terminal's TextField `onEnter`, as the web's (fields.tsx): only a plain Enter is the field's own. Alt+Enter does
// not run `onEnter`; it goes to the form as any other Enter would. And the terminal's
// DateTimeField holds an Enter on a time the clock skips that day (02:30 in New York on the spring-forward day), as
// one that does not read: the time says why and nothing is submitted.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DateTimeField } from './DateTimeField';
import { TextField } from './fields';
import { Form, FormFooter } from './more';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Field({ log }: { log: string[] }) {
  const [v, setV] = useState('');
  return (
    <FocusRoot>
      <Form onSubmit={() => log.push('form')}>
        <TextField label="Name" value={v} onChange={setV} onEnter={() => log.push('enter')} />
        <FormFooter dirty requireDirty={false} />
      </Form>
    </FocusRoot>
  );
}

// A terminal sends Ctrl+Enter and Shift+Enter as a plain Enter (the same byte), so Alt+Enter is the one modified Enter
// a field can tell apart.
test('Alt+Enter in a field with onEnter runs no onEnter and goes to the form; a plain Enter runs onEnter', async () => {
  const log: string[] = [];
  t = await drawTest(<Field log={log} />, { width: 80, height: 10 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('ada');
  await t.settle();
  t.mockInput.pressEnter({ meta: true });
  await t.settle();
  expect(log).toEqual(['form']);
  t.mockInput.pressEnter();
  await t.settle();
  expect(log).toEqual(['form', 'enter']);
});

const savedTz = process.env.TZ;
beforeAll(() => { process.env.TZ = 'America/New_York'; });
afterAll(() => { if (savedTz === undefined) delete process.env.TZ; else process.env.TZ = savedTz; });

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

test('DateTimeField: Enter on a time the clock skips that day shows why and sends nothing', async () => {
  const sent: Array<number | null> = [];
  t = await drawTest(<When sent={sent} />, { width: 100, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-03-08');
  t.mockInput.pressTab();
  await t.mockInput.typeText('02:30');
  await t.settle();
  t.mockInput.pressEnter();
  const out = await t.settle();
  expect(sent).toEqual([]);
  expect(out.replace(/\s+/g, ' ')).toContain('the clock skips it');
});
