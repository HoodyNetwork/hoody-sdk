// The sample of an account with very many computers, as real ones look (the pages' state `hundreds`): 500 computers, most of them off,
// 13 whose chats can't be read, some with the long names the API gives a computer that could not be made, nine that hold nothing (six
// archived by an admin, three never made), and three computers with a Bot of the same name. The states are the API's own: an archived
// computer is `deleted`, one that was never made is `failed` with its failure_reason, one gone from its server is `failed` without one.
import { fixtureWorld, manyComputers, type WorldComputer } from './world';

export interface CrowdedComputer extends WorldComputer {
  readonly failure_reason?: { code: string; message: string };
}

const REALMS = fixtureWorld.realms.map((r) => r.id);
/** Computer `n` of this sample, on one of the world's servers, in every realm. */
const one = (n: number, name: string, status: string, more: Partial<CrowdedComputer> = {}): CrowdedComputer => ({
  ...fixtureWorld.computer(n % 2 ? 'borealis' : 'atlas'), realm_ids: REALMS, id: `cd${(n + 1).toString(16).padStart(22, '0')}`, name, status, ...more,
});
/** As the API renames one it could not make: its name, when, and the start of an id. */
const failedName = (name: string, i: number) => `${name}-failed-17916${String(309143 + i * 7_313).padStart(6, '0')}11-${(0xa589ee17 + i * 0x1f3d5b).toString(16)}`;
const never = { failure_reason: { code: 'CREATE_FAILED', message: 'The computer could not be created on its host.' } };

/** Computers with a Bot called Chief, beside atlas, which has one too. */
export const crowdedChiefs = [one(0, 'tidewire-build', 'running'), one(1, 'relay-staging', 'running')] as const;
/** Runs, but its agent is signed out. */
export const crowdedSignedOut = [one(2, 'docs-preview', 'running'), one(3, 'skyhold-eu', 'running')] as const;
/** Runs, but gives no answer. */
export const crowdedSilent = [one(4, 'render-farm-west-experimental-nightly-02', 'running')] as const;

const gone = ['skyhold-lab', 'relay-edge', 'tidewire-ci', 'render-test', 'skyhold-eu-2', 'docs-export'].map((x, i) => one(10 + i, `${failedName(x, i)}-archived-17930135${60 + i}427-${(0x43f12777 + i * 0x2b41).toString(16)}`, 'deleted'));
const unmade = ['relay-lab', 'tidewire-qa', 'preview-full'].map((x, i) => one(20 + i, failedName(x, i + 6), 'failed', never));
const lost = ['skyhold-bench', 'relay-metrics', 'tidewire-soak', 'render-queue', 'docs-search', 'nightly-index', 'edge-cache', 'relay-replay', 'skyhold-maps', 'preview-eu'].map((x, i) => one(30 + i, failedName(x, i + 10), 'failed'));

/** All of them, atlas first. Of the world's own only atlas and granite run here, so the chat list reads every running one. */
export const crowdedComputers: readonly CrowdedComputer[] = (() => {
  const own = fixtureWorld.computers.filter((c) => c.status !== 'failed').map((c): CrowdedComputer => ({ ...c, realm_ids: REALMS, status: c.name === 'atlas' || c.name === 'granite' ? 'running' : 'stopped' }));
  const named = [...own, ...crowdedChiefs, ...crowdedSignedOut, ...crowdedSilent, ...gone, ...unmade, ...lost];
  return [...named, ...manyComputers(500 - named.length, 11).map((c): CrowdedComputer => ({ ...c, realm_ids: REALMS, status: 'stopped' }))];
})();
