// AI use on a Servers card: the server's five lanes by core's lane rules, the same as Billing's usage table.
// What was not read is never a 0: reading, could not be read, not read (past the read's servers), unavailable for this
// server, and a lane with no reading each say so in words.
import { useLayoutEffect, useRef, useState } from 'react';
import { LANES, laneLevel, laneWords, usageRefusal, type LaneReading } from '@core';
import { Disclosure, Meter, UpgradeLink, cx, useMedia, useStrings } from '@kit';
import { links as billingLinks } from '../../billing/links';
import strings from '../strings.en.json';
import type { ServersAi } from '../types';
import { aiUpgrade, type Upgrade } from './upgrade';
import s from './parts.module.css';
import copy from './servers/Servers.strings.en.json';
import styles from './servers/servers.module.css';

const NONE = (lane: LaneReading['lane']): LaneReading => ({ lane, off: false, pct: null, resets: null });

/** How far `edge` (CSS px) is from the next whole device pixel at `ratio`: on from a left edge, back from a right one
 *  (`back`). An edge within a thousandth of a device pixel of a whole one is on it (float error: 350 x 1.1 is
 *  385.00000000000006, device pixel 385, not 386). Less than one device pixel; 0 on one. */
function toWholeDevicePixel(edge: number, ratio: number, back: boolean): number {
  const at = edge * ratio;
  const near = Math.round(at);
  const whole = Math.abs(at - near) < 1e-3 ? near : back ? Math.floor(at) : Math.ceil(at);
  const d = back ? edge - whole / ratio : whole / ratio - edge;
  return d > 0 ? d : 0;
}

/** Pads the bar's start (`--bar-snap`) so its meter starts on the next whole device pixel: from the left edge, or the
 *  right one on a right-to-left page. Measured on the bar's border box, which the padding does not move. Written only
 *  when it changes. */
function snapBar(el: HTMLElement | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const rtl = getComputedStyle(el).direction === 'rtl';
  const v = `${toWholeDevicePixel(rtl ? r.right : r.left, readRatio(), rtl)}px`;
  if (el.style.getPropertyValue('--bar-snap') !== v) el.style.setProperty('--bar-snap', v);
}

const readRatio = (): number => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);

/** Follows the device pixel ratio: the kit's media hook on a query that matches only the ratio last seen. A change (a
 *  zoom, a move to another screen) makes it stop matching, which renders the caller again; then the ratio seen is the
 *  new one, so the query follows it for the next change. */
function useDeviceRatio(): void {
  const [ratio, setRatio] = useState(readRatio);
  const same = useMedia(`(resolution: ${ratio}dppx)`);
  useLayoutEffect(() => {
    if (!same) setRatio(readRatio());
  }, [same]);
}

/** The meter's blocks are exact only from a whole device pixel (parts.module.css `.aiBar`), and a lane starts wherever
 *  the card grid's tracks put it, which at most widths is between two (three cards in a 1440 row: x 1067.66). So the bar
 *  pads its start by less than one device pixel to put its meter on the next whole one. Measured again whenever where
 *  the bar starts can change:
 *  - after every render of the lane: a card a search or a new order moves at the same size renders its lanes again, and
 *    so does a change of device pixel ratio (useDeviceRatio);
 *  - when the bar's box changes size without a render (the lanes open, the card's track changes): a size observer.
 *  `drawn`: the lane draws a bar now (a lane with no reading draws words instead). */
function useWholePixelStart(drawn: boolean) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useDeviceRatio();
  useLayoutEffect(() => snapBar(ref.current));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // The border box: the snap is padding inside it, so a snap never calls the observer again.
    const ro = new ResizeObserver(() => snapBar(el));
    ro.observe(el, { box: 'border-box' });
    return () => ro.disconnect();
  }, [drawn]);
  return ref;
}

function Lane({ l }: { l: LaneReading }) {
  const t = useStrings(strings);
  const bar = useWholePixelStart(!(l.off || l.pct === null));
  const w = laneWords(l);
  const words = t(w.k, w.v);
  const name = t(`aiu.lane.${l.lane}`);
  const title = t('aiu.laneTitle', { name, words });
  const level = laneLevel(l.pct);
  return (
    <li className={s.aiLane} title={title}>
      <span className={s.aiName}>{name}</span>
      {l.off || l.pct === null ? (
        <span className={cx(s.faint, s.aiWords)}>{words}</span>
      ) : (
        <>
          <span className={s.aiPct}>{t('aiu.pct', { pct: l.pct })}</span>
          <span ref={bar} className={s.aiBar} data-meter-lane="">
            <Meter value={l.pct} label={title} tone={level === 'full' ? 'danger' : level === 'high' ? 'warn' : 'neutral'} size="fill" />
          </span>
        </>
      )}
    </li>
  );
}

export interface AiRead { data: ServersAi | undefined; error: unknown }

/** The server's window, AI use in a few words: the busiest of its allowances, never an average or a guessed total. */
export function useAiBrief(id: string, read: AiRead | undefined): string | null {
  const t = useStrings(strings);
  const local = useStrings(copy);
  if (!read || (!read.data && !read.error)) return null;
  const row = read.error ? undefined : read.data?.byId[id];
  const peak = row?.ok ? row.lanes.reduce<LaneReading | null>((high, l) => (!l.off && l.pct !== null && l.pct > (high?.pct ?? -1) ? l : high), null) : null;
  return peak && peak.pct !== null ? local('peak', { lane: t(`aiu.lane.${peak.lane}`), pct: peak.pct }) : t('aiu.unknown');
}

/** The server's window, AI use: its five allowances, why one or all of them have no reading, and more AI once one is nearly used up. */
export function ServerAiInside({ id, read }: { id: string; read: AiRead }) {
  const t = useStrings(strings);
  // A failed read wins over an older answer the query still holds: never an old reading shown as current.
  const row = read.error ? undefined : read.data?.byId[id];
  if (!row?.ok) {
    const why = read.error ? usageRefusal((read.error as { kind?: string } | null)?.kind)
      : !read.data ? 'srv.ai.loading' : row ? 'srv.ai.unavailable' : read.data.truncated ? 'srv.ai.notReadMore' : 'srv.ai.notRead';
    return <p className={s.help}>{t(why)}</p>;
  }
  const up = aiUpgrade(row.lanes);
  return (
    <>
      <ul className={s.aiLanes}>{LANES.map((l) => <Lane key={l} l={row.lanes.find((x) => x.lane === l) ?? NONE(l)} />)}</ul>
      {up && up.available !== 'none' ? <div><UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgradeAi')} /></div> : null}
    </>
  );
}

/** The card footer: `read` is the servers' AI usage read (only made while cards show). `room`: the card's room upgrade
 *  (Get more room), drawn in the footer's last cell; while it shows, no AI one is added (one per card). */
export function ServerAiFoot({ id, read, room }: { id: string; read: { data: ServersAi | undefined; error: unknown }; room?: Upgrade }) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const roomShown = !!room && room.available !== 'none';
  const roomLink = roomShown ? (
    <span className={s.aiUp}>
      <UpgradeLink available={room.available} prominence={room.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />
    </span>
  ) : null;
  const say = (line: string, busy = false) => (
    <div className={styles.allowance} aria-busy={busy || undefined}>
      <span className={styles.reading}>{line}</span>
      {roomLink}
    </div>
  );
  // A failed read wins over an older answer the query still holds: never an old reading shown as current.
  if (read.error) return say(t(usageRefusal((read.error as { kind?: string } | null)?.kind)));
  if (!read.data) return say(t('srv.ai.loading'), true);
  const row = read.data.byId[id];
  if (!row) return say(t(read.data.truncated ? 'srv.ai.notReadMore' : 'srv.ai.notRead'));
  if (!row.ok) return say(t('srv.ai.unavailable'));
  const up = roomShown ? null : aiUpgrade(row.lanes);
  // These are separate allowances. Show the busiest reported lane, never an average or a guessed total.
  const peak = row.lanes.reduce<LaneReading | null>((high, lane) =>
    !lane.off && lane.pct !== null && lane.pct > (high?.pct ?? -1) ? lane : high, null);
  const summary = peak && peak.pct !== null
    ? local('peak', { lane: t(`aiu.lane.${peak.lane}`), pct: peak.pct })
    : t('aiu.unknown');
  return (
    <div className={styles.allowance}>
      <Disclosure title={t('srv.col.ai')} description={summary} heading={false}>
        <ul className={s.aiLanes}>
          {LANES.map((l) => (
            <Lane key={l} l={row.lanes.find((x) => x.lane === l) ?? NONE(l)} />
          ))}
        </ul>
      </Disclosure>
      {up && up.available !== 'none' ? (
        <span className={s.aiUp}>
          <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgradeAi')} />
        </span>
      ) : (
        roomLink
      )}
    </div>
  );
}
