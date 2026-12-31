// The Chat apps tab's marks: every chat app a Bot can use (CHANNEL_KINDS, the list the Chat apps page and its add flow use),
// the connected ones first, then the ones that can still be set up. Pure: the pane gives it what it has read, and it knows
// which apps are connected from the Bot's row before their states arrive, so a late state changes a dot and never the order.
import type { TabMark, Translate } from '@kit';
import { hubLocale } from '@kit/pure';
import { waitingOf, type Waiting } from './chatFlow';
import { CHANNEL_KINDS, type Channel, type ChannelKind } from './data';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** Names as the Hub's language lists them ("Telegram, Slack", "Telegram、Slack"). */
const listed = (names: readonly string[]): string => new Intl.ListFormat(hubLocale(), { style: 'narrow', type: 'conjunction' }).format(names);

/** What one wait says in the Needs column, on its fix action and in the tab's tooltip. */
export const needWord = (w: Waiting, t: T): string => (w.kind === 'requested' ? t('apps.need.requested', { count: w.count }) : t(`apps.need.${w.kind}`));

/** The kinds in one order for every place that lists them: the connected ones, then the ones that can be set up. */
export function appKinds(connected: readonly ChannelKind[]): { on: ChannelKind[]; free: ChannelKind[] } {
  return { on: CHANNEL_KINDS.filter((k) => connected.includes(k)), free: CHANNEL_KINDS.filter((k) => !connected.includes(k)) };
}

type Dot = NonNullable<TabMark['dot']>;
const RANK: Record<Dot, number> = { danger: 3, warn: 2, still: 0 };
const FAILED: ReadonlySet<Channel['state']> = new Set(['auth_failed', 'conflict']);
const TROUBLE: ReadonlySet<Channel['state']> = new Set(['needs_owner', 'degraded']);
const LIVE: ReadonlySet<Channel['state']> = new Set(['running', 'starting']);

/** One app's dot: failed, needs a look (what the Chat apps page lists under Needs you, or a connection in trouble), stands
 *  still, or none while it runs and asks nothing. */
function dotOf(c: Channel, botPaused: boolean): Dot | undefined {
  if (botPaused) return 'still';
  if (FAILED.has(c.state)) return 'danger';
  // Telegram's privacy mode is a choice, not a fault: the app runs, and only its words tell of it.
  if (TROUBLE.has(c.state) || waitingOf(c).some((w) => w.kind !== 'privacy')) return 'warn';
  return LIVE.has(c.state) ? undefined : 'still';
}

/** The tab's marks and the one sentence that says them. `connected`: the kinds the Bot's row names; `channels`: the apps
 *  themselves once read (then they are the truth); `botPaused`: the Bot has all its chat apps paused. */
export function appMarks(connected: readonly ChannelKind[], channels: readonly Channel[] | undefined, botPaused: boolean, t: T): { items: TabMark[]; says: string } {
  const { on, free } = appKinds(channels ? channels.map((c) => c.kind) : connected);
  const says: string[] = [];
  const used = on.map((kind): TabMark => {
    const name = t(`chan.kind.${kind}`);
    // Two connections of one app are one mark: the one that needs the person most speaks for it, a running one before a paused one.
    const rank = (c: Channel) => { const d = dotOf(c, botPaused); return d === undefined ? 1 : RANK[d]; };
    const c = channels?.filter((x) => x.kind === kind).reduce((a, b) => (rank(b) > rank(a) ? b : a));
    if (!c) {
      says.push(name);
      return { id: kind, icon: kind, name, state: t('apps.connected') };
    }
    const dot = dotOf(c, botPaused);
    const need = waitingOf(c, botPaused)[0];
    const state = [t(`chan.state.${botPaused ? 'paused' : c.state}`), ...(need && !(need.kind === 'owner' && c.state === 'needs_owner') && need.kind !== 'signin' ? [needWord(need, t)] : [])].join(' · ');
    says.push(dot === undefined && !need ? name : `${name} (${state})`);
    return { id: kind, icon: kind, name, state, ...(dot ? { dot } : {}) };
  });
  const names = listed(free.map((k) => t(`chan.kind.${k}`)));
  return {
    items: [...used, ...free.map((kind): TabMark => ({ id: kind, icon: kind, name: t(`chan.kind.${kind}`), state: t('apps.free'), quiet: true }))],
    says: on.length === 0 ? t('tab.appsFree', { free: names }) : free.length === 0 ? t('tab.appsOn', { on: listed(says) }) : t('tab.appsBoth', { on: listed(says), free: names }),
  };
}
