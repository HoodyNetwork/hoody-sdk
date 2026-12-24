// The live read keeps the shell's colour for the chosen computer (none when the shell has none): the toolbar's computer pick
// draws its mark from it (colour.live.test.tsx).
import { describe, expect, it } from 'vitest';
import type { ShellData } from '@kit';
import { liveComputer } from './data';

const target = { project: { id: 'p1' }, container: { id: 'c1' } };
const shell = (color?: string) => ({ realms: [], realmId: 'r1', computers: [{ id: 'c1', name: 'atlas', ...(color === undefined ? {} : { color }) }] }) as ShellData;

describe('Logs: the shown computer keeps the shell’s colour', () => {
  it('the chosen computer carries the shell’s colour; none when the shell has none', () => {
    expect(liveComputer(target, shell('#3b82f6')).data).toMatchObject({ id: 'c1', name: 'atlas', color: '#3b82f6' });
    expect(liveComputer(target, shell()).data).not.toHaveProperty('color');
  });
});
