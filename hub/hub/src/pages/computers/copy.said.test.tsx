// A copy that was taken on is said: its window closes, a line tells that the copy is being made, and the list shows it.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeToast, toastQueue } from '../../kit/states/Toast.store';
import { computers, copyRuns, copySends } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 30000 };
const atlas = computers[0]!;
const open = `/computers?sel=${encodeURIComponent(handleOf(atlas))}&tab=ports`;
const said = () => toastQueue().visibleToasts.map((x) => x.content.title);
const making = (name: string) => strings['first.making'].replace('{{name}}', name);

/** Opens Copy from the open computer's menu and sends it under the suggested name. */
async function pressCopy(name?: string) {
  await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', atlas.name) }, T));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.copy'] }, T));
  const dlg = await screen.findByRole('dialog', {}, T);
  const go = within(dlg).getByRole('button', { name: strings['copyd.go'] });
  if (name) {
    const field = within(dlg).getByLabelText(strings['field.name']);
    await userEvent.clear(field);
    await userEvent.type(field, name);
  }
  await waitFor(() => expect(go).toBeEnabled(), T);
  await userEvent.click(go);
  return dlg;
}
async function copyIt() {
  await pressCopy();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
}

beforeEach(() => { copySends.length = 0; Object.assign(copyRuns, { ms: 12_000, ends: 'running' }); for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); });

describe('computers: a copy that was taken on', () => {
  it('is said to be being made, and stands in the list as being made', async () => {
    const { router } = await renderPage(page, { state: 'world', path: open });
    await copyIt();
    await waitFor(() => expect(said()).toEqual([making(`${atlas.name}-copy`)]), T);
    await act(async () => { await router.navigate({ to: '/computers', search: {} } as never); });
    const card = (await screen.findByRole('link', { name: `${atlas.name}-copy` }, T)).closest('li, article, [data-computer]') as HTMLElement;
    expect(within(card).getAllByText(strings['making.note']).length).toBeGreaterThan(0);
  }, 90000);

  it('is said also while the list does not show it yet', async () => {
    await renderPage(page, { state: 'many', path: open });
    await copyIt();
    await waitFor(() => expect(said()).toEqual([making(`${atlas.name}-copy`)]), T);
  }, 90000);

  it('refused at the press: the window stays with the reason and the typed name, and nothing is said to be being made', async () => {
    await renderPage(page, { state: 'world', path: open });
    const dlg = await pressCopy(atlas.name);
    expect(await within(dlg).findByRole('alert', {}, T)).toBeInTheDocument();
    expect(within(dlg).getByLabelText(strings['field.name'])).toHaveValue(atlas.name);
    expect(said()).toEqual([]);
  }, 90000);

  it('failed later: its card says so and its page says why, as for a new computer; it is never called ready', async () => {
    Object.assign(copyRuns, { ms: 0, ends: 'failed' });
    const { router } = await renderPage(page, { state: 'world', path: open });
    await copyIt();
    await act(async () => { await router.navigate({ to: '/computers', search: {} } as never); });
    const link = await screen.findByRole('link', { name: `${atlas.name}-copy` }, T);
    expect(within(link.closest('li') as HTMLElement).getByText(strings['state.failed'])).toBeInTheDocument();
    await userEvent.click(link);
    expect(await screen.findByText((x) => x.includes(strings['ov.failed.COPY_FAILED']), {}, T)).toBeInTheDocument();
    expect(said()).toEqual([]);
  }, 90000);
});
