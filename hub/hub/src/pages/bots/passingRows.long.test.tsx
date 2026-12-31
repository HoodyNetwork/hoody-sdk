// Vitest: a long thread on the Messages tab draws each message once, also when it is read again with another number of rows.
import { render } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';

const row = (seq: number): LogRow => ({ seq, kind: seq % 2 ? 'user' : 'bot', text: `Message **${seq}** of a long thread`, at: new Date(Date.parse('2026-12-01T10:00:00Z') + seq * 1000).toISOString(), raw: null, delegateTitle: null, sender: null });
const pageOf = (n: number): LogPage => ({ rows: Array.from({ length: n }, (_, i) => row(i + 1)), live: 'up_to_date', hasOlder: false, archiveRows: 0 });
const props = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, onHideTasks: () => undefined, hideTasks: false };
/** Every row of the list, by its number; the quiet line with the day, over the first message, says 'day'. Any other row would be null. */
const drawn = () => [...document.querySelectorAll('ol[data-reading] > li')].map((x) => (x.hasAttribute('data-day') ? 'day' : x.getAttribute('data-seq')));
const wanted = (n: number) => ['day', ...Array.from({ length: n }, (_, i) => String(i + 1))];

describe('a long thread', () => {
  it('draws each of 500 messages once, and one more as it comes', () => {
    const r = render(<ActivityLog {...props} page={pageOf(4)} reading />);
    r.rerender(<ActivityLog {...props} page={pageOf(500)} reading />);
    expect(drawn()).toEqual(wanted(500));
    r.rerender(<ActivityLog {...props} page={pageOf(501)} reading />);
    expect(drawn()).toEqual(wanted(501));
  });
});
