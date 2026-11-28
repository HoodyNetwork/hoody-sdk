// Vitest: the list area's failure states render the wait the API named, and a failed read beside rows that could be
// read (Everything: Changes rows next to an unreadable logs page) says so above them, with Try again.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, userEvent } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW } from './logic';
import { Notes, StateBox } from './parts/Bands';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => {
  const n = o?.count;
  const raw = table[k] ?? (n === undefined ? undefined : table[`${k}_${n === 1 ? 'one' : 'other'}`]) ?? k;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''));
}) as never;

describe('StateBox', () => {
  afterEach(cleanup);

  it('says when to try again once, without a doubled "in"', () => {
    render(<StateBox t={t} err={{ code: 'quota', retryAfterMs: 600_000 }} onRetry={() => {}} />);
    expect(screen.getByText('Try again in 10 minutes.')).toBeTruthy();
  });

  it('names no wait when the API gave none', () => {
    render(<StateBox t={t} err={{ code: 'quota' }} onRetry={() => {}} />);
    expect(screen.queryByText(/Try again in \d/)).toBeNull();
  });
});

describe('Notes: a failed read beside rows', () => {
  afterEach(cleanup);
  const snapOf = (o: Partial<Snapshot>): Snapshot => ({ v: DEFAULT_VIEW, items: [], err: null, note: null, tooBig: false, chgFailed: false, skippedChanges: false, liveOn: false, held: false, liveNote: null, asOf: null, ...o }) as unknown as Snapshot;
  const row = { kind: 'changes' } as unknown as Snapshot['items'][number];

  it('rows shown and the logs read failed: "Some of these logs could not be read." with Try again', async () => {
    let retried = 0;
    render(<Notes t={t} snap={snapOf({ err: { code: 'failed' }, items: [row] })} onRetry={() => { retried++; }} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(table['st.failedSome']!)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: table['act.retry']! }));
    expect(retried).toBe(1);
  });

  it('no row shown: the list area\'s own error state says it, so no band', () => {
    const { container } = render(<Notes t={t} snap={snapOf({ err: { code: 'failed' } })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(container.textContent).toBe('');
  });
});
