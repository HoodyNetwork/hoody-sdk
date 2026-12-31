// Boots @core before the first render.
//
// Fixtures mode (hub:dev, hub:shots, page specs): core runs on fixtureWorld with the visible pages'
// core-format rules for the shown state (?fx=), and boots again when the dev toolbar changes the
// state; latency (?fxl=) becomes the transport's extra delay. This never touches shared.js.
// Live mode: core's exits keep the v3 Hub's place (hubLifecycle: sign-in carries hub=v3 and the
// page's view, a reload keeps the hash), then initLive() and bootLive() (identity, realm, watchers, 401 / superseded handling);
// a boot that is leaving the page renders nothing; an offline, purge-failed or failed (identity read) boot renders with
// the shell's panel for it (showBootPanel; a failed boot's Try again boots again in place, shell/notices retryBoot).
// Maintenance (web only, never in initLive: the terminal Hub shares it): right after initLive() the Hoody API's 503s
// reach core/maintenance.ts (setMaintenanceHandler) and the status is read once without waiting for it. A boot whose
// identity read was refused with 503 API_MAINTENANCE (or a token session's offline boot, whose key check was) waits for
// that read: when it says ON the boot is 'maintenance'
// (main.tsx draws the maintenance screen alone: the first paint, and no shell query behind it). A lift (ON to OFF) reloads a
// page whose boot did not reach an identity; after a boot that did, the panel just goes away (a page opened as a file
// keeps its in-memory session).
// Both modes end with the passcode gate: after the last await, right before main.tsx renders,
// a tab whose account has a passcode record locks synchronously, the lock host mirrors it onto the body, and the tab
// listens for lock messages. Fixtures mode installs it too (shots and Playwright show the lock screen).
import { bootGate, installLockHost, startLockReceiver } from '@core';
// The fixture boot straight from its (dev-only) file: '@core' is the live barrel in a production build.
import { bootFixtureCore } from '@core/fixture-boot';
import { edgeOfAddress } from '@core/fixtures.edge';
import { setProxyDomain } from '@core/hosts';
import { SAMPLE_START } from '@core/sampleStart';
import { cryptReady } from '@core/cryptStore';
import { bootLive, checkMaintenance, configureLifecycle, initLive, maintenanceError, maintenanceSettled, maintenanceState, maintenanceTrigger, setMaintenanceHandler, setMaintenanceLift } from '@core/shell';
import { hubLifecycle } from '../shell/hubUrl';
import { setLockBootPanel } from '../shell/LockNotices';
import { onBootRetried, showBootPanel } from '../shell/notices';
import { focusShownTitle } from '../shell/pageHost';
import { LATENCY_MS, bootPageOrder, fixtureStore, loadCoreRules } from './fixtures';

export type CoreBoot = 'render' | 'leaving' | 'maintenance';

/** Starts the shared services needed by the interactive app. */
export async function bootCore(pageIds: readonly string[]): Promise<CoreBoot> {
  if (__HUB_FIXTURES__) {
    let shown = fixtureStore.get();
    const boot = async () => {
      const rules = await loadCoreRules(bootPageOrder(pageIds, window.location.hash), shown.state);
      const q = new URLSearchParams(window.location.search);
      const realm = q.get('fxrealm') ?? (SAMPLE_START.joined && !q.get('fx') ? 'all' : null);
      // `?fxshut=six`: access rules stand in front of the sample computers (core/fixtures.edge.ts).
      const edge = edgeOfAddress(window.location.search);
      const t = bootFixtureCore({ rules, keepStorage: true, ...(edge && { edge }), ...(realm && { realm }), ...(q.get('fxcomputer') === 'none' && { target: null }), ...(q.get('fxframed') === '1' && { framed: true }) });
      setProxyDomain('computers.hoody.com'); // as people see it: my-app.<server>.computers.hoody.com
      t.setExtraDelay(LATENCY_MS[shown.latency]);
      return t;
    };
    let transport = await boot();
    await cryptReady(); // saved preferences open before the first render here too
    fixtureStore.subscribe(() => {
      const next = fixtureStore.get();
      if (next.state !== shown.state) {
        shown = next;
        void boot().then((t) => {
          transport = t;
        });
      } else if (next.latency !== shown.latency) {
        shown = next;
        transport.setExtraDelay(LATENCY_MS[next.latency]);
      }
    });
    gate();
    return 'render';
  }
  return bootLiveCore();
}

/** The live boot (bootCore's live mode; tests call it directly, since a test build has fixtures on). */
export async function bootLiveCore(reload: () => void = () => { window.location.reload(); }): Promise<CoreBoot> {
  configureLifecycle(hubLifecycle);
  initLive();
  // The Hoody API's maintenance: every 503 of its scopes reads the status; the boot's own read is not awaited.
  // Identified: this boot, or a later in-place retry of it (the boot-failed panel's Try again), read the identity.
  let identified = false;
  setMaintenanceLift(() => { if (!identified) reload(); });
  onBootRetried((r) => { if (r.state === 'ready' || r.state === 'banned') identified = true; });
  setMaintenanceHandler(maintenanceTrigger);
  void checkMaintenance();
  const result = await bootLive();
  if (result.state === 'leaving') return 'leaving';
  identified = result.state === 'ready' || result.state === 'banned';
  // Refused for maintenance before any identity: the status read is awaited first. ON: main.tsx draws the maintenance
  // screen alone (no shell, so nothing queries behind it); its lift reloads the page.
  // A token session's key check refused so settles 'offline' and has already started that read: the boot waits for
  // it (never a read of its own, so an offline boot is not slowed) and is 'maintenance' too when it says ON.
  const maint = result.state === 'failed' && maintenanceError(result.error);
  if (maint || result.state === 'offline') {
    await (maint ? checkMaintenance() : maintenanceSettled());
    if (maintenanceState().on) {
      gate();
      return 'maintenance';
    }
  }
  // Saved preferences are encrypted: open them before the first render. Bounded at 2 s on purpose: past it the
  // page renders defaults with status 'loading' (set() refused, so nothing is overwritten) and re-renders once the
  // account opens.
  await cryptReady();
  // Offline and purge-failed boots still render: the shell shows their panel over the app.
  showBootPanel(result);
  setLockBootPanel(result);
  gate();
  return 'render';
}

/** The passcode gate, synchronous after the last await: lock first, then the host mirrors it. */
function gate(): void {
  bootGate();
  installLockHost({ fallbackFocus: focusShownTitle });
  startLockReceiver();
}

