// Vitest: Spending as the page draws it. The Recorded cost column sorts by the recorded number through the page's own
// column (a dollar charge above two sub-cent ones, the sub-cent ones apart, both directions), and a read that answered
// with a body that is not the rollup (null, false, 0) is unreadable: never a "No cost recorded" total.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import type * as Data from '../data';
import page from '../page';
import strings from '../strings.en.json';

const SLOW = { timeout: 5000 };
const spend = vi.hoisted(() => ({ answer: undefined as { body: unknown } | undefined }));

vi.mock('../data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    // The period's read, answered with the test's body (left to the fixtures when none is set).
    useSpend: (period: string) => {
      const q = real.useSpend(period);
      if (!spend.answer) return q;
      return { ...q, data: spend.answer.body, isSuccess: true, isPending: false, isError: false, error: null, status: 'success' };
    },
  };
});

const line = (Model: string, TotalCostUSD: number) => ({ Model, Provider: Model.slice(0, Model.indexOf('/')), Calls: 3, Successes: 3, SuccessRate: 1, TotalCostUSD, AvgLatencyMs: 100, CostPerSuccessUSD: 0 });
const THREE = [line('openai/gpt-5', 2.5), line('anthropic/claude-sonnet', 0.004), line('google/gemini-pro', 0.006)];
// Up to six models are plain rows; the table with its columns to sort comes with the seventh.
/** With four others, whose cost puts them behind the three on the first page. */
const rollup = (others: number) => ({ rollup: [...THREE, ...['a', 'b', 'c', 'd'].map((x) => line(`acme/other-${x}`, others))] });
const LABELS = ['GPT-5', 'Claude Sonnet', 'Gemini Pro'];

/** The three models in the order the table draws them. */
async function drawnOrder(): Promise<string[]> {
  const table = await screen.findByRole('table', { name: strings['spend.title'] }, SLOW);
  await waitFor(() => { for (const l of LABELS) expect(table.textContent).toContain(l); }, SLOW);
  const at = (l: string) => {
    const el = [...table.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent === l);
    if (!el) throw new Error(`no cell ${l}`);
    return el;
  };
  return [...LABELS].sort((a, b) => (at(a).compareDocumentPosition(at(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

beforeAll(async () => {
  await import('../tab');
}, 120_000);
beforeEach(() => { spend.answer = undefined; });

describe('Spending: the Recorded cost column', () => {
  it('sorts by the recorded number, ascending: the two sub-cent charges apart, the dollar charge last', async () => {
    spend.answer = { body: rollup(9) };
    await renderPage(page, { path: '/ai/models?section=spending&spendsort=cost' });
    expect(await drawnOrder()).toEqual(['Claude Sonnet', 'Gemini Pro', 'GPT-5']);
  });

  it('descending: the dollar charge first, then the larger sub-cent charge', async () => {
    spend.answer = { body: rollup(0.001) };
    await renderPage(page, { path: '/ai/models?section=spending&spendsort=-cost' });
    expect(await drawnOrder()).toEqual(['GPT-5', 'Gemini Pro', 'Claude Sonnet']);
  });

  it('up to six models: plain rows, each with its calls and its cost', async () => {
    spend.answer = { body: { rollup: THREE } };
    await renderPage(page, { path: '/ai/models?section=spending' });
    const rows = await screen.findByRole('list', { name: strings['spend.title'] }, SLOW);
    expect(rows).toHaveTextContent('GPT-5');
    expect(rows).toHaveTextContent('3 calls');
    expect(rows).toHaveTextContent('$2.50');
  });
});

describe('Spending: an answer that is not the rollup', () => {
  const malformed: Array<[string, unknown]> = [
    ['null', null], ['false', false], ['0', 0],
    // The by-model read: a row naming an account and no model is not one of its rows.
    ['account-only row', { rollup: [{ Provider: 'openai', Account: 'acct-1', Calls: 3, Successes: 3, SuccessRate: 1, TotalCostUSD: 1, AvgLatencyMs: 100, CostPerSuccessUSD: 0 }] }],
    ['more successes than calls', { rollup: [{ ...line('openai/gpt-5', 2.5), Successes: 4 }] }],
  ];
  for (const [name, body] of malformed) {
    it(`a ${name} body is unreadable, never a "No cost recorded" total`, async () => {
      spend.answer = { body };
      await renderPage(page, { path: '/ai/models?section=spending' });
      await screen.findByRole('table', { name: strings['spend.title'] }, SLOW);
      await waitFor(() => expect(screen.queryByText(strings['spend.empty'])).toBeNull(), SLOW);
      const note = strings['spend.note'].replace('{{total}}', strings['spend.none']);
      expect(screen.queryByText(note)).toBeNull();
      expect(document.body.textContent).not.toContain(strings['spend.note'].split('{{total}}')[0]!.trim());
    });
  }
});
