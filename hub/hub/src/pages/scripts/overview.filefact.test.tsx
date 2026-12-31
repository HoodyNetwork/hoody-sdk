// Vitest: the Overview's File fact is the path inside the script's own Exec folder, for any folder.
import { render, screen } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { OverviewTab } from './parts/OverviewTab';
import strings from './strings.en.json';

const idle = () => ({ mutateAsync: async () => ({ data: null }), isPending: false, pending: false, held: () => [], readBack: async () => false, dismissHeld: () => undefined, holdOf: async () => undefined });
vi.mock('../computers/linkWho', () => ({ useLinkWho: () => 'who' }));
vi.mock('./data', () => ({
  useUsage: () => ({ data: undefined, isPending: true, isError: false, refetch: async () => undefined }),
  useFailures: () => ({ data: undefined, isPending: true, isError: false, refetch: async () => undefined }),
  useAliasState: () => idle(),
  useAliasCreate: () => idle(),
  useAliasRemove: () => idle(),
  useAliasHeldElsewhere: () => null,
  useScriptsTarget: () => null,
  useSettle: () => ({ mutateAsync: async () => ({ data: null }), readBack: async () => false, holdOf: async () => undefined, isPending: false }),
}));

const base = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', name: 'sync', route: '/billing/sync', description: '', status: 'working', schedule: null, keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false, group: 'ok' };
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, agent: { templates: true, writer: true, guardedDelete: true }, agentRealm: null, instances: {}, rows: [], summary: {}, aliases: [], deleted: [] } as never;
const fileFact = () => screen.getByText(strings['fact.file'], { selector: 'dt' }).nextElementSibling?.textContent;

describe('the File fact', () => {
  for (const n of [1, 2]) {
    it(`is the path inside Exec folder ${n}`, () => {
      render(<OverviewTab item={{ ...base, path: `default/${n}/billing/sync.ts` } as never} comp={comp} onChanged={() => undefined} />);
      expect(fileFact()).toBe('billing/sync.ts');
    });
  }
});
