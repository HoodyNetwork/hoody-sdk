// What a chat stopped on: the newest turn's failure, and its last step where that one failed too.
import { describe, expect, it } from 'vitest';
import type { ConvBlock, StepView } from '../agent/source';
import { stoppedTurn } from './stopped.pure';

const user: ConvBlock = { k: 'user', key: 'u', text: 'Publish a preview', at: 0 };
const fail: ConvBlock = { k: 'line', key: 'f', text: 'It could not finish.', tone: 'bad', end: { state: 'failed', code: '' } };
const row = (o: Partial<StepView>): StepView => ({ id: 's', state: 'ok', verb: 'Run', ...o });
const steps = (...rows: StepView[]): ConvBlock => ({ k: 'steps', key: 't', label: '', state: 'ok', rows });
const broken = row({ id: 'b', state: 'failed', summary: '$ bun run build', note: 'This step failed: Out of memory', why: 'Out of memory' });

describe('stoppedTurn', () => {
  it('names the last step where it failed, with its reason', () => {
    expect(stoppedTurn({ blocks: [user, steps(row({}), broken), fail] })).toMatchObject({ text: 'Publish a preview', why: 'It could not finish.', step: { name: 'bun run build', why: 'Out of memory', command: true } });
  });

  it('keeps a script and a long answer to one short line each', () => {
    const script = row({ id: 'b', state: 'failed', summary: "$ node <<'JS' const vm = require('vm') JS", text: "$ node <<'JS'\nconst vm = require('vm')\nJS", why: 'error: Out of memory\n  at line 3' });
    expect(stoppedTurn({ blocks: [user, steps(script), fail] })?.step).toEqual({ name: "node <<'JS'…", why: 'Out of memory…', command: true });
    const long = stoppedTurn({ blocks: [user, steps(row({ state: 'failed', summary: '$ ' + 'a'.repeat(900), why: 'b'.repeat(900) })), fail] })?.step;
    expect([long?.name.length, long?.why.length]).toEqual([121, 161]);
    expect(stoppedTurn({ blocks: [user, steps(row({ state: 'failed', summary: 'notes.md', why: 'error:' })), fail] })?.step).toEqual({ name: 'notes.md', why: 'error:', command: false });
  });

  it('leaves out a failed step that another step or an answer came after', () => {
    expect(stoppedTurn({ blocks: [user, steps(broken, row({ id: 'c' })), fail] })?.step).toBeUndefined();
    expect(stoppedTurn({ blocks: [user, steps(broken), { k: 'reply', key: 'r', md: 'I try another way.' } as unknown as ConvBlock, fail] })?.step).toBeUndefined();
  });

  it('is null while the newest turn did not fail', () => {
    expect(stoppedTurn({ blocks: [user, steps(broken)] })).toBeNull();
  });
});
