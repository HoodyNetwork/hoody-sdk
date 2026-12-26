// New realm's questions: the page holds all five under the wizard, in one closed row, each with a kit-valid anchor id, a
// question that ends "?" and its answer; the strings hold no FAQ key the page does not show.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import { resetRealmsWorld } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const S = strings as Record<string, string>;
const IDS = ['whatIs', 'cost', 'pickMoves', 'keysShares', 'switchRemove'];
/** An answer's words, without the marks of its bold words. */
const say = (id: string) => (S[`faq.${id}.a`] ?? '').replace(/\*\*/g, '');
/** Once the page is drawn, opens its one closed row, "Questions". */
const openPageQuestions = async () => {
  await screen.findByRole('heading', { name: kitStrings['faq.title'] }, { timeout: T });
  openQuestions();
};

beforeEach(() => resetRealmsWorld());

describe('realms: New realm questions', () => {
  it('lists every question under the wizard, with kit-valid ids, and no stray FAQ string', async () => {
    await renderPage(page, { path: '/realms/new' });
    await screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
    await openPageQuestions();
    expect(IDS).toHaveLength(5);
    for (const id of IDS) {
      expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      const q = S[`faq.${id}.q`] ?? '';
      expect(q, id).toMatch(/\?$/);
      expect(S[`faq.${id}.a`], id).toBeTruthy();
      expect(S[`faq.${id}.a`]!.length, id).toBeLessThanOrEqual(330);
      const anchor = document.getElementById(`faq-${id}`);
      expect(anchor, id).not.toBeNull();
      expect(within(anchor as HTMLElement).getByText(q)).toBeInTheDocument();
    }
    const keys = Object.keys(strings).filter((k) => k.startsWith('faq.'));
    expect(keys.sort()).toEqual(IDS.flatMap((id) => [`faq.${id}.a`, `faq.${id}.q`]).sort());
  });

  it('opening a question shows its answer', async () => {
    await renderPage(page, { path: '/realms/new' });
    await openPageQuestions();
    const q = await screen.findByRole('button', { name: strings['faq.whatIs.q'] }, { timeout: T });
    await userEvent.click(q);
    await waitFor(() => expect(q).toHaveAttribute('aria-expanded', 'true'), { timeout: T });
    expect(document.getElementById('faq-whatIs')).toHaveTextContent(say('whatIs'));
    expect(screen.getByText('one per client')).toBeVisible();
  });

  it('never offers a Delete realm', () => {
    expect(say('switchRemove')).toContain('There is no Delete realm');
  });

  it('says a share can outlast its end and can bill you', () => {
    expect(say('keysShares')).toContain('SSH keys, program addresses, storage shares and Bot links can outlast the share');
    expect(say('keysShares')).toContain('You pay for computers they add and AI they turn on');
  });
});
