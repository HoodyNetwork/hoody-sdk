// What the card "Where people write to it" says of each way to the Bot, from what the open Bot already read. Pure.
import { waitingOf, type Waiting } from '../../chatFlow';
import type { BotLink, Channel, ChannelKind } from '../../data';
import type { LinkReadyState } from '../LinkReady';

export type Tone = 'on' | 'off' | 'wait' | 'bad' | 'soon';

const STATE: Record<Channel['state'], Tone> = {
  running: 'on',
  starting: 'soon',
  paused: 'off',
  auth_failed: 'bad',
  needs_owner: 'wait',
  degraded: 'wait',
  standby: 'off',
  conflict: 'bad',
  realm_unserved: 'off',
  stopping: 'off',
  stopped: 'off',
};
const RANK: Record<Tone, number> = { bad: 0, wait: 1, soon: 2, on: 2, off: 3 };

export interface AppWay {
  app: Channel;
  tone: Tone;
  /** What it waits for on the person: a press opens the window there. Telegram's privacy is a choice and is not told here. */
  wait: Waiting | undefined;
}

/** The connected apps, the ones with a problem first. */
export function appWays(channels: readonly Channel[], paused: boolean): AppWay[] {
  return channels
    .map((app): AppWay => {
      const wait = waitingOf(app, paused).find((w) => w.kind !== 'privacy');
      const tone = paused ? 'off' : wait?.kind === 'signin' ? 'bad' : wait ? 'wait' : STATE[app.state];
      return { app, tone, wait };
    })
    .sort((a, b) => RANK[a.tone] - RANK[b.tone]);
}

export type AddressSays = 'blocked' | 'moved' | 'unknown' | 'off' | 'visitorsOff' | 'broken' | 'making' | 'noKey' | 'online' | 'on';

const ADDRESS: Record<AddressSays, Tone> = { blocked: 'bad', moved: 'bad', broken: 'bad', unknown: 'off', off: 'off', visitorsOff: 'off', making: 'soon', noKey: 'wait', online: 'on', on: 'on' };

/** How the Bot's own address stands, most serious first. */
export function addressSays(link: BotLink, ready: LinkReadyState['kind'], activeKeys: number): { says: AddressSays; tone: Tone } {
  const says: AddressSays =
    link.status === 'frozen' ? 'blocked'
      : link.status === 'detached' ? 'moved'
        : link.status === 'disabled' || (link.status === 'active' && !link.ownerEnabled) ? 'off'
          : link.status !== 'active' ? 'unknown'
            : !link.visitors ? 'visitorsOff'
              : ready === 'failed' || ready === 'stalled' ? 'broken'
                : link.keysKnown && activeKeys === 0 ? 'noKey'
                  : ready === 'pending' || ready === 'fresh' ? 'making'
                    : ready === 'ready' || ready === 'live' ? 'online' : 'on';
  return { says, tone: ADDRESS[says] };
}

/** The kinds not connected yet, in the Hub's own order. */
export const freeKinds = (all: readonly ChannelKind[], used: readonly ChannelKind[]): ChannelKind[] => all.filter((k) => !used.includes(k));
