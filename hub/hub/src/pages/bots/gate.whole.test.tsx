// Vitest: a Bot's approval can be allowed only once the whole command is on the card. The Bot's own read names one line of it, cut
// after 300 characters; the card reads the rest from the Bot's session, or takes the whole text of the Bot's own read. Until one of
// them is there Allow once waits (press and Y) and Deny works at once.
import K from '@kit/agent/Conversation.strings.en.json';
import { render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import type { BotView, Change, Gate } from './data';
import type { GateRead } from './gateWhole';
import page from './page';
import { GateCard } from './parts/GateCard';
import S from './strings.en.json';

type Vars = { approve: boolean; reason?: string; answer?: string };
const LINES = Array.from({ length: 24 }, (_, i) => `mkdir -p site/part-${String(i + 1).padStart(2, '0')}`);
const cutGate: Gate = { id: 'g1', generation: 1, type: 'confirm', summary: `bash: ${LINES.join(' ')}`.slice(0, 300) + '…', tool: null, advanced: null, session: 's1', cut: true };
const bot = (g: Gate) => ({ gate: g }) as unknown as BotView;
function change() {
  const run = vi.fn(async (_v: Vars) => ({ outcome: 'done' as const }));
  return { run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<{ replayed: boolean }, Vars> & { run: typeof run };
}
const allow = () => screen.getByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) });
const deny = () => screen.getByRole('button', { name: new RegExp(`^${K['agent.deny']}`) });
const open = (state: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}` });
const card = () => screen.findByRole('region', { name: K['agent.needsApproval'] });

describe('the card without the whole command', () => {
  const waits: [string, GateRead, string][] = [
    ['on its way', { k: 'loading' }, S['gate.whole.loading']],
    ['not readable, the line cut', { k: 'beginning' }, S['gate.whole.beginning']],
    ['not readable, nobody knows whether the line is all', { k: 'unread' }, S['gate.whole.unread']],
    ['another request in its place', { k: 'other' }, S['gate.whole.other']],
  ];
  it.each(waits)('%s: Allow once waits and says why, Deny works at once', async (_what, read, words) => {
    const c = change();
    render(<GateCard bot={bot(cutGate)} change={c} whole={{ read, again: () => undefined }} />);
    const says = screen.getByText(words);
    // Read before the buttons it is about.
    expect(says.compareDocumentPosition(allow()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(allow()).toBeDisabled();
    await userEvent.click(allow());
    deny().focus();
    await userEvent.keyboard('y');
    expect(c.run).not.toHaveBeenCalled();
    await userEvent.click(deny());
    expect(c.run).toHaveBeenCalledTimes(1);
    expect(c.run).toHaveBeenCalledWith({ approve: false });
  });

  it('not readable: Try again reads it again, Open in AI goes to the conversation that has it', async () => {
    const again = vi.fn();
    const onOpen = vi.fn();
    render(<GateCard bot={bot(cutGate)} change={change()} whole={{ read: { k: 'beginning' }, again }} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole('button', { name: S['voice.tryAgain'] }));
    await userEvent.click(screen.getByRole('button', { name: S['task.view.openAI'] }));
    expect(again).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('a host that hands over no read: the line alone is never allowed, cut or not; the whole text of the Bot\'s own read is', () => {
    const { cut: _cut, ...rest } = cutGate;
    const line: Gate = { ...rest, summary: 'bash: npm test' };
    const { rerender } = render(<GateCard bot={bot(cutGate)} change={change()} />);
    expect(allow()).toBeDisabled();
    rerender(<GateCard bot={bot(line)} change={change()} />);
    expect(allow()).toBeDisabled();
    rerender(<GateCard bot={bot({ ...line, text: 'npm test' })} change={change()} />);
    expect(allow()).toBeEnabled();
  });

  it('the whole text is drawn as written: its line breaks stay, and what a screen would hide is marked and waits for the tick', () => {
    const { rerender } = render(<GateCard bot={bot({ ...cutGate, text: LINES.join('\n') })} change={change()} />);
    const pre = () => document.querySelector('[data-ask-gate] pre')!.textContent ?? '';
    for (const line of LINES) expect(pre()).toContain(line);
    expect(allow()).toBeEnabled();
    rerender(<GateCard bot={bot({ ...cutGate, text: 'rm notes.txt\u200b' })} change={change()} />);
    expect(pre()).toContain('⟨');
    expect(allow()).toBeDisabled();
  });

  it('only a beginning, as the agent wrote it: its lines stand apart, the card says there is more, and nothing is allowed', async () => {
    const c = change();
    const begins = [...LINES.slice(0, 11), 'export KEY=sk-live0123456789abcdefghij', ...LINES.slice(11)].join('\n');
    render(<GateCard bot={bot({ ...cutGate, begins })} change={c} whole={{ read: { k: 'beginning' }, again: () => undefined }} />);
    const pre = document.querySelector('[data-ask-gate] pre')!.textContent ?? '';
    expect(pre).toContain(LINES.slice(0, 11).join('\n'));
    expect(pre).not.toContain(LINES[11]);
    // A key in it is hidden before the first lines are cut out.
    expect(pre).toContain('export KEY=');
    expect(pre).not.toContain('sk-live0123');
    // The one line, where the lines run into one another, is not there too.
    expect(document.querySelector('[data-ask-gate]')!.textContent).not.toContain(`${LINES[0]} ${LINES[1]}`);
    expect(screen.getByText(S['gate.whole.beginning'])).toBeInTheDocument();
    expect(allow()).toBeDisabled();
    await userEvent.click(allow());
    expect(c.run).not.toHaveBeenCalled();
    await userEvent.click(deny());
    expect(c.run).toHaveBeenCalledWith({ approve: false });
  });

  it('the whole command, once read, takes the line\'s place and can be allowed', async () => {
    const c = change();
    render(<GateCard bot={bot(cutGate)} change={c} whole={{ read: { k: 'call', call: { k: 'call', tool: 'bash', params: { command: LINES.join('\n') }, risk: 'write' } }, again: () => undefined }} />);
    const text = document.querySelector('[data-ask-gate]')!.textContent ?? '';
    for (const line of LINES) expect(text).toContain(line);
    expect(text).not.toContain('…');
    await userEvent.click(allow());
    expect(c.run).toHaveBeenCalledWith({ approve: true });
  });
});

describe('a Bot\'s page', () => {
  it.each([
    ['24 lines', 'waitingApproveLong', 'mkdir -p site/part-24'],
    ['one line of 2,000 characters', 'waitingApproveWide', 'last-word'],
    ['24 lines, from the Bot\'s own read while its session does not answer', 'waitingApproveText', 'mkdir -p site/part-24'],
  ])('%s: the last word stands on the card before Allow once can be pressed', async (_what, state, last) => {
    await open(state);
    await card();
    await waitFor(() => expect(allow()).toBeEnabled());
    const text = (await card()).textContent ?? '';
    expect(text).toContain(last);
    expect(within(await card()).queryByText(S['gate.whole.loading'])).toBeNull();
  });

  it('a message that waits behind the approval is said on the card; an approval with none says nothing of it', async () => {
    const { unmount } = await open('waitingApproveMessage');
    expect(within(await card()).getByText(S['now.messageWaits'])).toBeInTheDocument();
    unmount();
    await open('waitingApprove');
    expect(within(await card()).queryByText(S['now.messageWaits'])).toBeNull();
  });

  it.each([
    ['its session does not answer', 'waitingApproveUnread', S['gate.whole.beginning'], [S['voice.tryAgain'], S['task.view.openAI']]],
    ['its session does not answer and the Bot\'s own read has the beginning', 'waitingApproveBegins', S['gate.whole.beginning'], [S['voice.tryAgain'], S['task.view.openAI']]],
    ['its session waits on another request', 'waitingApproveOther', S['gate.whole.other'], [S['task.view.openAI']]],
  ])('%s: the card says so, offers the way to the whole text and only Deny answers', async (_what, state, words, ways) => {
    await open(state);
    const c = await card();
    expect(await within(c).findByText(words)).toBeInTheDocument();
    for (const name of ways) expect(within(c).getByRole('button', { name })).toBeEnabled();
    expect(allow()).toBeDisabled();
    expect(deny()).toBeEnabled();
  });
});
