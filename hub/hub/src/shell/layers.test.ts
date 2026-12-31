// Layers: the shell sits above the pages' building blocks, never on a page. No shell module
// (tests aside: a drift test may read a page's public links) imports from pages/, by path or alias. A part a page gives the shell
// comes through the page's manifest, so no code of a page is loaded with the shell; what such a part looks like is a type, which
// leaves nothing in the built Hub. Each type taken from a page is listed here.
const TYPES_ONLY: readonly string[] = [
  './AreasApps.tsx: MenuApp, MenuBoard from pages/apps/menu',
  './AreasFiles.tsx: FilePlacesProps, MenuPlace from pages/files/menu',
  './AreasNotes.tsx: MenuNotes from pages/notes/menu',
  './ChatsMenuSlot.tsx: ChatsMenuProps from pages/ai/menu',
  './bar/glance.tsx: GlanceNow from pages/computers/glance',
  './bar/now/Lists.tsx: BotAskProps from pages/bots/parts/BotAsk',
  './context.tsx: NeedNotice from pages/notifications/needs',
  './needNotices.tsx: NeedNotice from pages/notifications/needs',
];
import { describe, expect, it } from 'vitest';

const files = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('shell layering', () => {
  it('no shell module imports a page', () => {
    const bad: string[] = [], types: string[] = [];
    for (const [file, whole] of Object.entries(files)) {
      const text = whole.replace(/^import type \{ ([^}]*) \} from '(?:\.\.\/)+(pages\/[^']+)';$/gm, (_all, names: string, from: string) => {
        types.push(`${file}: ${names} from ${from}`);
        return '';
      });
      for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const spec = m[1] ?? '';
        if (/(^|\/)pages(\/|$)/.test(spec) || spec.startsWith('@pages')) bad.push(`${file}: ${spec}`);
      }
    }
    expect(bad, 'move what the shell needs into @core (or the shell), never import pages/').toEqual([]);
    expect(types.sort()).toEqual([...TYPES_ONLY].sort());
  });
});
