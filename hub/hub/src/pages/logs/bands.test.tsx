// Vitest: the list area's failure states render the wait the API named, and a failed read beside rows that could be
// read (Everything: Changes rows next to an unreadable logs page) says so above them, with Try again.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, userEvent } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW } from './logic';
import { Notes, StateBox } from './parts/Bands';
import { shortClock } from './parts/words';
import { interpolate } from '@kit';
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
    // The one row kept is a change: the band also says what the rows are.
    expect(screen.getByText(`${table['st.failedSome']!} ${table['st.changesOnly']!}`)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: table['act.retry']! }));
    expect(retried).toBe(1);
  });

  it('rows of the computer\'s own activity kept: the band does not call them changes', () => {
    const visit = { kind: 'kit' } as unknown as Snapshot['items'][number];
    render(<Notes t={t} snap={snapOf({ err: { code: 'failed' }, items: [visit, row] })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(table['st.failedSome']!)).toBeTruthy();
  });

  it('names the computer when the error key comes from the read', () => {
    render(<Notes t={t} computer="atlas" snap={snapOf({ err: { code: 'noPrograms' }, items: [row] })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(interpolate(strings['st.noPrograms'], { computer: 'atlas' }), { exact: false })).toBeTruthy();
  });

  it('a read told to slow down, still loading: the band says the page is still reading', () => {
    render(<Notes t={t} computer="atlas" snap={snapOf({ waiting: true, items: [row] })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(interpolate(strings['st.rateWait'], { computer: 'atlas' }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: table['act.retry']! })).toBeNull();
  });

  it('the wait has lasted: the band names the time of the next try and offers Try again, not "still reading"', async () => {
    let retried = 0;
    const at = Date.UTC(2026, 10, 11, 8, 46);
    render(<Notes t={t} snap={snapOf({ waiting: false, waitUntil: at, items: [row] })} onRetry={() => { retried++; }} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    const said = table['st.rateUntil']!.replace('{{time}}', shortClock(at));
    expect(screen.getByText(`${said} ${table['st.changesOnly']!}`)).toBeTruthy();
    expect(screen.queryByText(interpolate(strings['st.rateWait'], { computer: strings['explain.judge.thisComputer'] }))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: table['act.retry']! }));
    expect(retried).toBe(1);
  });

  it('an update is needed and only changes are shown: the band says what the rows are', () => {
    render(<Notes t={t} snap={snapOf({ err: { code: 'update' }, items: [row] })} onRetry={() => {}} onGuide={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    // The restart's sentence stands behind it in the same line.
    expect(screen.getByText(`${table['st.updateSome']!} ${table['st.changesOnly']!}`, { exact: false })).toBeTruthy();
  });

  it('a program\'s own output needs an update too: the restart stands behind the words there as well', () => {
    const v = { ...DEFAULT_VIEW, source: 'programs' } as Snapshot['v'];
    render(<Notes t={t} snap={snapOf({ v, programs: { snap: null } as unknown as Snapshot['programs'], err: { code: 'update', readError: { status: 400 } } as unknown as Snapshot['err'] })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(table['st.update']!, { exact: false })).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringMatching(/^Restart /), table['act.retry']!]);
  });

  it('reads stopped for a while: the band says until when', () => {
    render(<Notes t={t} snap={snapOf({ err: { code: 'quota', retryAfterMs: 600_000 }, items: [{ kind: 'kit' } as unknown as Snapshot['items'][number]] })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(screen.getByText(/Try again in 10 minutes\./)).toBeTruthy();
    expect(screen.queryByText(table['st.quota']!)).toBeNull();
  });

  it('an update is needed: Restart comes first, then Open the Guide, Try again stays', async () => {
    let guide = 0;
    render(<Notes t={t} snap={snapOf({ err: { code: 'update' }, items: [{ kind: 'kit' } as unknown as Snapshot['items'][number]] })} onRetry={() => {}} onGuide={() => { guide++; }} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual([expect.stringMatching(/^Restart /), table['act.guide'], table['act.retry']]);
    await userEvent.click(screen.getByRole('button', { name: table['act.guide']! }));
    expect(guide).toBe(1);
  });

  it('a failed read hides no other band: Live paused, Jump to newest, a capped read each keep their words and action', async () => {
    let resumed = 0;
    let newest = 0;
    render(<Notes t={t} snap={snapOf({ err: { code: 'failed' }, items: [row], held: true, liveNote: 'paused', tooBig: true, chgFailed: true })} onRetry={() => {}} onResume={() => { resumed++; }} onNewest={() => { newest++; }} onVisits={() => {}} />);
    expect(screen.getByText(`${table['st.failedSome']!} ${table['st.changesOnly']!}`)).toBeTruthy();
    expect(screen.getByText(table['live.held']!)).toBeTruthy();
    expect(screen.getByText(table['live.paused']!)).toBeTruthy();
    expect(screen.getByText(table['st.tooLarge']!)).toBeTruthy();
    expect(screen.getByText(table['st.partChanges']!)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: table['act.newest']! }));
    await userEvent.click(screen.getByRole('button', { name: table['act.resume']! }));
    expect([newest, resumed]).toEqual([1, 1]);
  });

  it('scripts that need an update keep their band and action beside a held Live', async () => {
    let visits = 0;
    render(<Notes t={t} snap={snapOf({ err: { code: 'scriptUpdate' }, items: [row], held: true })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => { visits++; }} />);
    expect(screen.getByText(table['live.held']!)).toBeTruthy();
    expect(screen.getByText(table['lbl.scripts_need_update']!, { exact: false })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: table['act.visits']! }));
    expect(visits).toBe(1);
  });

  it('no row shown: the list area\'s own error state says it, so no band', () => {
    const { container } = render(<Notes t={t} snap={snapOf({ err: { code: 'failed' } })} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);
    expect(container.textContent).toBe('');
  });
});
