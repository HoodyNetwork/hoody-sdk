// RailPane head: the primary action (New chat, Compose) spans the same width as the nav tiles under it, so its inline
// inset is the nav list's, not the rail's text inset. The block insets keep the rail's top padding and the gap above
// the tiles.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'RailPane.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const inline = (padding: string) => {
  const p = padding.trim().split(/\s+(?![^(]*\))/);
  return p.length === 1 ? p[0] : p[1];
};

describe('RailPane head inset', () => {
  it('the head is inset from the rail edge as much as the nav list (the tiles)', () => {
    const head = /padding:\s*([^;]+);/.exec(rule('.head'))?.[1] ?? '';
    const list = /padding:\s*([^;]+);/.exec(rule('.navList'))?.[1] ?? '';
    expect(head).not.toBe('');
    expect(inline(head)).toBe(inline(list));
    expect(head.trim().startsWith('var(--pad-surface)')).toBe(true);
  });
});
