// Vitest: where the programs questions show up. The "?" in the page's head lists them (the six about programs are checked here;
// the ports and alias ones in portsfaq.test.tsx); the system-program note and the
// Sandbox panel open their question in place (the page root shows the list); Keep a program running is an overlay, so its start-time
// link peeks the answer over the window; which start to pick is said by its question sign.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import kitStrings from '@kit/strings.en.json';
import { opsStore } from './parts/ops';
import keep from './keep/strings.en.json';
import { links } from './links';
import page from './page';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

const IDS = ['whatIsProgram', 'keepOrOnce', 'startDone', 'systemPrograms', 'sandboxLimits', 'sandboxApply'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The whole answer is in `el`, line by line, without the signs of its bold and marked words. */
const expectAnswer = (el: HTMLElement, id: 'startDone') => {
  for (const line of answerLines(strings[`faq.${id}.a` as const])) expect(within(el).getByText((_, node) => /^(P|LI)$/.test(node?.tagName ?? '') && node!.textContent === line)).toBeInTheDocument();
};

const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

describe('programs questions', () => {
  beforeEach(() => opsStore.reset());

  it('the "?" in the page\'s head lists the six program questions, the first one open', async () => {
    await renderPage(page, { state: 'many' });
    await screen.findByRole('button', { name: kitStrings['faq.title'] });
    const dlg = openQuestions();
    for (const id of IDS) expect(await within(dlg).findByRole('button', { name: q(id) })).toBeInTheDocument();
    expect(openAnswer()).toBe(q(IDS[0]));
  });

  it('a system program puts its care note behind an info button next to Kind', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A100' });
    const detail = await screen.findByRole('region', { name: 'Details' });
    expect(within(detail).queryByText(strings.sysHint)).toBeNull();
    await userEvent.click(await within(detail).findByRole('button', { name: `About ${strings['kind.system']}` }));
    expect(await screen.findByText(strings.sysHint)).toBeInTheDocument();
  });

  it('Keep a program running links to when a start counts as done, and the answer opens over the window', async () => {
    await renderPage(page, { state: 'many', path: links.newProgram });
    const dlg = await screen.findByRole('dialog', { name: 'Keep a program running' });
    for (const part of [keep.more, keep['sec.started']]) await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(`^${part}`) }));
    // In its own fold, so it stands open there: the question, one sentence and the link.
    expect(within(dlg).getByText(sbStrings['np.startSecs.why'])).toBeInTheDocument();
    await userEvent.click(await within(dlg).findByRole('link', { name: sbStrings['np.startSecs.more'] }));
    expectAnswer(await peekOf(), 'startDone');
  });

  it('Keep a program running says which start to pick, behind the question sign beside it', async () => {
    await renderPage(page, { state: 'many', path: links.newProgram });
    const dlg = await screen.findByRole('dialog', { name: 'Keep a program running' });
    expect(screen.queryByText(keep['when.why'])).toBeNull();
    await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(keep.when) }));
    expect(await screen.findByText(keep['when.why'])).toBeInTheDocument();
  });
});
