// A searchable shell menu reopened after a pick made in a filtered list starts on the current row of the FULL list
// (Menus.tsx MenuFrame), never on the row that happens to sit at the filtered index.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../prim/testing';
import { FocusRoot } from '../prim';
import { MenuFrame } from './Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from './menus-store';

afterEach(() => { resetMenusForTests(); });

const picks: string[] = [];
function H() {
  const open = useOpenMenu() === 'realm';
  const [cur, setCur] = useState('r7');
  const rows = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, label: `Realm ${i}`, run: () => { picks.push(`r${i}`); setCur(`r${i}`); } }));
  return <MenuFrame title="Realms" open={open} rows={rows} initial={cur} search={{ placeholder: 'Find a realm', filter: (r, q) => r.label.includes(q), none: 'No realm' }} />;
}

test('reopened after a filtered pick, the menu starts on the picked row', async () => {
  const t = await drawTest(<FocusRoot><H /></FocusRoot>, { width: 80, height: 24 });
  try {
    await t.settle();
    openMenu('realm');
    await t.settle();
    await t.mockInput.typeText('Realm 2');
    await t.settle();
    t.mockInput.pressEnter();
    await t.settle();
    expect(picks).toEqual(['r2']);
    openMenu('realm');
    await t.settle();
    // Enter picks the active row: the current one, r2 (not the filtered index 0, r0).
    t.mockInput.pressEnter();
    await t.settle();
    expect(picks).toEqual(['r2', 'r2']);
  } finally { t.renderer.destroy(); }
});
