// Vitest: Logs > Programs when a read fails after output was shown. The inventory read again by Refresh, or the program's
// output read, fails: the picker and the last output of that same request stay, the page keeps its subtitle (the error is
// not alone), and the band over the output says what failed with Try again. A failed output read is never left as a
// skeleton that waits for nothing.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@app/testing';
import type { LogsApi } from './api';
import { createLogs, errorAlone, type Computer, type Logs, type Snapshot } from './controller';
import { DEFAULT_VIEW, type Tx } from './logic';
import { Notes } from './parts/Bands';
import { ProgramOutput } from './parts/ProgramOutput';
import strings from './strings.en.json';
import { fixtureApi } from './world';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;
const tx: Tx = (key) => key;
const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const store = () => { let p = {}; return { read: () => p, write: (n: object) => { p = n; return true; } }; };
const INVENTORY = '/api/v1/daemon/programs';
const FAILED = { status: 500, code: 'internal_error' };

/** Programs on one program 'web' whose output is "up"; `fail` says which daemon read fails from now on. */
function open(fail: { inventory?: boolean; output?: boolean; first?: boolean }): Logs {
  const base = fixtureApi({ kit: [], delayMs: 0, programs: [{ id: 1, name: 'web' }], programLogs: { '1:stdout': 'up\n' } });
  const api: LogsApi = {
    ...base,
    kit: (k, path, o) => {
      if (k === 'daemon' && path === INVENTORY && fail.inventory) return Promise.reject(FAILED);
      if (k === 'daemon' && path !== INVENTORY && (fail.output || fail.first)) return Promise.reject(FAILED);
      return base.kit(k, path, o);
    },
  };
  const l = createLogs({ api, computer, initial: { ...DEFAULT_VIEW, source: 'programs' }, prefs: store(), t: tx, visible: () => true, online: () => true });
  l.setView({ ...DEFAULT_VIEW, source: 'programs' });
  return l;
}
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 600; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('timed out waiting for the snapshot');
}
const shown = (s: Snapshot) => !s.loading && !!s.programs?.snap && 'text' in s.programs.snap;
const band = (s: Snapshot) => render(<Notes t={t} snap={s} onRetry={() => {}} onResume={() => {}} onNewest={() => {}} onVisits={() => {}} />);

afterEach(cleanup);

describe('Logs > Programs: a read that fails after output was shown', () => {
  it('Refresh whose inventory read fails: the program and its output stay, the error is not alone, and the band says it with Try again', async () => {
    const fail: { inventory?: boolean } = {};
    const l = open(fail);
    await until(l, shown);
    fail.inventory = true;
    l.refresh();
    const s = await until(l, (x) => !x.loading && !!x.err);
    expect(s.err!.code).toBe('failed');
    expect(s.programs!.current!.id).toBe('1');
    expect(s.programs!.snap).toEqual(expect.objectContaining({ text: 'up\n' }));
    expect(errorAlone(s)).toBe(false);
    band(s);
    expect(screen.getByText(`${table['st.failed']} ${table['st.outputKept']}`)).toBeTruthy();
    expect(screen.getByRole('button', { name: table['act.retry'] })).toBeTruthy();
    l.dispose();
  });

  it('Refresh whose output read fails: the last output of the same request stays, not a skeleton, and the band says it', async () => {
    const fail: { output?: boolean } = {};
    const l = open(fail);
    await until(l, shown);
    fail.output = true;
    l.refresh();
    const s = await until(l, (x) => !x.loading && !!x.err);
    expect(s.programs!.snap).toEqual(expect.objectContaining({ text: 'up\n' }));
    expect(errorAlone(s)).toBe(false);
    band(s);
    expect(screen.getByText(`${table['st.failed']} ${table['st.outputKept']}`)).toBeTruthy();
    l.dispose();
  });

  it('a first output read that fails: nothing is drawn as still loading; the band says the read failed', async () => {
    const l = open({ first: true });
    const s = await until(l, (x) => !x.loading && !!x.err);
    expect(s.programs!.current!.id).toBe('1');
    expect(s.programs!.snap).toBeNull();
    expect(errorAlone(s)).toBe(false);
    const view = render(<ProgramOutput t={t} state={s.programs} failed channel="stdout" port={null} find="" onProgram={() => {}} onChannel={() => {}} onPort={() => {}} onRefresh={() => {}} onExplain={() => {}} />);
    expect(view.container.querySelector('[data-hub-busy]')).toBeNull();
    expect(view.container.querySelector('[data-skeleton]')).toBeNull();
    cleanup();
    band(s);
    expect(screen.getByText(table['st.failed']!)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Details' })).toBeTruthy();
    expect(screen.getByText(/server had a problem/)).toBeTruthy();
    l.dispose();
  });
});
