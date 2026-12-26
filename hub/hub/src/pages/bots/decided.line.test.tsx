// Vitest: what stands on a Bot's page after the person has decided on its approval. The card goes with the next read of the Bot; the
// line that names the decision and says what the Bot does now stays in Messages until the thread has its next message. The
// terminal's twin is decided.line.term.test.tsx, the rules by themselves are in talk.activity-scroll.test.tsx.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import type { LogPage } from './data';
import page from './page';
import S from './strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
type Page = Awaited<ReturnType<typeof renderPage>>;
const open = (state = 'waitingApproveOnly') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
/** The next read of the Bot (`view`) or of its thread (`log`), as the agent would answer it. */
function next<T>({ queryClient }: Page, name: 'view' | 'log', change: (was: T) => T) {
  const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === name && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
  expect(q, name).toBeDefined();
  act(() => { queryClient.setQueryData(q!.queryKey, (d: Record<string, T>) => ({ ...d, [CHIEF]: change(d[CHIEF] as T) })); });
}
const gone = (r: Page, turnRunning = true) => next<Record<string, unknown>>(r, 'view', (b) => ({ ...b, gate: null, turnRunning, turnId: turnRunning ? 'turn-9' : null }));
const press = async (word: string) => userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${word}`) }));
const noCard = () => waitFor(() => expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull());

describe('after the decision', () => {
  it.each([
    ['Allow once', K['agent.allowOnce'], K['agent.d.once'], S['gate.next.once']],
    ['Deny', K['agent.deny'], K['agent.d.deny'], S['gate.next.deny']],
  ])('%s: the line says it and what the Bot does now, also once the card is gone, until the Bot\'s next message', async (_what, button, was, now) => {
    const r = await open();
    await press(button);
    expect(await screen.findByText(now)).toBeInTheDocument();
    gone(r);
    await noCard();
    expect(screen.getByText(was)).toBeInTheDocument();
    expect(screen.getByText(now)).toBeInTheDocument();
    next<LogPage>(r, 'log', (p) => ({ ...p, rows: [...p.rows, { seq: Math.max(...p.rows.map((x) => x.seq)) + 1, kind: 'bot', text: 'That is done.', at: new Date().toISOString(), raw: null, delegateTitle: null, sender: null }] }));
    expect(await screen.findByText('That is done.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(now)).toBeNull());
  });

  it('is still there after a look at another tab', async () => {
    const r = await open();
    await press(K['agent.allowOnce']);
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${S['tab.link']}`) }));
    gone(r);
    await noCard();
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) }));
    expect(await screen.findByText(S['gate.next.once'])).toBeInTheDocument();
  });

  it('stands above the card of the next request, a task\'s, which comes in its place', async () => {
    const r = await open('waitingApprove');
    await press(K['agent.allowOnce']);
    gone(r);
    await waitFor(() => expect(document.querySelector('[data-ask-gate]')?.textContent).toContain('For the task'));
    const line = screen.getByText(S['gate.next.once']);
    expect(line.compareDocumentPosition(document.querySelector('[data-ask-gate]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('goes with the turn, which may end without a message', async () => {
    const r = await open();
    await press(K['agent.allowOnce']);
    gone(r);
    await noCard();
    expect(screen.getByText(S['gate.next.once'])).toBeInTheDocument();
    gone(r, false);
    await waitFor(() => expect(screen.queryByText(S['gate.next.once'])).toBeNull());
  });

  it('an approval decided elsewhere leaves no line here', async () => {
    const r = await open();
    await screen.findByRole('region', { name: K['agent.needsApproval'] });
    gone(r);
    await noCard();
    expect(screen.queryByText(S['gate.next.once'])).toBeNull();
    expect(screen.queryByText(S['gate.next.deny'])).toBeNull();
  });
});
