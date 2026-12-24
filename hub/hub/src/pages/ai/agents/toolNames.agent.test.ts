// The Tools editor's names and groups. GET /tools sends no name and no category, so the Hub keeps its own:
// toolNames.strings.en.json (each tool's English name) and toolGroups.ts (the categories, in their order). Every known
// tool has one name, no two tools share a name, and the two files list the same tools.
import { describe, expect, it } from 'vitest';
import { KNOWN_TOOLS } from './toolGroups';
import names from './toolNames.strings.en.json';

const table = names as Record<string, string>;
const idsOfTable = Object.keys(table).map((k) => k.replace(/^name\./, ''));

describe('the Hub copy of the tool names and groups', () => {
  it('every known tool has exactly one name, and the names file lists the known tools in category order', () => {
    expect(Object.keys(table).every((k) => k.startsWith('name.'))).toBe(true);
    expect(idsOfTable).toEqual([...KNOWN_TOOLS]);
  });
  it('no two tools share a name, and no name is blank or a raw id', () => {
    const values = Object.values(table);
    expect(new Set(values.map((v) => v.toLowerCase())).size).toBe(values.length);
    for (const [k, v] of Object.entries(table)) {
      expect(v.trim()).toBe(v);
      expect(v).not.toBe('');
      expect(v).not.toBe(k.replace(/^name\./, ''));
    }
  });
});
