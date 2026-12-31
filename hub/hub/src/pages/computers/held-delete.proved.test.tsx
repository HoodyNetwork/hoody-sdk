// A live computer whose delete lost its answer, and the delete went through: Check again reads the computer itself on
// the base host, its 404 proves the delete and the dialog closes. A computer gone from the realm's list but still
// there on the base host (moved out of the realm) proves nothing: the delete stays held. A proved delete must not leave
// the dialog open with the typed name and an armed button: a press there would send a second delete for a computer
// that is gone.
import userEvent from '@testing-library/user-event';
import { answers, containersRoute, reply, resetSettling, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { computers, removeSends } from './fixtures';
import { routes } from './routes';
import { handleOf } from './logic';
import page from './page';
import strings from './strings.en.json';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
// The list still holds the computer while the delete is in flight on the API's side; once it has landed the list
// answers without every computer a sent delete took away.
// `only`: an account whose list holds exactly that computer.
const api: { landed: boolean; only: (typeof computers)[number] | null } = { landed: false, only: null };
const api2 = { gone: true };
const listLessRemoved: FixtureRule = reply(containersRoute, () => answers.ok({ data: { computers: (api.only ? [api.only] : computers).filter((c) => !api.landed || !removeSends.some((x) => x.id === c.id)) } }), { when: (r) => r.query.include_expired !== 'true' });
// The computer's own read on the base host: 404 once the delete landed (api2.gone), else still there.
const readOwn: FixtureRule = reply(routes.read, (r) => {
  const id = decodeURIComponent(r.path.split('/')[2] ?? '');
  return api.landed && api2.gone && removeSends.some((x) => x.id === id) ? answers.refused(404, 'NOT_FOUND') : answers.ok({ data: { id } });
});

// What was deleted in one test is there again in the next.
beforeEach(() => resetSettling());

describe('computers: a held delete of a live computer that went through', () => {
  it('Check again proves it from the list and closes the dialog; nothing is sent again', async () => {
    api.landed = false;
    api2.gone = true;
    const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, state: 'removeLost', rules: [listLessRemoved, readOwn] });
    await userEvent.click(await screen.findByRole('button', { name: fill(strings['menu.actions'], { name: c.name }) }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.delete'] }));
    await userEvent.type(await screen.findByLabelText(`Type ${c.name} to confirm`), c.name);
    await userEvent.click(screen.getByRole('button', { name: strings['delete.go'] }));
    const title = fill(strings['delete.title'], { name: c.name });
    const dlg = await screen.findByRole('alertdialog', { name: title });
    expect(await within(dlg).findByText(fill(strings['held.remove'], { name: c.name }), {}, { timeout: 8000 })).toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
    api.landed = true;
    await userEvent.click(within(dlg).getByRole('button', { name: strings['held.check'] }));
    // Proved: the dialog is gone, so no armed Delete is left to press.
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: title })).not.toBeInTheDocument(), { timeout: 8000 });
    expect(screen.queryByRole('button', { name: strings['delete.go'] })).not.toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
  }, 40000);

  it('Check again that proves it leaves another computer opened meanwhile open', async () => {
    api.landed = false;
    api2.gone = true;
    removeSends.length = 0;
    const [c, other] = computers.filter((x) => x.status === 'running') as [(typeof computers)[number], (typeof computers)[number]];
    let reads = 0;
    // The computer's own read takes two seconds.
    const slowOwn: FixtureRule = reply(routes.read, () => { reads += 1; return { ...answers.refused(404, 'NOT_FOUND'), delayMs: 2000 }; }, { when: (r) => decodeURIComponent(r.path.split('/')[2] ?? '') === c.id && api.landed });
    const { router } = await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, state: 'removeLost', rules: [slowOwn, listLessRemoved, readOwn] });
    await userEvent.click(await screen.findByRole('button', { name: fill(strings['menu.actions'], { name: c.name }) }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.delete'] }));
    await userEvent.type(await screen.findByLabelText(`Type ${c.name} to confirm`), c.name);
    await userEvent.click(screen.getByRole('button', { name: strings['delete.go'] }));
    const title = fill(strings['delete.title'], { name: c.name });
    const dlg = await screen.findByRole('alertdialog', { name: title });
    await within(dlg).findByText(fill(strings['held.remove'], { name: c.name }), {}, { timeout: 8000 });
    api.landed = true;
    await userEvent.click(within(dlg).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(reads).toBeGreaterThan(0));
    await act(async () => { router.history.push(`/computers?sel=${encodeURIComponent(handleOf(other))}&tab=ports`, undefined, { ignoreBlocker: true }); });
    const shown = () => (router.state.location.search as { sel?: string }).sel;
    expect(shown()?.startsWith(other.name)).toBe(true);
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: title })).not.toBeInTheDocument(), { timeout: 8000 });
    expect(shown()?.startsWith(other.name)).toBe(true);
  }, 40000);

  it('a computer gone from the realm list but still there on the base host keeps the delete held', async () => {
    api.landed = false;
    api2.gone = false;
    removeSends.length = 0;
    const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, state: 'removeLost', rules: [listLessRemoved, readOwn] });
    await userEvent.click(await screen.findByRole('button', { name: fill(strings['menu.actions'], { name: c.name }) }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.delete'] }));
    await userEvent.type(await screen.findByLabelText(`Type ${c.name} to confirm`), c.name);
    await userEvent.click(screen.getByRole('button', { name: strings['delete.go'] }));
    const title = fill(strings['delete.title'], { name: c.name });
    const dlg = await screen.findByRole('alertdialog', { name: title });
    const held = fill(strings['held.remove'], { name: c.name });
    expect(await within(dlg).findByText(held, {}, { timeout: 8000 })).toBeInTheDocument();
    // The realm's list no longer shows it (moved out of the realm), but its own read still finds it.
    api.landed = true;
    await userEvent.click(within(dlg).getByRole('button', { name: strings['held.check'] }));
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.getByRole('alertdialog', { name: title })).toBeInTheDocument();
    expect(within(dlg).getByText(held)).toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
  }, 40000);

  it('after a reload with the computer gone from the list, its held delete shows on the page and Check again frees it', async () => {
    api.landed = false;
    api2.gone = true;
    removeSends.length = 0;
    const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, state: 'removeLost', rules: [listLessRemoved, readOwn] });
    await userEvent.click(await screen.findByRole('button', { name: fill(strings['menu.actions'], { name: c.name }) }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.delete'] }));
    await userEvent.type(await screen.findByLabelText(`Type ${c.name} to confirm`), c.name);
    await userEvent.click(screen.getByRole('button', { name: strings['delete.go'] }));
    const dlg = await screen.findByRole('alertdialog', { name: fill(strings['delete.title'], { name: c.name }) });
    expect(await within(dlg).findByText(fill(strings['held.remove'], { name: c.name }), {}, { timeout: 8000 })).toBeInTheDocument();
    // The delete lands; the page is opened again: the list no longer has the row the dialog was opened from.
    api.landed = true;
    cleanup();
    await renderPage(page, { path: '/computers', state: 'removeLost', rules: [listLessRemoved, readOwn] });
    const band = await screen.findByText(strings['held.removeUnlisted'], {}, { timeout: 15000 });
    expect(band).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(screen.queryByText(strings['held.removeUnlisted'])).toBeNull(), { timeout: 8000 });
    expect(removeSends).toHaveLength(1);
  }, 60000);

  it('an account with one computer: after its delete lands and the page reloads to the empty list, the band and its Check again are still there', async () => {
    api.landed = false;
    api2.gone = true;
    removeSends.length = 0;
    const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
    api.only = c;
    try {
      await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, state: 'removeLost', rules: [listLessRemoved, readOwn] });
      await userEvent.click(await screen.findByRole('button', { name: fill(strings['menu.actions'], { name: c.name }) }, { timeout: 8000 }));
      await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.delete'] }));
      await userEvent.type(await screen.findByLabelText(`Type ${c.name} to confirm`), c.name);
      await userEvent.click(screen.getByRole('button', { name: strings['delete.go'] }));
      const dlg = await screen.findByRole('alertdialog', { name: fill(strings['delete.title'], { name: c.name }) });
      expect(await within(dlg).findByText(fill(strings['held.remove'], { name: c.name }), {}, { timeout: 8000 })).toBeInTheDocument();
      api.landed = true;
      cleanup();
      await renderPage(page, { path: '/computers', state: 'removeLost', rules: [listLessRemoved, readOwn] });
      // The list is empty now (the zero state), and the band of the held delete is above it.
      expect(await screen.findByText(strings['held.removeUnlisted'], {}, { timeout: 15000 })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
      await waitFor(() => expect(screen.queryByText(strings['held.removeUnlisted'])).toBeNull(), { timeout: 8000 });
      expect(removeSends).toHaveLength(1);
    } finally {
      api.only = null;
    }
  }, 60000);
});
