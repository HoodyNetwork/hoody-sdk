// Vitest: where the programs questions show up. The list pane lists them under "Questions" (the six about programs are checked here;
// the ports and alias ones in portsfaq.test.tsx); the system-program note and the
// Sandbox panel open their question in place (the page root shows the list); the New program drawer is an overlay, so its start-time
// link peeks the answer over the drawer.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import { opsStore } from './parts/ops';
import page from './page';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

const IDS = ['whatIsProgram', 'keepOrOnce', 'startDone', 'systemPrograms', 'sandboxLimits', 'sandboxApply'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The whole answer (one paragraph) is in `el`, as written; its `**words**` are drawn bold, without the stars. */
const expectAnswer = (el: HTMLElement, id: 'startDone' | 'keepOrOnce') => {
  const words = strings[`faq.${id}.a` as const].replaceAll('**', '');
  expect(within(el).getByText((_, node) => node?.tagName === 'P' && node.textContent === words)).toBeInTheDocument();
};

const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

describe('programs questions', () => {
  beforeEach(() => opsStore.reset());

  it('the page lists the six program questions, each closed, under the kit "Questions" heading', async () => {
    await renderPage(page, { state: 'many' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] });
    openQuestions();
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', 'false');
  });

  it('a system program puts its care note behind an info button next to Kind', async () => {
    await renderPage(page, { state: 'many' });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['group.system']) }));
    await userEvent.click(await screen.findByRole('row', { name: /hoody-agent/ }));
    const detail = await screen.findByRole('region', { name: 'Details' });
    const info = await within(detail).findByRole('button', { name: new RegExp(strings['kind.system']) });
    await userEvent.click(info);
    expect(await screen.findByText(strings.sysHint)).toBeInTheDocument();
  });

  it('the New program drawer links to when a start counts as done, and the answer opens over the drawer', async () => {
    await renderPage(page, { state: 'many' });
    await userEvent.click(await screen.findByRole('button', { name: 'Keep a program running' }));
    const dlg = await screen.findByRole('dialog', { name: 'Keep a program running' });
    await userEvent.click(within(dlg).getByRole('button', { name: 'Advanced' }));
    // The link ends a closed Why under the field, never loose in the form.
    expect(within(dlg).queryByRole('link', { name: sbStrings['np.startSecs.more'] })).toBeNull();
    await userEvent.click(await within(dlg).findByRole('button', { name: sbStrings['np.startSecs.q'] }));
    await userEvent.click(await within(dlg).findByRole('link', { name: sbStrings['np.startSecs.more'] }));
    expectAnswer(await peekOf(), 'startDone');
  });

  it('the New program drawer links to what Keep it and Run once differ in, and the answer opens over the drawer', async () => {
    await renderPage(page, { state: 'many' });
    await userEvent.click(await screen.findByRole('button', { name: 'Keep a program running' }));
    const dlg = await screen.findByRole('dialog', { name: 'Keep a program running' });
    expect(within(dlg).queryByRole('link', { name: sbStrings['np.mode.more'] })).toBeNull();
    await userEvent.click(within(dlg).getByRole('button', { name: sbStrings['np.mode.q'] }));
    await userEvent.click(await within(dlg).findByRole('link', { name: sbStrings['np.mode.more'] }));
    expectAnswer(await peekOf(), 'keepOrOnce');
  });
});
