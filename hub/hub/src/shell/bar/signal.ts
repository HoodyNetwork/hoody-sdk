// The signal of the chosen computer's server, for the bar, its list and the phone's sheet: one watch for all of them (core/signal.ts).
import { useCallback, useSyncExternalStore } from 'react';
import { askAnew, askSignal, countriesFar, countryKnown, signalAddress, useMyAddress, watchSignal, type Signal, type SignalBars } from '@core';
import { ipDetailsFrom } from '@kit/data/ipDetails';
import { asCode } from '@kit/format';
import { placeLine } from '@kit/purchase/placeWords';
import { shownStateOf, useShellData, type ShellComputer } from '../context';

const NONE: Signal = { kind: 'none' };
/** `server`: its address and its kind, for a free one is slow sooner. `ip`: the address it saw this browser come from. */
let now: { server: string; shown: Signal; ip: string } = { server: '', shown: NONE, ip: '' };
let end: (() => void) | undefined;
const listeners = new Set<() => void>();

function begin(server: string, address: string, free: boolean) {
  end?.();
  now = { server, shown: NONE, ip: '' };
  let ip = '', line = 0;
  const on = watchSignal({
    ask: async () => {
      const mine = line, got = await askSignal(address), was = ip;
      // One that was still out when the connection changed says nothing about the new one.
      if (mine !== line) return 'busy';
      if (got.ip) ip = got.ip;
      // The figure and the place belong to the address they were measured from.
      if (was && ip !== was) { line += 1; askAnew(); on.moved(); }
      return got.sample;
    },
    free, inSight: () => document.visibilityState === 'visible',
    onChange: (shown) => { now = { server, shown, ip }; for (const tell of [...listeners]) tell(); },
  });
  document.addEventListener('visibilitychange', on.sight);
  // Gone or back: the figure belongs to the connection it was measured on.
  const network = () => { ip = ''; line += 1; askAnew(); on.network(); };
  for (const line of ['online', 'offline']) window.addEventListener(line, network);
  end = () => {
    line += 1;
    on.stop();
    document.removeEventListener('visibilitychange', on.sight);
    for (const line of ['online', 'offline']) window.removeEventListener(line, network);
  };
}

function listen(server: string, address: string, free: boolean, tell: () => void) {
  listeners.add(tell);
  if (now.server !== server) begin(server, address, free);
  return () => {
    listeners.delete(tell);
    if (listeners.size) return;
    end?.();
    end = undefined;
    now = { server: '', shown: NONE, ip: '' };
  };
}

/** One end of the line: its city, else its country, '' where nothing is known. */
export interface SignalEnd { place: string; country: string | undefined }
/** `known`: the country of both is. `same`: both ends are in one country; `far`: in two that lie far apart; both false while one is not known. `vpn`: the line comes out at a VPN or a data centre. */
export interface ServerSignal { bars: SignalBars; ms: number; you: SignalEnd; there: SignalEnd; known: boolean; same: boolean; far: boolean; free: boolean; vpn: boolean }
const codeOf = (code: string | undefined): string | undefined => { const c = asCode(code); return typeof c === 'string' && c ? c.toUpperCase() : undefined; };

/** The signal of `c` while it is the chosen computer, runs and was measured; undefined for every other. `near`: the pointer or the focus is at
 *  the button: only then is asked where this browser is. */
export function useServerSignal(c: ShellComputer | undefined, near = false): ServerSignal | undefined {
  const chosen = useShellData().computerId;
  const address = c && c.id === chosen && shownStateOf(c) === 'running' ? signalAddress(c.target?.container.server_name ?? '') : '';
  const free = c?.serverFacts?.kind === 'free';
  const key = address && `${address} ${free ? 'free' : 'paid'}`;
  const subscribe = useCallback((tell: () => void) => (key ? listen(key, address, free, tell) : () => undefined), [key, address, free]);
  const shown = useSyncExternalStore(subscribe, () => (key && now.server === key ? now.shown : NONE));
  const measured = !!key && shown.kind === 'step';
  const me = ipDetailsFrom(useMyAddress(measured && near, measured ? now.ip : ''));
  if (!c || shown.kind !== 'step') return undefined;
  const city = c.server?.city ?? c.place?.split(',')[0] ?? '';
  const you: SignalEnd = { place: me?.city ?? placeLine({ country: me?.country }), country: codeOf(me?.country) };
  const there: SignalEnd = { place: city, country: codeOf(c.flag) };
  const known = countryKnown(you.country) && countryKnown(there.country);
  return {
    bars: shown.bars, ms: shown.ms, you, there, known, same: known && you.country === there.country, far: countriesFar(you.country, there.country),
    free, vpn: !!(me?.anonymous || me?.hosting),
  };
}
