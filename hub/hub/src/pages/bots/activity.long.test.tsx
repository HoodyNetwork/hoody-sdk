// Vitest: a long message on a Bot's log is whole: on the page, in Copy and while it is written. Nothing is cut without a word,
// a key far down in it stays hidden, and a very long reply is not cleaned and scanned again with every piece that arrives.
import { render } from '@app/testing';
import { act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import kitStrings from '@kit/agent/Conversation.strings.en.json';
import type { Gate, LogPage, LogRow } from './data';
import type * as Logic from './logic';
import { gateViewOf } from './model-adapters';
import { ActivityLog } from './parts/ActivityTab';

const h = vi.hoisted(() => ({ scans: 0, texts: [] as string[] }));
vi.mock('./logic', async (orig) => {
  const l = await orig<typeof Logic>();
  return { ...l, messageText: (s: unknown, max?: number) => { h.scans++; h.texts.push(String(s)); return l.messageText(s, max); } };
});

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const pageOf = (rows: LogRow[]): LogPage => ({ rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 });
const logProps = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, onHideTasks: () => undefined, hideTasks: false };
const KEY = 'sk-live0123456789abcdef';
const LAST = 'Last line: check the backup first.';
/** A list of 120, about 6,500 characters, whose last line is a warning. */
const LONG = `${Array.from({ length: 120 }, (_, i) => `${i + 1}. Step number ${i + 1} of the plan, with its own words`).join('\n')}\n\n${LAST}`;

beforeEach(() => { h.scans = 0; h.texts = []; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a finished message longer than 4,000 characters', () => {
  for (const kind of ['bot', 'user'] as const) {
    it(`is whole on the page and in Copy (${kind})`, async () => {
      expect(LONG.length).toBeGreaterThan(4000);
      const writeText = vi.fn((_: string) => Promise.resolve());
      const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1, { kind, text: LONG })])} reading />);
      expect(container.textContent).toContain('Step number 120 of the plan');
      expect(container.textContent).toContain(LAST);
      const user = userEvent.setup();
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      await user.click(within(container).getByRole('button', { name: kitStrings['agent.copy'] }));
      expect(writeText.mock.lastCall?.[0]).toBe(LONG);
    });
  }

  it('a key after the first 4,000 characters is hidden on the page and in Copy', async () => {
    const writeText = vi.fn((_: string) => Promise.resolve());
    const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1, { text: `${LONG}\n\nUse ${KEY} for it` })])} reading />);
    expect(container.textContent).toContain('[hidden]');
    expect(document.body.innerHTML).not.toContain(KEY);
    const user = userEvent.setup();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await user.click(within(container).getByRole('button', { name: kitStrings['agent.copy'] }));
    expect(writeText.mock.lastCall?.[0]).toMatch(/Use .+ for it$/);
    expect(writeText.mock.lastCall?.[0]).not.toContain(KEY);
  });
});

describe('a long reply while it is written', () => {
  const live = (c: HTMLElement) => c.querySelector('[data-live-reply]')!;
  it('goes on past 4,000 characters, hides a key there, and is whole within half a second of its end', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const page = pageOf([row(1)]);
    const { container, rerender } = render(<ActivityLog {...logProps} page={page} tail={LONG} reading />);
    // It began before the page was open or is long already: its words come at an even pace, never all at once.
    act(() => { vi.advanceTimersByTime(3000); });
    expect(live(container).textContent).toContain(LAST);
    rerender(<ActivityLog {...logProps} page={page} tail={`${LONG} One more. Use ${KEY} now.`} reading />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(live(container).textContent).toContain('One more.');
    expect(document.body.innerHTML).not.toContain(KEY);
    // The last piece and the end arrive with no step between them.
    rerender(<ActivityLog {...logProps} page={page} tail={`${LONG} One more. Use ${KEY} now. That is all.`} tailDone reading />);
    act(() => { vi.advanceTimersByTime(500); });
    expect(live(container).textContent).toContain('That is all.');
  });

  it('the connection lost and back in the middle of it: no words already shown are taken off again', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = pageOf([]);
    const { rerender } = render(<ActivityLog {...logProps} page={page} tail={LONG} reading />);
    const shown = `${LONG} Written since the last step.`;
    rerender(<ActivityLog {...logProps} page={page} tail={shown} tailDone reading />);
    h.texts = [];
    rerender(<ActivityLog {...logProps} page={page} tail={shown} reading />);
    rerender(<ActivityLog {...logProps} page={page} tail={`${shown} And on.`} reading />);
    expect(h.texts.filter((x) => x.length < shown.length)).toEqual([]);
  });

  it('200 KB: a hundred pieces that arrive together are not a hundred scans of the whole text; a short reply follows every piece', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const page = pageOf([]);
    const big = 'word '.repeat(40_000);
    const { container, rerender } = render(<ActivityLog {...logProps} page={page} tail={big} reading />);
    act(() => { vi.advanceTimersByTime(500); });
    h.scans = 0;
    for (let i = 1; i <= 100; i++) rerender(<ActivityLog {...logProps} page={page} tail={`${big}${'more '.repeat(i)}`} reading />);
    expect(h.scans).toBeLessThanOrEqual(1);
    act(() => { vi.advanceTimersByTime(4000); });
    expect(live(container).textContent).toContain('more '.repeat(100).trim());
    // Another reply, short again: every piece shows within half a second.
    rerender(<ActivityLog {...logProps} page={page} tail="Now" reading />);
    expect(live(container).textContent).toContain('Now');
    rerender(<ActivityLog {...logProps} page={page} tail="Now this" reading />);
    act(() => { vi.advanceTimersByTime(500); });
    expect(live(container).textContent).toContain('Now this');
  }, 60_000);
});

it("the summary of an approval keeps its bound of 4,000 characters", () => {
  const v = gateViewOf({ id: 'g', generation: 1, type: 'confirm', summary: 'x'.repeat(5000) } as unknown as Gate);
  expect(v.kind === 'confirm' ? v.detail : '').toBe(`${'x'.repeat(4000)}…`);
});
