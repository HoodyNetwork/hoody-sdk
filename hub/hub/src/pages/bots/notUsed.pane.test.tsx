// Vitest: the Bot's own question, answered in another window a moment before this one. The page says that this answer was not used,
// never "Decided in another tab or app" (it can be the same person's earlier answer), and keeps what was typed in its box until the
// person closes it, also once the Bot is read again without the question; another tab says so in one line. Nothing sends it a second time.
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';
import KS from '@kit/strings.en.json';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { withGateArm } from '@kit/agent/gateArm';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import page from './page';
import S from './strings.en.json';

const W = vi.hoisted(() => ({ gone: false, sent: [] as unknown[] }));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          // No task of this Bot waits as well (asks.pane.test.tsx has those).
          if (pageId === 'bots' && key === 'delegates' && q.data) return { ...q, data: Object.fromEntries(Object.keys(q.data as object).map((k) => [k, []])) } as typeof q;
          // The Bot read again after the question ended: no gate.
          if (pageId !== 'bots' || key !== 'view' || !W.gone || !q.data) return q;
          return { ...q, data: Object.fromEntries(Object.entries(q.data as Record<string, object>).map(([k, v]) => [k, { ...v, gate: null }])) } as typeof q;
        },
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId !== 'bots' || key !== 'decideGate') return mu;
          const send = mu.mutateAsync as (v: unknown) => Promise<unknown>;
          return { ...mu, mutateAsync: async (v: unknown) => { W.sent.push(v); return send(v); } } as unknown as typeof mu;
        },
      };
    },
  };
});

let restore: () => void;
beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { W.gone = false; W.sent = []; restore = withGateArm(0); });
afterEach(() => { restore(); });

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;
const box = () => screen.queryByRole('textbox', { name: K['agent.somethingElseField'] }) as HTMLTextAreaElement | null;
const said = () => screen.queryAllByText(K['agent.d.notUsed']);
const tabOf = (label: string) => screen.getByRole('tab', { name: new RegExp(`^${label}`) });
const answer = async (text: string) => {
  await userEvent.type(await screen.findByRole('textbox', { name: K['agent.somethingElseField'] }), text);
  await userEvent.click(screen.getByRole('button', { name: K['agent.sendAnswer'] }));
};

it('a later question is asked beside the kept words, also one with the same number', async () => {
  await renderPage(page, { state: 'answerNotUsed', path: at });
  await answer('release, after the tests');
  await waitFor(() => { expect(said()).toHaveLength(1); });
  // The question ended: the page draws the Bot without it (a tab change draws it again).
  W.gone = true;
  await userEvent.click(tabOf(S['tab.link']));
  expect(screen.queryByRole('button', { name: K['agent.sendAnswer'] })).toBeNull();
  // A Bot started afresh counts its questions from 1 again.
  W.gone = false;
  await userEvent.click(tabOf(S['tab.activity']));
  expect(await screen.findByRole('button', { name: K['agent.sendAnswer'] })).toBeTruthy();
  const boxes = screen.getAllByRole('textbox', { name: K['agent.somethingElseField'] }) as HTMLTextAreaElement[];
  expect(boxes.map((b) => [b.value, b.readOnly])).toEqual([['release, after the tests', true], ['', false]]);
  expect(W.sent).toHaveLength(1);
});

it('keeps the words while the person looks at the list and at another Bot, as a phone goes from one Bot to the next', async () => {
  const r = await renderPage(page, { state: 'answerNotUsed', path: at });
  const go = async (path: string) => { await act(async () => { r.router.history.push(path); await r.router.load(); }); };
  await answer('release, after the tests');
  await waitFor(() => { expect(said()).toHaveLength(1); });
  await go('/bots');
  await waitFor(() => { expect(said()).toHaveLength(0); });
  await go(`/bots?sel=${encodeURIComponent('c-cinder~a1b2c3d4e5f60718293a4b5c~scout')}`);
  expect(said()).toHaveLength(0);
  await go('/bots');
  await go(at);
  await waitFor(() => { expect(said()).toHaveLength(1); });
  const boxes = screen.getAllByRole('textbox', { name: K['agent.somethingElseField'] }) as HTMLTextAreaElement[];
  expect(boxes.map((b) => [b.value, b.readOnly])).toContainEqual(['release, after the tests', true]);
  expect(W.sent).toHaveLength(1);
});

it('says that the answer was not used and keeps the typed words until Close, also after the question is gone', async () => {
  await renderPage(page, { state: 'answerNotUsed', path: at });
  await answer('release, after the tests');
  await waitFor(() => { expect(said()).toHaveLength(1); });
  expect(screen.queryByText(K['agent.d.elsewhere'])).toBeNull();
  expect(box()?.value).toBe('release, after the tests');
  expect(box()?.readOnly).toBe(true);
  expect(screen.queryByRole('button', { name: K['agent.sendAnswer'] })).toBeNull();
  // The keyboard was in the question's card: it goes to this one, itself and never its box or its button.
  await waitFor(() => { expect(document.activeElement?.hasAttribute('data-not-used')).toBe(true); });
  // The question ended: the next read of the Bot has none. Another tab has one line with the way back to the words.
  W.gone = true;
  await userEvent.click(tabOf(S['tab.link']));
  expect(await screen.findByText(S['gate.notUsedLine'].replace('{{bot}}', 'Chief'))).toBeInTheDocument();
  expect(box()).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: N['needs.show'] }));
  await waitFor(() => { expect(box()?.value).toBe('release, after the tests'); });
  expect(said()).toHaveLength(1);
  await userEvent.click(within(document.querySelector<HTMLElement>('[data-not-used]')!).getByRole('button', { name: KS['action.close'] }));
  expect(box()).toBeNull();
  expect(said()).toHaveLength(0);
  // Close goes with its card: the keyboard goes to the tab on screen, not to the page's start.
  await waitFor(() => { expect(document.activeElement).toBe(tabOf(S['tab.activity'])); });
  expect(W.sent).toHaveLength(1);
});
