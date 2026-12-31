// What a computer's card is put together from: its name, its state in words, what waits for the person, what runs, its power and
// the ways into it. The large card (Groups) and the small one (Counts) only decide where each of them stands.
import { Checkbox, Icon, Link, LinkButton, Meter, PixelSign, Tag, TextButton, formatMemory, rowKeys, useShellData, useStrings, type PixelSignName } from '@kit';
import { Face } from '@kit/chat/Face';
import { Lamp } from '@kit/chat/Lamp';
import { ComputerSign } from '@kit/data/ComputerSign';
import { ShutOutNote, useShutErrors, useShutTitle } from '@kit/data/ShutOut';
import { ThingHover, useComputerThing } from '@kit/thing';
import { useState, type ReactNode } from 'react';
import { useLastUsage, usePrograms } from '../../../../data';
import { links } from '../../../../links';
import { bucket, coresText, selOf, sizeParts, usageReadings, withoutKit, type UseId } from '../../../../logic';
import { More } from '../../../../quick/More';
import page from '../../../../strings.en.json';
import { busyKey } from '../../../ops';
import { useOpenUses, type OpenUse } from '../../../openUses';
import { useLight, useSince, type Light } from '../../../wall/Screen';
import programWords from '../../programs/strings.en.json';
import { useSeen } from '../cells';
import { isTall } from '../places.pure';
import { useRuns, type Run } from '../runs';
import all from '../strings.en.json';
import { Access, Revive, State, type TileProps } from '../Tile';
import { DownSince } from './off';
import strings from './strings.en.json';
import b from './bits.module.css';

export interface CardProps extends TileProps {
  /** Its server, where the order of the page does not say it already. */
  place?: ReactNode;
  /** It is in another person's project. */
  shared?: boolean;
}

const WAYS: readonly { id: UseId; sign: PixelSignName }[] = [{ id: 'terminal', sign: 'terminal' }, { id: 'screen', sign: 'screen' }, { id: 'files', sign: 'folder' }, { id: 'agent', sign: 'chat' }];
export type Way = OpenUse & { sign: PixelSignName };

export interface Known {
  p: CardProps;
  seen: boolean;
  light: Light;
  since: string | null;
  picking: boolean;
  /** What waits for the person or has failed; what runs; what rests on it (a VM that is off). */
  needs: Run[];
  going: Run[];
  resting: Run[];
  /** Its programs were read: only then an empty list says that nothing runs. */
  read: boolean;
  ways: Way[];
}

/** `seen`: a computer is asked what runs on it once its card is in sight, never before. */
export function useKnown(p: CardProps, seen: boolean): Known {
  const { c } = p;
  const light = useLight(c, p.op);
  const since = useSince(c, light, p.version);
  const on =seen && light === 'on';
  const runs = useRuns(c, on, p.bots, p.vms);
  const read = usePrograms(c, on).data !== undefined;
  const uses = useOpenUses({ c, current: p.current, canStart: false, onStart: () => undefined });
  const picking = p.picked !== undefined;
  const ways = light !== 'on' || picking ? [] : WAYS.flatMap(({ id, sign }) => {
    const u = uses.find((x) => x.id === id);
    return u ? [{ ...u, sign }] : [];
  });
  return {
    p, seen, light, since, picking, read, ways,
    needs: runs.filter((r) => r.lamp === 'needs' || r.lamp === 'failed'),
    going: runs.filter((r) => r.lamp === 'working'),
    resting: runs.filter((r) => r.lamp === undefined),
  };
}

/** The frame: the whole card opens the computer, or picks it; what can be pressed on it lies above. `children` gets whether the
 *  card has been in sight. */
export function Shell({ p, className, children }: { p: CardProps; className: string | undefined; children: (seen: boolean) => ReactNode }) {
  const { c } = p;
  const [at, seen] = useSeen<HTMLLIElement>(true);
  const light = useLight(c, p.op);
  return (
    <li ref={at} className={`${b.card} ${className ?? ''}`} data-light={light} data-tall={isTall(c) || undefined} data-picked={p.picked || undefined} data-row-id={selOf(c)}>
      {p.picked !== undefined ? <button type="button" className={b.front} aria-label={c.name} aria-pressed={p.picked} onClick={() => p.onPick(!p.picked)} />
        : <Link variant="plain" className={b.front!} href={links.item(selOf(c))} aria-label={c.name} data-front="" onKeyDown={rowKeys(p.actions)}>{null}</Link>}
      {children(seen)}
    </li>
  );
}

/** Hundreds of small cards can be out of sight: until one comes into sight it is its name and its state. */
export function Far({ p }: { p: CardProps }) {
  return (
    <div data-card-title="">
      <div className={b.head}><ComputerSign color={p.c.color} size={20} off={bucket(p.c.status) !== 'running'} /><strong className={b.name} aria-hidden="true">{p.c.name}</strong></div>
      <div className={b.state}><State c={p.c} op={p.op} /></div>
    </div>
  );
}

/** The name, first and large, with the arrow that says a press leads on; at the end the padlock and the menu. */
export function Name({ k, small = false }: { k: Known; small?: boolean }) {
  const { c } = k.p;
  const { computers } = useShellData();
  const thing = useComputerThing()(computers.find((x) => x.id === c.id));
  return (
    <div className={b.head}>
      <ComputerSign color={c.color} size={small ? 20 : 24} off={k.light === 'off'} />
      <strong className={b.name} title={k.picking || thing ? undefined : c.name}>
        {k.picking || !thing ? c.name : <ThingHover within thing={{ ...thing, onMenu: undefined }}><span aria-hidden="true"><Link variant="plain" className={b.nameLink!} href={links.item(selOf(c))} excludeFromTabOrder>{c.name}</Link></span></ThingHover>}
      </strong>
      {k.picking ? null : <span className={b.arrow}><Icon name="chevron-right" /></span>}
      <Corner k={k} />
    </div>
  );
}

/** The padlock and the menu, or the box that picks it. */
function Corner({ k }: { k: Known }) {
  const { c } = k.p;
  return (
    <span className={b.corner}>
      {k.picking ? <Checkbox aria-label={c.name} isSelected={k.p.picked === true} onChange={k.p.onPick} /> : <><Access c={c} onView={k.p.onAccess} /><More c={c} /></>}
    </span>
  );
}

/** Its state in words, how long, and what else is to be known of it. A small card does not read since when it is down: that is a
 *  read of its history for each of many. */
export function StateLine({ k, small = false }: { k: Known; small?: boolean }) {
  const t = useStrings(strings);
  const ta = useStrings(all);
  const tp = useStrings(page);
  const { p } = k;
  return (
    <div className={b.state}>
      <State c={p.c} op={p.op} />
      {k.since ? <span>{k.since}</span> : small ? null : <DownSince k={k} />}
      {p.current ? <Tag>{tp('current.chip')}</Tag> : null}
      {p.isDefault ? <Tag>{ta('tile.default')}</Tag> : null}
      {p.shared ? <Tag>{t('shared')}</Tag> : null}
      {p.onVersion && !k.picking ? <TextButton className={b.over} onPress={p.onVersion}>{ta('tile.version')}</TextButton> : null}
    </div>
  );
}

/** What it is made of, in words; its load where the page shows it. */
export function Power({ k }: { k: Known }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const { c, usage, showUsage, place } = k.p;
  const last = useLastUsage(c);
  const size = sizeParts(c);
  const sample = usage === undefined ? last : usage;
  const readings = showUsage && k.light === 'on' && sample ? usageReadings(sample).filter((r) => r.id !== 'disk') : [];
  // Under its server's plate the size is said already: it is the server's own.
  if (!place && readings.length === 0) return null;
  return (
    <div className={b.power}>
      {place ? <span className={b.place}>{place}</span> : null}
      {place && size.cores !== null ? <span>{coresText(size.cores, size.kind === 'dedicated' ? 'unknown' : size.kind, tp)}</span> : null}
      {place && size.ramGb !== null ? <span>{t('memory', { size: formatMemory(size.ramGb) })}</span> : null}
      {place && size.cores === null && size.ramGb === null && size.kind === 'shared' ? <span>{t('power.shared')}</span> : null}
      {readings.map((r) => (
        <span key={r.id} className={b.load}><span>{tp(`card.use.${r.id === 'mem' ? 'mem' : 'cpu'}`)}</span>{r.v === null || r.text === null ? '–' : <Meter value={r.v} label={tp(`usage.${r.id}`, { pct: r.text })} />}</span>
      ))}
    </div>
  );
}

/** Terminal, Desktop, Files and Ask, by their names. */
export function Ways({ k, signs = true }: { k: Known; signs?: boolean }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const { name } = k.p.c;
  if (k.ways.length === 0) return null;
  return (
    <div className={b.ways} role="group" aria-label={tp('uses.title', { name })}>
      {k.ways.map((u) => {
        const word = u.id === 'agent' ? t('ask') : u.name;
        return (
          <TextButton key={u.id} literal className={b.way} isDisabled={u.isDisabled || (u.isProgram && !u.at)} {...(u.why ? { disabledReason: u.why } : {})} aria-label={tp('wall.open', { what: word, name })} onPress={u.onPress}>
            {signs ? <PixelSign name={u.sign} size={16} /> : null}<span>{word}</span>
          </TextButton>
        );
      })}
    </div>
  );
}

/** The one press that brings back a computer that is off. */
export function Back({ k }: { k: Known }) {
  if (k.picking) return null;
  return <span className={b.over}><Revive c={k.p.c} op={k.p.op} caps={k.p.caps} onAction={k.p.onAction} /></span>;
}

/** It runs, but what runs on it could not be read: its access rules keep this Hub out, or the read failed. Without this the card
 *  would be empty, as if nothing ran. */
export function Unread({ k, className }: { k: Known; className?: string | undefined }) {
  const t = useStrings(programWords);
  const { c } = k.p;
  // A read that is switched off keeps the error it had: of a computer that is off, or has no kit, nothing is said here.
  const asked = k.seen && k.light === 'on' && !withoutKit(c);
  const programs = usePrograms(c, asked);
  const failed = asked && programs.isError && !k.read;
  const [shut = null] = useShutErrors([failed ? programs.error : null], () => programs.refetch());
  const rows = shut === null ? [] : [{ computer: shut, name: c.name }];
  const title = useShutTitle(rows);
  if (!failed) return null;
  // While computers are picked a press on the card picks it: the words stay, nothing in them leads away.
  if (shut !== null) return <div className={className}>{k.picking ? title : <ShutOutNote computers={rows} />}</div>;
  return <p className={className}>{t('failed.programs')}{k.picking ? null : <> <TextButton aria-label={t('again.name', { name: c.name })} onPress={() => void programs.refetch()}>{t('again')}</TextButton></>}</p>;
}

/** Why nothing is listed, in one sentence: it is off, on its way, or new. Null while that is not known. */
export function useWhy(k: Known): string | null {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const { c, op } = k.p;
  if (k.light === 'on') return k.read && !k.needs.length && !k.going.length && !k.resting.length ? t('nothing') : null;
  if (k.light === 'wait') return op?.kind === 'busy' && op.late ? tp(busyKey(op)) : t('wait');
  if (c.server_expired) return t('off.expired');
  // The state beside the name says it already, and Restart stands beside it.
  if (k.light === 'bad') return null;
  // A state nobody knows says nothing about what runs.
  const b = bucket(c.status);
  return b === 'paused' ? t('off.paused') : b === 'stopped' ? t('off.stopped') : null;
}

export type Kind = 'bot' | 'chat' | 'program' | 'vm';
export const kindOf = (r: Run): Kind => r.id.slice(0, r.id.indexOf(':')) as Kind;

/** The counts in words: what waits, what failed, then in one line the programs, the VMs and the chats that run. */
export function useCounts(k: Known): { id: string; lamp?: 'needs' | 'failed'; text: string; runs: Run[] }[] {
  const t = useStrings(strings);
  const waits = k.needs.filter((r) => r.lamp === 'needs');
  const failed = k.needs.filter((r) => r.lamp === 'failed');
  const of = (kind: Kind) => k.going.filter((r) => kindOf(r) === kind).length;
  const [programs, vms, chats] = [of('program'), of('vm'), of('chat')];
  const calm = [...(programs ? [t('programs', { count: programs })] : []), ...(vms ? [t('vms', { count: vms })] : []), ...(chats ? [t('chats', { count: chats })] : [])];
  return [
    ...(waits.length ? [{ id: 'waits', lamp: 'needs' as const, text: t('waits', { count: waits.length }), runs: waits }] : []),
    ...(failed.length ? [{ id: 'failed', lamp: 'failed' as const, text: t('failed', { count: failed.length }), runs: failed }] : []),
    ...(calm.length ? [{ id: 'runs', text: calm.join(', '), runs: [...k.going, ...k.resting] }] : []),
  ];
}

/** One thing on the computer: its sign, its name, what it is, and what one does about it. */
export function RunRow({ run, still = false, press = false }: { run: Run; /** While computers are picked a row leads nowhere. */ still?: boolean; /** Answer is a button of its own, not the end of a line that is a link. */ press?: boolean }) {
  const t = useStrings(strings);
  const kind = kindOf(run);
  const say = run.port ? t('port', { port: run.port.replace(':', '') }) : kind === 'program' ? null : t(`kind.${kind}`);
  const href = still ? undefined : run.href;
  const button = press && href !== undefined && run.lamp === 'needs';
  const spoken = `${t('answer')}: ${run.name}`;
  const inner = (
    <>
      <span className={b.sign}>{run.bot === undefined ? <PixelSign name={run.sign ?? 'window'} size={16} /> : <Face kind="bot" name={run.bot} />}</span>
      <bdi className={b.runName}>{run.name}</bdi>
      {say ? <span className={b.kind} data-beside={button ? '' : undefined}>{say}</span> : null}
      {button ? <span className={b.answer}><LinkButton variant="secondary" size="sm" chip={false} href={href} aria-label={spoken}>{t('answer')}</LinkButton></span> : run.lamp === 'needs' && href ? <span className={b.answer}>{t('answer')}</span>
        : run.lamp === 'working' ? null : <span className={b.runState}>{run.lamp ? <Lamp state={run.lamp} /> : null}{run.label}</span>}
    </>
  );
  return <li className={b.run} title={run.name}>{href && !button ? <Link variant="plain" className={b.runLink!} href={href}>{inner}</Link> : <span className={b.runLine}>{inner}</span>}</li>;
}

/** Rows, a few at first; the rest comes with a press. */
export function Rows({ runs, most, still }: { runs: readonly Run[]; most: number; still: boolean }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const rest = runs.length - most;
  return (
    <>
      <ul className={b.rows}>{(all ? runs : runs.slice(0, most)).map((r) => <RunRow key={r.id} run={r} still={still} />)}</ul>
      {rest > 0 ? <TextButton className={b.rest} aria-expanded={all} onPress={() => setAll(!all)}>{all ? t('less') : t('more', { count: rest })}</TextButton> : null}
    </>
  );
}
