// A computer whose start, stop or restart may have gone through: its detail offers no new lifecycle press. The
// head's Start and the menu's lifecycle entries stay, off with the reason, so nothing opens a confirm that could not
// send and no press looks like it did something.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import strings from './strings.en.json';

describe('computer detail while a lifecycle change is held', () => {
  it('the head Start and the menu lifecycle entries are off with a reason', async () => {
    const cedar = computers.find((x) => x.name === 'cedar');
    if (!cedar) throw new Error('fixture cedar');
    await renderPage(page, { state: 'pendingOps', path: `/computers?sel=${encodeURIComponent(handleOf(cedar))}` });
    const start = (await screen.findAllByRole('button', { name: strings['menu.start'] }, { timeout: 30000 }))[0]!;
    await userEvent.click(start);
    await screen.findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 });
    await waitFor(() => expect(screen.getAllByRole('button', { name: strings['menu.start'] })[0]).toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(screen.getByRole('button', { name: strings['menu.actions'].replace('{{name}}', cedar.name) }));
    const entries = (await screen.findAllByRole('menuitem')).filter((e) => [strings['menu.start'], strings['menu.stop'], strings['menu.restart'], strings['menu.resume']].some((n) => e.textContent?.includes(n)));
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) expect(e).toHaveAttribute('aria-disabled', 'true');
  });

  it("a tab's Start is gone while a start is held", async () => {
    const cedar = computers.find((x) => x.name === 'cedar');
    if (!cedar) throw new Error('fixture cedar');
    await renderPage(page, { state: 'pendingOps', path: `/computers?sel=${encodeURIComponent(handleOf(cedar))}&tab=desktop` });
    // The head's Start and the Desktop tab's own Start.
    await waitFor(() => expect(screen.getAllByRole('button', { name: strings['menu.start'] }).length).toBeGreaterThan(1), { timeout: 30000 });
    await userEvent.click(screen.getAllByRole('button', { name: strings['menu.start'] })[0]!);
    await screen.findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 });
    await waitFor(() => expect(screen.getAllByRole('button', { name: strings['menu.start'] })).toHaveLength(1));
    expect(screen.getByRole('button', { name: strings['menu.start'] })).toHaveAttribute('aria-disabled', 'true');
  }, 40000);

  it('the Stop key opens no confirm while a stop is held', async () => {
    const atlas = computers.find((x) => x.name === 'atlas');
    if (!atlas) throw new Error('fixture atlas');
    await renderPage(page, { state: 'pendingOps', path: `/computers?sel=${encodeURIComponent(handleOf(atlas))}` });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', atlas.name) }, { timeout: 30000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.stop'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: strings['menu.stop'] }));
    await screen.findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.keyboard('x');
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 40000);
});
