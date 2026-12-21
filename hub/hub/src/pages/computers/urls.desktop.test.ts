// The Desktop program link (Home card, program strip) is the desktop address, never a bare display viewer.
import { describe, expect, it } from 'vitest';
import { desktopUrl, programUrl } from './urls';
import type { Computer } from './types';

const c = { id: 'c0a7150000000000000000a1', project_id: 'p0a7150000000000000000b2', server_name: 'n1' } as unknown as Computer;

describe('programUrl: Desktop', () => {
  it('links the Desktop to desktop-1, the same address the Overview gives', () => {
    const u = programUrl(c, 'screen');
    expect(u).toBe(desktopUrl(c, 1));
    if (u) {
      expect(u).toMatch(/-desktop-1\./);
      expect(u).not.toMatch(/-display-\d+\./);
    }
  });
  it('leaves the other programs on their own slug', () => {
    const u = programUrl(c, 'terminal');
    if (u) expect(u).toMatch(/-terminal-1\./);
  });
});
