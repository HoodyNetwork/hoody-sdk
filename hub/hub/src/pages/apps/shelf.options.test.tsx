// Vitest: Options, opened from an app's menu on the shelf: its variables hide what is typed, stay with their own row, are
// wiped when the page is hidden, and a bad name is said once.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { ops } from './parts/ops';
import shelf from './shelf/strings.en.json';
import strings from './strings.en.json';

const wait = { timeout: 12_000 };
const NAME = 'GIMP';
// A variable value's label names its row (kit EnvRows: "Variable 1 value").
const valueLabel = new RegExp(`^${strings['opt.envValue.n'].replace('{{n}}', '\\d+')}$`);

/** Options for one app, with `rows` empty variables. */
async function options(rows: number) {
  await renderPage(page, { state: 'shelf-new', path: '/apps' });
  await userEvent.click(await screen.findByRole('button', { name: shelf.menuName.replace('{{name}}', NAME) }, wait));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${shelf['view.change']}`) }, wait));
  const drawer = await screen.findByRole('dialog', { name: strings['opt.title'].replace('{{name}}', NAME) }, wait);
  for (let i = 0; i < rows; i++) await userEvent.click(within(drawer).getByRole('button', { name: strings['opt.add'] }));
  return { drawer, values: () => within(drawer).getAllByLabelText(valueLabel) as HTMLInputElement[] };
}

describe('Options from the shelf', () => {
  beforeEach(() => ops.reset());

  it('removing a row never shows the next row\'s hidden value (rows keep their own id)', async () => {
    const { drawer, values } = await options(2);
    await userEvent.type(values()[0]!, 'first-secret');
    await userEvent.type(values()[1]!, 'second-secret');
    await userEvent.click(within(drawer).getAllByRole('button', { name: 'Show what you typed' })[0]!);
    await userEvent.click(within(drawer).getByRole('button', { name: strings['opt.removeRow'].replace('{{n}}', '1') }));
    expect(values()).toHaveLength(1);
    expect(values()[0]!.type).toBe('password');
    expect(values()[0]!.value).toBe('second-secret');
  }, 40_000);

  it('a value stays inside the secret boundary', async () => {
    const { values } = await options(1);
    expect(values()[0]!.closest('[data-secret]')).not.toBeNull();
  }, 40_000);

  it('a bad name is said once under the rows, naming its row, as an alert, and nothing opens', async () => {
    const { drawer } = await options(1);
    await userEvent.type(within(drawer).getByLabelText(strings['opt.envName.n'].replace('{{n}}', '1')), '1bad');
    await userEvent.click(within(drawer).getByRole('button', { name: strings['opt.open'] }));
    expect(within(drawer).getByRole('alert')).toHaveTextContent(strings['opt.envErrAt'].replace('{{n}}', '1').replace('{{why}}', strings['opt.nameBad']));
    expect(within(drawer).getAllByText(strings['opt.nameBad'], { exact: false })).toHaveLength(1);
    expect(ops.get().launches).toHaveLength(0);
  }, 40_000);

  it('a page that is hidden wipes every value, not only the last one typed', async () => {
    const { values } = await options(2);
    await userEvent.type(values()[0]!, 'one-secret');
    await userEvent.type(values()[1]!, 'two-secret');
    expect(values().map((v) => v.value)).toEqual(['one-secret', 'two-secret']);
    window.dispatchEvent(new Event('pagehide'));
    await waitFor(() => expect(values().map((v) => v.value)).toEqual(['', '']));
  }, 40_000);
});
