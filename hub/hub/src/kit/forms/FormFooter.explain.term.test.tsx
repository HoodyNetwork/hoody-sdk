// FormFooter `explain` in the terminal, as on the web: an untouched form says "No changes yet." beside its buttons;
// without `explain` the footer shows no line; once edited the line is "Unsaved changes" as before.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import type { ReactElement } from 'react';
import { Form, FormFooter } from './more';

const frame = async (el: ReactElement) => {
  const t = await drawTest(<FocusRoot>{el}</FocusRoot>, { width: 80, height: 6 });
  const out = await t.settle();
  t.renderer.destroy();
  return out;
};

test('explain: an untouched form says why its submit is off', async () => {
  const out = await frame(<Form onSubmit={() => {}}><FormFooter dirty={false} explain onCancel={() => {}} submitLabel="Save" /></Form>);
  expect(out).toContain('No changes yet.');
});

test('without explain: no line', async () => {
  const out = await frame(<Form onSubmit={() => {}}><FormFooter dirty={false} onCancel={() => {}} submitLabel="Save" /></Form>);
  expect(out).not.toContain('No changes yet.');
});

test('edited: "Unsaved changes", not the explain line', async () => {
  const out = await frame(<Form onSubmit={() => {}}><FormFooter dirty explain onCancel={() => {}} submitLabel="Save" /></Form>);
  expect(out).toContain('Unsaved changes');
  expect(out).not.toContain('No changes yet.');
});

test('a locked form (read-only, held) never says "No changes yet."', async () => {
  const out = await frame(<Form onSubmit={() => {}} locked><FormFooter dirty={false} explain onCancel={() => {}} submitLabel="Save" /></Form>);
  expect(out).not.toContain('No changes yet.');
});
