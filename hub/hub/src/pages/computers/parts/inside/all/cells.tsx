// The List's cells: one line each, and each says something only a real computer can say.
// What a row reads by itself (its programs, its snapshots) is read once, when the row first comes into sight.
import { Link, Meter, When, useRestartGoesOn, useStrings } from '@kit';
import { computerBeingMade, type BotActivity, type VersionFact } from '@core';
import { Face } from '@kit/chat/Face';
import { Lamp } from '@kit/chat/Lamp';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { links as bots } from '../../../../bots/links';
import { usePrograms, useUsage } from '../../../data';
import { links } from '../../../links';
import { PROGRAM_ATTENTION, bucket, secondsSince, selOf, upText, usageReadings, withoutKit } from '../../../logic';
import { useSnapshots } from '../../../snapshots/data';
import page from '../../../strings.en.json';
import type { Computer, Usage } from '../../../types';
import strings from './strings.en.json';
import s from './list.module.css';

/** How far outside the window counts as in sight (px). */
const NEAR = 120;
/** True from the moment the element was in sight; where nothing can be watched, at once. `grows`: it gets higher once it is seen. What
 *  stands in sight from the start is then known before anything is painted: an observer says it only after its frame, and what grows
 *  pushes away all that is below it. What keeps its height waits for the observer, so the first painting waits for nothing. */
export function useSeen<E extends HTMLElement = HTMLSpanElement>(grows = false): [RefObject<E | null>, boolean] {
  const ref = useRef<E | null>(null);
  const [seen, setSeen] = useState(false);
  useLayoutEffect(() => {
    const at = grows ? ref.current?.getBoundingClientRect() : undefined;
    if (at && at.width > 0 && at.bottom > -NEAR && at.top < window.innerHeight + NEAR) setSeen(true);
  }, [grows]);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const eye = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { rootMargin: `${NEAR}px` });
    eye.observe(el);
    return () => eye.disconnect();
  }, [seen]);
  return [ref, seen];
}

/** Nothing to say here: a quiet line, with the word for a reader. */
function Nothing({ word }: { word: string }) {
  return <span className={s.nothing}><span aria-hidden="true">–</span><span className={s.reader}>{word}</span></span>;
}
const Wait = () => <span className={s.wait} aria-hidden="true" />;

/** The person's own programs that run, by name; one that failed comes first with its lamp. A computer that is off shows its way on. */
export function RunsCell({ c, off }: { c: Computer; off: ReactNode }) {
  const t = useStrings(strings);
  const [ref, seen] = useSeen();
  const goesOn = useRestartGoesOn(c.id);
  const on = bucket(c.status) === 'running' && !c.server_expired && !(goesOn && goesOn !== 'back');
  const read = usePrograms(c, on && seen && !withoutKit(c));
  if (!on) return <span ref={ref} className={s.cell}>{off}</span>;
  const own = (read.data ?? []).filter((p) => !p.system);
  const shown = [...own.filter((p) => PROGRAM_ATTENTION.has(p.state)), ...own.filter((p) => p.state === 'running')];
  const more = shown.length - 2;
  return (
    <span ref={ref} className={s.cell}>
      {read.data ? shown.length ? (
        <Link variant="plain" className={s.cellLink} href={links.programs(selOf(c))}>
          {shown.slice(0, 2).map((p) => <bdi key={p.id} className={s.program}>{PROGRAM_ATTENTION.has(p.state) ? <Lamp state="failed" label={t('run.programFailed')} /> : null}{p.name}</bdi>)}
          {more > 0 ? <bdi className={s.quiet} dir="ltr">+{more}</bdi> : null}
        </Link>
      ) : <Nothing word={t('list.noPrograms')} /> : read.isError || withoutKit(c) ? <Nothing word={t('list.notKnown')} /> : <Wait />}
    </span>
  );
}

/** CPU and memory of a running computer, asked of that one computer once its row is in sight. `all`: one read that has them all. */
export function UsageCell({ c, all }: { c: Computer; all: Record<string, Usage | null> | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const [ref, seen] = useSeen();
  const on = bucket(c.status) === 'running' && !c.server_expired;
  const read = useUsage(c.id, on && seen && !all);
  const sample = all ? all[c.id] : read.data;
  const shown = on && sample ? usageReadings(sample).filter((r) => r.id !== 'disk' && r.v !== null && r.text !== null) : [];
  return (
    <span ref={ref} className={s.usage}>
      {shown.length ? shown.map((r) => <span key={r.id}><span>{tp(`card.use.${r.id === 'mem' ? 'mem' : 'cpu'}`)}</span><Meter value={r.v!} label={tp(`usage.${r.id}`, { pct: r.text! })} /></span>)
        : on && !all && !read.isError && read.data === undefined ? <Wait /> : <Nothing word={t('list.notKnown')} />}
    </span>
  );
}

/** Who works on it: the Bot that waits for the person first. Known only while the computer runs. */
export function BotsCell({ c, here }: { c: Computer; here: BotActivity | undefined }) {
  const t = useStrings(strings);
  if (bucket(c.status) !== 'running') return <Nothing word={t('list.notKnown')} />;
  if (here?.state === 'loading') return <Wait />;
  if (!here || here.state === 'failed') return <Nothing word={t('list.notKnown')} />;
  const all = [...here.bots].sort((a, b) => Number(b.waits) - Number(a.waits) || (b.at ?? 0) - (a.at ?? 0));
  const first = all[0];
  if (!first) return <Nothing word={t('list.noBots')} />;
  return (
    <span className={s.cell}><Link variant="plain" className={s.cellLink} href={all.length > 1 ? bots.byComputer(c.id) : bots.item(first.key)}>
      <Face kind="bot" name={first.name} {...(first.waits ? { state: 'needs' as const } : {})} />
      <bdi className={s.cut}>{first.name}</bdi>
      {all.length > 1 ? <bdi className={s.quiet} dir="ltr">+{all.length - 1}</bdi> : null}
      {first.waits ? <span className={s.reader}>{t('run.waits')}</span> : null}
    </Link></span>
  );
}

export function AddressesCell({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const n = c.proxy_domains_count;
  if (typeof n !== 'number' || n === 0) return <Nothing word={t('list.noAddresses')} />;
  return <Link variant="plain" className={s.cellLink} href={links.aliases(selOf(c))} aria-label={t('list.addresses', { count: n })}>{n}</Link>;
}

/** When the newest snapshot was taken. */
export function SnapshotCell({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const [ref, seen] = useSeen();
  // One that is just being made has none yet to speak of.
  const made = computerBeingMade(c.status);
  const read = useSnapshots(c.id, seen && !made && !c.server_expired);
  const newest = read.data?.items.find((x) => x.createdAt);
  return (
    <span ref={ref} className={s.cell}>
      {read.data?.listed ? newest ? (
        <Link variant="plain" className={s.cellLink} href={`${links.item(selOf(c))}&tab=backups`}><When at={newest.createdAt} /></Link>
      ) : <span className={s.quiet}>{t('list.never')}</span> : read.isError || made || c.server_expired ? <Nothing word={t('list.notKnown')} /> : <Wait />}
    </span>
  );
}

/** How long it has been up. */
export function UpCell({ c, version }: { c: Computer; version: VersionFact | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const goesOn = useRestartGoesOn(c.id);
  const seconds = !goesOn && bucket(c.status) === 'running' && version?.started ? secondsSince(version.started, Date.now()) : null;
  return seconds === null ? <Nothing word={t('list.notKnown')} /> : <span className={s.num}>{upText(seconds, tp)}</span>;
}
