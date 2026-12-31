// The left menu's rows and titles have one value for every area (menuRows.css): a window 900 px high keeps the height in which
// its lists fit, the lists keep their own size elsewhere, and the list of chats has the menu's values wherever it stands.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(import.meta.dirname, file), 'utf8');

describe('the rows and titles of the left menu', () => {
  it('gives up two pixels a row in a window up to 900 px high', () => {
    expect([...read('menuRows.css').matchAll(/--menu-row-h: (\d+)px/g)].map((m) => Number(m[1]))).toEqual([38, 36]);
    expect(read('menuRows.css')).toMatch(/@media \(height <= 900px\) \{\s*\[data-areas\] \{\s*--menu-row-h: 36px;/);
  });

  it('leaves the shared list as it was outside the menu', () => {
    const used = [...read('AreaGroup.module.css').matchAll(/var\(--menu-[^;]*;/g)].map((m) => m[0]);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((x) => !/var\(--menu-row-h, 36px\)|var\(--menu-row-font, var\(--t-body\)\)|var\(--menu-title-h, 32px\)/.test(x))).toEqual([]);
  });

  it('reaches the list of chats where it stands outside the menu: the box around it is marked', () => {
    for (const file of ['ai/parts/PanelChat.tsx', 'bots/one/PhoneList.tsx']) {
      expect(read(`../../pages/${file}`), file).toMatch(/<div className=\{s\.\w+\} data-areas="">\s*<ChatsMenu /);
    }
  });
});
