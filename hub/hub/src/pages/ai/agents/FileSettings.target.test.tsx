// The settings rows of an agent's file read and write the file on the computer they opened on. Two computers may hold an agent of
// the same name: a save whose answer was lost on computer A, then a switch to computer B, then Check again must read A's file,
// never B's (the computer shown at the press).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import type * as SourceApiMod from './sourceApi';
import type { Settled, SourceApi } from './sourceApi';
import { AgentFileSettings, resetFileSettingAttempts } from './FileSettings';
import strings from './FileSettings.strings.en.json';

type Pending = (s: Settled) => void;
interface Made { target: unknown; gets: Pending[]; puts: Array<{ content: string; answer: Pending }> }
const W = vi.hoisted(() => ({ made: [] as Made[], computer: { project: { id: 'p-1' }, container: { id: 'c-atlas' } } as unknown }));
vi.mock('./sourceApi', async (orig) => {
  const real = await orig<typeof SourceApiMod>();
  return {
    ...real,
    agentSourceApi: (_name: string, o: { target?: unknown } = {}): SourceApi => {
      const m: Made = { target: o.target, gets: [], puts: [] };
      W.made.push(m);
      return {
        get: () => new Promise((r) => m.gets.push(r)),
        put: (content) => new Promise((r) => m.puts.push({ content, answer: r })),
        remove: () => new Promise(() => {}),
        reset: () => new Promise(() => {}),
      };
    },
  };
});
// The levels of the review models are reads of their own (ReviewThink.test.tsx).
vi.mock('./ReviewThink', () => ({ ReviewThink: () => null }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return { ...real, useCurrentComputer: () => W.computer };
});

const FILE = '---\nname: helper\ntemperature: 0.4\n---\nYou help.\n';
const ATLAS = { project: { id: 'p-1' }, container: { id: 'c-atlas' } };
const BOREAS = { project: { id: 'p-1' }, container: { id: 'c-boreas' } };
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const row = (label: string) => screen.getByText(label).closest('[data-sg-row]') as HTMLElement;
const lost: Settled = { ok: false, err: { kind: 'pending', code: '', status: 0, retryAfterMs: null, notApplied: false, currentRevision: null } };
const containerOf = (t: unknown) => (t as { container?: { id?: string } } | undefined)?.container?.id;

afterEach(() => { cleanup(); resetFileSettingAttempts(); W.made = []; W.computer = ATLAS; });

describe('the computer the rows opened on', () => {
  it('a lost save on atlas, a switch to boreas: Check again reads atlas\'s file', async () => {
    W.computer = ATLAS;
    const view = render(<AgentFileSettings name="helper" productOwned={false} />);
    await settle();
    const a = W.made.at(-1)!;
    expect(containerOf(a.target)).toBe('c-atlas');
    await act(async () => { a.gets[0]!({ ok: true, body: { path: '/a/helper.md', content: FILE, revision: 'r1' } }); });
    await settle();
    await userEvent.click(within(row(strings['temperature.label'])).getByRole('button', { name: strings.edit }));
    await act(async () => { fireEvent.change(screen.getByRole('textbox', { name: strings['temperature.field'] }), { target: { value: '1' } }); });
    await userEvent.click(within(row(strings['temperature.label'])).getByRole('button', { name: 'Save' }));
    await settle();
    await act(async () => { a.puts[0]!.answer(lost); });
    await settle();
    // The shell now shows another computer with an agent of the same name.
    W.computer = BOREAS;
    view.rerender(<AgentFileSettings name="helper" productOwned={false} />);
    await settle();
    const gets = W.made.map((m) => m.gets.length);
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await settle();
    const read = W.made.findIndex((m, i) => m.gets.length > gets[i]!);
    expect(read).toBeGreaterThan(-1);
    expect(containerOf(W.made[read]!.target)).toBe('c-atlas');
    expect(W.made.every((m) => containerOf(m.target) === 'c-atlas')).toBe(true);
  });
});
