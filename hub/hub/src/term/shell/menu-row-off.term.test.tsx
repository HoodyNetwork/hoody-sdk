// The shell menu's cursor is a row, not an index (Menus.tsx MenuFrame). A row that turns off while the cursor is on it (the
// realm menu's New realm, once a refresh says the Realm limit is reached) keeps the cursor, and Enter then does nothing,
// even when the same refresh brings a row in above it. It never moves to another row, where Enter would do something the
// person never chose (share a realm, switch to All realms).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../prim/testing';
import { FocusRoot } from '../prim';
import { MenuFrame } from './Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from './menus-store';

afterEach(() => { resetMenusForTests(); });

const picks: string[] = [];
let turnOff: (() => void) | null = null;
function H() {
  const open = useOpenMenu() === 'realm';
  const [off, setOff] = useState(false);
  turnOff = () => setOff(true);
  // The same refresh also brings a row in above New realm (the realm list read again): the cursor stays on New realm's row,
  // never on whatever now sits at its old index.
  const rows = [
    { id: 'all', label: 'All realms', run: () => { picks.push('all'); } },
    { id: 'r1', label: 'Personal', run: () => { picks.push('r1'); } },
    ...(off ? [{ id: 'hub:share', label: 'Share this realm', run: () => { picks.push('share'); } }] : []),
    { id: 'hub:new', label: '+ New realm…', ...(off ? { disabled: true } : {}), run: () => { picks.push('new'); } },
  ];
  return <MenuFrame title="Realms" open={open} rows={rows} initial="r1" />;
}

test('a row turned off under the cursor while a row comes in above it: Enter does nothing; the arrows go on from it', async () => {
  const t = await drawTest(<FocusRoot><H /></FocusRoot>, { width: 80, height: 24 });
  try {
    await t.settle();
    openMenu('realm');
    await t.settle();
    t.mockInput.pressArrow('down');
    await t.settle();
    turnOff!();
    await t.settle();
    t.mockInput.pressEnter();
    await t.settle();
    expect(picks).toEqual([]);
    t.mockInput.pressArrow('up');
    await t.settle();
    t.mockInput.pressEnter();
    await t.settle();
    expect(picks).toEqual(['share']);
  } finally { t.renderer.destroy(); }
});
