// botWatch.ts: which open Hub tab goes on asking about waiting Bots while it is hidden, so the Bot alert
// (botAlert.ts) can come while the person is elsewhere, and the open tabs together ask as one.
//
// Contract:
//   - startBotWatch(name, d) runs until the function it returns is called. One Web Lock per account and realm (`name`,
//     watchName) decides: a shown tab holds it shared (it reads its lists anyway), the hidden tab that watches holds it
//     exclusively. So one hidden tab watches at most, and none for longer than a moment while any Hub tab of that account and
//     realm is shown.
//   - The tab the person left last watches: it knows the Bots made there. Hidden for HIDE_GRACE_MS (switching from one Hub tab
//     to another is no leaving) with no other Hub tab shown, it takes the lock over (steal). A tab that is shown takes it from a
//     hidden one the same way. A tab that lost it waits in line again, and so does a tab never shown yet (opened in the
//     background): it knows nothing, and must not end the watch of one that does.
//   - Tabs of different realms do not know of each other: each realm has its own watch, and one thing is still said once
//     (botAlert.ts, by account).
//   - A tab whose turn comes in line (the one before it closed) was not the last one shown. It begins after TURN_WAIT_MS, so the
//     tab just left takes over first, and says 'behind': what it knows may be old.
//   - d.onChange('seen' | 'behind') when this tab starts to watch, d.onChange(false) when it ends (shown, stopped, alerts off).
//   - Alerts off: a hidden tab neither watches nor waits for its turn; asked again when its turn comes. Switched off or on
//     in another tab (a storage event), it ends or begins at once, 'behind' (that tab was shown after it). Ended without such an
//     event (the browser's permission taken back, an alert that could not be shown), it ends within CHECK_MS.
//   - A host whose locks cannot be asked (no query) says nothing of a shown tab: a hidden one may then watch beside it. Every
//     browser with navigator.locks can be asked.
//   - Without navigator.locks each hidden tab watches for itself; what was already said is still said once (botAlert.ts).
//   - otherHubShown(name): another Hub tab of that account and realm is shown now (asked by a hidden tab only).
import { hostEnv, type HostLocks } from '@core/host-env';

export const HIDE_GRACE_MS = 3_000;
export const TURN_WAIT_MS = 2 * HIDE_GRACE_MS;
/** How long a shown tab waits for its place before it ends a hidden tab's watch. */
export const TAKE_WAIT_MS = 250;
/** How often a tab that watches looks whether alerts are still on. */
export const CHECK_MS = 60_000;

/** 'seen': no other Hub tab was shown after this one. 'behind': one may have been. */
export type Watching = false | 'seen' | 'behind';

export interface BotWatchDeps {
  alertsOn: () => boolean;
  onChange: (watching: Watching) => void;
}

export const watchName = (account: string, realm: string): string => `hub-bot-watch:${account}:${realm}`;

/** The modes in which tabs hold, or wait for, the watch; empty when nothing says so (no lock API, no answer). */
async function modesOf(locks: HostLocks | null, name: string, waiting: boolean): Promise<(string | undefined)[]> {
  try {
    const q = await locks?.query?.();
    return [...(q?.held ?? []), ...(waiting ? q?.pending ?? [] : [])].filter((l) => l.name === name).map((l) => l.mode);
  } catch {
    return [];
  }
}

/** True when a shown Hub tab holds, or waits for, the watch. */
export async function otherHubShown(name: string): Promise<boolean> {
  return (await modesOf(hostEnv().locks, name, true)).includes('shared');
}

/** Follows the page's visibility and says when this tab is the one that watches (see the contract). */
export function startBotWatch(name: string, d: BotWatchDeps): () => void {
  const env = hostEnv();
  // One turn of holding or asking for the lock: `end` lets go of it, granted or not.
  interface Turn { end: () => void }
  let turn: Turn | null = null;
  let watching: Watching = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wasShown = false;

  const say = (now: Watching): void => {
    if (watching === now) return;
    watching = now;
    d.onChange(now);
    if (now) after(CHECK_MS, check);
  };
  // No event tells that the browser's permission was taken back, or that this tab's own alert could not be shown.
  const check = (): void => { if (d.alertsOn()) after(CHECK_MS, check); else drop(); };
  const drop = (): void => {
    clearTimeout(timer);
    timer = undefined;
    turn?.end();
    turn = null;
    say(false);
  };
  const after = (ms: number, fn: () => void): void => {
    timer = setTimeout(() => { timer = undefined; fn(); }, ms);
  };
  /** Asks for the lock as a new turn; `granted` runs when it is this tab's, unless the turn ended before. */
  const ask = (o: { mode: 'shared' | 'exclusive'; steal?: true }, granted: () => void): void => {
    // A stealing request takes no signal (Web Locks); it is granted at once.
    const ctl = o.steal ? null : new AbortController();
    let release: (() => void) | undefined;
    let had = false;
    const mine: Turn = { end: () => { ctl?.abort(); release?.(); } };
    turn = mine;
    const held = (): Promise<void> | undefined => {
      if (turn !== mine) return undefined; // ended between the grant and this call
      had = true;
      granted();
      return turn === mine ? new Promise<void>((r) => { release = r; }) : undefined;
    };
    // Taken over by another tab: in line again, also when it was taken between the grant and held(). This tab's own abort
    // (drop) never counts as that: its rejection comes later, when `turn` is no longer this one. A request that was refused is
    // not repeated.
    const lost = (e: unknown): void => {
      if (turn !== mine || (!had && (e as { name?: unknown } | null)?.name !== 'AbortError')) return;
      const again = (): void => {
        if (env.visible()) shown();
        else if (d.alertsOn()) queue();
      };
      drop();
      if (had) again(); else after(TAKE_WAIT_MS, again);
    };
    try {
      env.locks?.request(name, ctl ? { ...o, signal: ctl.signal } : o, held).catch(lost);
    } catch {
      /* no lock: this tab does not watch */
    }
  };
  /** Waits in line for the watch. */
  function queue(): void {
    ask({ mode: 'exclusive' }, () => {
      if (!d.alertsOn()) return drop(); // switched off meanwhile: the next hidden tab has it
      after(TURN_WAIT_MS, () => void begin());
    });
  }
  async function begin(): Promise<void> {
    const mine = turn;
    if (!d.alertsOn()) return drop();
    const beside = await otherShown();
    if (turn !== mine) return;
    if (!beside) return say('behind');
    // A shown tab waits behind this one: let it have the lock.
    drop();
    queue();
  }
  const otherShown = async (): Promise<boolean> => (await modesOf(env.locks, name, true)).includes('shared');

  function shown(): void {
    wasShown = true;
    drop();
    let granted = false;
    ask({ mode: 'shared' }, () => { granted = true; });
    const mine = turn;
    // Not granted by then: a hidden tab watches. It ends: its lock is taken and given back at once, and the shared request is
    // next in line. Never asked right away: this tab's own watch, just being given back, would look like another tab's, and
    // taking it over would rob this very request, again and again.
    after(TAKE_WAIT_MS, () => {
      if (granted) return;
      void modesOf(env.locks, name, false).then((modes) => {
        if (turn !== mine || granted || !modes.includes('exclusive')) return;
        env.locks?.request(name, { mode: 'exclusive', steal: true }, () => undefined).catch(() => undefined);
      }).catch(() => undefined);
    });
  }
  function hidden(): void {
    drop();
    // Off: nothing to wait for, and choice() sees at once that another tab switched them on.
    if (d.alertsOn()) after(HIDE_GRACE_MS, () => void leave());
  }
  async function leave(): Promise<void> {
    if (!d.alertsOn()) return;
    if (!env.locks) return say(wasShown ? 'seen' : 'behind');
    const mine: Turn = { end: () => undefined };
    turn = mine;
    const beside = await otherShown();
    if (turn !== mine) return;
    if (beside || !wasShown) queue();
    else ask({ mode: 'exclusive', steal: true }, () => say('seen'));
  }
  const sync = (): void => { if (env.visible()) shown(); else hidden(); };
  // Another tab wrote storage: the alert choice may be the other way now.
  const choice = (): void => {
    if (env.visible()) return;
    const on = d.alertsOn();
    if (!on) drop();
    else if (!turn && !watching && timer === undefined) {
      wasShown = false; // the tab that switched them on was shown after this one
      hidden();
    }
  };

  const offs = [env.onVisibilityChange(sync), env.onExternalChange(choice)];
  sync();
  return () => {
    for (const off of offs) off();
    drop();
  };
}
