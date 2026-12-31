// More than 100 computers: a message box that is only drawn reads the first page of the list. The others are read once "@" is open, or when
// the draft or the chat names a computer the first page lacks.
// drawn: only the hook, whose reads depend on its effects.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch } from '@core/test/env';
import { act, renderHook, waitFor } from '@testing-library/react';
import { mentionsKept, type Mention } from '@kit';
import { beforeEach, expect, it } from 'vitest';
import { useMentionHost, type MentionFor } from './useMentionHost';

const TOP = 'a'.repeat(24);
const row = (id: string, name: string) => ({ id, name, project_id: 'c'.repeat(24), server_name: 'sv1', status: 'running', realm_ids: [TOP] });
const LATE = row('9'.repeat(24), 'late');
const first = Array.from({ length: 100 }, (_, i) => row((i + 1).toString(16).padStart(24, 'e'), `bulk-${i + 1}`));
// With all realms at the top the address has no host of its own.
const pageOf = (url: string) => Number(new URL(url, 'https://hub.test').searchParams.get('page') ?? '1');
const asked = () => calls.filter((c) => /\/computers\b/.test(c.url)).map((c) => pageOf(c.url));

beforeEach(() => begin(TOP));
function begin(realm: string): void {
  boot({ realm });
  queryClient.clear();
  onFetch((c) => {
    if (!/\/computers\b/.test(c.url)) return { status: 200, body: { data: [] } } as never;
    const page = pageOf(c.url);
    return { status: 200, body: { data: { computers: page === 1 ? first : [LATE], pagination: { page, limit: 100, total: 101, totalPages: 2 } } } } as never;
  });
}

const host = (o: Partial<MentionFor> & { draft: string }) => {
  const at: MentionFor = { realm: TOP, own: null, ...o };
  return renderHook(() => useMentionHost(at), { wrapper: CoreQueryProvider });
};
type Host = ReturnType<typeof host>;
const names = (h: Host) => (h.result.current?.computers ?? []).map((c) => c.name);
/** The first page is in, and what it leads to had its time. */
const settled = async (h: Host) => {
  await waitFor(() => expect(names(h).length).toBeGreaterThanOrEqual(100));
  await act(() => new Promise((r) => setTimeout(r, 100)));
};

it('a box that is only drawn asks for the first page alone; its "@" brings the others', async () => {
  const h = host({ draft: 'drawn' });
  await settled(h);
  act(() => h.result.current?.want(null));
  await settled(h);
  expect(asked()).toEqual([1]);
  act(() => h.result.current?.want(''));
  await waitFor(() => expect(names(h)).toContain('late'));
  expect(asked()).toEqual([1, 2]);
  expect(h.result.current?.missing).toBeUndefined();
});

it('a draft that names a computer of a later page reads on without an "@"; one of the first page does not', async () => {
  const mention = (c: { id: string; name: string }) => ({ kind: 'computer', computer: { id: c.id, name: c.name } }) as unknown as Mention;
  const near = host({ draft: 'near' });
  act(() => mentionsKept.add('near', [['@bulk-1', mention(first[0]!)]]));
  await settled(near);
  expect(asked()).toEqual([1]);
  near.unmount();
  const far = host({ draft: 'far' });
  act(() => mentionsKept.add('far', [['@late', mention(LATE)]]));
  await waitFor(() => expect(names(far)).toContain('late'));
  expect(far.result.current?.known.has('@late')).toBe(true);
});

it('a mention outside the chosen realm: the first page alone leaves it open, so the others are read and it is told as lost', async () => {
  begin('all');
  const h = host({ draft: 'outside', realm: 'b'.repeat(24) });
  act(() => mentionsKept.add('outside', [['@bulk-1', { kind: 'computer', computer: { id: first[0]!.id, name: 'bulk-1' }, realm: TOP } as unknown as Mention]]));
  const now = () => { const m = h.result.current; return { lost: [...(m?.lost?.keys() ?? [])], unchecked: [...(m?.unchecked?.keys() ?? [])], known: [...(m?.known.keys() ?? [])], missing: m?.missing, asked: asked() }; };
  await waitFor(() => expect(now()).toEqual({ lost: ['@bulk-1'], unchecked: [], known: [], missing: undefined, asked: [1, 2] }), { timeout: 8000 });
});

it('a chat whose computer has no name here and stands on a later page reads on', async () => {
  const h = host({ draft: 'own', own: { id: LATE.id, name: '', project: '', server: '', folder: '' } });
  await waitFor(() => expect(names(h)[0]).toBe('late'));
});
