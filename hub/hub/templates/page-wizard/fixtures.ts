// Fake-API states of the __ID__ page for hub:dev, hub:shots, tests and specs. Names that the shell
// also shows (computers, realms, the account) come from core's fixtureWorld, never invented ones.
import { defineFixtures } from '@app/fixtures';
import type { Existing, Plan } from './data';

const plans: Plan[] = [
  { id: 'small', name: 'Small', priceCents: 500, detail: '1 core, 2 GB' },
  { id: 'medium', name: 'Medium', priceCents: 1200, detail: '2 cores, 4 GB' },
  { id: 'large', name: 'Large', priceCents: 2900, detail: '4 cores, 16 GB' },
];
const existing: Existing[] = [
  { id: 'item-01', name: 'boreal' },
  { id: 'item-02', name: 'cinder' },
];

export default defineFixtures({
  default: 'default',
  states: {
    // The default states answer the page's main action too (done), so a preview can press it.
    default: { plans: { data: plans }, existing: { data: existing }, create: { outcome: 'done' } },
    // No plan can be chosen right now: the plan step shows its compact empty state.
    empty: { plans: { data: [] }, existing: { data: existing } },
    error: { plans: { error: 'server' }, existing: { data: existing } },
    loading: { plans: { pending: true }, existing: { pending: true } },
    // An action whose answer never came: the Outcome line says "This may have gone through".
    'save-unknown': { plans: { data: plans }, existing: { data: existing }, create: { outcome: 'pending' } },
    // A create whose answer comes late and then says "may have gone through" (browser Back while it is in flight).
    'save-unknown-slow': { plans: { data: plans }, existing: { data: existing }, create: { outcome: 'pending', delayMs: 600 } },
    // The read-back after a lost create: the list holds the row it made, with the key the page sent (tests set the key).
    'save-landed': { plans: { data: plans }, existing: { data: [...existing, { id: 'item-09', name: 'atlas', createKey: 'fixture-create-key' }] }, create: { outcome: 'pending' } },
    // The same, answered late: a Check again still reading while the person opens Stop tracking.
    'save-landed-slow': { plans: { data: plans }, existing: { data: [...existing, { id: 'item-09', name: 'atlas', createKey: 'fixture-create-key' }], delayMs: 400 }, create: { outcome: 'pending' } },
    'save-failed': { plans: { data: plans }, existing: { data: existing }, create: { outcome: 'failed', code: 'bad_request' } },
    // The names in use could not be read: no name can be checked, so the wizard says so with a retry.
    'names-error': { plans: { data: plans }, existing: { error: 'server' }, create: { outcome: 'pending' } },
  },
});
