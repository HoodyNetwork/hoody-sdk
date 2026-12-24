// The shell moves focus into the Ask dock only through kit/ask focusAskDock(), the one dock focus (its
// selector skips disabled controls, tabindex ones included); the shell keeps no copy of that selector.
// The moves live in the shared shell controller (controller.ts: the open move and the sheet move) and in
// AppShell (the Ctrl/⌘J key); the census covers both, so a move can't hide in either.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const files = { 'AppShell.tsx': read('AppShell.tsx'), 'controller.ts': read('controller.ts'), 'regions.tsx': read('regions.tsx') };

describe('AppShell dock focus', () => {
  it('calls kit/ask focusAskDock for every move into the dock, and holds no dock selector of its own', () => {
    for (const [name, src] of Object.entries(files)) {
      expect(src, name).not.toMatch(/function focusDock\b/);
      expect(src, name).not.toMatch(/\bfocusDock\(/);
      // A dock control selector (the copy that let a disabled tabindex control take focus).
      expect(src, name).not.toMatch(/\[tabindex\]:not\(\[tabindex="-1"\]\)/);
      expect(src, name).not.toMatch(/button:not\(/);
    }
    expect(files['AppShell.tsx']).toMatch(/import \{[^}]*\bfocusAskDock\b[^}]*\} from '@kit\/ask';/);
    expect(files['controller.ts']).toMatch(/import \{[^}]*\bfocusAskDock\b[^}]*\} from '@kit\/ask';/);
    // The key (AppShell), the open move and the sheet move (controller); none in the regions.
    expect(files['AppShell.tsx'].match(/\bfocusAskDock\(\)/g)?.length).toBe(1);
    expect(files['controller.ts'].match(/\bfocusAskDock\(\)/g)?.length).toBe(2);
    expect(files['regions.tsx'].match(/\bfocusAskDock\(\)/g)).toBeNull();
  });
});
