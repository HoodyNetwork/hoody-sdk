// Every field a kind of storage requires stands in the window's second step: a hidden one kept Next off for good, naming a field nobody sees.
import { renderPage, userEvent } from '@app/testing';
import { useStrings } from '@kit';
import { definePage } from '@kit/page';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AddStorage, type AddStorageProps } from './AddStorage';
import { ChangeKey } from '../places/ChangeKey';
import { CHOICES, providerOf } from './providers';
import strings from './strings.en.json';
import { fieldLabel } from './words';

const runner = { held: null, outcome: undefined, reset: () => {}, run: vi.fn(), hold: undefined, dismiss: () => {} };
const send = { runner, own: true, check: async () => {} } as never;
let words: string[] = [];
let props = {} as AddStorageProps;
function Probe({ value }: { value: string }) {
  const t = useStrings(strings);
  const type = CHOICES.find((x) => x.value === value)!.type;
  words = providerOf(type)!.fields.filter((f) => f.required && f.key !== 'provider').map((f) => (f.key === 'token' && providerOf(type)!.token ? strings['add.paste'] : fieldLabel(t, f)));
  return <AddStorage {...props} start={value} />;
}
props = { c: { id: 'c', name: 'atlas', project_id: 'p' }, isOpen: true, onClose: () => {}, connect: send, mount: send, forget: () => {}, canSend: true, mounts: [], open: async () => null };
afterEach(cleanup);

// OneDrive's drive comes out of its one paste (add.test.tsx).
it.each(CHOICES.filter((c) => c.type !== 'onedrive').map((c) => [c.value]))('%s: every required field is there', async (value) => {
  await renderPage(definePage({ id: 'x', path: '/x', title: 'title', layout: 'custom', load: async () => ({ default: () => <Probe value={value} /> }), status: 'ready', sensitive: false, strings: { title: 'x' } }), { path: '/x' });
  const dialog = await screen.findByRole('dialog');
  for (const w of words) expect(within(dialog).getAllByLabelText((s) => s.startsWith(w)).length, w).toBeGreaterThan(0);
}, 20_000);

it('a new key for Mail.ru: its password can be typed, the token is not the only way', async () => {
  const change = { runner, saving: false, save: vi.fn() } as never;
  const Key = () => <ChangeKey c={{ id: 'c', name: 'atlas', project_id: 'p' } as never} b={{ id: 'b', type: 'mailru', user: 'ada' } as never} name="Mail.ru" isOpen change={change} onClose={() => {}} onSaved={() => {}} />;
  await renderPage(definePage({ id: 'x', path: '/x', title: 'title', layout: 'custom', load: async () => ({ default: Key }), status: 'ready', sensitive: false, strings: { title: 'x' } }), { path: '/x' });
  expect(within(await screen.findByRole('dialog')).getAllByLabelText(/^Pass/).length).toBeGreaterThan(0);
}, 20_000);

it('nothing can be sent for now: the last step says why, not that the person has no right', async () => {
  const at = () => <AddStorage {...props} start="mega" canSend={false} why="Another change is under way." />;
  await renderPage(definePage({ id: 'x', path: '/x', title: 'title', layout: 'custom', load: async () => ({ default: at }), status: 'ready', sensitive: false, strings: { title: 'x' } }), { path: '/x' });
  const dialog = await screen.findByRole('dialog');
  await userEvent.type(within(dialog).getByLabelText(/^User/), 'ada');
  await userEvent.type(within(dialog).getByLabelText(/^Pass/), 'sample');
  await userEvent.click(within(dialog).getByRole('button', { name: strings['add.next'] }));
  expect((await within(dialog).findAllByText('Another change is under way.')).length).toBeGreaterThan(0);
  expect(within(dialog).queryByText(strings.noWrite)).toBeNull();
}, 20_000);
