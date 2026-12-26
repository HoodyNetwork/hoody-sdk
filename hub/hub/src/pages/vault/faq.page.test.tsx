// Vitest: where the vault questions show up. The list pane lists all seven under "Questions"; the New drawer's one Why
// holds the links to single answers, opened over the drawer (an overlay, so they peek); the entry panel's Why peeks its
// questions too.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import kitStrings from '@kit/strings.en.json';
import { requestLog, resetFixtureVaults } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const IDS = ['vaultFor', 'showValue', 'valueInput', 'scope', 'encrypt', 'metadata', 'export'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words and lists split it over several elements. */
const a = (id: (typeof IDS)[number]) => strings[`faq.${id}.a` as const].replaceAll('**', '').replace(/^(- |\d+\. )/gm, '').replace(/\n+/g, '');

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});

const openNew = async () => {
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.new'] }))[0]!);
  return screen.findByRole('dialog');
};
const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

describe('vault questions', () => {
  it('the list pane has one closed "Questions" row; opened, it lists the seven questions, each closed', async () => {
    await renderPage(page, { path: '/vault' });
    const row = await screen.findByRole('button', { name: kitStrings['faq.title'] });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: q('vaultFor') })).toBeNull();
    await userEvent.click(row);
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', 'false');
  });

  it('the New drawer: one closed Why holds the value, encrypt and metadata links, and each opens its own answer', async () => {
    await renderPage(page, { path: '/vault' });
    const dlg = await openNew();
    // Closed, the form shows no question link of its own: the three sit in the one Why.
    expect(within(dlg).queryByRole('link', { name: strings['edit.valueMore'] })).toBeNull();
    const why = within(dlg).getByRole('button', { name: strings['edit.why.q'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(why);
    expect(within(dlg).getByText(strings['edit.why.a'])).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('link', { name: strings['edit.valueMore'] }));
    expect((await peekOf()).textContent).toContain(a('valueInput'));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(dlg).getByRole('link', { name: strings['edit.encryptMore'] }));
    expect((await peekOf()).textContent).toContain(a('encrypt'));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await within(dlg).findByRole('link', { name: strings['edit.metaMore'] }));
    expect((await peekOf()).textContent).toContain(a('metadata'));
  });

  it('Replace folds what happens to the old value into the drawer subtitle', async () => {
    await renderPage(page, { path: '/vault?edit=replace:github-token' });
    const dlg = await screen.findByRole('dialog');
    expect(dlg.textContent).toContain(strings['edit.promiseReplaces']);
    expect(dlg.textContent).toContain(strings['edit.promiseOldHidden']);
  });

  it('an entry panel before the value is read: the value section ends in one closed Why whose links peek over the page', async () => {
    await renderPage(page, { path: '/vault?sel=github-token' });
    await screen.findByText(strings['detail.facts']);
    expect(screen.queryByRole('button', { name: q('showValue') })).toBeNull(); // beside an entry the rail holds no questions until a link targets one
    expect(screen.queryByRole('link', { name: strings['value.more'] })).toBeNull(); // no loose link: it ends the Why
    const why = screen.getByRole('button', { name: strings['value.why.q'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(why);
    expect(screen.getByText(strings['value.why.a'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: strings['value.more'] }));
    expect((await peekOf()).textContent).toContain(a('showValue'));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('link', { name: strings['value.encryptedMore'] }));
    expect((await peekOf()).textContent).toContain(a('encrypt'));
  });
});
