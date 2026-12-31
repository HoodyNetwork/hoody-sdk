// Vitest: where the tunnels questions show up. The list pane lists all seven under "Questions"; the Setup drawer (its two Whys and the
// flagged-port band), the reconnecting note and a web address's "Not loading?" link go to single answers, which open in place
// (the drawer is an overlay, so the link peeks the answer).
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import { toStep } from './setup.testing';
import strings from './strings.en.json';

const IDS = ['what', 'twoWays', 'other', 'riskyPorts', 'fails', 'notLoading', 'reconnecting'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words and lists split it over several elements. */
const a = (id: (typeof IDS)[number]) => answerLines(strings[`faq.${id}.a` as const]).join('');

const openSetup = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['setup.open'] }));
  return screen.findByRole('dialog', { name: 'Connect a device to atlas' });
};
const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

describe('tunnels questions', () => {
  it('the list pane has one closed "Questions" row; opened, it lists the seven questions, each closed', async () => {
    await renderPage(page);
    const row = await screen.findByRole('button', { name: kitStrings['faq.title'] });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: q('what') })).toBeNull();
    await userEvent.click(row);
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', String(id === IDS[0]));
    // An open list is handed on to a page drawn anew at the same address within half a second (kit Faq), so to the next test too.
    await userEvent.keyboard('{Escape}');
  });

  it('the failures are one closed "If it fails" Why in the drawer that ends with the answer, not four lines', async () => {
    await renderPage(page);
    const dlg = await openSetup();
    await toStep(dlg, 'run');
    for (const lead of ['Port in use', 'Port held by another session', 'Port refused']) expect(within(dlg).queryByText(new RegExp(`^${lead}`))).toBeNull();
    await userEvent.click(within(dlg).getByRole('button', { name: strings['setup.fails'] }));
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['setup.fails.more'] }));
    expect((await peekOf()).textContent).toContain(a('fails'));
  });

  it('the "Which one should I pick?" Why under the choice ends with its answer', async () => {
    await renderPage(page);
    const dlg = await openSetup();
    await userEvent.click(within(dlg).getByRole('button', { name: strings['setup.twoWays.more'] }));
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['setup.twoWays.link'] }));
    expect((await peekOf()).textContent).toContain(a('twoWays'));
  });

  it('a database port shows the warning and a link to the ports it flags', async () => {
    await renderPage(page);
    const dlg = await openSetup();
    await toStep(dlg, 'laptop');
    expect(within(dlg).queryByRole('link', { name: strings['setup.risky.more'] })).toBeNull();
    const port = within(dlg).getByRole('textbox', { name: strings['setup.port'] });
    await userEvent.clear(port);
    await userEvent.type(port, '5432');
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['setup.risky.more'] }));
    expect((await peekOf()).textContent).toContain(a('riskyPorts'));
  });

  it('a reconnecting address says what that means and links to the answer', async () => {
    await renderPage(page);
    const tb = await screen.findByRole('group', { name: strings.title });
    await within(tb).findByText(strings['group.reconnecting']);
    const row = within(tb).getAllByRole('listitem').find((r) => /\b8080\b/.test(r.textContent ?? ''));
    if (!row) throw new Error('no :8080 row');
    await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
    const link = await screen.findByRole('link', { name: strings['held.more'] });
    // The opened port stands in the list's place: the answer opens over it.
    await userEvent.click(link);
    expect((await peekOf()).textContent).toContain(a('reconnecting'));
  });

  it('a web address answers "Not loading?" in a closed Why that ends with the link to the full answer', async () => {
    await renderPage(page);
    const tb = await screen.findByRole('group', { name: strings.title });
    await within(tb).findByText('127.0.0.1:5432');
    const row = within(tb).getAllByRole('listitem').find((r) => /\b3000\b/.test(r.textContent ?? '') && r.textContent?.includes(strings['reach.expose']));
    if (!row) throw new Error('no :3000 row');
    await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
    const why = await screen.findByRole('button', { name: strings['note.title'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: strings['note.title'] })).toBeNull();
    await userEvent.click(why);
    expect(await screen.findByText(interpolate(strings['note.why'], { name: 'atlas' }))).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: strings['note.more'] });
    await userEvent.click(link);
    expect((await peekOf()).textContent).toContain(a('notLoading'));
  });
});
