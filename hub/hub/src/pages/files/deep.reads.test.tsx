// Vitest: the read-only actions of an item 25 folders deep, on real core over the fixture transport: a row's small picture, a
// preview, the search by name and the search in files each ask for the whole path, every name in it encoded by itself.
import { answers, bootFixtureCore, fixtureWorld, queryClient, reply, type FixtureRequest } from '@core';
// eslint-disable-next-line no-restricted-imports -- a hook harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { computerOf } from './data';
import { DEEP_DIR, LONG_DIR, TOO_LONG_NAME } from './deep.fixtures';
import { readThumb, useFind, useFindText, usePreview } from './ro.data';
import { findRoute, linesRoute, textRoute, thumbRoute } from './ro.routes';
import { samplePhoto } from './thumbs.fixtures';

const C = computerOf(fixtureWorld.computers.find((c) => c.name === 'atlas')!)!;
const WAIT = { timeout: 8000 };
const SENT = `srv/a/b/c/d/e/f/g/h/with%20space/has%23hash/${encodeURIComponent('ملفات')}/${Array.from({ length: 13 }, (_, i) => `n${i + 13}`).join('/')}`;
const asked: string[] = [];
const on = (route: Parameters<typeof reply>[0], answer: Parameters<typeof reply>[1]) => reply(route, (r: FixtureRequest) => {
  asked.push(r.path.split('?')[0]!);
  return typeof answer === 'function' ? answer(r) : answer;
});
const start = () => bootFixtureCore({ rules: [
  on(textRoute, answers.ok({ path: DEEP_DIR, truncated: false, matches: [{ path: `${DEEP_DIR}/a.md`, line_number: 3, column_byte: 0, line: 'needle' }] })),
  on(thumbRoute, answers.bytes(samplePhoto(0), 'image/png')),
  on(linesRoute, answers.text('one\ntwo\n')),
  on(findRoute, answers.ok({ path: DEEP_DIR, count: 1, entries: [{ name: `${DEEP_DIR}/a.md`, is_dir: false, size: 1, modified: 1 }] })),
] });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

afterEach(() => { cleanup(); queryClient.clear(); asked.length = 0; });

describe('25 folders deep', () => {
  it('a row\'s small picture', async () => {
    start();
    expect(await readThumb(C, `${DEEP_DIR}/a b.png`, new AbortController().signal)).toMatch(/^data:image\//);
    expect(asked).toEqual([`/api/v1/files/${SENT}/a%20b.png`]);
  });

  it('a preview of a text', async () => {
    start();
    const { result } = renderHook(() => usePreview(C, `${DEEP_DIR}/#1.md`, '#1.md', true), { wrapper });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'text', lines: 2 }), WAIT);
    expect(asked).toEqual([`/api/v1/files/${SENT}/%231.md`]);
  });

  it('the search by name, and in files', async () => {
    start();
    const names = renderHook(() => useFind(C, DEEP_DIR, 'a', 0, true), { wrapper }).result;
    await waitFor(() => expect(names.current.data?.items).toHaveLength(1), WAIT);
    const lines = renderHook(() => useFindText(C, DEEP_DIR, 'needle', 0, true), { wrapper }).result;
    await waitFor(() => expect(lines.current.data?.items).toHaveLength(1), WAIT);
    expect(asked).toEqual([`/api/v1/files/${SENT}`, `/api/v1/files/grep/${SENT}`]);
  });

  it('the top folder, and a path no computer can name, are asked for nothing', async () => {
    start();
    const long = `${LONG_DIR}/${TOO_LONG_NAME}`;
    for (const path of ['/', long]) {
      expect(await readThumb(C, path, new AbortController().signal)).toBeNull();
      const { result } = renderHook(() => [useFind(C, path, 'a', 0, true), useFindText(C, path, 'a', 0, true)] as const, { wrapper });
      expect(result.current.map((q) => q.fetchStatus)).toEqual(['idle', 'idle']);
    }
    expect(renderHook(() => usePreview(C, long, 'a.md', true), { wrapper }).result.current.state).toEqual({ kind: 'failed' });
    expect(asked).toEqual([]);
  });
});
