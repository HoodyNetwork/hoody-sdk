// SlimLimit: what is used of the plan's limit, in the message box. With room the kit's own chip says it in full ("5-hour window 92%,
// resets 16:40"); in a narrow box only the figure and the time stand ("92% · 16:40", the full words in the tooltip and for screen
// readers). A narrow box shows nothing without a figure: the card behind the title still says when the window resets.
// `useLimitOut`: the limit is used up, and until when; the host says it over the box with the way on.
import { useEffect, useState } from 'react';
import { useStrings } from '../../strings';
import { RateLimitChip, rateLimitResetText, rateLimitText } from '../RateLimitChip';
import { rateLimitBand, rateLimitBlocked, rateLimitNextChange, rateLimitPercent, rateLimitViewAt, type RateLimitReading, type RateLimitView } from '../rateLimit';
import chipStrings from '../RateLimitChip.strings.en.json';
import strings from './slim.strings.en.json';
import s from './slim.module.css';

/** The reading as it stands now; looks again when a window resets. */
export function useLimitView(reading: RateLimitReading | null): RateLimitView | null {
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const next = rateLimitNextChange(reading, Date.now());
    if (next === null) return;
    const id = setTimeout(() => setWake((n) => n + 1), Math.min(2147483647, Math.max(0, next - Date.now()) + 50));
    return () => clearTimeout(id);
  }, [reading, wake]);
  return rateLimitViewAt(reading, Date.now());
}

/** null: work is not refused. Else the time it goes on ('' when the agent named none). */
export function useLimitOut(reading: RateLimitReading | null): string | null {
  const v = useLimitView(reading);
  return v && rateLimitBlocked(v) ? rateLimitResetText(v.governing.resetsAt, Date.now()) : null;
}

export function SlimLimit({ reading }: { reading: RateLimitReading }) {
  const t = useStrings(strings);
  const ct = useStrings(chipStrings);
  const v = useLimitView(reading);
  if (!v) return null;
  const now = Date.now();
  const at = rateLimitResetText(v.governing.resetsAt, now);
  const percent = String(rateLimitPercent(v.governing));
  const full = rateLimitText(ct, v, now);
  return (
    <>
      <span className={s.limitFull}><RateLimitChip reading={reading} /></span>
      {v.governing.hasUtilization && !rateLimitBlocked(v) && (
        <span className={s.limitShort} data-band={rateLimitBand(v)} role="img" aria-label={full} title={full}>
          {t('limit.shortPercent', { percent })}{at && <span className={s.limitAt}>{t('limit.shortAt', { at })}</span>}
        </span>
      )}
    </>
  );
}
