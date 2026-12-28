// One computer in the Computers cards view: a head (colour, name, state), a body (realms, location, size,
// usage) and a footer (access, the one start button its state offers, the row menu), inside the kit CutFrame (a 1 px
// frame with a slanted bottom-right corner). Look only: the data, the actions and their labels are the table row's.
// The kit row around it (DataTable cardRender) keeps focus, keys, selection and the row menu, and hands this card its
// checkbox and menu cells.
import { Button, ReasonButton, CutFrame, formatDateTime, formatMemory, hubLocale, Row, Meter, SrOnly, StatusPill, Tag, UpgradeLink, useStrings, type Tone } from '@kit';
import { computerBeingMade } from '@core';
import type { ReactNode } from 'react';
import { links as billingLinks } from '../../billing/links';
import { allowedOps, allows, bucket, projectName, secondsSince, serverLabel, upText, usageReadings, type Caps } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Program, Project, Realm, Server, Usage } from '../types';
import { AccessLock, Flag, MoreRealms, RealmDot, StatePill } from './Bits';
import type { ComputerAction } from './menu';
import type { OpState } from './ops';
import { cardUpgrade, upgradeReadings } from './upgrade';
import { DefaultBadge } from './DefaultSwitch';
import s from './ComputerCard.module.css';
import { MachineMark } from './MachineMark';
import { programUrl } from '../urls';
import { serverNameOf, sizeBeyondLabel } from './serverShown';

export interface ComputerCardProps {
  computer: Computer;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  caps: Caps;
  current: boolean;
  /** The owner's own live default: the Default badge beside Current. */
  isDefault?: boolean;
  op: OpState | undefined;
  /** The Show usage switch: undefined while it is off (no usage block then); a computer without a reading shows dashes. */
  usage: Usage | null | undefined;
  showUsage: boolean;
  programs?: readonly Program[];
  /** The computer's server in the servers list (its near/full upgrade); undefined while unknown, and then none. */
  server?: Server;
  /** The access popover's "View access rules": opens the access drawer; absent when this session may not see the rules. */
  onAccess?: () => void;
  /** The rules in one line, for the same popover (AccessLock's `line`). */
  accessLine?: string;
  onAction: (c: Computer, a: ComputerAction) => void;
  /** The kit row's own pieces: its selection checkbox and its row menu (Row actions). */
  check: ReactNode;
  menu: ReactNode;
}

/** A memory size in GB as the shared formatMemory reads it ("1.5 TB"), split into the tile's number and unit. */
function storageParts(gb: number | null): { value: string; unit: string } {
  if (gb === null) return { value: '', unit: '' };
  const text = formatMemory(gb);
  const at = text.search(/\s\S*$/);
  return at < 0 ? { value: text, unit: '' } : { value: text.slice(0, at), unit: text.slice(at + 1) };
}

/** One fact of a server on its own piece of line, and the dot after it when another follows: a line ends after the dot. */
function Fact({ more, children }: { more: boolean; children: ReactNode }) {
  return <><span className={s.fact}>{children}{more ? ' ·' : null}</span>{more ? ' ' : null}</>;
}

/** A server's label, whole: one made of facts ("Plus · Detroit · 3 vCPU · 6 GB") breaks between them only. A name of one
 *  piece breaks where it must, since a saved one can be longer than the card. */
function facts(label: string): ReactNode {
  const parts = label.split(' · ');
  return parts.length === 1 ? label : parts.map((fact, i) => <Fact key={i} more={i < parts.length - 1}>{fact}</Fact>);
}

/** Match a change's outcome to its kit tone. */
const CARD_TONE: Record<'fail' | 'info' | 'warn', Tone> = { fail: 'danger', info: 'info', warn: 'warn' };

/** Open this computer’s terminal with the same checks as the action menu. */
export function OpenTerminal({ computer, onAction }: Pick<ComputerCardProps, 'computer' | 'onAction'>) {
  const t = useStrings(strings);
  return (
    <Button size="sm" variant="secondary" iconEnd="external" isDisabled={!programUrl(computer, 'terminal')} disabledReason={t('menu.noTerminal')} onPress={() => onAction(computer, 'openTerminal')}>
      {t('menu.openTerminal')}
    </Button>
  );
}

/** Show the computer’s identity, resources and actions in the cards view. */
export function ComputerCard(p: ComputerCardProps) {
  const t = useStrings(strings);
  const c = p.computer;
  const b = bucket(c.status);
  const proj = projectName(p.projects, c.project_id);
  // A change of this computer that is on its way, or failed, is said in place of its state.
  const tag = ((): { tone: 'fail' | 'info' | 'warn'; word: string } | null => {
    if (p.op?.kind === 'busy') return { tone: 'info', word: t(`op.busy.${p.op.op}`) };
    if (p.op?.kind === 'pending') return { tone: 'warn', word: t('op.pill.pending') };
    if (p.op?.kind === 'failed' || p.op?.kind === 'not_sent') return { tone: 'fail', word: t('op.pill.failed') };
    return null;
  })();
  const bad = b === 'failed';
  const held = p.op?.kind === 'busy' || p.op?.kind === 'pending';
  // The one start button the state offers, as the table's Actions column: Restart when failed, Start or Resume when
  // stopped or paused; nothing while a press is held.
  const startOp = held ? undefined : allowedOps(c, p.caps).find((o) => o === 'start' || o === 'resume' || (bad && o === 'restart'));
  // realm_ids absent: the list did not say which realms (unknown, never "No realm"); [] is a known none.
  const known = Array.isArray(c.realm_ids);
  const ids = c.realm_ids ?? [];
  const realmOf = (id: string) => p.realms?.find((r) => r.id === id);
  const first = ids[0] === undefined ? undefined : realmOf(ids[0]);
  // The server's own name (the card's server, by id), never the name of the machine a paid plan's server runs on.
  const where = { ...serverLabel(c), name: serverNameOf(c, p.server) };
  // The place in words before the name, as every computer picker says it ("Singapore · Swift Otter"): a flag alone says
  // nothing to a screen reader. A fallback label that names the place already is not given it twice.
  const saysPlace = !!where.name && !!where.place && !where.name.split(' · ').includes(where.place);
  // As the list: the spec tiles add only what the server label has not said (an old API's fallback label can carry
  // the size), so a card never repeats it.
  const sz = sizeBeyondLabel(c, p.server).size;
  const ram = storageParts(sz.ramGb);
  // Only near or full, from the card's own memory bar and a CPU that stayed high, on a server that can grow.
  const meters = p.showUsage && p.usage ? upgradeReadings(p.usage).flatMap((r) => (r.id === 'cpu' || r.id === 'mem' ? [r.v] : [])) : [];
  const up = cardUpgrade(p.server, meters);
  const sample = p.showUsage && b === 'running' ? p.usage : undefined;
  const at = sample?.at ? Date.parse(sample.at) : NaN;
  const uptime = Number.isFinite(at) ? secondsSince(sample?.started, at) : null;
  const open = p.programs?.filter((r) => !r.system && r.state === 'running').map((r) => r.name) ?? [];
  return (
    <CutFrame as="article" className={s.card} innerClassName={s.inner} data-bad={bad ? '' : undefined} aria-label={c.name}>
        <div className={s.head} data-part="head">
          {p.check}
          <MachineMark item={c} large />
          <div className={s.identity}>
            <h3 className={s.name} title={c.name}>{c.name}</h3>
            {proj || p.current || p.isDefault ? (
              <div className={s.sub}>
                {proj ? <span>{proj}</span> : null}
                {p.current ? <Tag tip={t('current.tip')}>{t('current.chip')}</Tag> : null}
                {p.isDefault ? <DefaultBadge /> : null}
              </div>
            ) : null}
          </div>
          <span className={s.state} data-tone={tag?.tone ?? (b === 'running' ? 'run' : bad ? 'fail' : 'plain')}>
            {tag ? <StatusPill tone={CARD_TONE[tag.tone]} dot wrap>{tag.word}</StatusPill> : <StatePill computer={c} fullWidth />}
          </span>
        </div>
        <div className={s.body}>
          <div className={s.context}>
            <div className={s.realms}>
              {!known ? (
                <span className={s.none}>{t('card.realmUnknown')}</span>
              ) : first || ids.length ? (
                <>
                  <Tag className={s.chip}>
                    <RealmDot color={first?.color} />
                    <span className={s.realmName} title={first?.name ?? t('realm.unnamed')}><bdi>{first?.name ?? t('realm.unnamed')}</bdi></span>
                  </Tag>
                  {ids.length > 1 ? <MoreRealms className={s.more} names={ids.slice(1).map((id) => realmOf(id)?.name ?? t('realm.unnamed'))} all={ids.map((id) => ({ id, realm: realmOf(id) }))} /> : null}
                </>
              ) : (
                <span className={s.none}>{t('realm.none')}</span>
              )}
            </div>
            {where.name || where.place ? (
              <div className={s.where} title={where.name ? t('card.server', { name: where.name }) : undefined}>
                {where.place ? <SrOnly>{t('card.location')}</SrOnly> : null}
                <Flag cc={where.cc}>
                  <span>
                    {saysPlace ? <Fact more><bdi>{where.place}</bdi></Fact> : null}
                    <bdi>{facts(where.name || where.place)}</bdi>
                  </span>
                </Flag>
              </div>
            ) : null}
          </div>
          {sz.cores !== null || sz.ramGb !== null ? (
            <div className={s.specs}>
              {sz.cores !== null ? (
                <div className={s.spec}>
                  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                    <rect x="5" y="5" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <rect x="8" y="8" width="4" height="4" fill="currentColor" />
                    <path d="M8 1v3M12 1v3M8 16v3M12 16v3M1 8h3M1 12h3M16 8h3M16 12h3" stroke="currentColor" strokeWidth="1.6" fill="none" />
                  </svg>
                  <div>
                    <b>{sz.cores}</b>
                    {/* "vCPU" keeps its own case (the label style uppercases); dedicated or plain cores by the server's kind. */}
                    <span className={sz.kind === 'shared' ? s.asWritten : undefined}>{sz.kind === 'shared' ? t('card.vcpu') : t(sz.kind === 'dedicated' ? 'card.dedicated' : 'card.cores', { count: sz.cores })}</span>
                  </div>
                </div>
              ) : null}
              {sz.ramGb !== null ? (
                <div className={s.spec}>
                  <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
                    <rect x="0" y="4" width="24" height="10" fill="currentColor" />
                    <path d="M3 7h3v4H3zM8 7h3v4H8zM13 7h3v4h-3zM18 7h3v4h-3z" className={s.cut} />
                    <path d="M2 14h2v3H2zM6 14h2v3H6zM10 14h2v3h-2zM14 14h2v3h-2zM18 14h2v3h-2z" fill="currentColor" />
                  </svg>
                  <div>
                    <b>{ram.value}</b>
                    <span>{t('card.ram', { unit: ram.unit })}</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          {open.length ? <Row>{t('card.lastRunning', { programs: new Intl.ListFormat(hubLocale(), { style: 'short' }).format(open.slice(0, 3)) })}</Row> : null}
          {p.showUsage ? (
            <div className={s.usage} data-card-usage="">
              {sample ? (
                <Row wrap>
                  {Number.isFinite(at) ? t('card.sample', { time: formatDateTime(at) }) : null}
                  {uptime !== null ? <Tag>{t('widget.up', { for: upText(uptime, t) })}</Tag> : null}
                  {typeof sample.processes === 'number' ? <Tag>{t('card.processes', { count: sample.processes })}</Tag> : null}
                </Row>
              ) : null}
              {(p.usage ? usageReadings(p.usage).flatMap((r) => (r.id === 'cpu' || r.id === 'mem' ? [{ ...r, id: r.id }] : [])) : (['cpu', 'mem'] as const).map((id) => ({ id, v: null, text: null }))).map((r) => (
                <div key={r.id} className={s.bar}>
                  <span>{t(`card.use.${r.id}`)}</span>
                  {r.v === null || r.text === null ? <span className={s.barEmpty} /> : <Meter size="fill" className={s.meter} value={r.v} label={t(`usage.${r.id}`, { pct: r.text })} />}
                  <em>{r.text === null ? '—' : t('card.use.pct', { pct: r.text })}</em>
                </div>
              ))}
              {up.available === 'none' ? null : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('ov.upgrade')} />}
            </div>
          ) : null}
        </div>
        <div className={s.foot} data-part="foot">
          <AccessLock computer={c} worded className={s.access} {...(p.onAccess ? { onView: p.onAccess } : {})} {...(p.accessLine ? { line: p.accessLine } : {})} />
          <div className={s.acts}>
            {b === 'running' && !held && !c.server_expired ? (
              <OpenTerminal computer={c} onAction={p.onAction} />
            ) : startOp ? (
              <Button size="sm" variant="secondary" icon={startOp === 'restart' ? 'reload' : 'play'} className={s.wide} onPress={() => p.onAction(c, startOp)}>
                {t(`menu.${startOp}`)}
              </Button>
            ) : bad && !held && c.server_expired !== true && !allows(p.caps, 'restart') ? (
              // A failed computer this sign-in may not restart: Restart shows off, with why, as the table's Actions cell.
              <ReasonButton size="sm" reason={t('row.restart.noRight')}>{t('menu.restart')}</ReasonButton>
            ) : b === 'starting' && !held ? (
              <span className={s.note}>{t(computerBeingMade(c.status) ? 'making.note' : 'state.starting.note')}</span>
            ) : null}
            {p.menu}
          </div>
        </div>
    </CutFrame>
  );
}
