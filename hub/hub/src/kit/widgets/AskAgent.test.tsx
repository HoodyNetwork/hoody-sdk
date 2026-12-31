// AskAgent.test.tsx: the kit's "Ask the Agent". One question per key at a time: held while it waits
// to be taken or may have reached the Agent, across remounts and other keys; "Stop tracking" lifts the hold, never a
// second send by itself; an older question's late answer neither speaks nor lifts; a question the page could not
// build sends nothing and says so; the drawer has one primary, Explain while the words box is empty and Send to the
// Agent once words are typed, and it has the focus (open, then Enter); placement in a section head is the kit's
// (withAskAgent).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { capture, words } from '@core';
import { boot } from '@core/test/env';
import { dropAskDraft, useAskDock, type AskDock } from '../ask';
import type { ActionSpec } from '../layouts/anatomy/types';
import { AskAgentButton, askAgentHeld, resetAskAgentForTests, useAskAgent, withAskAgent, type AgentQuestion, type UseAskAgentOptions } from './AskAgent';
import strings from './AskAgent.strings.en.json';

const C = { id: 'c'.repeat(24), name: 'atlas', status: 'running' };
const Q: AgentQuestion = { text: 'Explain the firewall of atlas', context: 'rules: none' };
const outcomes: string[] = [];

function Ask(p: Partial<UseAskAgentOptions> & { k?: string; q?: AgentQuestion | null }) {
  const a = useAskAgent({
    askKey: p.k ?? 'k1',
    subject: 'the firewall of atlas',
    source: 'Firewall',
    computer: C,
    reads: 'rules: none',
    explain: { run: (send) => send(p.q === undefined ? Q : p.q) },
    tell: { label: 'Tell the Agent what you want', check: (text) => (text.length > 20 ? { problem: 'Too long' } : { q: { text } }) },
    onOutcome: (o, kind) => outcomes.push(`${kind}:${o}`),
    ...p,
  });
  return (
    <>
      <Probe />
      <AskAgentButton ask={a} />
      {a.drawer}
    </>
  );
}

let dock: AskDock | null = null;
function Probe() {
  dock = useAskDock();
  return null;
}
const theDock = () => ({ current: dock! });
function take() {
  let d: ReturnType<AskDock['takeDraft']>;
  act(() => { d = dock!.takeDraft(C.id); });
  return d;
}
async function open() {
  await userEvent.click(screen.getByRole('button', { name: strings['aa.name'].replace('{{subject}}', 'the firewall of atlas') }));
  return screen.findByRole('dialog');
}
const explain = () => within(screen.getByRole('dialog')).getByRole('button', { name: strings['aa.explain'] });
const send = () => within(screen.getByRole('dialog')).getByRole('button', { name: strings['aa.send'] });
const noButton = (name: string) => within(screen.getByRole('dialog')).queryByRole('button', { name });

afterEach(() => {
  act(() => dropAskDraft());
  cleanup();
  dock = null;
  outcomes.length = 0;
  resetAskAgentForTests();
});

describe('useAskAgent', () => {
  it('the head action: "Ask the Agent", named for its subject, opening a drawer titled the same', async () => {
    render(<Ask />);
    const b = screen.getByRole('button', { name: 'Ask the Agent about the firewall of atlas' });
    expect(b).toHaveTextContent(strings['aa.label']);
    expect(b).toHaveAttribute('aria-haspopup', 'dialog');
    const d = await open();
    expect(d).toHaveTextContent('Ask the Agent about the firewall of atlas');
    expect(d).toHaveTextContent(strings['aa.on'].replace('{{computer}}', 'atlas'));
  });

  it('open, then Enter: Explain is the primary and has the focus; it starts one new conversation on the computer', async () => {
    render(<Ask />);
    await open();
    await waitFor(() => expect(explain()).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    const d = take();
    expect(d?.start).toBe(true);
    expect(d?.computer).toBe(C.id);
    expect(d?.source).toBe('Firewall');
  });

  it('reopened with words kept: the one primary is Send to the Agent and has the focus', async () => {
    render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'open port 80');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    await waitFor(() => expect(send()).toHaveFocus());
    expect(noButton(strings['aa.explain'])).toBeNull();
  });

  it('a direct "sent" closes the drawer and clears the words; reopened, nothing definite is said again', async () => {
    render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'open port 80');
    await userEvent.click(send());
    act(() => take()?.onStart?.('sent'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(outcomes).toEqual(['tell:sent']);
    await open();
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('');
    expect(screen.getByRole('dialog')).not.toHaveTextContent(strings['aa.sent']);
    expect(askAgentHeld('k1')).toBe(false);
  });

  it('waiting, then unknown: held; nothing else is sent (Explain, Send, Enter); the words stay', async () => {
    render(<Ask />);
    await open();
    const box = within(screen.getByRole('dialog')).getByRole('textbox');
    await userEvent.click(explain());
    expect(screen.getByText(strings['aa.waiting'])).toBeInTheDocument();
    expect(askAgentHeld('k1')).toBe(true);
    const d = take();
    act(() => d?.onStart?.('unknown'));
    expect(screen.getByText(strings['aa.unknown'])).toBeInTheDocument();
    expect(screen.getByText(strings['aa.held'])).toBeInTheDocument();
    expect(explain()).toBeDisabled();
    await userEvent.click(explain());
    await userEvent.type(box, 'open port 80');
    expect(send()).toBeDisabled();
    await userEvent.click(send());
    await userEvent.type(box, '{Enter}');
    expect(take()).toBeUndefined();
    // Enter in the multiline box is a new line, never a send.
    expect((box as HTMLTextAreaElement).value.trim()).toBe('open port 80');
  });

  it('the hold outlives the component and the drawer, and binds only its own key', async () => {
    const r = render(<Ask />);
    await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    r.unmount();
    render(<Ask k="k2" />);
    await open();
    expect(explain()).toBeEnabled();
    cleanup();
    render(<Ask />);
    await open();
    expect(explain()).toBeDisabled();
    expect(screen.getByText(strings['aa.unknown'])).toBeInTheDocument();
  });

  describe('the words over a reload of the tab', () => {
    beforeEach(() => { sessionStorage.clear(); boot(); });
    const row = () => words.wordsKept(capture().account, 'ask:k1')?.words ?? null;
    const box = () => screen.getByLabelText('Tell the Agent what you want');

    it('come back, but never the ones the page would not send: they may be a pasted key', async () => {
      const r = render(<Ask />);
      await open();
      await userEvent.type(box(), 'open port 80');
      expect(row()).toBe('open port 80');
      r.unmount();
      const again = render(<Ask />);
      await open();
      expect(box()).toHaveValue('open port 80');
      await userEvent.type(box(), ' and much more than that');
      expect(row()).toBeNull();
      again.unmount();
    });

    it('are not there while they are on their way or may have arrived, and are again when they were not sent', async () => {
      render(<Ask />);
      await open();
      await userEvent.type(box(), 'open port 80');
      await userEvent.click(send());
      expect(row()).toBeNull();
      const d = take();
      act(() => d?.onStart?.('unknown'));
      expect(row()).toBeNull();
      act(() => d?.onStart?.('notSent'));
      expect(row()).toBe('open port 80');
    });

    it('are gone once they were sent', async () => {
      render(<Ask />);
      await open();
      await userEvent.type(box(), 'open port 80');
      await userEvent.click(send());
      act(() => take()?.onStart?.('sent'));
      expect(row()).toBeNull();
    });
  });

  it('Look opens the Agent panel and sends nothing', async () => {
    render(<Ask />);
    await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    act(() => theDock().current.close());
    await userEvent.click(screen.getByRole('button', { name: strings['aa.look'] }));
    expect(theDock().current.isOpen).toBe(true);
    expect(take()).toBeUndefined();
  });

  it('Stop tracking: warned; cancel keeps the hold; confirm lifts it and sends nothing by itself', async () => {
    render(<Ask />);
    await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    await userEvent.click(screen.getByRole('button', { name: strings['aa.release'] }));
    const warn = await screen.findByRole('alertdialog');
    expect(warn).toHaveTextContent(strings['aa.releaseBody']);
    await userEvent.click(within(warn).getByRole('button', { name: /cancel/i }));
    expect(askAgentHeld('k1')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: strings['aa.release'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['aa.releaseGo'] }));
    expect(askAgentHeld('k1')).toBe(false);
    expect(take()).toBeUndefined();
    await waitFor(() => expect(explain()).toBeEnabled());
    await userEvent.click(explain());
    expect(take()?.start).toBe(true);
  });

  it("an older question's late answer neither speaks over nor lifts the newer one's hold, nor closes the drawer", async () => {
    render(<Ask />);
    await open();
    await userEvent.click(explain());
    const d1 = take();
    act(() => d1?.onStart?.('unknown'));
    await userEvent.click(screen.getByRole('button', { name: strings['aa.release'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['aa.releaseGo'] }));
    await waitFor(() => expect(explain()).toBeEnabled());
    await userEvent.click(explain());
    const d2 = take();
    act(() => d2?.onStart?.('unknown'));
    act(() => d1?.onStart?.('sent'));
    act(() => d1?.onStart?.('notSent'));
    expect(screen.getByText(strings['aa.unknown'])).toBeInTheDocument();
    expect(askAgentHeld('k1')).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(outcomes).toEqual(['explain:unknown', 'explain:unknown']);
  });

  it('a late "sent" after "unknown" lifts the hold and says it, but closes nothing and keeps newer words', async () => {
    render(<Ask />);
    await open();
    const box = within(screen.getByRole('dialog')).getByRole('textbox');
    await userEvent.type(box, 'first');
    await userEvent.click(send());
    const d = take();
    act(() => d?.onStart?.('unknown'));
    await userEvent.clear(box);
    await userEvent.type(box, 'second');
    act(() => d?.onStart?.('sent'));
    expect(screen.getByText(strings['aa.sent'])).toBeInTheDocument();
    expect(box).toHaveValue('second');
    expect(askAgentHeld('k1')).toBe(false);
  });

  it('not sent: said, no hold, the words kept for another press', async () => {
    render(<Ask />);
    await open();
    const box = within(screen.getByRole('dialog')).getByRole('textbox');
    await userEvent.type(box, 'block ping');
    await userEvent.click(send());
    act(() => dropAskDraft());
    expect(await screen.findByText(strings['aa.notSent'])).toBeInTheDocument();
    expect(box).toHaveValue('block ping');
    expect(send()).toBeEnabled();
  });

  it('a question the page could not build sends nothing and says the details could not be read', async () => {
    render(<Ask q={null} />);
    await open();
    await userEvent.click(explain());
    expect(screen.getByText(strings['aa.unread'])).toBeInTheDocument();
    expect(take()).toBeUndefined();
    expect(askAgentHeld('k1')).toBe(false);
  });

  it("the page's check: a problem shows under the field and nothing is sent", async () => {
    render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'x'.repeat(21));
    expect(screen.getByText('Too long')).toBeInTheDocument();
    expect(send()).toBeDisabled();
    await userEvent.keyboard('{Enter}');
    expect(take()).toBeUndefined();
  });

  it('a disabled reason: the action says why and opens nothing', () => {
    render(<Ask disabledReason="The rules could not be read" />);
    expect(screen.getByRole('button', { name: /^Ask the Agent/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('another key on the same component: its own words, closed; back on the first key, its words again', async () => {
    const r = render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'mine');
    r.rerender(<Ask k="k2" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    const box2 = within(screen.getByRole('dialog')).getByRole('textbox');
    expect(box2).toHaveValue('');
    await userEvent.type(box2, 'theirs');
    r.rerender(<Ask k="k1" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('mine');
    r.rerender(<Ask k="k2" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('theirs');
  });

  it('a sent Tell on a key no longer shown clears the words of that key only, and closes nothing here', async () => {
    const r = render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'block ping');
    await userEvent.click(send());
    const d = take();
    r.rerender(<Ask k="k2" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'block ping');
    act(() => d?.onStart?.('sent'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('block ping');
    r.rerender(<Ask k="k1" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('');
  });

  it('opensDisabled: the action opens the drawer, which says why; Explain and Send stay off', async () => {
    render(<Ask disabledReason="The rules could not be read" opensDisabled after={<button type="button">Read the rules again</button>} />);
    const d = await open();
    expect(within(d).getByText('The rules could not be read')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Read the rules again' })).toBeInTheDocument();
    expect(explain()).toBeDisabled();
    await userEvent.type(within(d).getByRole('textbox'), 'x');
    expect(send()).toBeDisabled();
    await userEvent.click(send());
    expect(take()).toBeUndefined();
  });
});

describe('the drawer says where it asks in its subtitle, has one primary, and one outcome line (in the drawer footer)', () => {
  const bands = (d: HTMLElement) => d.querySelectorAll('div[role="alert"], div[role="status"]');
  // In the own drawer the line is the footer's, the body holds no Band.
  const inBody = (d: HTMLElement) => [...bands(d)].filter((b) => !b.closest('footer'));
  const foot = (d: HTMLElement) => d.querySelector('footer') as HTMLElement;

  it("'aa.on' is the drawer's subtitle under its title, not a paragraph of the body", async () => {
    render(<Ask />);
    const d = await open();
    const on = within(d).getByText(strings['aa.on'].replace('{{computer}}', 'atlas'));
    expect(on.closest('header')).not.toBeNull();
  });

  it('one primary, in the footer: Explain while the box is empty, Send to the Agent once words are typed, Explain again once emptied', async () => {
    render(<Ask />);
    const d = await open();
    const primaryNow = () => within(d).getAllByRole('button').filter((b) => b.getAttribute('data-variant') === 'primary');
    expect(primaryNow()).toHaveLength(1);
    expect(primaryNow()[0]).toBe(explain());
    expect(explain().closest('footer')).not.toBeNull();
    expect(noButton(strings['aa.send'])).toBeNull();
    const box = within(d).getByRole('textbox');
    // Spaces alone are no words: Explain stays.
    await userEvent.type(box, '   ');
    expect(primaryNow()[0]).toBe(explain());
    await userEvent.type(box, 'open port 80');
    expect(primaryNow()).toHaveLength(1);
    expect(primaryNow()[0]).toBe(send());
    expect(send().closest('footer')).not.toBeNull();
    expect(noButton(strings['aa.explain'])).toBeNull();
    expect(within(foot(d)).getAllByRole('button').map((x) => x.textContent)).toEqual([strings['aa.close'], strings['aa.send']]);
    await userEvent.clear(box);
    expect(primaryNow()).toHaveLength(1);
    expect(primaryNow()[0]).toBe(explain());
    await userEvent.click(explain());
    // The fixed question went, not the words that were typed.
    const q = take();
    expect(q?.text).toMatch(/^Explain the firewall of atlas/);
    act(() => q?.onStart?.('notSent'));
    expect(outcomes).toEqual(['explain:notSent']);
  });

  it('with words typed, the one primary sends those words (not the fixed question)', async () => {
    render(<Ask />);
    await open();
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'block ping');
    await userEvent.click(send());
    const d = take();
    expect(d?.text).toMatch(/^block ping/);
    expect(d?.text).not.toMatch(/Explain the firewall/);
    act(() => d?.onStart?.('notSent'));
    expect(outcomes).toEqual(['tell:notSent']);
  });

  it("the words' own reason (tell.disabledReason): the footer says it once words are typed, never over an empty box", async () => {
    render(<Ask tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    const d = await open();
    expect(explain()).toBeEnabled();
    expect(foot(d).querySelector('[data-drawer-reason]')).toBeNull();
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    expect(foot(d).querySelector('[data-drawer-reason]')).toHaveTextContent('A change is being saved');
    await userEvent.click(send());
    expect(take()).toBeUndefined();
  });


  it('a disabled reason and a held question: one Outcome line in the footer says both, and no Band in the body', async () => {
    const r = render(<Ask />);
    await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    r.rerender(<Ask disabledReason="The rules could not be read" opensDisabled />);
    const d = screen.getByRole('dialog');
    expect(inBody(d)).toHaveLength(0);
    const lines = foot(d).querySelectorAll('[data-outcome]');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveAttribute('data-outcome', 'pending');
    expect(lines[0]).toHaveTextContent(strings['aa.unknown']);
    expect(lines[0]).toHaveTextContent('The rules could not be read');
    expect(lines[0]).toHaveTextContent(strings['aa.held']);
    expect(foot(d).querySelector('[data-drawer-reason]')).toBeNull();
  });

  it("a disabled reason alone is the footer's reason line; nothing asked and nothing blocked shows no line", async () => {
    const r = render(<Ask disabledReason="The rules could not be read" opensDisabled />);
    let d = await open();
    expect(inBody(d)).toHaveLength(0);
    expect(foot(d).querySelector('[data-drawer-reason]')).toHaveTextContent('The rules could not be read');
    expect(foot(d).querySelector('[data-outcome]')).toBeNull();
    r.unmount();
    resetAskAgentForTests();
    render(<Ask k="k2" />);
    d = await open();
    expect(bands(d)).toHaveLength(0);
    expect(foot(d).querySelector('[data-drawer-reason], [data-outcome]')).toBeNull();
  });

  it("nothing reached the Agent: the footer's line says not sent, Explain stays the one primary", async () => {
    render(<Ask />);
    const d = await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('notSent'));
    const line = foot(d).querySelector('[data-outcome]');
    expect(line).toHaveAttribute('data-outcome', 'not_sent');
    expect(line).toHaveTextContent(strings['aa.notSent']);
    expect(inBody(d)).toHaveLength(0);
    expect(within(d).getAllByRole('button').filter((b) => b.getAttribute('data-variant') === 'primary')).toHaveLength(1);
  });

  it("the words' reason, a failed Explain, then words typed: the footer's outcome line still says why Send is off", async () => {
    render(<Ask tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    const d = await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('notSent'));
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    const line = foot(d).querySelector('[data-outcome]');
    expect(line).toHaveAttribute('data-outcome', 'not_sent');
    expect(line).toHaveTextContent(strings['aa.notSent']);
    expect(line).toHaveTextContent('A change is being saved');
    expect(send()).toHaveAttribute('aria-disabled', 'true');
    // Emptied: Explain can ask again, so its line says no reason.
    await userEvent.clear(within(d).getByRole('textbox'));
    expect(foot(d).querySelector('[data-outcome]')).not.toHaveTextContent('A change is being saved');
  });

  it("the words' reason with a held question: the one footer line says the reason and the hold", async () => {
    render(<Ask tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    const d = await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    const lines = foot(d).querySelectorAll('[data-outcome]');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveTextContent('A change is being saved');
    expect(lines[0]).toHaveTextContent(strings['aa.held']);
  });

  it("the words' reason is heard when typing reveals it (a polite live region), and is empty over an empty box", async () => {
    render(<Ask tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    const d = await open();
    const live = d.querySelector('[data-ask-why]') as HTMLElement;
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('');
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    expect(d.querySelector('[data-ask-why]')).toHaveTextContent('A change is being saved');
    await userEvent.clear(within(d).getByRole('textbox'));
    expect(d.querySelector('[data-ask-why]')).toHaveTextContent('');
  });

  it('on the web, what the Agent reads (a text) stays above the words box, before and after typing', async () => {
    // Only the terminal moves it below the box (its drawer scrolls to a field only when focus moves); the web caps the
    // text's height, so the page reads in its own order: what the Agent reads, then what you tell it.
    render(<Ask />);
    const d = await open();
    // Shown open (AskAgent.firstframe.test.tsx): no fold to press.
    expect(within(d).queryByRole('button', { name: strings['aa.reads'] })).toBeNull();
    const above = () => {
      const reads = within(d).getByRole('figure', { name: strings['aa.reads'] });
      const box = within(d).getByRole('textbox');
      return !!(reads.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING);
    };
    expect(above()).toBe(true);
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    expect(above()).toBe(true);
  });

  it("words typed: 'Your request' is what Send sends (its title and exact text), not Explain's request; emptied, Explain's is back", async () => {
    const request = { title: 'Explain who can open atlas', summary: 'It changes nothing.', text: 'EXPLAIN QUESTION' };
    render(<Ask request={request} reads="explain context" tell={{ label: 'Tell the Agent what you want', check: (text) => ({ q: { text: `CHANGE: ${text}`, title: `Change: ${text}`, context: 'tell context' } }) }} />);
    const d = await open();
    expect(within(d).getByText('Explain who can open atlas')).toBeInTheDocument();
    expect(within(d).getByText('It changes nothing.')).toBeInTheDocument();
    await userEvent.type(within(d).getByRole('textbox'), 'block ping');
    expect(within(d).getByText('Change: block ping')).toBeInTheDocument();
    expect(within(d).queryByText('Explain who can open atlas')).toBeNull();
    expect(within(d).queryByText('It changes nothing.')).toBeNull();
    expect(d.textContent).not.toContain('EXPLAIN QUESTION');
    expect(d.textContent).not.toContain('explain context');
    expect(d.textContent).toContain('tell context');
    await userEvent.click(within(d).getByRole('button', { name: strings['aa.requestExact'] }));
    expect(d.textContent).toContain('CHANGE: block ping');
    await userEvent.click(send());
    // Sent: the same title, exact text and context the drawer showed.
    const sent = take()?.text ?? '';
    expect(sent).toContain('Change: block ping');
    expect(sent).toContain('CHANGE: block ping');
    expect(sent).toContain('tell context');
    expect(sent).not.toContain('EXPLAIN QUESTION');
  });

  it("words typed with no title from the page: the request's title is the words themselves", async () => {
    render(<Ask request={{ title: 'Explain who can open atlas', summary: 'It changes nothing.' }} />);
    const d = await open();
    await userEvent.type(within(d).getByRole('textbox'), '  block ping ');
    expect(within(d).getAllByText('block ping').some((e) => e.tagName === 'P')).toBe(true);
    expect(within(d).queryByText('Explain who can open atlas')).toBeNull();
    expect(within(d).queryByText('It changes nothing.')).toBeNull();
  });

  // The step (a host drawer shows the panel), a blocked Explain, and a held question's actions.
  function StepAsk(p: Partial<UseAskAgentOptions>) {
    const a = useAskAgent({
      askKey: 'k1',
      subject: 'the firewall of atlas',
      source: 'Firewall',
      computer: C,
      reads: 'rules: none',
      explain: { run: (send) => send(Q) },
      tell: { label: 'Tell the Agent what you want', check: (text) => ({ q: { text } }) },
      mode: 'step',
      ...p,
    });
    return (
      <>
        <Probe />
        <button type="button" onClick={() => a.open()}>
          host
        </button>
        <span data-testid="sub">{a.subtitle}</span>
        <div data-testid="panel">{a.panel}</div>
      </>
    );
  }
  const primaries = (el: HTMLElement) => within(el).getAllByRole('button').filter((b) => b.getAttribute('data-variant') === 'primary');

  it('a step: the subtitle is given to the host and is the panel\'s first line, once; one primary after the words box, Explain until words are typed', async () => {
    render(<StepAsk />);
    const on = strings['aa.on'].replace('{{computer}}', 'atlas');
    expect(screen.getByTestId('sub')).toHaveTextContent(on);
    await userEvent.click(screen.getByRole('button', { name: 'host' }));
    const panel = screen.getByTestId('panel');
    expect(within(panel).getAllByText(on)).toHaveLength(1);
    expect(panel.querySelector('p')).toHaveTextContent(on);
    expect(primaries(panel)).toHaveLength(1);
    expect(primaries(panel)[0]).toHaveTextContent(strings['aa.explain']);
    expect(within(panel).queryByRole('button', { name: strings['aa.send'] })).toBeNull();
    const box = within(panel).getByRole('textbox');
    // After the box in reading order: it is what the box's words become.
    expect(box.compareDocumentPosition(primaries(panel)[0] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.type(box, 'block ping');
    expect(primaries(panel)).toHaveLength(1);
    expect(primaries(panel)[0]).toHaveTextContent(strings['aa.send']);
    expect(within(panel).queryByRole('button', { name: strings['aa.explain'] })).toBeNull();
  });

  it('a step with Explain blocked: still one primary, disabled, and the reason in the one Band', async () => {
    render(<StepAsk disabledReason="The rules could not be read" opensDisabled />);
    await userEvent.click(screen.getByRole('button', { name: 'host' }));
    const panel = screen.getByTestId('panel');
    expect(primaries(panel)).toHaveLength(1);
    expect(primaries(panel)[0]).toBeDisabled();
    expect(bands(panel)).toHaveLength(1);
    expect(bands(panel)[0]).toHaveTextContent('The rules could not be read');
  });

  // The 480 px footer holds the line, Close and Explain only; a held question's actions are a row in the body.
  it("a step: the words' reason stays in the one Band after an outcome", async () => {
    render(<StepAsk tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    await userEvent.click(screen.getByRole('button', { name: 'host' }));
    const panel = screen.getByTestId('panel');
    expect(bands(panel)).toHaveLength(0);
    await userEvent.click(primaries(panel)[0] as HTMLElement);
    act(() => take()?.onStart?.('notSent'));
    await userEvent.type(within(panel).getByRole('textbox'), 'block ping');
    expect(bands(panel)).toHaveLength(1);
    expect(bands(panel)[0]).toHaveTextContent(strings['aa.notSent']);
    expect(bands(panel)[0]).toHaveTextContent('A change is being saved');
  });

  it("a step: a late sent while the words' reason shows keeps the one Band a warning (the reason is still why Send is off)", async () => {
    render(<StepAsk tell={{ label: 'Tell the Agent what you want', disabledReason: 'A change is being saved', check: (text) => ({ q: { text } }) }} />);
    await userEvent.click(screen.getByRole('button', { name: 'host' }));
    const panel = screen.getByTestId('panel');
    await userEvent.click(primaries(panel)[0] as HTMLElement);
    const d = take();
    act(() => d?.onStart?.('unknown'));
    await userEvent.type(within(panel).getByRole('textbox'), 'block ping');
    act(() => d?.onStart?.('sent'));
    expect(bands(panel)).toHaveLength(1);
    expect(bands(panel)[0]).toHaveTextContent(strings['aa.sent']);
    expect(bands(panel)[0]).toHaveTextContent('A change is being saved');
    // warn, not the neutral tone of a plain "Asked": a warning Band is an alert.
    expect(bands(panel)[0]).toHaveAttribute('role', 'alert');
  });

  it('a held question keeps both its actions in a row at the body end, outside any Band; the footer keeps only Close and Explain', async () => {
    const r = render(<Ask />);
    await open();
    await userEvent.click(explain());
    act(() => take()?.onStart?.('unknown'));
    for (const more of [{}, { disabledReason: 'The rules could not be read', opensDisabled: true }]) {
      r.rerender(<Ask {...more} />);
      const d = screen.getByRole('dialog');
      expect(inBody(d)).toHaveLength(0);
      expect(foot(d).querySelectorAll('[data-outcome]')).toHaveLength(1);
      expect(within(foot(d)).getAllByRole('button').map((x) => x.textContent)).toEqual([strings['aa.close'], strings['aa.explain']]);
      for (const name of [strings['aa.look'], strings['aa.release']]) {
        const x = within(d).getByRole('button', { name });
        expect(x.closest('footer')).toBeNull();
        expect(x.closest('div[role="alert"], div[role="status"]')).toBeNull();
      }
      expect(primaries(d)).toHaveLength(1);
    }
  });
});

describe('withAskAgent: the kit places it', () => {
  const ask: ActionSpec = { id: 'ask-agent', label: 'Ask the Agent', name: 'Ask the Agent about x', icon: 'sparkle', opens: 'dialog', onPress: () => {} };
  const a: ActionSpec = { id: 'a', label: 'A', onPress: () => {} };
  const b: ActionSpec = { id: 'b', label: 'B', onPress: () => {} };
  it('a free secondary slot: there', () => {
    expect(withAskAgent(undefined, ask).secondary).toEqual([ask]);
    expect(withAskAgent({ secondary: [a] }, ask).secondary).toEqual([a, ask]);
  });
  it('no slot free: the top of the ⋯ menu, its name as the item, before the page items', () => {
    const out = withAskAgent({ secondary: [a, b], menu: [{ id: 'm', label: 'M', onAction: () => {} }] }, ask);
    expect(out.secondary).toEqual([a, b]);
    expect(out.menu?.[0]).toMatchObject({ id: 'ask-agent', label: 'Ask the Agent about x', opens: true, isDisabled: false });
    expect(out.menu?.[1]).toBe('-');
    expect(out.menu?.[2]).toMatchObject({ id: 'm' });
    const off = withAskAgent({ secondary: [a, b] }, { ...ask, disabledReason: 'why' });
    expect(off.menu).toHaveLength(1);
    expect(off.menu?.[0]).toMatchObject({ isDisabled: true, disabledReason: 'why' });
  });
});
