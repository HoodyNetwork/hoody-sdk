// What a card says and offers while its computer is off or has failed: since when, why where that is known, what ran on it as far as
// this tab has seen it, and the ways on: start it again, its log, a question to an agent.
//   - Nothing here asks the computer. Since when comes from the account's own history of it (its owner alone may read that).
//   - What ran before is the last answer this tab has, with its time; without one nothing is said.
import { PixelSign, TextButton, When, askOn, useGo, usePageLink, useStrings } from '@kit';
import { openAskDock } from '@kit/ask';
import { hostEnv } from '@core';
import { links as logs } from '../../../../../logs/links';
import { useProgramsBefore } from '../../../../data';
import { bucket, failureOf, selOf } from '../../../../logic';
import page from '../../../../strings.en.json';
import { useEvents } from '../../overview/events';
import type { Known } from './bits';
import strings from './strings.en.json';
import b from './bits.module.css';

/** It is down and nobody is bringing it up at the moment. */
export const isDown = (k: Known): boolean => k.light !== 'on' && k.light !== 'wait';

/** When it went down, for the line beside its state. */
export function DownSince({ k }: { k: Known }) {
  const { c } = k.p;
  const down = isDown(k) && k.seen;
  const { list } = useEvents(down ? c.id : '', String(c.status ?? ''));
  const last = down ? list?.[0] : undefined;
  // Only the event that is the state shown now: another one would give a wrong time.
  return last && last.kind === bucket(c.status) ? <span><When at={last.at} live="past" /></span> : null;
}

/** Why it failed, where the server gave a reason; else where to look. */
export function useDownWhy(k: Known): string | null {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const { c } = k.p;
  if (!isDown(k) || c.server_expired || bucket(c.status) !== 'failed') return null;
  const code = failureOf(c);
  return code ? tp(`ov.failed.${code}`) : t('down.noReason');
}

/** What ran on it when this tab last read it. */
export function RanBefore({ k, className }: { k: Known; className?: string | undefined }) {
  const t = useStrings(strings);
  const before = useProgramsBefore(k.p.c);
  const names = isDown(k) ? (before?.programs ?? []).filter((p) => !p.system && p.state === 'running').map((p) => p.name) : [];
  if (!before || names.length === 0) return null;
  const more = names.length - 3;
  return (
    <p className={className}>
      <strong>{t('down.before')}</strong> <bdi>{names.slice(0, 3).join(', ')}</bdi>{more > 0 ? ` ${t('more', { count: more })}` : null} <span><When at={before.at} live="past" /></span>
    </p>
  );
}

/** Its log and a question about it, beside the button that brings it back. */
export function DownWays({ k }: { k: Known }) {
  const t = useStrings(strings);
  const go = useGo();
  const log = usePageLink('logs');
  const { c, current } = k.p;
  if (!isDown(k) || k.picking) return null;
  const failed = bucket(c.status) === 'failed';
  return (
    <div className={b.ways}>
      {log?.kind === 'hub' ? <TextButton literal className={b.way} aria-label={t('down.logOf', { name: c.name })} onPress={() => go(logs.computer(selOf(c)))}><PixelSign name="logs" size={16} /><span>{t('down.log')}</span></TextButton> : null}
      {/* The agent asked lives on the computer in use: that one cannot answer while it is the one that is down. */}
      {!current && askOn() && hostEnv().browserPage === true ? <TextButton literal className={b.way} aria-label={t('down.askOf', { name: c.name })} onPress={() => openAskDock({ text: t(failed ? 'down.ask.failed' : 'down.ask.off', { name: c.name }), source: c.name })}><PixelSign name="chat" size={16} /><span>{t('ask')}</span></TextButton> : null}
    </div>
  );
}
