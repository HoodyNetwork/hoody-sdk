// In an open Bot: the restart that updates its computer. A block on top of the column at the right, or one row over the message box where
// there is no such column. It asks first, Later takes it away, and one that goes on or did not help stays, whatever else is shown.
import { answers, beginRestart, computerLifecycleRoute, fixtureSession, fixtureWorld, reply, resetRestarts } from '@core';
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import words from '@kit/states/RestartComputer.strings.en.json';
import { closeToast, toastQueue } from '@kit/states/Toast.store';
import { GATHER_MS } from '@kit/states/restartNotice';
import { afterEach, beforeAll, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); resetRestarts(); });

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const TITLE = 'Restart atlas to update it';
const block = async () => {
  await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
  const side = await screen.findByRole('complementary', { name: strings['place.beside'] }, { timeout: 8000 });
  const title = await within(side).findByRole('heading', { name: TITLE }, { timeout: 8000 });
  return { side, title, part: title.closest('section')! };
};

it('stands first and once, says why, and Restart asks before anything is sent', async () => {
  const { side, part } = await block();
  expect(side.firstElementChild).toBe(part);
  expect(screen.getAllByText(new RegExp(TITLE))).toHaveLength(1);
  expect(part.textContent).toContain(words['update.why']);
  fireEvent.click(within(part).getByRole('button', { name: 'Restart atlas' }));
  expect(await screen.findByRole('alertdialog')).toBeVisible();
  expect(part.textContent).toContain(words['update.why']);
});

it('says it in the chat alone, with no notice beside it', async () => {
  const { title } = await block();
  await act(() => new Promise((r) => setTimeout(r, GATHER_MS + 400)));
  expect(title).toBeVisible();
  expect(toastQueue().visibleToasts).toHaveLength(0);
});

it('over the list of Bots a late one is a notice, and its Restart only opens the question', async () => {
  const sent: string[] = [];
  await renderPage(page, { path: '/bots?view=all', rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.refused(403, 'FORBIDDEN'); })] });
  await waitFor(() => expect(toastQueue().visibleToasts.map((x) => x.content.title)).toEqual([TITLE]), { timeout: 8000 });
  expect(screen.queryByText(new RegExp(TITLE))).toBeNull();
  const press = async () => {
    const [notice] = toastQueue().visibleToasts;
    act(() => { notice!.content.action!.onAction(); closeToast(notice!.key); });
    const question = await screen.findByRole('alertdialog');
    await act(() => new Promise((r) => setTimeout(r, GATHER_MS + 400)));
    expect(toastQueue().visibleToasts).toEqual([]);
    return question;
  };
  // "Not now" is no closing of the notice: it comes back, and asks again.
  fireEvent.click(within(await press()).getByRole('button', { name: words['ask.later'] }));
  await waitFor(() => expect(toastQueue().visibleToasts.map((x) => x.content.title)).toEqual([TITLE]), { timeout: 8000 });
  const again = await press();
  expect(sent).toEqual([]);
  // What came of it is said in the line, with its way out, and no notice beside it.
  fireEvent.click(within(again).getByRole('button', { name: words['ask.go'] }));
  expect(await screen.findByRole('button', { name: words.again }, { timeout: 8000 })).toBeVisible();
  await act(() => new Promise((r) => setTimeout(r, GATHER_MS + 400)));
  expect(toastQueue().visibleToasts).toEqual([]);
}, 30000);

it('over the list of Bots the line says a late one to whoever may not restart, and no notice comes', async () => {
  await renderPage(page, { path: '/bots?view=all', rules: [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read'] })] });
  expect(await screen.findByText(words['version.ready'], {}, { timeout: 8000 })).toBeVisible();
  await act(() => new Promise((r) => setTimeout(r, GATHER_MS + 400)));
  expect(toastQueue().visibleToasts).toEqual([]);
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
}, 30000);

it('Later takes it away, and a restart that goes on brings it back', async () => {
  const { title, part } = await block();
  fireEvent.click(within(part).getByRole('button', { name: words['version.later'] }));
  await waitFor(() => expect(title.isConnected).toBe(false));
  const atlas = fixtureWorld.current;
  void beginRestart({ project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } }, 'restart', null);
  // The computer at work stands there now, and its title says what happens.
  expect(await screen.findByRole('group', { name: 'Restarting atlas' }, { timeout: 8000 })).toBeVisible();
});
