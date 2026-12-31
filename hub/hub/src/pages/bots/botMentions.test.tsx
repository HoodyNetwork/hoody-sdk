// Vitest: "@" of a box on another page that writes to a Bot (parts/BotMentions.tsx). Who gets the words can change while they stand: what was
// picked for another one is a mention only where this Bot may use its computer, and nothing is said before that is known.
// drawn: what is told, and when, comes from a drawn part's effects as the lists are read
import { capture, CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch } from '@core/test/env';
import { mentionsKept } from '@kit/mention/mention.kept';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { MentionHost } from '@kit';
import { BotMentions } from './parts/BotMentions';

vi.mock('@kit', async (real) => ({ ...(await real<object>()), useGo: () => () => undefined }));

const R = 'a'.repeat(24), OTHER = 'b'.repeat(24);
const [HOME, SECOND, FAR] = ['1', '2', '3'].map((x) => x.repeat(24)) as [string, string, string];
const raw = (id: string, name: string, realm: string) => ({ id, name, project_id: 'c'.repeat(24), server_name: 'sv1', status: 'running', realm_ids: [realm] });
const rows = [raw(HOME, 'atlas', R), raw(SECOND, 'borealis', R), raw(FAR, 'cygnus', OTHER)];
const pick = (id: string, name: string, realm?: string) => [`@${name}/`, { kind: 'computer' as const, computer: { id, name }, name, ...(realm ? { realm } : {}) }] as const;
let answer: () => void;
let last: MentionHost | null | undefined;
const seen: (MentionHost | null | undefined)[] = [];
const onHost = (h: MentionHost | null | undefined) => { last = h; seen.push(h); };
const names = (h = last) => [...(h?.known.values() ?? [])].map((m) => m.computer.name);
const element = (allowed: readonly string[] | null) => <BotMentions botKey={`${HOME}~${R}~chief`} allowed={allowed} computer={{ id: HOME, name: 'atlas', project: 'p', server: 'sv1' }} draft="box" onHost={onHost} />;

beforeEach(() => {
  boot({ realm: 'all' });
  queryClient.clear();
  seen.length = 0;
  last = undefined;
  const wait = new Promise<void>((r) => { answer = r; });
  onFetch((async (c: { url: string }) => {
    if (!/\/computers\b/.test(c.url)) return { status: 200, body: { data: [] } };
    await wait;
    return { status: 200, body: { data: { computers: rows, pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 } } } };
  }) as never);
  mentionsKept.signIn('somebody else');
  mentionsKept.signIn(capture().account ?? '');
});

it('a computer that is not on the Bot\'s own list is no mention for it; for a Bot without a list it is', async () => {
  mentionsKept.add('box', [pick(HOME, 'atlas', R), pick(SECOND, 'borealis', R)]);
  const view = render(element(null), { wrapper: CoreQueryProvider });
  act(() => answer());
  await waitFor(() => expect(last?.computers).toHaveLength(2));
  expect(names()).toEqual(['atlas', 'borealis']);
  view.rerender(element([HOME]));
  await waitFor(() => expect(names()).toEqual(['atlas']));
});

it('come back with their words after a reload: nothing is known before the list is read, then only what is of the Bot\'s realm', async () => {
  mentionsKept.add('box', [pick(SECOND, 'borealis'), pick(FAR, 'cygnus')]);
  render(element(null), { wrapper: CoreQueryProvider });
  await waitFor(() => expect(seen.length).toBeGreaterThan(0));
  expect(last).toBeUndefined();
  act(() => answer());
  await waitFor(() => expect(names()).toEqual(['borealis']));
  expect(seen.some((h) => names(h ?? null).includes('cygnus'))).toBe(false);
});
