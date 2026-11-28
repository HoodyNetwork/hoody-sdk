// Vitest: the text preview's look-ahead line (the 401st, asked only to know whether the file goes on) never hides the
// 400 lines before it: a NUL in it, or a 401st line too long for the byte budget, still shows lines 1-400 with "the rest".
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import type * as Core from '@core';
import type { FilesComputer } from './data';
import { usePreview } from './ro.data';
import { TEXT_ASK, TEXT_FIRST, TEXT_LINES, textPreviewOf } from './ro';

const h = vi.hoisted(() => ({ asked: [] as string[], answer: (_lines: string): Promise<unknown> => Promise.resolve({ parts: [] }) }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return { ...real, download: (_route: unknown, opts: { query: { lines: string } }) => { h.asked.push(opts.query.lines); return h.answer(opts.query.lines); } };
});

const W = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const C = { id: W.id, project_id: W.project_id, server_name: W.server?.name ?? W.server_name ?? '' } as unknown as FilesComputer;
const enc = (s: string) => new TextEncoder().encode(s);
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n') + '\n';

describe('textPreviewOf: the look-ahead line is never read as text', () => {
  it('a NUL on line 401 keeps the 400 lines, with more', () => {
    const b = new Uint8Array([...enc(lines(TEXT_LINES)), 0x61, 0x00, 0x62, 0x0a]);
    expect(textPreviewOf(b)).toMatchObject({ lines: TEXT_LINES, more: true });
  });
  it('a NUL in the shown lines is not text', () => {
    expect(textPreviewOf(new Uint8Array([0x61, 0x00, 0x0a]))).toBeNull();
  });
  it('exactly 400 lines: no more', () => {
    expect(textPreviewOf(enc(lines(TEXT_LINES)))).toMatchObject({ lines: TEXT_LINES, more: false });
  });
});

describe('usePreview: a 401st line over the byte budget', () => {
  it('asks lines 1-400 on their own and shows them with more', async () => {
    h.asked.length = 0;
    h.answer = (l) => (l === TEXT_ASK ? Promise.reject(Object.assign(new Error('too large'), { kind: 'too_large' })) : Promise.resolve({ parts: [enc(lines(TEXT_LINES))] }));
    const { result } = renderHook(() => usePreview(C, '/home/ada/big.log', 'big.log', true));
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'text', lines: TEXT_LINES, more: true }));
    expect(h.asked).toEqual([TEXT_ASK, TEXT_FIRST]);
  });
  it('a file that shrank between the two reads: the shorter answer shows no more', async () => {
    h.asked.length = 0;
    h.answer = (l) => (l === TEXT_ASK ? Promise.reject(Object.assign(new Error('too large'), { kind: 'too_large' })) : Promise.resolve({ parts: [enc(lines(3))] }));
    const { result } = renderHook(() => usePreview(C, '/home/ada/big.log', 'big.log', true));
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'text', lines: 3, more: false }));
    expect(h.asked).toEqual([TEXT_ASK, TEXT_FIRST]);
  });
  it('the 400 lines themselves too big: the file is too big to preview', async () => {
    h.asked.length = 0;
    h.answer = () => Promise.reject(Object.assign(new Error('too large'), { kind: 'too_large' }));
    const { result } = renderHook(() => usePreview(C, '/home/ada/big.log', 'big.log', true));
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'big' }));
  });
});
