// The one list of the tools' signs: no two tools look alike, and our own colors can be told from what they stand on.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import GEN from '../theme/tokens.gen.json';
import { toolMark, type ToolKey } from './toolSigns';

const keys: readonly ToolKey[] = ['claudeCode', 'codex', 'cursor', 'coding', 'chat', 'cli', 'sdk', 'ssh', 'http', 'browser'];
const LIGHT: Readonly<Record<string, string>> = GEN.hoody.light, DARK: Readonly<Record<string, string>> = GEN.hoody.dark;
const css = readFileSync(join(import.meta.dirname, 'ToolSign.module.css'), 'utf8');
/** The token each tool has in ToolSign.module.css. */
const color = new Map([...css.matchAll(/\[data-tool-sign='(\w+)'\] \{ --tool: var\((--hand-tool-[a-z]+)\); \}/g)].map((m) => [m[1]!, m[2]!]));

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('the signs of the tools', () => {
  it('each tool has a mark of its own, and no color twice', () => {
    expect(new Set(keys.map((k) => JSON.stringify(toolMark(k)))).size).toBe(keys.length);
    expect(new Set([...color.values()].map((c) => LIGHT[c])).size).toBe(color.size);
  });

  it('every sign of the Hub has a color; of the makers only Claude, whose logo has one', () => {
    for (const k of keys) expect(color.has(k), k).toBe('sign' in toolMark(k) || k === 'claudeCode');
  });

  // A light card, a dark one (the window by night), and the dark core of the signs (--hand-core).
  it('each color is the same by day and by night, 3:1 or more on a light card, a dark one and the dark core', () => {
    for (const name of color.values()) {
      const c = LIGHT[name]!;
      expect(DARK[name], name).toBe(c);
      for (const ground of ['#ffffff', '#1f1f1f', '#14161a']) expect(contrast(c, ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });
});
