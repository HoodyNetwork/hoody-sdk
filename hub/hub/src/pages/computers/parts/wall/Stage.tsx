// The opened computer's first look: its screen with what runs on it, and beside it every way into the computer.
import { SignText, formatElapsed, formatShortDateTime, useStrings } from '@kit';
import { Area } from '@kit/look';
import type { VersionFact } from '@core';
import { usePrograms } from '../../data';
import { bucket, secondsSince } from '../../logic';
import strings from '../../strings.en.json';
import type { OpenOnProps } from '../openUses';
import { Doors } from './Dock';
import { Screen, programLine, runningNames, useLight, useSince } from './Screen';
import s from './wall.module.css';

export function Stage({ version, busy, ...open }: OpenOnProps & { version: VersionFact | undefined; busy: boolean }) {
  const t = useStrings(strings);
  const { c } = open;
  const running = bucket(c.status) === 'running';
  // The Programs tab's own read, the same the work list below makes.
  const programs = usePrograms(c, running);
  const own = useLight(c, undefined);
  const light = busy ? 'wait' : own;
  const since = useSince(c, light, version);
  const upFor = light === 'on' && version?.started ? secondsSince(version.started, Date.now()) : null;
  const exact = version?.started && upFor !== null ? t('ov.runningSince', { time: formatShortDateTime(version.started), duration: formatElapsed(upFor) }) : undefined;
  const names = light === 'on' ? runningNames(programs.data) : [];
  return (
    <Area title={t('uses.title', { name: c.name })} className={s.part ?? ''}>
      <div className={s.stage}>
        <div className={s.seat} data-dark={(light !== 'on' && !since) || undefined}>
          <Screen c={c} large light={light} programs={programs.data} />
          {/* The state itself is said by the page's head. */}
          {since ? <span className={s.quiet} title={exact}>{since}</span> : null}
          {names.length > 0 ? <SignText sign={{ pixel: 'program' }}><bdi>{programLine(names)}</bdi></SignText> : null}
        </div>
        <Doors {...open} />
      </div>
    </Area>
  );
}
