// Vitest: Copy on every message of a Bot's log (kit MessageCopy, parts/ActivityTab.tsx LogItem): what it writes, where it is
// drawn, and what has none. That it covers nothing and moves nothing is measured in a browser: activity.copy.spec.ts.
import { render } from '@app/testing';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import kitStrings from '@kit/agent/Conversation.strings.en.json';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const logProps = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, onHideTasks: () => undefined, hideTasks: false };
const pageOf = (rows: LogRow[]): LogPage => ({ rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 });
const file = (name: string) => ({ id: name, name, ref: name, size: 10, type: 'text/plain' }) as unknown as NonNullable<LogRow['files']>[number];
const KEY = 'sk-live0123456789abcdef';
const copyIn = (li: Element) => within(li as HTMLElement).queryByRole('button', { name: kitStrings['agent.copy'] });

/** Draws the rows and answers what Copy on each writes (null: the row has none). */
async function copies(rows: LogRow[], reading: boolean): Promise<Array<string | null>> {
  const writeText = vi.fn((_: string) => Promise.resolve());
  const { container } = render(<ActivityLog {...logProps} page={pageOf(rows)} reading={reading} />);
  const user = userEvent.setup();
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const out: Array<string | null> = [];
  for (const li of container.querySelectorAll('ol[aria-label] > li')) {
    const button = copyIn(li);
    if (!button) { out.push(null); continue; }
    await user.click(button);
    out.push(writeText.mock.lastCall?.[0] ?? '');
  }
  return out;
}

afterEach(() => vi.unstubAllGlobals());

describe('Copy on a message of the log', () => {
  for (const reading of [true, false]) {
    it(`writes the message as it was written, the person's and the Bot's; a task row has none of these (its report has its own: taskReport.test.tsx) (${reading ? 'Messages tab' : 'archive, Board tile'})`, async () => {
      expect(await copies([
        row(1, { kind: 'user', text: 'List the **files**' }),
        row(2, { text: '## Done\n\n- `a`\n- b' }),
        row(3, { kind: 'report', text: '[report] done' }),
      ], reading)).toEqual(['List the **files**', '## Done\n\n- `a`\n- b', null]);
    });
  }

  it('a key hidden in the message is hidden in what is copied', async () => {
    const [got] = await copies([row(1, { text: `Use ${KEY} for it` })], true);
    expect(got).not.toContain(KEY);
    expect(got).toMatch(/^Use .+ for it$/);
  });

  it('a file is copied by its name, after the words or alone', async () => {
    expect(await copies([row(1, { kind: 'user', text: 'Look', files: [file('a.txt'), file('b.txt')] }), row(2, { kind: 'user', text: '', files: [file('c.txt')] })], true))
      .toEqual(['Look\na.txt\nb.txt', 'c.txt']);
  });

  it('a reply still being written has none; its row has', () => {
    const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1)])} tail="Half a rep" reading />);
    expect(copyIn(container.querySelector('[data-live-reply]')!)).toBeNull();
    expect(screen.getAllByRole('button', { name: kitStrings['agent.copy'] })).toHaveLength(1);
  });

  it('sits in the words\' box or, with files, in the row: never a row of its own between words and files', () => {
    const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1), row(2, { files: [file('a.txt')] })])} reading />);
    const [plain, filed] = [...container.querySelectorAll('ol[aria-label] > li')];
    expect(plain!.children, 'the sender line and the words').toHaveLength(2);
    expect(filed!.lastElementChild!.hasAttribute('data-message-copy')).toBe(true);
  });
});
