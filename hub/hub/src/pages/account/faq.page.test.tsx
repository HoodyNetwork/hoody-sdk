// Vitest: where the account questions show up. The page holds all twelve behind the "?" of its head, under three headings (a suspended account sees only its
// sessions, so no list); what two-step sign-in changes is answered in that list only; the email sheet's and the Remove all local
// data dialog's links open single answers over the overlay (they peek); the email sheet's is the end of its Why. The passcode links are in passcode.test.tsx.
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const IDS = ['twoStep', 'endSession', 'emailChange', 'lockProtects', 'lockScope', 'removeLocal', 'close', 'newPassword', 'lostPhone', 'lostLaptop', 'stranger', 'backupCodes'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
const a = (id: (typeof IDS)[number]) => strings[`faq.${id}.a` as const];

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
});

// An open questions panel goes on in the same page drawn anew within half a second (kit Faq), the next test's too: close it.
afterEach(async () => {
  await userEvent.keyboard('{Escape}{Escape}');
});

const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};
/** The peek holds the whole answer: every paragraph and list line, without the marks of the list and of the bold words. */
const peeksAnswer = async (id: (typeof IDS)[number]) => {
  const peek = await peekOf();
  for (const line of answerLines(a(id))) expect(peek).toHaveTextContent(line);
};
/** Once the page is drawn, opens its questions: the "?" in the head. */
const openPageQuestions = async () => {
  const help = await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 8000 });
  expect(screen.queryByRole('button', { name: q('twoStep') })).toBeNull();
  await userEvent.click(help);
};
const overlay = () =>
  waitFor(() => {
    const d = document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]');
    if (!d) throw new Error('no open dialog');
    return d;
  });

describe('account questions', () => {
  it('the "?" of the head lists the twelve questions under their headings, the first answer open', async () => {
    await renderPage(page);
    await openPageQuestions();
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', String(id === IDS[0]));
    for (const g of ['faq.group.signin', 'faq.group.local', 'faq.group.trouble'] as const) expect(screen.getByRole('heading', { name: strings[g] })).toBeVisible();
  });

  it('a suspended account lists no questions', async () => {
    await renderPage(page, { state: 'suspended' });
    expect(await screen.findByText(strings['suspended.title'])).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: kitStrings['faq.title'] })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kitStrings['faq.title'] })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: q('twoStep') })).not.toBeInTheDocument();
  });

  it('what two-step sign-in changes is one question in the list, never a second fold in its line', async () => {
    await renderPage(page);
    const row = (await screen.findByRole('button', { name: strings['2fa.turnOff'] }, { timeout: 8000 })).closest('[data-place="two-step"]') as HTMLElement;
    expect(within(row).getByText(strings['2fa.title'])).toBeInTheDocument();
    // The small "i" beside the label may open; it has no words of its own. A question to unfold would.
    expect([...row.querySelectorAll('[aria-expanded]')].map((el) => el.textContent).filter(Boolean)).toEqual([]);
    await openPageQuestions();
    const asked = await screen.findByRole('button', { name: q('twoStep') });
    // The first one stands open: its answer is under the question, and the other questions stay.
    expect(asked).toHaveAttribute('aria-expanded', 'true');
    const answer = document.getElementById(asked.getAttribute('aria-controls') ?? '');
    for (const line of answerLines(a('twoStep'))) expect(answer).toHaveTextContent(line);
    expect(screen.getByRole('button', { name: q('emailChange') })).toHaveAttribute('aria-expanded', 'false');
  });

  it('the email sheet keeps its short line and peeks at the email answer', async () => {
    await renderPage(page, { path: '/account?sheet=email' });
    const d = await overlay();
    expect(within(d).getByText(strings['e.leadShort'])).toBeInTheDocument();
    // The link is the end of the Why below the form, so it shows once the question opens.
    await userEvent.click(within(d).getByRole('button', { name: strings['e.why.q'] }));
    await userEvent.click(within(d).getByRole('link', { name: strings['e.more'] }));
    await peeksAnswer('emailChange');
  });

  it('the Remove all local data confirm keeps what to know before confirming and peeks at the whole answer', async () => {
    await renderPage(page, { path: '/account?sheet=wipe' });
    const d = await overlay();
    for (const k of ['w.bodyShort', 'w.oneTab', 'w.otherAccounts'] as const) expect(within(d).getByText(strings[k])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('link', { name: strings['w.more'] }));
    await peeksAnswer('removeLocal');
  });
});
