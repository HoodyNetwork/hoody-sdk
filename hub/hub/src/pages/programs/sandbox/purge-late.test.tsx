// A Save or a Check still out when the account ends writes no panel note once the same account is back: each takes
// its notes session before its request, so an answer that lands after the purge finds that session ended.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { resetChanges } from '@core/changes';
import { runAuthPurge } from '@core/realm';
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { makeT } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a test harness (fixture core render, query provider), not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type { Row as ProgramRow } from '../logic';
import { sandboxRulesFor, statusFor, type SandboxWorld } from './fixtures';
import { limitField } from './limitField.testkit';
import { allNotesForTests } from './notes';
import { SandboxPanel, resetSandboxNotesForTests } from './SandboxPanel';
import strings from './strings.en.json';

const t = makeT(strings);
const rowOf = (): ProgramRow => ({ key: 'prog:7', id: '7', scope: 'yours', name: 'web', kit: null, state: 'running', exitCode: null, enabled: true, lazy: false, boot: true, policy: null, up: 60, port: 8000, range: null, parts: [], partsUp: 0, stop: null, ends: null, known: true, attention: false, bucket: 0, can: {} as ProgramRow['can'] });
const mount = (w: SandboxWorld) => {
  bootFixtureCore({ rules: sandboxRulesFor(w) });
  queryClient.clear();
  return render(<QueryClientProvider client={queryClient}><SandboxPanel row={rowOf()} /></QueryClientProvider>);
};
const later = () => {
  let go!: () => void;
  const p = new Promise<void>((r) => { go = r; });
  return { p, go };
};
async function addMemory() {
  await userEvent.click(await screen.findByRole('button', { name: t('sb.add') }));
  const d = await screen.findByRole('dialog');
  await userEvent.type(await limitField(d), '64M');
  await userEvent.click(within(d).getByRole('button', { name: t('sb.ed.save') }));
}
const settle = () => new Promise((r) => setTimeout(r, 30));
/** The account ends, then the same account is back: the same world, a fresh panel. */
async function sameAccountBack(w: SandboxWorld, old: { unmount: () => void }, opens: 'sb.add' | 'sb.edit') {
  runAuthPurge();
  old.unmount();
  mount(w);
  await screen.findByRole('button', { name: t(opens) });
}
const noteTexts = ['sb.out.saved', 'sb.out.unknown', 'sb.out.readFailed', 'sb.out.stillUnknown', 'sb.out.notAppliedT', 'sb.out.unknownT'] as const;

beforeEach(() => {
  resetChanges();
  resetSandboxNotesForTests();
});
afterEach(() => resetChanges());

describe('a late answer after the account ended', () => {
  it('a Save whose answer lands after the purge writes no note in the new panel', async () => {
    const gate = later();
    const w: SandboxWorld = { status: {}, sent: [] };
    w.edit = async (req, id) => {
      await gate.p;
      w.status![id] = statusFor((req.body as { sandbox: never }).sandbox);
      return { status: 200, body: { success: true, program: { id: 7, name: 'web' } } };
    };
    const first = mount(w);
    await addMemory();
    // The save went out and its answer is held back.
    await waitFor(() => expect(w.sent).toHaveLength(1));
    await sameAccountBack(w, first, 'sb.add');
    gate.go();
    await settle();
    await settle();
    expect(allNotesForTests()).toEqual([]);
    for (const k of noteTexts) expect(screen.queryByText(t(k)), k).toBeNull();
  });

  it('a Check whose read lands after the purge writes no note in the new panel', async () => {
    const w: SandboxWorld = { status: {}, sent: [], edit: () => ({ status: 502, body: { error: 'BAD_GATEWAY' } }) };
    const first = mount(w);
    await addMemory();
    expect(await screen.findByText(t('sb.out.unknown'))).toBeInTheDocument();
    // The note is dropped (as after a reload); the account's held save stays, so the Check starts from no note and
    // only the session it began in stops its late answer.
    resetSandboxNotesForTests();
    expect(await screen.findByRole('button', { name: /check again/i })).toBeInTheDocument();
    // The Check's read is held back; the stored block is the one sent, so a current Check would prove the save.
    const gate = later();
    let reads = 0;
    w.statusGate = () => gate.p;
    w.onStatus = () => { reads += 1; };
    w.status!['7'] = statusFor({ process: { max_memory: '64M' } });
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(reads).toBeGreaterThan(0));
    const out = reads;
    w.statusGate = undefined;
    await sameAccountBack(w, first, 'sb.edit');
    gate.go();
    await settle();
    await settle();
    expect(reads).toBeGreaterThanOrEqual(out);
    // No note from the old Check: the stored block it read would have proved the save. The account's held change is
    // not a note: it is the same account's, and only a Check in this session or the warned Stop tracking frees it.
    expect(allNotesForTests()).toEqual([]);
    for (const k of ['sb.out.saved', 'sb.out.readFailed', 'sb.out.stillUnknown', 'sb.out.notAppliedT'] as const) expect(screen.queryByText(t(k)), k).toBeNull();
  });
});
