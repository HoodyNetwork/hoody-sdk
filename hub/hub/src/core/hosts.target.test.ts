// A call to a computer is sent only to a target that names its server: targetOfRow makes one from a row, or none.
import { describe, expect, it } from 'vitest';
import { targetOfRow } from './hosts';

const row = { id: 'c1', project_id: 'p1', server_name: 'node-1' };

describe('targetOfRow', () => {
  it('carries the server of the row', () => {
    expect(targetOfRow(row)).toEqual({ project: { id: 'p1' }, container: { id: 'c1', server_name: 'node-1' } });
  });

  it('makes no target a call could not be sent to', () => {
    expect(targetOfRow({ id: 'c1', project_id: 'p1' })).toBeNull();
    expect(targetOfRow({ ...row, server_name: null })).toBeNull();
    expect(targetOfRow({ ...row, server_name: '' })).toBeNull();
    expect(targetOfRow({ ...row, project_id: undefined })).toBeNull();
    expect(targetOfRow(null)).toBeNull();
  });

  it('never takes the display name of a subserver for the server', () => {
    expect(targetOfRow({ id: 'c1', project_id: 'p1', server: { name: 'shown' } } as { id: string })).toBeNull();
  });
});
