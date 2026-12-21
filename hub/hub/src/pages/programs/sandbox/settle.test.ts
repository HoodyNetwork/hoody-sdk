// Readings shared by the program routes' senders and the sandbox editor's reads:
//  - a 400 whose text is empty or only blanks is unclear for a sandbox save, as it is for Edit and Remove;
//  - the program read is taken only for the program it was asked for;
//  - a sandbox status that contradicts itself is unreadable, never "Policy set";
//  - the panel's notes end with the session;
//  - the block fingerprint is pinned byte for byte (stored holds carry it).
import { describe, expect, it } from 'vitest';
import { bootFixtureCore, queryClient, type Target } from '@core';
import { runAuthPurge } from '@core/realm';
import { resetChanges } from '@core/changes';
import { snapshot } from '@core/ctx';
import { cyrb53, fingerprint } from './block';
import { noText, readFacts, save } from './data';
import { factsOf, programRecordOf } from './form';
import { editableOf } from '../parts/edit';
import { sandboxRulesFor, type SandboxWorld } from './fixtures';
import { chipOf, readStatus } from './model';
import { getNote, noteSession, putNote, resetSandboxNotesForTests, swapNote } from './notes';
import { programSamples, statusSamples } from './samples';

describe('a sandbox save answered 400 with no words', () => {
  it.each([
    ['empty', { success: false, error: '' }],
    ['blanks', { success: false, error: '  \n ' }],
    ['none', { success: false }],
  ])('%s: unclear, never refused', async (_n, body) => {
    resetChanges();
    const w: SandboxWorld = { status: {}, sent: [], edit: () => ({ status: 400, body }) };
    bootFixtureCore({ rules: sandboxRulesFor(w) });
    queryClient.clear();
    const target = snapshot().target as Target;
    expect(await save({ id: '7', block: { process: { max_memory: '64M' } }, beforeFp: 'x', target })).toEqual({ kind: 'unclear' });
  });

  it('readable words still refuse', async () => {
    resetChanges();
    const w: SandboxWorld = { status: {}, sent: [], edit: () => ({ status: 400, body: { success: false, error: 'sandbox: malformed' } }) };
    bootFixtureCore({ rules: sandboxRulesFor(w) });
    queryClient.clear();
    const target = snapshot().target as Target;
    expect(await save({ id: '7', block: { process: { max_memory: '64M' } }, beforeFp: 'x', target })).toMatchObject({ kind: 'refused' });
  });

  it.each([
    [403, { error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'no sandbox right' } }, ''],
    [403, { success: false, error: 'sandbox: permission denied' }, 'sandbox: permission denied'],
    [404, { success: false, error: 'program 7 not found' }, 'program 7 not found'],
    [401, { success: false, error: 'not signed in' }, 'not signed in'],
    [401, { success: false }, ''],
    // A bare error code is no words: the generic refusal copy, never the code.
    [403, { success: false, error: 'FORBIDDEN' }, ''],
  ])('a %s is a refusal before any effect: refused, never unclear (nothing held)', async (status, body, text) => {
    resetChanges();
    const w: SandboxWorld = { status: {}, sent: [], edit: () => ({ status, body }) };
    bootFixtureCore({ rules: sandboxRulesFor(w) });
    queryClient.clear();
    const target = snapshot().target as Target;
    expect(await save({ id: '7', block: { process: { max_memory: '64M' } }, beforeFp: 'x', target })).toEqual({ kind: 'refused', text, tooLarge: false });
  });

  it.each([
    [409, { success: false, error: 'program 7 is being changed' }],
    [409, { success: false }],
    [422, { success: false, error: 'sandbox: could not apply' }],
    [429, { success: false, error: 'slow down' }],
    // A refusal status whose text says the edit was persisted contradicts itself: never "not saved".
    [403, { success: false, error: 'program 7 saved but NOT applied: supervisor refused the reload' }],
    [401, { success: false, error: 'program 7 persisted but its configuration was NOT applied' }],
    [404, { success: false, error: 'program 7 was updated but its configuration was NOT removed' }],
  ])('a %s does not prove nothing was saved: unclear (held), never refused', async (status, body) => {
    resetChanges();
    const w: SandboxWorld = { status: {}, sent: [], edit: () => ({ status, body }) };
    bootFixtureCore({ rules: sandboxRulesFor(w) });
    queryClient.clear();
    const target = snapshot().target as Target;
    expect(await save({ id: '7', block: { process: { max_memory: '64M' } }, beforeFp: 'x', target })).toEqual({ kind: 'unclear' });
  });

  it('noText is the one reading', () => {
    expect(noText(null)).toBe(true);
    expect(noText('')).toBe(true);
    expect(noText(' \t')).toBe(true);
    expect(noText('x')).toBe(false);
  });
});

describe('the program read names its program', () => {
  it('another id, no id or a non-integer id is no record for this one', () => {
    const p = programSamples.plain.program;
    expect(programRecordOf(programSamples.plain, '7')).not.toBeNull();
    expect(programRecordOf({ success: true, program: { ...p, id: 8 } }, '7')).toBeNull();
    expect(programRecordOf({ ...p, id: 8 }, '7')).toBeNull();
    const { id: _id, ...noId } = p;
    expect(programRecordOf({ success: true, program: noId }, '7')).toBeNull();
    expect(programRecordOf({ success: true, program: { ...p, id: 7.5 } }, '7')).toBeNull();
    expect(factsOf({ success: true, program: { ...p, id: 8 } }, '7')).toBeNull();
    expect(factsOf(programSamples.plain, '7')).not.toBeNull();
  });

  it('an answer that says it did not succeed gives no facts and no record', () => {
    const p = programSamples.plain.program;
    expect(programRecordOf({ success: false, program: { ...p, id: 7 } }, '7')).toBeNull();
    expect(factsOf({ success: false, program: { ...p, id: 7 } }, '7')).toBeNull();
    expect(factsOf({ success: true, program: { ...p, id: 7 } }, '7')).not.toBeNull();
  });

  it('a wrapped answer without its success discriminator gives no record, no facts and no edit read-back', () => {
    const p = programSamples.plain.program;
    expect(programRecordOf({ program: { ...p, id: 7 } }, '7')).toBeNull();
    expect(programRecordOf({ success: 'true', program: { ...p, id: 7 } }, '7')).toBeNull();
    expect(factsOf({ program: { ...p, id: 7 } }, '7')).toBeNull();
    expect(editableOf({ program: { ...p, id: 7, command: 'node server.js' } }, '7')).toBeNull();
    // The bare program record stays supported.
    expect(programRecordOf({ ...p, id: 7 }, '7')).not.toBeNull();
    expect(editableOf({ success: true, program: { ...p, id: 7, command: 'node server.js' } }, '7')).not.toBeNull();
  });

  it('the editor read of program 7 answered with program 8 gives no facts', async () => {
    bootFixtureCore({ rules: sandboxRulesFor({ program: { '7': { success: true, program: { ...programSamples.plain.program, id: 8 } } } }) });
    queryClient.clear();
    expect(await readFacts('7', null)).toBeNull();
  });
});

describe('a contradictory sandbox status is unreadable', () => {
  const set = statusSamples.set;
  it.each([
    ['a revision with no stored block and no effective policy', { ...set, configured: null, effective: null }],
    ['a revision with no effective policy', { ...set, effective: null }],
    ['a revision with no stored block', { ...set, configured: null }],
    ['an effective policy that is not an object', { ...set, effective: 'yes' }],
    ['an effective policy with no revision', { ...set, rev: null }],
    ['a revision with an empty effective policy', { ...set, effective: {} }],
    ['a revision whose launch vector is not a list of strings', { ...set, effective: { bwrap_argv: [1], scope_argv: [] } }],
    ['a revision whose scope vector is missing', { ...set, effective: { bwrap_argv: [] } }],
  ])('%s', (_n, w) => {
    expect(readStatus(w)).toBeNull();
    expect(chipOf({ status: readStatus(w), enabled: true, host: null })).toBe('checking');
  });

  it('every documented shape still reads', () => {
    for (const [k, v] of Object.entries(statusSamples)) {
      if (k === 'malformed') continue;
      expect(readStatus(v), k).not.toBeNull();
    }
    expect(chipOf({ status: readStatus(set), enabled: true, host: null })).toBe('set');
  });
});

describe('the panel notes end with the session', () => {
  it('an account end drops every note', () => {
    resetSandboxNotesForTests();
    putNote('acct|realm|p/c|prog:7', { outcome: { kind: 'unclear' }, sentFp: 'a', sentBlock: null, beforeFp: 'b' }, noteSession());
    expect(getNote('acct|realm|p/c|prog:7')).not.toBeNull();
    runAuthPurge();
    expect(getNote('acct|realm|p/c|prog:7')).toBeNull();
  });

  it('a save or a Check still out at the account end writes nothing once the same account is back', () => {
    resetSandboxNotesForTests();
    const at = 'acct|realm|p/c|prog:7';
    // Both began with no note on the program, in the session that then ended.
    const sess = noteSession();
    runAuthPurge();
    // The next session is the same account's, under the same partition key.
    const late = { outcome: { kind: 'saved' as const }, sentFp: 'a', sentBlock: null, beforeFp: 'b' };
    expect(putNote(at, late, sess)).toBe(false);
    expect(swapNote(at, undefined, { ...late, note: 'stillUnknown' }, sess)).toBe(false);
    expect(getNote(at)).toBeNull();
    // A write that began in this session still lands.
    expect(putNote(at, late, noteSession())).toBe(true);
    expect(getNote(at)?.outcome.kind).toBe('saved');
  });
});

describe('the shared cyrb53', () => {
  it('keeps every fingerprint byte for byte', () => {
    expect(fingerprint(null)).toBe('15e0da69fcb93a');
    expect(cyrb53('')).toBe('0bdcb81aee8d83');
    expect(cyrb53('web\nnode server.js')).toBe('1dcd468174c092');
  });
});
