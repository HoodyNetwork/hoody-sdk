// How a choice of a filter looks, the same in the filter window, under a chip and beside the Filters button: its sign (a drawing, a
// colour, a state, a country) and the facts under its name. Small, because every table loads it, Home too: what only the window or the
// chips beside the button need stands in filterSigns.ts, FilterPicks.tsx and FilterWindow.tsx.
import { computerColor } from '@core';
import { asCode, countryFlag } from '../format';
import type { FilterOption, FilterTone } from './FilterChips.pure';
import s from './FilterFace.module.css';

/** The filters whose choices are states, and the sign of each state the pages know. A choice's own `tone` wins; a state that is not
 *  listed gets none, never a guess. A choice that goes by its finished word gets none either: it would have one in English only. */
const STATES = new Set(['state', 'status', 'sev', 'needs', 'answer']);
const TONES: Readonly<Record<FilterTone, string>> = {
  ok: 'running working active ok on ready live sent resolved completed done success paid approved confirmed verified fulfilled',
  soon: 'starting creating stopping deleting queued submitting deferred pending soon processing getting_ready moving review',
  needs: 'problems attention needs waiting waiting_user yes held look warning warn partially_failed pending_proof',
  bad: 'failing failed error bounced blocked broken lost suspended frozen paused_bounce paused_complaint runfailed createfailed fatal',
  off: 'stopped paused off none idle asleep expired ended deleted detached removed closed cancelled canceled disabled shadowed void refunded',
  wait: 'unknown unsure orphaned',
};
const TONE_OF = new Map((Object.keys(TONES) as FilterTone[]).flatMap((tone) => TONES[tone].split(' ').map((v) => [v, tone] as const)));
const toneOf = (o: FilterOption, kind: string): FilterTone | undefined => o.tone ?? (STATES.has(kind) && o.value !== o.label ? TONE_OF.get(o.value.toLowerCase()) : undefined);

function Flag({ code }: { code: string }) {
  const glyph = countryFlag(asCode(code));
  return glyph ? <span className={s.flag} aria-hidden="true"><span>{glyph}</span></span> : null;
}

/** What stands before a choice's name; nothing for a choice that has no sign. `kind`: the filter's id. */
export function OptionSign({ o, kind }: { o: FilterOption; kind: string }) {
  if (o.mark) return <span className={s.mark} aria-hidden="true">{o.mark}</span>;
  const tone = toneOf(o, kind);
  if (tone) return <span className={s.tone} data-tone={tone} aria-hidden="true" />;
  if (o.color !== undefined) return <span className={s.color} style={{ background: computerColor({ color: o.color }) ?? undefined }} aria-hidden="true" />;
  return o.flag && !o.facts?.length ? <Flag code={o.flag} /> : null;
}
export const hasSign = (o: FilterOption, kind: string): boolean => !!(o.mark || toneOf(o, kind) || o.color !== undefined || (o.flag && !o.facts?.length));

/** The facts under a choice's name: they stand apart by room, the country before the place. */
export function OptionFacts({ o }: { o: FilterOption }) {
  if (!o.facts?.length) return null;
  return <span className={s.facts}>{o.facts.map((x, i) => <span key={x} className={s.fact}>{i === 0 && o.flag ? <Flag code={o.flag} /> : null}<bdi>{x}</bdi></span>)}</span>;
}
