// One computer on the wall: its screen, who it is, and its dock. The kit's row around it keeps focus, keys, selection and
// the row menu; every rule about what may be pressed is the list's own.
import { Meter, RowNote, StatusPill, Tag, TextButton, Tooltip, UpgradeLink, formatDateTime, formatMemory, useRestartGoesOn, useStrings, type Tone } from '@kit';
import { links as billingLinks } from '../../../billing/links';
import { bucket, coresText, projectName, serverLabel, sizeText, usageReadings } from '../../logic';
import { Flag } from '../Flag';
import strings from '../../strings.en.json';
import { AccessLock, RealmChips, StatePill } from '../Bits';
import type { ComputerCardProps } from '../ComputerCard';
import { DefaultBadge } from '../DefaultSwitch';
import { MachineMark } from '../MachineMark';
import { busyKey } from '../ops';
import { sizeBeyondLabel } from '../serverShown';
import { cardUpgrade, upgradeReadings } from '../upgrade';
import { Dock } from './Dock';
import { Screen, programLine, runningNames, useLight, useSince } from './Screen';
import s from './wall.module.css';

const TONE: Record<'busy' | 'pending' | 'failed', Tone> = { busy: 'info', pending: 'warn', failed: 'danger' };

/** `byProject`: the card stands under its project's name, so it says its server in the project's place. `onVersion`: a new
 *  version waits for this computer; opens the question about the restart. */
export function ScreenCard(p: ComputerCardProps & { byProject?: boolean; onVersion?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const c = p.computer;
  const b = bucket(c.status);
  const light = useLight(c, p.op);
  const goesOn = useRestartGoesOn(c.id);
  const word = goesOn && goesOn !== 'back' ? (['busy', t(`op.busy.${goesOn}`)] as const)
    : p.op?.kind === 'busy' ? (['busy', t(busyKey(p.op))] as const)
    : p.op?.kind === 'pending' ? (['pending', t('op.pill.pending')] as const)
    : p.op?.kind === 'failed' || p.op?.kind === 'not_sent' ? (['failed', t('op.pill.failed')] as const) : null;
  const proj = projectName(p.projects, c.project_id);
  const at = serverLabel(c);
  const sz = sizeBeyondLabel(c, p.server).size;
  const size = sizeText(sz, t);
  const sample = p.showUsage && b === 'running' ? p.usage : undefined;
  const readings = sample ? usageReadings(sample) : [];
  const meters = sample ? upgradeReadings(sample).flatMap((r) => (r.id === 'cpu' || r.id === 'mem' ? [r.v] : [])) : [];
  const up = cardUpgrade(p.server, meters);
  const since = useSince(c, light, p.version);
  const names = light === 'on' ? runningNames(p.programs) : [];
  return (
    <article className={s.card} aria-label={c.name} data-light={light}>
      <div className={s.who}>
        <Screen c={c} light={light} programs={p.programs} />
        <div className={s.whoText}>
          <div className={s.nameLine}>
            <MachineMark item={c} />
            <h3 className={s.name} title={c.name}>{c.name}</h3>
            {p.current ? <Tag tip={t('current.tip')}>{t('current.chip')}</Tag> : null}
            {p.isDefault ? <DefaultBadge /> : null}
            <span className={s.corner}>{p.check}{p.menu}</span>
          </div>
          <div className={s.stateLine}>
            {word ? <StatusPill tone={TONE[word[0]]} dot>{word[1]}</StatusPill> : <StatePill computer={c} />}
            {since ? <span className={s.quiet}>{since}</span> : null}
          </div>
          <div className={s.facts} title={size}>
            {sz.cores !== null ? <span>{coresText(sz.cores, sz.kind === 'dedicated' ? 'unknown' : sz.kind, t)}</span> : null}
            {sz.ramGb !== null ? <span>{formatMemory(sz.ramGb)}</span> : null}
            {names.length > 0 ? <bdi className={s.quietName}>{programLine(names)}</bdi> : null}
            {p.onVersion ? <Tooltip content={t('version.one', { name: c.name })}><TextButton onPress={p.onVersion}>{t('version.short')}</TextButton></Tooltip> : null}
          </div>
        </div>
      </div>
      <div className={s.belongs}>
        {p.byProject ? at.place ? <Flag cc={at.cc}><span>{at.place}</span></Flag> : null : proj ? <bdi className={s.quietName}>{proj}</bdi> : null}
        {Array.isArray(c.realm_ids) ? <RealmChips ids={c.realm_ids} realms={p.realms} max={1} plain /> : <span>{t('card.realmUnknown')}</span>}
        <span className={s.lineEnd}><AccessLock computer={c} {...(p.accessWay ? { way: p.accessWay } : {})} {...(p.onAccess ? { onView: p.onAccess } : {})} {...(p.accessLine ? { line: p.accessLine } : {})} /></span>
      </div>
      {p.showUsage ? (
        <div className={s.use} data-card-usage="" title={sample?.at ? t('card.sample', { time: formatDateTime(sample.at) }) : undefined}>
          {readings.length > 0 ? readings.map((r) => (
            <span key={r.id} className={s.useOne}>
              <span>{t(r.id === 'disk' ? 'ov.disk' : `card.use.${r.id}`)}</span>
              {r.v === null || r.text === null ? '—' : <><Meter value={r.v} label={t(`usage.${r.id}`, { pct: r.text })} /><strong>{t('card.use.pct', { pct: r.text })}</strong></>}
            </span>
          )) : <RowNote>{size || '—'}</RowNote>}
          {typeof sample?.processes === 'number' ? <Tag>{t('card.processes', { count: sample.processes })}</Tag> : null}
          {up.available === 'none' ? null : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('ov.upgrade')} />}
        </div>
      ) : null}
      <Dock c={c} caps={p.caps} op={p.op} current={p.current} onAction={p.onAction} />
    </article>
  );
}
