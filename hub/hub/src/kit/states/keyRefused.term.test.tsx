// The terminal twin of keyRefused.test.tsx: a read closed to this sign-in's access key offers no "Try again", in a state of its
// own and in a table; a lost one does.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, expect, test } from 'bun:test';
import { DataTable, ErrorState } from '@kit';
import { useState, type ReactNode } from 'react';
import { FocusRoot } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const show = async (node: ReactNode) => {
  t = await drawTest(<FocusRoot>{node}</FocusRoot>, { width: 100, height: 14 });
  return t.settle();
};
const draw = (size: 'compact' | 'sm' | 'md', error: unknown) => show(<ErrorState size={size} title="Couldn't read it" error={error} onRetry={() => undefined} />);
const refused = (code: string) => ({ kind: 'not_sent', notSent: true, code });
const CODES = ['TOKEN_SESSION_REFUSED', 'TOKEN_LACKS'];

for (const size of ['compact', 'sm', 'md'] as const) {
  for (const code of CODES)
    test(`${size}, ${code}: closed to this key, no Try again`, async () => {
      const f = await draw(size, refused(code));
      expect(f).toContain("Couldn't read it");
      expect(f).not.toContain('Try again');
    });
  test(`${size}: a server's fault keeps it`, async () => {
    expect(await draw(size, { status: 500 })).toContain('Try again');
  });
}

/** The table keeps its sort in the address, as on the web. */
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const table = (data: { id: string }[] | undefined, error: unknown) =>
  show(<Routed><DataTable label="Things" data={data} columns={[{ id: 'id', header: 'Id', accessorKey: 'id' }]} getRowId={(r) => r.id} error={error} onRetry={() => undefined} /></Routed>);

for (const [name, rows] of [['a first read', undefined], ['kept rows', [{ id: 'row-a' }]]] as const) {
  for (const code of CODES)
    test(`a table, ${name}, ${code}: the failure is said, with no Try again`, async () => {
      const f = await table(rows && [...rows], refused(code));
      expect(f).toContain('Details');
      expect(f).not.toContain('Try again');
    });
  test(`a table, ${name}: a server's fault keeps it`, async () => {
    expect(await table(rows && [...rows], { status: 500 })).toContain('Try again');
  });
}
