// New realm's Computers step draws each computer's colour mark
// before its name, through kit ComputerMark. rowsOf keeps the API's value as given; the mark normalises it, so a
// hostile value draws no mark and reaches no style, and a computer without one draws none.
// The mark and name are a fragment in the table's own cell, and rows are always looked up afresh (the table draws
// again on each page render and turns into the list once measured).
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import { rowsOf } from './logic';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const id = (n: number) => `c0a71500000000000000000${n}`;

describe('New realm: the computer colour', () => {
  beforeEach(() => resetRealmsWorld());

  it('rowsOf keeps a string colour as given, and none when it is missing or not a string', () => {
    // Each row carries its (empty) realm list: a row without one is left out (logic realmSetOf).
    const rows = rowsOf([{ id: id(1), name: 'atlas', color: '#3b82f6' }, { id: id(2), name: 'cedar', color: 'red;x:url()' }, { id: id(3), name: 'dune' }, { id: id(4), name: 'ember', color: 7 }].map((r) => ({ ...r, realm_ids: [] })));
    const of = (n: string) => rows.find((r) => r.name === n);
    expect(of('atlas')?.color).toBe('#3b82f6');
    expect(of('cedar')?.color).toBe('red;x:url()');
    expect(of('dune')).not.toHaveProperty('color');
    expect(of('ember')).not.toHaveProperty('color');
  });

  it('the Computers step draws atlas\'s and granite\'s marks, and none for cedar\'s hostile value', async () => {
    await renderPage(page, { path: '/realms/new', state: 'colours' });
    const field = await screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
    await waitFor(() => expect(screen.getByRole('button', { name: strings.next })).toBeEnabled(), { timeout: T });
    await userEvent.type(field, 'Studio');
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    // The table row that shows the name, looked up afresh until it is there (never a node held across a render).
    const rowOf = (name: string) => waitFor(() => {
      const r = screen.getAllByText(name).map((el) => el.closest<HTMLElement>('[data-row-id]')).find(Boolean) ?? null;
      expect(r, name).not.toBeNull();
      return r as HTMLElement;
    }, { timeout: T });
    const markOf = (row: HTMLElement) => row.querySelector('[data-computer-color]')?.getAttribute('data-computer-color') ?? null;
    expect(markOf(await rowOf('atlas'))).toBe('#3B82F6');
    expect(markOf(await rowOf('granite'))).toBe('#FFFFFF');
    expect(markOf(await rowOf('cedar'))).toBeNull();
    for (const el of document.querySelectorAll<HTMLElement>('[style]')) expect(el.getAttribute('style')).not.toContain('url(');
  }, 40000);

  describe('the Computers step renders a selectable row list that keeps each mark across re-renders', () => {
    const rowOf = (name: string) => waitFor(() => {
      const r = screen.getAllByText(name).map((el) => el.closest<HTMLElement>('[data-row-id]')).find(Boolean) ?? null;
      expect(r, name).not.toBeNull();
      return r as HTMLElement;
    }, { timeout: T });
    const markOf = (row: HTMLElement) => row.querySelector('[data-computer-color]')?.getAttribute('data-computer-color') ?? null;

    it('list rows keep the name node and every valid colour mark when rows are picked', async () => {
      await renderPage(page, { path: '/realms/new', state: 'colours' });
      const field = await screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
      await waitFor(() => expect(screen.getByRole('button', { name: strings.next })).toBeEnabled(), { timeout: T });
      await userEvent.type(field, 'Studio');
      await userEvent.click(screen.getByRole('button', { name: strings.next }));
      const granite = await rowOf('granite');
      expect(granite.querySelectorAll('td')).toHaveLength(1);
      const held = screen.getByText('granite');
      // Picking another row re-renders the page; memoized columns keep the existing cell node mounted.
      await userEvent.click((await rowOf('atlas')).querySelector('input[type="checkbox"]') as HTMLElement);
      expect(held.isConnected).toBe(true);
      expect(markOf(await rowOf('atlas'))).toBe('#3B82F6');
      expect(markOf(await rowOf('granite'))).toBe('#FFFFFF');
      expect(markOf(await rowOf('cedar'))).toBeNull();
    }, 40000);
  });
});
