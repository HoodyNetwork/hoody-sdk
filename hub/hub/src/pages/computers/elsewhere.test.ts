// The other-page links of a computer: they name it by core computerSel (its name and the last 12 characters of its id), never its full
// id; Files gets the id too (its list may stop before this computer). The pages that act on the current computer make it current first,
// and Schedules and SSH keys name it in the address as well, for a second tab. (links.spec.ts follows each link to its page.)
import { describe, expect, it } from 'vitest';
import { placesOf } from './parts/Elsewhere';

const c = { id: 'a'.repeat(20) + '00c3', name: 'cedar', status: 'running', project_id: 'p'.repeat(24) };

describe('computers: links to the other pages', () => {
  it('Logs, Bots, Schedules and SSH keys name the computer for certain (its name and the end of its id), never by the whole id', () => {
    const named = placesOf(c).filter((x) => ['logs', 'bots', 'schedules', 'keys'].includes(x.id));
    expect(named).toHaveLength(4);
    for (const p of named) {
      const q = new URL(p.href, 'http://x').searchParams;
      expect(q.get('computer')).toBe('cedar.aaaaaaaa00c3');
      expect(p.href).not.toContain(c.id);
    }
  });
  it('Files gets the exact id as well, so it opens this computer when its list stops before it', () => {
    const q = new URL(placesOf(c).find((p) => p.id === 'files')!.href, 'http://x').searchParams;
    expect(q.get('computer')).toBe('cedar.aaaaaaaa00c3');
    expect(q.get('cid')).toBe(c.id);
  });
  it('the pages that act on the current computer make this one current first', () => {
    expect(placesOf(c).filter((p) => p.current).map((p) => p.id)).toEqual(['schedules', 'board', 'keys']);
  });
});
