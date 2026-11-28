// Vitest: the Delete note dialog's Stop tracking asks first, with the kit's one rule (useStopQuestion), bound to the unknown
// attempt it was opened for: one press frees nothing, the confirm frees exactly that attempt, and another attempt in its
// place closes the question and frees nothing.
import { act, render, screen, userEvent, within } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import type { RemoveApi } from '../api';
import type { RemoveAttempt, RemoveAttempts, RemoveTarget } from '../remove';
import strings from '../strings.en.json';
import { DeleteNote } from './DeleteNote';

const target = { key: 'c1~n1', computer: { id: 'c1', name: 'atlas' }, nb: 'nb1', id: 'n1', title: 'Reading list' } as unknown as RemoveTarget;
const api = {} as RemoveApi;
const unknownAttempt = (): RemoveAttempt => ({ target, api, phase: 'unknown' });

/** A record store with one note's attempt, which the test can replace. */
function store(first: RemoveAttempt) {
  let current: RemoveAttempt | undefined = first;
  let v = 0;
  const subs = new Set<() => void>();
  const dropped: RemoveAttempt[] = [];
  const attempts: RemoveAttempts = {
    get: (k) => (k === target.key ? current : undefined),
    send: () => null,
    check: async () => false,
    drop: (a) => { if (a !== current) return false; dropped.push(a); current = undefined; v++; subs.forEach((f) => f()); return true; },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    version: () => v,
    clear: () => undefined,
  };
  const replace = (a: RemoveAttempt) => { current = a; v++; subs.forEach((f) => f()); };
  return { attempts, dropped, replace };
}

const mount = (attempts: RemoveAttempts) => render(<DeleteNote target={target} api={api} attempts={attempts} allowed={() => true} onClose={vi.fn()} onEnd={vi.fn()} />);
const pressStop = async () => {
  const dlg = await screen.findByRole('alertdialog', { name: strings['delete.title'] });
  await userEvent.click(within(dlg).getByRole('button', { name: strings['delete.dismiss'] }));
  return screen.findByRole('alertdialog', { name: strings['delete.stopTitle'] });
};

describe('Delete note: Stop tracking asks first, bound to the attempt shown', () => {
  it('one press frees nothing; the confirm frees exactly that attempt', async () => {
    const a = unknownAttempt();
    const s = store(a);
    mount(s.attempts);
    const ask = await pressStop();
    expect(s.dropped).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: strings['delete.dismiss'] }));
    expect(s.dropped).toEqual([a]);
  });

  it('another attempt in its place closes the question and frees nothing', async () => {
    const s = store(unknownAttempt());
    mount(s.attempts);
    await pressStop();
    const later = unknownAttempt();
    act(() => s.replace(later));
    expect(screen.queryByRole('alertdialog', { name: strings['delete.stopTitle'] })).toBeNull();
    expect(await screen.findByRole('alertdialog', { name: strings['delete.title'] })).toBeInTheDocument();
    expect(s.dropped).toEqual([]);
  });
});
