// Vitest: the Recently deleted drawer's frame. A row whose address is in use keeps the verb Restore, off with its reason
// (focusable, described by it) and the reason written beside its date, instead of a button whose label is the reason.
// After a restore, the keyboard place goes to the next Restore that can act, never to one that is off with its reason.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';
import { addressText } from './logic';
import { DeletedDrawer } from './parts/DeletedDrawer';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const A = 'default/1/a.ts';
const B = 'default/1/b.ts';
const C = 'default/1/c.ts';
const comp = (deleted: string[], rows: string[]): CompScripts => ({
  id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: null, agent: {} as never,
  rows: rows.map((path) => ({ path })) as never, summary: {}, instances: {}, aliases: [],
  deleted: deleted.map((path) => ({ path, version: 1, retainedUntil: '2026-12-01T00:00:00Z' })),
});
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };

function mount(c: CompScripts, onRestored: () => unknown = () => undefined) {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  return render(<DeletedDrawer isOpen comps={[c]} onClose={() => undefined} onRestored={onRestored} />, { wrapper: CoreQueryProvider });
}
const rowOf = (path: string): HTMLElement => {
  const name = addressText(path);
  const li = [...document.querySelectorAll('li')].find((x) => x.querySelector('span span')?.textContent === name);
  if (!li) throw new Error(`no row ${path}`);
  return li;
};

describe('Recently deleted: Restore keeps its verb', () => {
  it('an address in use: Restore is off with the reason, described by it, and the row says it beside its date', async () => {
    mount(comp([A, B], [A]));
    await act(flush);
    const taken = within(rowOf(A)).getByRole('button', { name: strings['versions.restore'] });
    expect(taken).toHaveAttribute('aria-disabled', 'true');
    expect(taken).toHaveAccessibleDescription(new RegExp(strings['deleted.exists']));
    expect(rowOf(A).textContent).toContain(` · ${strings['deleted.exists']}`);
    // No button anywhere is named by the reason.
    expect(screen.queryByRole('button', { name: strings['deleted.exists'] })).toBeNull();
    // The free row is as before.
    const free = within(rowOf(B)).getByRole('button', { name: strings['versions.restore'] });
    expect(free).not.toHaveAttribute('aria-disabled');
    expect(rowOf(B).textContent).not.toContain(strings['deleted.exists']);
  });

  it('after a restore the keyboard place skips a Restore that is off with its reason', async () => {
    // The parent's list read answers with the restore: A leaves the deleted list as the change settles.
    function Parent() {
      const [c, setC] = useState(() => comp([A, B, C], [B]));
      return <DeletedDrawer isOpen comps={[c]} onClose={() => undefined} onRestored={() => setC(comp([B, C], [A, B]))} />;
    }
    boot({ realm: R1 });
    queryClient.clear();
    onFetch(() => ({ status: 200, body: { data: {} } }));
    setTarget(TARGET);
    render(<Parent />, { wrapper: CoreQueryProvider });
    await act(flush);
    await act(async () => { fireEvent.click(within(rowOf(A)).getByRole('button', { name: strings['versions.restore'] })); await flush(); });
    expect(() => rowOf(A)).toThrow();
    expect(document.activeElement).toBe(within(rowOf(C)).getByRole('button', { name: strings['versions.restore'] }));
  });
});
