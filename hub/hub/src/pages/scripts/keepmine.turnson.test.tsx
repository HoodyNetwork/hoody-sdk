// Code typed and not saved, the script turned off in its Settings meanwhile (the computer writes `// @enabled false` into the
// file), then Save and Keep my version: the text kept has no such line, so saving it turns the script on again. The Code tab
// says so under "Worth knowing" before the second Save.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { useSyncExternalStore } from 'react';
import { expect, it, vi } from 'vitest';

const ID = 'c0a7150000000000000000a1';
const BODY = 'export default () => new Response("ok");\n';
const f = vi.hoisted(() => ({ revision: 'r1', content: '', writes: [] as string[], ver: 0, subs: new Set<() => void>(), read: new Map<string, unknown>() }));
const bump = () => { f.ver++; for (const l of [...f.subs]) l(); };
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const { toItems } = await import('./logic');
  const m = (send: (v: never) => unknown) => ({ mutateAsync: async (v: never) => send(v), pending: false, isPending: false, held: () => [], holdOf: async () => undefined, readBack: async () => false, settle: async () => true, dismissHeld: async () => true });
  // One object per revision, as the query cache hands it out.
  const file = () => {
    if (!f.read.has(f.revision)) f.read.set(f.revision, { revision: f.revision, content: f.content, magicComments: {} });
    return f.read.get(f.revision);
  };
  return {
    ...real,
    useOverview: () => {
      const c = { ...fx.comp(ID, 'atlas', 'atlas.00a1', 'n1'), rows: [{ path: 'default/1/probe.ts' }] };
      return { data: { computers: [c] }, items: toItems([c] as never), isPending: false, isError: false, error: null, exec: 1, refetch: async () => null };
    },
    useScriptsTarget: () => fx.targetOf(ID),
    useFile: (id: string) => {
      useSyncExternalStore((l: () => void) => { f.subs.add(l); return () => { f.subs.delete(l); }; }, () => f.ver);
      return { data: file(), isPending: false, isError: false, refetch: async () => ({ isError: false, data: { [id]: file() } }) };
    },
    useVersions: () => ({ data: [], isPending: false, isError: false, refetch: async () => undefined }),
    useValidate: () => m(() => ({ outcome: 'done', data: { publishable: true, results: {} } })),
    useWrite: () => m((v: { content: string; ifRevision: string | null }) => {
      if (v.ifRevision !== f.revision) return { outcome: 'failed', code: 'REVISION_MISMATCH' };
      f.writes.push(v.content);
      f.content = v.content;
      f.revision = 'r3';
      bump();
      return { outcome: 'done', data: {} };
    }),
    useRestore: () => m(() => ({ outcome: 'done' })),
  };
});

import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
it('Keep my version over a script turned off meanwhile says that saving turns it on again', async () => {
  const user = userEvent.setup();
  f.content = `// @schedule 0 8 * * *\n${BODY}`;
  await renderPage(page, { path: `/scripts?sel=${encodeURIComponent('atlas.00a1~probe.ts')}&tab=code` });
  const box = await screen.findByRole('textbox', { name: strings['code.label'] }, SLOW);
  await user.type(box, '// my edit');
  expect(screen.queryByText(strings['change.turned_on'])).toBeNull();
  await act(async () => { f.content = `// @enabled false\n// @schedule 0 8 * * *\n${BODY}`; f.revision = 'r2'; bump(); });
  // The whole name: "Save as test" stands with the request beside the code.
  const save = () => screen.getByRole('button', { name: strings['code.save'] });
  await user.click(save());
  await user.click(await screen.findByRole('button', { name: strings['code.keepMine'] }, SLOW));
  expect(await screen.findByText(strings['change.turned_on'], undefined, SLOW)).toBeInTheDocument();
  // Said before anything was sent; the person's Save then sends their text.
  expect(f.writes).toEqual([]);
  await user.click(save());
  await waitFor(() => expect(f.writes).toHaveLength(1));
  expect(f.writes[0]).toContain('// my edit');
});
