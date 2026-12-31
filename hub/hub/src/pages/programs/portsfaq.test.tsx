// Vitest: the questions beside the ports and short addresses. The "?" in the head lists the page's questions, as it does
// over the programs (four of them, one group, are about ports and addresses), each closed until pressed; an answer opens in its blocks.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

// The tab as a terminal shows it: in the browser ?tab=ports leads to the computer's own place (portsMoved.test.tsx).
vi.mock('./portsMoved', () => ({ portsMoved: () => false }));

const PATH = '/programs?tab=ports';
const PROGRAMS = ['whatIsProgram', 'keepOrOnce', 'startDone', 'systemPrograms'] as const;
const PORTS = ['whoCanOpen', 'whichPorts', 'portOrAlias', 'ownDomain'] as const;
const SANDBOX = ['sandboxLimits', 'sandboxApply'] as const;
const ALL = [...PROGRAMS, ...PORTS, ...SANDBOX] as const;
const q = (id: (typeof ALL)[number]) => strings[`faq.${id}.q` as const];
const opened = async () => {
  await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 8000 });
  return openQuestions();
};
/** The questions in the order they stand there. */
const questions = (faq: HTMLElement) => within(faq).getAllByRole('button').filter((b) => (ALL.map(q) as string[]).includes(b.textContent ?? ''));

describe('Programs: the questions beside ports and short addresses', () => {
  it('lists the page\'s ten questions, the first one open, the four about ports and addresses together and in order', async () => {
    await renderPage(page, { path: PATH });
    const faq = await opened();
    await waitFor(() => expect(questions(faq).map((b) => b.textContent)).toEqual(ALL.map(q)));
    expect(openAnswer()).toBe(q(ALL[0]));
  });

  it('an answer opens in its place as one short paragraph and its list, word for word', async () => {
    const { router } = await renderPage(page, { path: PATH });
    const faq = await opened();
    await userEvent.click(await within(faq).findByRole('button', { name: q('whichPorts') }));
    expect(within(faq).getByRole('button', { name: q('whichPorts') })).toHaveAttribute('aria-expanded', 'true');
    const [lead, ...list] = answerLines(strings['faq.whichPorts.a']);
    expect(within(faq).getByText((_, n) => n?.tagName === 'P' && n.textContent === lead)).toBeInTheDocument();
    expect(within(faq).getAllByRole('listitem').map((li) => li.textContent)).toEqual(expect.arrayContaining(list));
    expect(new URLSearchParams(router.state.location.search).get('tab')).toBe('ports');
  });

  it('they are there with nothing listening and no short address too', async () => {
    await renderPage(page, { state: 'ports-empty', path: PATH });
    const faq = await opened();
    await waitFor(() => expect(questions(faq)).toHaveLength(ALL.length));
  });
});
