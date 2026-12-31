// One computer's screen: lit in the computer's own colour while it runs, dark while it is off, one lamp for its state. Small
// on the wall, larger on the opened computer; each program of the person's own that runs is a window on it.
import { Wallpaper, hubLocale, useRestartGoesOn, useStrings } from '@kit';
import { type VersionFact, computerBeingMade, computerColor } from '@core';
import type { CSSProperties } from 'react';
import { bucket, secondsSince, upText } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Program } from '../../types';
import type { OpState } from '../ops';
import s from './wall.module.css';

export type Light = 'on' | 'off' | 'wait' | 'bad';

/** What the screen shows: the change that is out first, then the computer's own state. */
export function useLight(c: Computer, op: OpState | undefined): Light {
  const goesOn = useRestartGoesOn(c.id);
  // Only a change under way. One that was refused, or never answered, leaves the computer as its row says; its band says the rest.
  if ((goesOn && goesOn !== 'back') || op?.kind === 'busy') return 'wait';
  const b = bucket(c.status);
  if (c.server_expired || b === 'failed') return 'bad';
  return b === 'running' ? 'on' : b === 'starting' ? 'wait' : 'off';
}

/** The programs of the person's own that ran at the last reading. */
export const runningNames = (programs: readonly Program[] | undefined): string[] => programs?.filter((p) => !p.system && p.state === 'running').map((p) => p.name) ?? [];

/** The words beside the state: how long it is up, or what is being done. */
export function useSince(c: Computer, light: Light, version: VersionFact | undefined): string | null {
  const t = useStrings(strings);
  const up = light === 'on' && version?.started ? secondsSince(version.started, Date.now()) : null;
  if (up !== null) return t('widget.up', { for: upText(up, t) });
  if (light === 'wait' && bucket(c.status) === 'starting') return t(computerBeingMade(c.status) ? 'making.note' : 'state.starting.note');
  return null;
}

/** The programs in one line, three at most. */
export const programLine = (names: readonly string[]): string => new Intl.ListFormat(hubLocale(), { style: 'short', type: 'unit' }).format(names.slice(0, 3));

export function Screen({ c, light, programs, large }: { c: Computer; light: Light; programs?: readonly Program[] | undefined; large?: boolean }) {
  const names = light === 'on' ? runningNames(programs) : [];
  const colour = computerColor(c);
  return (
    <div className={s.monitor} data-light={light} data-large={large || undefined} style={colour ? ({ '--own': colour } as CSSProperties) : undefined}>
      <div className={s.glass}>
        {light === 'on' ? null : <Wallpaper tone={light === 'wait' ? 'under' : 'off'} />}
        {names.slice(0, 3).map((n) => <i key={n} className={s.pane} aria-hidden="true" />)}
      </div>
      <span className={s.lamp} aria-hidden="true" />
    </div>
  );
}
