// About how long a task still takes, as words that say on a press or a hover where they come from. The host puts them where its line
// has room; with nothing known well enough it draws nothing, and the host's running time stands alone.
import { InfoTip } from '../../overlays/Overlays';
import { useStrings } from '../../strings';
import strings from './LiveStatus.strings.en.json';
import type { LiveTimes } from './useLiveStatus';

export interface LiveTimeProps {
  /** useLiveStatus(…)?.eta */
  eta: LiveTimes | null | undefined;
}

/** The time left of a live status in words, with where it comes from behind a press or a hover. */
export function LiveTime({ eta }: LiveTimeProps) {
  const t = useStrings(strings);
  if (!eta?.left) return null;
  return eta.why ? <InfoTip text={eta.why} subject={t('why.subject')}>{eta.left}</InfoTip> : <>{eta.left}</>;
}
