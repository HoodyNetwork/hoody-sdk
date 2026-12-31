// Boots @core for the terminal app. Fixtures flavour: the same fixture world and page fixture states the web's dev
// server, shots and specs use (app/core-boot.ts does this for the browser; the lock-host and DOM parts stay there).
import { FIXTURE_REALM, bootFixtureCore, chooseNoComputer, containersRoute, fixtureWorld, reply } from '@core';
import { bootPageOrder, fixtureStore, loadCoreRules, resetFixtureServers } from '@app/fixtures';
import { loggingOut, realm as selectedRealm } from '../../core/ctx';
import { disposeCoreSession } from '../../core/dispose';
import { configureLifecycle } from '../../core/lifecycle';
import { installTransport } from '../../core/transport';
import type { TermBoot } from './lifecycle';

export interface FixtureBoot {
  /** Page ids the app serves. */
  pageIds: readonly string[];
  /** The page opened first: its fixture rules win over other pages' defaults. */
  page: string;
  /** The fixture state (the `fx` name of the web shots); null is each page's default. */
  fx: string | null;
  /** The realm the Hub opens on: 'all' or a realm id of the fixture world (the web's `?fxrealm=`). Default Personal. */
  realm?: string;
  /** false opens with no current computer (the web's `?fxcomputer=none`). Default: the fixture world's own. */
  computer?: false;
}

/**
 * The computer list of a realm the person switched to. The pages' default states answer the list with the rows of the
 * realm the Hub opens on, whatever realm asked; the Hub then keeps only the selected realm's rows. So on any other single
 * realm the fixture world's
 * own computers of that realm answer first. Default states only: a named state (failed, empty, slow) keeps its own list.
 */
const otherRealmComputers = reply(containersRoute, () => {
  const r = selectedRealm();
  return { status: 200, body: { data: { computers: fixtureWorld.computers.filter((c) => c.realm_ids.includes(r)) } } };
}, { when: () => { const r = selectedRealm(); return r !== 'all' && r !== FIXTURE_REALM; } });

/** `end`: the lifecycle's way to end the mount (app/lifecycle.ts TermBoot.start); without it (a test render) the
 *  page stays where it is. */
export async function bootTermFixtures(o: FixtureBoot, end?: (why: 'expired' | 'signed-out') => void): Promise<void> {
  if (!__HUB_FIXTURES__) throw new Error('TERM_FIXTURES_OFF: this build carries no fixtures');
  last = { o, end };
  // Core leaves the page when the session ends (sign-out, "Sign in again" after a password change): its default is
  // window.location.replace, which a terminal does not have. As the live boot does (boot.live.ts), the mount ends.
  configureLifecycle({ navigate: () => { end?.(loggingOut() ? 'signed-out' : 'expired'); }, herePath: () => '/' });
  fixtureStore.set({ state: o.fx, latency: 'instant' });
  // A boot is a new session: each page's fake server forgets the last one (app/fixtures.ts resetFixtureServers).
  await resetFixtureServers(o.pageIds);
  // The opened page's answers come first: core takes the first rule that fits, and another page's sample of the same route
  // (the Computers page has a list of VMs too) must not stand in for them.
  const order = bootPageOrder(o.pageIds, `#/${o.page}`);
  const pages = await loadCoreRules([...order.filter((id) => id === o.page), ...order.filter((id) => id !== o.page)], o.fx);
  // The world a case names (a shot's `realm` / `computer: false`, a state's `stateOpens`), as app/core-boot.ts boots it
  // for the browser.
  const t = bootFixtureCore({ rules: o.fx === null ? [otherRealmComputers, ...pages] : pages, keepStorage: true, ...(o.realm ? { realm: o.realm } : {}), ...(o.computer === false ? { target: null } : {}) });
  t.setExtraDelay(0);
  // No target alone is not "no computer": the shell would pick one again (shell/live.tsx). A `computer: false` world is
  // the person's own choice of none, remembered as such, so the top bar says All computers. The next boot's world
  // names its own computer again (bootFixtureCore sets the target), so the choice does not carry into another case.
  if (o.computer === false) chooseNoComputer();
}

let last: { o: FixtureBoot; end?: (why: 'expired' | 'signed-out') => void } | null = null;
/**
 * The fixture boot again, in another world: the same pages and state, on this realm and/or with no current computer.
 * For a headless render of a case that names its world (the page gate, scripts/term/goldens.ts `worldBoot`), called
 * after the first boot and before the app is built. A whole new boot, never a switch after the fact: a state's pinned
 * session and its realm list are made for the realm it boots on.
 */
export async function rebootTermFixtures(world: { realm?: string; computer?: false }): Promise<void> {
  if (!last) throw new Error('TERM_FIXTURES_NOT_BOOTED: rebootTermFixtures before bootTermFixtures');
  const { realm: _r, computer: _c, ...rest } = last.o;
  await bootTermFixtures({ ...rest, ...(world.realm ? { realm: world.realm } : {}), ...(world.computer === false ? { computer: false as const } : {}) }, last.end);
}

/**
 * The fixture boot as the lifecycle takes it (lifecycle.ts TermBoot). Dispose ends core's session as a mount teardown
 * does (purge, every per-session reset) and drops the fixture transport, so the next mount boots clean.
 */
export function fixtureBoot(o: FixtureBoot): TermBoot {
  return {
    start: (_session, end) => bootTermFixtures(o, end),
    async dispose(reason) {
      try { await disposeCoreSession(reason); } finally { configureLifecycle({ navigate: () => {}, herePath: () => '/' }); installTransport(null); }
    },
  };
}
