// Vitest: the Ports & aliases tab's Questions. Under its two tables the tab lists the page's questions, as the Running tab
// does (four of them, one group, are about ports and aliases), closed to one row until pressed; an answer opens in its blocks;
// the aliases section's "own domain" link opens its question in place, on this tab.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import page from './page';
import strings from './strings.en.json';

const PATH = '/programs?tab=ports';
const PROGRAMS = ['whatIsProgram', 'keepOrOnce', 'startDone', 'systemPrograms'] as const;
const PORTS = ['whoCanOpen', 'whichPorts', 'portOrAlias', 'ownDomain'] as const;
const SANDBOX = ['sandboxLimits', 'sandboxApply'] as const;
const ALL = [...PROGRAMS, ...PORTS, ...SANDBOX] as const;
const q = (id: (typeof ALL)[number]) => strings[`faq.${id}.q` as const];
const section = async () => (await screen.findByRole('heading', { name: kitStrings['faq.title'] })).closest('section')!;
/** The section with its one closed row pressed open. */
const openSection = async () => {
  await section();
  return openQuestions();
};
/** The buttons of the questions, without the section's own row. */
const questions = (faq: HTMLElement) => within(faq).getAllByRole('button').filter((b) => b.textContent !== kitStrings['faq.title']);

describe('Programs: the Ports & aliases tab\'s questions', () => {
  it('lists the page\'s ten questions, each closed, the four about ports and aliases together and in order', async () => {
    await renderPage(page, { path: PATH });
    const faq = await openSection();
    expect(questions(faq).map((b) => b.textContent)).toEqual(ALL.map(q));
    for (const b of questions(faq)) expect(b).toHaveAttribute('aria-expanded', 'false');
  });

  it('is under the two tables', async () => {
    await renderPage(page, { path: PATH });
    const faq = await section();
    const aliases = await screen.findByRole('table', { name: strings['pa.aliases.title'] });
    expect(aliases.compareDocumentPosition(faq) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an answer opens as one short paragraph and its list, word for word', async () => {
    await renderPage(page, { path: PATH });
    await openSection();
    await userEvent.click(screen.getByRole('button', { name: q('whichPorts') }));
    const item = document.getElementById('faq-whichPorts')!;
    const [lead, list] = strings['faq.whichPorts.a'].replaceAll('**', '').split('\n\n');
    expect(within(item).getByText(lead!)).toBeInTheDocument();
    expect(item.querySelectorAll('p')).toHaveLength(1);
    expect([...item.querySelectorAll('li')].map((li) => `- ${li.textContent}`)).toEqual(list!.split('\n'));
  });

  it('the own-domain question opens in place in the Questions section on this tab', async () => {
    const { router } = await renderPage(page, { path: PATH });
    await openSection();
    await userEvent.click(screen.getByRole('button', { name: q('ownDomain') }));
    await waitFor(() => expect(screen.getByRole('button', { name: q('ownDomain') })).toHaveAttribute('aria-expanded', 'true'));
    expect(new URLSearchParams(router.state.location.search).get('tab')).toBe('ports');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the questions show with nothing listening and no alias too', async () => {
    await renderPage(page, { state: 'ports-empty', path: PATH });
    const faq = await openSection();
    expect(questions(faq)).toHaveLength(ALL.length);
  });
});
