// The terminal form's validation and footer, as the web's:
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A disabled field is out of validation (a browser bars a disabled input): a required empty one never blocks the submit | 'disabled' |
// | 2 | An explicit 'native' field with a page error blocks the submit (React Aria's custom validity), as DateField's unfinished date does on the web | 'native page error' |
// | 3 | Without an explicit behaviour a page error validates 'aria' and the form still submits (pageErrorProps) | 'aria page error' |
// | 4 | NumberField: leaving after a change shows the field's own error (the change is judged against the number at focus) | 'number leave' |
// | 5 | FormFooter: failedDetail only on kind failed; not sent keeps its own words | 'not sent' |
// | 6 | FormFooter: Discard only while there is something to discard | 'discard' |
// | 7 | FormFooter explain: the off submit says why (its disabled reason), so it stays reachable | 'explain reason' |
import { afterEach, expect, test } from 'bun:test';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Form, FormFooter, NumberField } from './more';
import { TextField } from './fields';
import formStrings from './forms.strings.en.json';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);

function Two({ sent, second }: { sent: string[]; second: (v: string, set: (v: string) => void) => ReactNode }) {
  const [name, setName] = useState('ada');
  const [other, setOther] = useState('');
  return (
    <FocusRoot>
      <Form onSubmit={() => sent.push(name)}>
        <TextField label="Name" value={name} onChange={setName} autoFocus />
        {second(other, setOther)}
        <FormFooter dirty requireDirty={false} />
      </Form>
    </FocusRoot>
  );
}

// A disabled required field must not stop the submit or take the focus: nobody can fill it.
test('disabled: a required, empty, disabled field never blocks the submit', async () => {
  const sent: string[] = [];
  t = await drawTest(<Two sent={sent} second={(v, set) => <TextField label="Code" value={v} onChange={set} isRequired isDisabled />} />, { width: 70, height: 14 });
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual(['ada']);
});

// An explicit 'native' (DateField's unfinished date, ColorPicker's hex) refuses the submit with its error, as the web.
test('native page error: an explicit native field with an error blocks the submit', async () => {
  const sent: string[] = [];
  t = await drawTest(<Two sent={sent} second={(v, set) => <TextField label="Date" value={v} onChange={set} errorMessage="Not a date" validationBehavior="native" />} />, { width: 70, height: 14 });
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual([]);
  expect(await t.settle()).toContain('Not a date');
});

test('aria page error: a page error with no behaviour asked shows and still lets the form submit', async () => {
  const sent: string[] = [];
  t = await drawTest(<Two sent={sent} second={(v, set) => <TextField label="Date" value={v} onChange={set} errorMessage="Taken" />} />, { width: 70, height: 14 });
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual(['ada']);
});

// The leave is judged against the number at focus, in the render that holds the committed number, so the error of a
// number changed by typing shows when the focus leaves.
test('number leave: leaving after a change shows the field error', async () => {
  t = await drawTest(
    <FocusRoot>
      <Form onSubmit={() => {}}>
        <NumberField label="Minute" defaultValue={5} validate={(n) => (n > 10 ? 'At most 10' : true)} autoFocus />
        <TextField label="Note" />
      </Form>
    </FocusRoot>,
    { width: 70, height: 14 },
  );
  await t.settle();
  await t.mockInput.typeText('0');
  await t.settle();
  t.mockInput.pressTab();
  const out = await t.settle();
  expect(out).toContain('50');
  expect(out).toContain('At most 10');
});

const PAGE = 'A computer with this name already exists in this project.';

test('not sent: a page refusal sentence (failedDetail) is not shown; the not-sent words are', async () => {
  t = await drawTest(<FocusRoot><Form onSubmit={() => {}}><FormFooter dirty onSubmit={() => {}} outcome={{ kind: 'not_sent' }} failedDetail={PAGE} /></Form></FocusRoot>, { width: 100, height: 8 });
  const out = await t.settle();
  expect(out).not.toContain(PAGE);
  expect(out).toContain(formStrings['outcome.notSent']);
});

test('discard: no Discard on an untouched form; one once it is edited', async () => {
  const draw = async (dirty: boolean) => {
    t?.renderer.destroy();
    t = await drawTest(<FocusRoot><Form onSubmit={() => {}}><FormFooter dirty={dirty} onDiscard={() => {}} onCancel={() => {}} /></Form></FocusRoot>, { width: 80, height: 6 });
    await t.settle();
    return queryAllByRole(tree(), 'button', { name: formStrings['form.discard'] }).length;
  };
  expect(await draw(false)).toBe(0);
  expect(await draw(true)).toBe(1);
});

test('explain reason: the off submit of an untouched form carries "No changes yet." as its reason', async () => {
  t = await drawTest(<FocusRoot><Form onSubmit={() => {}}><FormFooter dirty={false} explain onCancel={() => {}} submitLabel="Save" /></Form></FocusRoot>, { width: 80, height: 6 });
  await t.settle();
  const save = getByRole(tree(), 'button', { name: 'Save' });
  expect(save.states.disabled).toBe(true);
  expect(save.description ?? '').toContain(formStrings['form.noChanges']);
});
