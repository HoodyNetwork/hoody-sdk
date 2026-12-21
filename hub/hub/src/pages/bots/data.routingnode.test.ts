// A display name and a technical slice name are independent of an agent's parent routing node.
import { describe, expect, it } from 'vitest';
import { computerOf, computerTarget, registerTargets } from './data';

const PID = '6a0000000000000000000001';
const CID = 'c0ffee0000000000000000aa';
const row = { id: CID, name: 'atlas', status: 'running', project_id: PID, server: { name: 'sunny-red-lemur' } };

describe('Bots: a containers row on a subserver', () => {
  it('has its remembered target on the parent node', () => {
    for (const server_display_name of ['Bright Lynx', 'Denver Lab']) {
      const c = { ...row, server_name: 'node-den-1', subserver_name: 'paid-2e0a34ab83ef451127a91b0c', server_display_name };
      registerTargets([c]);
      expect(computerOf(c).placement?.display).toBe(server_display_name);
      expect(computerTarget(CID)).toEqual({ project: { id: PID }, container: { id: CID, server_name: 'node-den-1' } });
    }
  });
  it('has no target from the subserver name alone', () => {
    registerTargets([row]);
    expect(computerTarget(CID)).toEqual({ project: { id: '' }, container: { id: CID } });
  });
});
