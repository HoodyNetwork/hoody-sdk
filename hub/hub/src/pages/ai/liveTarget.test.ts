// A store kept for one computer follows that computer to a new routing node: its calls go to the node core
// accepted last while the computer is shown, never to the frozen one (which core would refuse unsent), and its identity
// (project and container ids) is unchanged. Another computer's target keeps its own node.
import { agent, noteComputerRows } from '@core';
import { boot, calls, onFetch, settle, TARGET, UID } from '@core/test/env';
import { beforeEach, describe, expect, it } from 'vitest';
import { liveTarget } from './liveTarget';

const row = (server_name: string) => ({ id: TARGET.container.id, project_id: TARGET.project.id, server_name });

beforeEach(() => {
  boot();
  onFetch(() => ({ status: 200, body: { paused: false, since_ms: 0, gen: 1 } }));
});

describe('liveTarget', () => {
  it('reads the shown computer\'s node at each call; the ids never move', async () => {
    const t = liveTarget(TARGET);
    expect(t.container.server_name).toBe(TARGET.container.server_name);
    noteComputerRows(UID, [row('sv-new')]);
    expect(t.container.server_name).toBe('sv-new');
    expect(t.container.id).toBe(TARGET.container.id);
    expect(t.project.id).toBe(TARGET.project.id);
  });

  it('a pause store\'s api made before the move sends its next read to the new node', async () => {
    const api = agent.pauseApi(liveTarget(TARGET));
    noteComputerRows(UID, [row(TARGET.container.server_name!)]);
    await api.get();
    await settle();
    const before = calls.length;
    expect(before).toBeGreaterThan(0);
    noteComputerRows(UID, [row('sv-new')]);
    const r = await api.get();
    await settle();
    expect(r.ok).toBe(true);
    expect(calls.length).toBe(before + 1);
    expect(calls[calls.length - 1]!.url).toContain('sv-new');
    // A frozen target, not followed by liveTarget, is refused unsent after the move.
    const frozen = await agent.pauseApi(TARGET).get();
    expect(frozen.ok).toBe(false);
  });

  it('another computer\'s target keeps the node it was made with', () => {
    const other = { project: { id: TARGET.project.id }, container: { id: 'c-other', server_name: 'sv-x' } };
    noteComputerRows(UID, [row('sv-new')]);
    expect(liveTarget(other).container.server_name).toBe('sv-x');
  });

  it('a kept target of a computer not shown follows that computer\'s own move', () => {
    const other = { project: { id: TARGET.project.id }, container: { id: 'c-other', server_name: 'sv-x' } };
    const t = liveTarget(other);
    noteComputerRows(UID, [row(TARGET.container.server_name!), { id: 'c-other', project_id: TARGET.project.id, server_name: 'sv-y' }]);
    expect(t.container.server_name).toBe('sv-y');
    expect(t.container.id).toBe('c-other');
  });
});
