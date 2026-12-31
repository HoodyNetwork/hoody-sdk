// Realms' questions: the page holds all five behind the "?" of its head, each with a kit-valid anchor id, a
// question that ends "?" and its answer; the strings hold no FAQ key the page does not show.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines, said } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import { resetRealmsWorld } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const S = strings as Record<string, string>;
const IDS = ['whatIs', 'cost', 'need', 'project', 'pickMoves', 'keysShares', 'switchRemove', 'missing', 'howMany'];
/** An answer's words as a person reads them, in one line. */
const say = (id: string) => said(S[`faq.${id}.a`] ?? '');
/** Once the page is drawn, opens its questions: they stand behind the "?" of the page's head. */
const openPageQuestions = async () => {
  await userEvent.click(await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: T }));
  await screen.findByRole('dialog', { name: kitStrings['faq.title'] }, { timeout: T });
};

beforeEach(() => resetRealmsWorld());

describe('realms: questions', () => {
  it('lists every question behind the "?", with kit-valid ids and no stray FAQ string, and opens one', async () => {
    await renderPage(page, { path: '/realms' });
    await openPageQuestions();
    expect(IDS).toHaveLength(9);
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
    for (const g of ['faq.group.what', 'faq.group.use'] as const) expect(screen.getByRole('heading', { name: strings[g] })).toBeVisible();
    const keys = Object.keys(strings).filter((k) => k.startsWith('faq.') && !k.startsWith('faq.group.'));
    expect(keys.sort()).toEqual(IDS.flatMap((id) => [`faq.${id}.a`, `faq.${id}.q`]).sort());
    // The first one stands open. In the same test: the kit hands a panel that stands open to the next page drawn at once.
    const q = await screen.findByRole('button', { name: strings['faq.whatIs.q'] }, { timeout: T });
    await waitFor(() => expect(q).toHaveAttribute('aria-expanded', 'true'), { timeout: T });
    for (const line of answerLines(strings['faq.whatIs.a'])) expect(document.getElementById('faq-whatIs')).toHaveTextContent(line);
    expect(screen.getByText('only its computers, Bots and secrets')).toBeVisible();
  });

  it('says where Delete realm is, and what has to go first', () => {
    expect(say('switchRemove')).toContain('choose Delete realm in its … menu');
    expect(say('switchRemove')).toContain('Projects, servers, keys and Vault entries that belong to it must be moved or removed before');
  });

  it('says a share can outlast its end and can bill you', () => {
    expect(say('keysShares')).toContain('SSH keys, program addresses, storage shares and Bot links can outlast the share');
    expect(say('keysShares')).toContain('You pay for computers they add and AI they turn on');
  });
});
