// New realm's list of computers draws each computer's colour mark
// before its name, through kit ComputerMark. rowsOf keeps the API's value as given; the mark normalises it, so a
// hostile value draws no mark and reaches no style, and a computer without one draws none.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, userEvent } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import { rowsOf } from './logic';
import { openComputers, option } from './new-realm.testkit';
import page from './page';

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

  it('the list of computers draws atlas\'s and granite\'s marks, none for cedar\'s hostile value, and keeps them when one is picked', async () => {
    await renderPage(page, { path: '/realms/new', state: 'colours' });
    await openComputers();
    const markOf = async (name: string) => (await option(name)).querySelector('[data-computer-color]')?.getAttribute('data-computer-color') ?? null;
    const marks = async () => {
      expect(await markOf('atlas')).toBe('#3B82F6');
      expect(await markOf('granite')).toBe('#FFFFFF');
      expect(await markOf('cedar')).toBeNull();
      for (const el of document.querySelectorAll<HTMLElement>('[style]')) expect(el.getAttribute('style')).not.toContain('url(');
    };
    await marks();
    await userEvent.click(await option('atlas'));
    expect(await option('atlas')).toHaveAttribute('aria-selected', 'true');
    await marks();
  }, 40000);
});
