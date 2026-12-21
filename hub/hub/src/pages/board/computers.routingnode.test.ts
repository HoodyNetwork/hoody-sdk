// Only the flat server_name routes a computer. Renames cannot change VM support.
import { describe, expect, it } from 'vitest';
import { computerOf } from './computers';

const row = { id: 'c0ffee0000000000000000aa', name: 'atlas', status: 'running', project_id: '6a0000000000000000000001', server: { name: 'sunny-red-lemur' } };

describe('Board: a computer list row on a subserver', () => {
  it('routes to the same parent with the same VM eligibility after rename', () => {
    const target = { ...row, server_name: 'node-den-1', subserver_name: 'paid-2e0a34ab83ef451127a91b0c',
      server: { name: 'node-den-1', paid_subserver: true, kvm_supported: false } };
    for (const display_name of ['Bright Lynx', 'Denver Lab']) {
      const c = computerOf({ ...target, server: { ...target.server, display_name } });
      expect(c?.server_name).toBe('node-den-1');
      expect(c?.vm).toEqual(computerOf(target)?.vm);
      expect(c?.placement?.display).toBe(display_name);
    }
  });
  it('has no node from the subserver name alone', () => {
    expect(computerOf(row)?.server_name).toBe('');
  });
});
