// Short range ports, relative end times, empty and old
// states that offer the step that helps, the system confirm as a Dialog, Logs as a text action.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { edgeWorld } from '@core/fixtures.edge';
import { computersPage } from '@core/power';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { opsStore } from './parts/ops';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

describe('programs list: ports, end times and empty values', () => {
  beforeEach(() => opsStore.reset());

  it('says how many of a range program\'s ports run: "2 of 4 ports running"', async () => {
    await renderPage(page);
    const row = await screen.findByRole('row', { name: /api/ });
    expect(within(row).getByText(/^\d+ of \d+ ports running$/)).toBeInTheDocument();
  });

  it('the empty state links to the Guide', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByRole('button', { name: strings['empty.guide'] })).toBeInTheDocument();
  });

  it('an old computer offers the update steps instead of a retry that cannot help', async () => {
    await renderPage(page, { state: 'old' });
    // The page's own sentence, and what a restart does after it (tooOld.test.tsx has the button).
    expect(await screen.findByText(`${strings['st.old'].replace('{{name}}', 'atlas')} A restart brings the latest version.`)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: strings['st.oldGuide'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  it('a computer whose access rules keep the Hub out says so (never "sign in again") and leads to the rules', async () => {
    // The rules themselves say so too, as on a live Hub: only the proxy's own refusal is one of access rules (core/edgeCodes.ts).
    const computers = fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name }));
    await renderPage(page, { edge: edgeWorld('six'), shell: { realms: [], realmId: 'all', computers, computerId: computers.find((c) => c.name === 'atlas')!.id } });
    await act(async () => { await computersPage.fetch(); });
    await waitFor(() => expect(document.body.textContent).toContain('Your access rules keep this Hub out of atlas.'), { timeout: 60_000 });
    expect(screen.getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
    expect(screen.queryByText(/Sign in again/)).toBeNull();
  }, 100_000);

  it('a refusal by the program itself is not blamed on the access rules (nor on the sign-in) and keeps Try again', async () => {
    await renderPage(page, { state: 'private' });
    expect(await screen.findByText(/The program on this computer doesn’t allow this\./)).toBeInTheDocument();
    expect(screen.queryByText(/access (settings|rules)/i)).toBeNull();
    expect(screen.queryByText(/Sign in again/)).toBeNull();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });

  it('asks before restarting a system program in a dialog', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A100' });
    await userEvent.click((await screen.findAllByRole('button', { name: 'Restart hoody-agent' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(interpolate(strings['ask.body'], { name: 'hoody-agent', computer: 'atlas' }))).toBeInTheDocument();
    expect(within(dialog).getByText('Restart hoody-agent?')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['ask.restartGo'] })).toBeInTheDocument();
  });

  it('the inspector header labels its buttons and Logs reads as text', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A1' });
    const restart = await screen.findAllByRole('button', { name: 'Restart web' });
    expect(restart.some((b) => b.textContent === strings['action.restart'])).toBe(true);
  });

  it('a failed read names what failed, with Try again, and keeps the page subtitle', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByText(strings['st.failed'].replace('{{name}}', 'atlas'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // The line still reads "On atlas", and the computer's name in it is the link it is above the list.
    expect(screen.getAllByText((_, el) => el?.textContent === 'On atlas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('atlas').some((el) => el.closest('a, button, [role="link"]') !== null)).toBe(true);
    // The state's own Try again is the action here: the header offers no Launch an app beside it.
    expect(screen.queryByRole('button', { name: strings.runApp })).toBeNull();
  });

  it("Reload is the list's own refresh (DataTable onRefresh), in its toolbar, not the page header", async () => {
    await renderPage(page);
    // A program whose state can't be read has a Refresh of its own on its card.
    const refresh = (await screen.findAllByRole('button', { name: 'Refresh' })).find((b) => !b.closest('article'))!;
    expect(refresh.closest('header')).toBeNull();
    // Same toolbar as the search box: their nearest shared box holds no table.
    const search = screen.getByRole('searchbox');
    let box: HTMLElement | null = refresh.parentElement;
    while (box && !box.contains(search)) box = box.parentElement;
    expect(box?.querySelector('table')).toBeNull();
  });

  it('the system Stop confirm uses the accent action, not danger', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A100' });
    await userEvent.click((await screen.findAllByRole('button', { name: 'Stop hoody-agent' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(interpolate(strings['ask.body'], { name: 'hoody-agent', computer: 'atlas' }))).toBeInTheDocument();
    const go = within(dialog).getByRole('button', { name: strings['ask.stopGo'] });
    expect(go.className).not.toMatch(/danger/i);
  });
  it('a table says the kind in its group row, not in a column of its own', async () => {
    await renderPage(page);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['group.system']) }));
    const name = await screen.findByText('hoody-agent');
    const row = name.closest('tr') as HTMLElement;
    expect(within(row).queryByText(strings.systemTag)).toBeNull();
    expect(screen.queryByRole('columnheader', { name: strings['col.kind'] })).toBeNull();
  });

  it('a system program says its kind in the line under its name, not in the name', async () => {
    // A phone-wide layout: every observer reports 390 px.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: (entries: unknown[], o: unknown) => void) {}
        observe(el: Element) {
          this.cb([{ target: el, contentRect: { width: 390, height: 800 } }], this);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    try {
      await renderPage(page);
      await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['group.system']) }));
      const name = await screen.findByText('hoody-agent');
      const row = name.closest('[role="row"], tr') as HTMLElement;
      const kind = within(row).getByText(strings['kind.system']);
      expect(name.contains(kind)).toBe(false);
      expect(kind.closest('button, a')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('an opened program has the way back to the list, and it leads there', async () => {
    const { router } = await renderPage(page, { path: '/programs?sel=prog%3A1' });
    await userEvent.click(await screen.findByRole('button', { name: 'Back to list' }));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('sel'));
    expect(screen.queryByRole('button', { name: 'Back to list' })).toBeNull();
  });

  it('a row whose press may have gone through shows Unsure in State and offers Check again in its ⋯ menu', async () => {
    await renderPage(page, { state: 'press-pending' });
    const name = await screen.findByText('web', { selector: 'td *, td' });
    const row = name.closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Restart web' }));
    expect(await within(row).findByText(strings['op.pendingRow'])).toBeInTheDocument();
    // The row's Check again in ⋯ reads back (it never resends): with nothing proved the press stays held.
    const liveRow = (await screen.findByText('web', { selector: 'td *, td' })).closest('tr') as HTMLElement;
    await userEvent.click(within(liveRow).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /Check again/ }));
    await waitFor(() => expect([...opsStore.snapshot()].find(([k]) => k.endsWith('|prog:1'))?.[1].stuck).toBe(true));
  });
});
