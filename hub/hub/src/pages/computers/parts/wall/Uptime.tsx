// A computer's state and, while it runs, for how long; on hover, focus or press the exact moment it started. Only a start
// time the computer itself reported exactly; without one the state stands alone.
import { InfoTip, formatElapsed, formatMoment, useStrings } from '@kit';
import type { VersionFact } from '@core';
import { useComputerLight } from '@kit/data/ComputerRow.pure';
import type { ReactNode } from 'react';
import { secondsSince, upText } from '../../logic';
import pageStrings from '../../strings.en.json';
import type { Computer } from '../../types';
import s from '../inside/settings/settings.module.css';
import strings from '../inside/settings/strings.en.json';
import { useLight } from './Screen';

export function Uptime({ c, version, children }: { c: Computer; version: VersionFact | undefined; children: ReactNode }) {
  const t = useStrings(strings);
  const page = useStrings(pageStrings);
  const light = useLight(c, undefined);
  const silent = useComputerLight()('running', c.id) === 'silent';
  const up = light === 'on' && version?.started ? secondsSince(version.started, Date.now()) : null;
  if (up === null || !version?.started) return <>{children}</>;
  // Beside "No answer" the time says itself what it counts: "for 9 days" would read as nine days without an answer.
  const words = silent ? page('widget.up', { for: upText(up, page) }) : t('up.for', { duration: formatElapsed(up) });
  return (
    <span className={s.stateFor}>
      {children}
      <InfoTip subject={t('up.about')} text={[{ label: t('up.tip'), value: formatMoment(version.started) }]}>{words}</InfoTip>
    </span>
  );
}
