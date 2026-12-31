// Vitest: Copy on every message of a Bot's log (kit MessageCopy, parts/ActivityTab.tsx LogItem): what it writes, where it is
// drawn, and what has none. That it covers nothing and moves nothing is measured in a browser: activity.copy.spec.ts.
import { render } from '@app/testing';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import kitStrings from '@kit/agent/Conversation.strings.en.json';
import strings from './strings.en.json';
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
  for (const li of container.querySelectorAll('ol[aria-label] > li[data-seq]')) {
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

  for (const why of ['cancelled by the user', 'a new message arrived']) {
    it(`an answer that was stopped (${why}) says so in the page's words, and Copy takes only what was written`, async () => {
      const said = `[response interrupted: ${why}]`;
      expect(await copies([row(1, { text: `One, two, three\n\n${said}` })], true)).toEqual(['One, two, three']);
      expect(document.body).not.toHaveTextContent('response interrupted');
      expect(screen.getByText(strings['log.kind.provider'])).toBeInTheDocument();
    });
  }

  // Read on the web the live reply is a row of the log (LogItem); elsewhere it stands by itself (LiveReply).
  for (const reading of [true, false]) {
    it(`so does the reply that has just ended, before its row is there; while it is written nothing is taken out (${reading ? 'Messages tab' : 'archive, Board tile'})`, async () => {
      const mark = '[response interrupted: cancelled by the user]', live = () => container.querySelector('[data-live-reply]');
      const draw = (tail: string, tailDone: boolean) => <ActivityLog {...logProps} page={pageOf([row(1)])} tail={tail} tailDone={tailDone} reading={reading} />;
      const { container, rerender } = render(draw(`One, two\n\n${mark}`, false));
      // (Written words come at an even pace: they are there a moment later.)
      await waitFor(() => expect(live()).toHaveTextContent('response interrupted'));
      rerender(draw(`One, two\n\n${mark}`, true));
      await waitFor(() => expect(live()).toHaveTextContent(strings['log.kind.provider']));
      expect(live()).toHaveTextContent('One, two');
      expect(container).not.toHaveTextContent('response interrupted');
      rerender(draw(mark, true));
      await waitFor(() => expect(live()).toHaveTextContent(strings['log.kind.provider']));
      expect(container).not.toHaveTextContent('response interrupted');
    });
  }

  it('one stopped before its first word has nothing to copy; another reason, a line in its middle and a person\'s own words stay as written', async () => {
    const failed = 'Half\n[response failed: provider_error]', middle = 'It said [response interrupted: cancelled by the user] and more', mine = 'Look:\n[response interrupted: cancelled by the user]';
    expect(await copies([row(1, { text: '[response interrupted: cancelled by the user]' }), row(2, { text: failed }), row(3, { text: middle }), row(4, { kind: 'user', text: mine })], true))
      .toEqual([null, failed, middle, mine]);
    expect(screen.getAllByText(strings['log.kind.provider'])).toHaveLength(1);
  });

  it('a reply still being written has none; its row has', () => {
    const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1)])} tail="Half a rep" reading />);
    expect(copyIn(container.querySelector('[data-live-reply]')!)).toBeNull();
    expect(screen.getAllByRole('button', { name: kitStrings['agent.copy'] })).toHaveLength(1);
  });

  it('sits in the words\' box, right under them, also with files; a message of files only has it at the end of its row', () => {
    const { container } = render(<ActivityLog {...logProps} page={pageOf([row(1), row(2, { files: [file('a.txt')] }), row(3, { text: '', files: [file('b.txt')] })])} reading />);
    const [plain, filed, only] = [...container.querySelectorAll('ol[aria-label] > li[data-seq]')];
    expect(plain!.children, 'the sender line and the words').toHaveLength(2);
    for (const li of [plain, filed]) expect(li!.children[1]!.querySelector('[data-message-copy=under]')).not.toBeNull();
    expect(only!.lastElementChild!.hasAttribute('data-message-copy')).toBe(true);
  });
});
