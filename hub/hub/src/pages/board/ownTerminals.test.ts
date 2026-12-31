// Terminals for a place outside the Board, on core's fixture transport: which ones are offered, and what is sent to end one.
import { answers, boardFixtureRoute, bootFixtureCore, fixtureWorld, reply, type FixtureAnswer, type FixtureRequest, type Target } from '@core';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SESSIONS_PATH } from './termSessions';

// The sample answers of the page stand aside: here the reads themselves are tried.
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), fixtureModeActive: () => false }));
const { endTerminal, freshTerminal, runningTerminals } = await import('./ownTerminals');
const { useInlineProgramUrls } = await import('./links');

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } } as unknown as Target;
const INC = 'a'.repeat(32), LATER = 'b'.repeat(32);
const row = (n: number, o: Record<string, unknown> = {}) => ({ terminal_id: String(n), shell: 'bash', is_active: true, daemon_program: false, is_ephemeral: false, client_count: 1, incarnation: INC, ...o });

function world(lists: FixtureAnswer[], end: FixtureAnswer = answers.ok({ success: true })) {
  const ended: FixtureRequest[] = [];
  let at = 0;
  bootFixtureCore({ rules: [
    reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => lists[Math.min(at++, lists.length - 1)]!),
    reply(boardFixtureRoute('terminal', 'DELETE', '/api/v1/terminal/3'), (req) => { ended.push(req); return end; }),
  ] });
  return ended;
}

describe('the terminals that are offered', () => {
  it('leaves out those of a program and those that no longer run', async () => {
    world([answers.ok([row(1), row(2, { daemon_program: true }), row(3, { is_ephemeral: true }), row(4), row(4501), row(5014, { is_ephemeral: true })])]);
    expect((await runningTerminals(target, new AbortController().signal)).map((x) => x.n)).toEqual([1, 4]);
  });
  it('a new number is none that runs and none of the row', async () => {
    world([answers.ok([row(1), row(2), row(5014, { is_ephemeral: true })])]);
    expect(await freshTerminal(target, '', [3])).toBe(4);
  });
});

describe('the address of a terminal in a narrow place', () => {
  it('asks for no welcome text in the frame; the new tab and every other place keep it', () => {
    bootFixtureCore({ rules: [] });
    const of = (plain?: boolean) => renderHook(() => useInlineProgramUrls('terminal', 3, target, plain)).result.current!;
    expect(new URL(of(true).url).searchParams.get('welcome')).toBe('false');
    expect(new URL(of(true).url).searchParams.get('hide-toolbar')).toBe('true');
    expect(of(true).shareUrl).not.toContain('welcome');
    expect(of().url).not.toContain('welcome');
  });
});

describe('ending one', () => {
  it('names the shell that runs there, once', async () => {
    const ended = world([answers.ok([row(3)])]);
    await endTerminal(target, 3);
    expect(ended.map((x) => x.query)).toEqual([{ incarnation: INC }]);
  });
  it('sends nothing for one that is not there', async () => {
    const ended = world([answers.ok([row(1)])]);
    await endTerminal(target, 3);
    expect(ended).toEqual([]);
  });
  it('refuses where the terminal does not name its shell', async () => {
    const ended = world([answers.ok([row(3, { incarnation: undefined })])]);
    await expect(endTerminal(target, 3)).rejects.toThrow();
    expect(ended).toEqual([]);
  });
  it('an answer that is no list never counts as ended', async () => {
    world([answers.ok({ busy: true })]);
    await expect(endTerminal(target, 3)).rejects.toBeTruthy();
  });
  it('an error counts as ended only when the list no longer has it', async () => {
    world([answers.ok([row(3)]), answers.ok([])], answers.pending5xx());
    await endTerminal(target, 3);
    world([answers.ok([row(3)]), answers.ok([row(3)])], answers.pending5xx());
    await expect(endTerminal(target, 3)).rejects.toBeTruthy();
    world([answers.ok([row(3)]), answers.ok([row(3, { incarnation: LATER })])], answers.refused(409,'INCARNATION_MISMATCH'));
    await expect(endTerminal(target, 3)).rejects.toBeTruthy();
  });
});
