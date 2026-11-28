// Fake-API states of the __ID__ page for hub:dev, hub:shots, tests and specs. Names that the shell
// also shows (computers, realms, the account) come from core's fixtureWorld, never invented ones.
import { defineFixtures } from '@app/fixtures';
import type { Item } from './data';

const NAMES = ['atlas', 'boreal', 'cinder', 'delta', 'ember', 'fjord', 'granite', 'harbor', 'iris', 'juniper', 'kestrel', 'lumen'];
const OWNERS = ['Ana Ruiz', 'Ben Okafor', 'Chen Wei', 'Dara Novak'];
const STATUS = ['active', 'active', 'paused', 'active', 'failed'] as const;

// More rows than one page (pageSize 50), so the @page e2e has a page 2.
const many: Item[] = Array.from({ length: 120 }, (_, i) => ({
  id: `item-${String(i + 1).padStart(2, '0')}`,
  name: `${NAMES[i % NAMES.length]}-${Math.floor(i / NAMES.length) + 1}`,
  status: STATUS[i % STATUS.length] ?? 'active',
  owner: OWNERS[i % OWNERS.length] ?? 'Ana Ruiz',
  updatedAt: new Date(Date.UTC(2026, 9, 22, 12) - i * 3_600_000 * 7).toISOString(),
  sizeBytes: (i + 1) * 734_003_200,
}));

// item-02 as a lost rename to 'renamed' leaves it: what a read-back shows once that rename landed.
const renamed: Item[] = many.map((r) => (r.id === 'item-02' ? { ...r, name: 'renamed' } : r));

export default defineFixtures({
  default: 'many',
  states: {
    // The default states answer the page's main action too (done), so a preview can press it.
    many: { items: { data: many }, save: { outcome: 'done' } },
    empty: { items: { data: [] }, save: { outcome: 'done' } },
    error: { items: { error: 'server' } },
    loading: { items: { pending: true } },
    // An action whose answer never came: the Outcome line says "This may have gone through".
    'save-unknown': { items: { data: many }, save: { outcome: 'pending' } },
    // The list after another writer removed item-02 (a held rename of it can no longer be opened from its row).
    'save-unknown-gone': { items: { data: many.filter((r) => r.id !== 'item-02') }, save: { outcome: 'pending' } },
    // A read-back that answers late (a test stops and replaces the attempt meanwhile).
    'save-unknown-slow': { items: { data: many, delayMs: 900 }, save: { outcome: 'pending' } },
    // A read-back that never answers: a second attempt is sent while it is still out (no clock involved).
    'save-unknown-held': { items: { pending: true }, save: { outcome: 'pending' } },
    // The read-back after a lost create: the list holds the row it made, with the key the page sent (tests set the key).
    'save-landed': { items: { data: [...many, { ...many[0]!, id: 'item-made', name: 'zephyr-9', createKey: 'fixture-create-key' }] }, save: { outcome: 'pending' } },
    // The read-back after a lost rename of item-02 to 'renamed' that landed (the row has the sent name), and the
    // same answering late (900 ms).
    'save-renamed': { items: { data: renamed }, save: { outcome: 'pending' } },
    'save-renamed-slow': { items: { data: renamed, delayMs: 900 }, save: { outcome: 'pending' } },
    'save-failed': { items: { data: many }, save: { outcome: 'failed', code: 'bad_request' } },
  },
});
