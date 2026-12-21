// A renamed server still routes solely by the flat server_name.
import { describe, expect, it } from 'vitest';
import { computerOf, filesAddress } from './data';

const row = { id: 'c0ffee0000000000000000aa', name: 'atlas', status: 'running', project_id: '6a0000000000000000000001', server: { name: 'sunny-red-lemur', city: 'Paris' } };

describe('Files: a containers row on a subserver', () => {
  it('keeps the exact Files address while the picker name changes', () => {
    const before = computerOf({ ...row, server_name: 'node-den-1', server_display_name: 'Bright Lynx' })!;
    const after = computerOf({ ...row, server_name: 'node-den-1', server_display_name: 'Denver Lab' })!;
    expect(after.server_name).toBe('node-den-1');
    expect(after.placement?.display).toBe('Denver Lab');
    expect(filesAddress(after)).toBe(filesAddress(before));
  });
  it('has no node from the subserver name alone', () => {
    expect(computerOf(row)?.server_name).toBe('');
  });
});
