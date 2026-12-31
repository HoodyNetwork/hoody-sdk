// The ready kinds that only turn their things into rows: ProjectPick, RealmPick, BotPick, ProgramPick, PlacePick,
// MailboxPick, DomainPick, PlainPick.
import type { ReactNode } from 'react';
import { computerColor } from '@core';
import { useComputerLight } from '../../shell/context';
import { BotMark } from '../BotMark';
import { ComputerLetter } from '../data/ComputerRow';
import { useComputerStateWord } from '../data/ComputerRow.pure';
import type { RealmColor } from '../data/Display';
import { MenuSign } from '../overlays/MenuSign';
import type { Option } from '../forms/more.pure';
import { asCode, formatBytes } from '../format';
import { hubLocale } from '../lang';
import type { PickerAdd } from '../pickers/AddRow';
import type { ProgramChoice } from '../pickers/ProgramPicker';
import type { ProjectChoice } from '../pickers/ProjectPicker';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { RealmSign } from '../RealmSign';
import { useStrings } from '../strings';
import { computerFacts, type PickComputer } from './ComputerPick';
import { Pick, type PickOneProps } from './Pick';
import type { PickFact, PickRow, PickTone } from './pick.pure';
import { usePagesOf } from './usePagesOf';
import strings from './strings.en.json';
import s from './Pick.module.css';

/** What every ready kind takes besides its own things. */
export interface PickKindProps extends Omit<PickOneProps, 'rows' | 'multiple' | 'add' | 'memory' | 'sign' | 'top' | 'instead' | 'fieldRow' | 'fieldBits' | 'only' | 'onRow' | 'onBack' | 'at' | 'foot' | 'plain' | 'emptyText' | 'loadingText' | 'searchPlaceholder'> {
  /** The foot's "New ...": what it does; its words come from the kind. */
  add?: (Omit<PickerAdd, 'label'> & { label?: string }) | undefined;
}

const VAR = /^var\(--hx-r-[a-z]+\)$/;
/** A project's or a realm's colour, 20 px. Only a hex colour or a kit realm colour is drawn. */
export function PickSquare({ color }: { color?: string | undefined }) {
  const c = color && VAR.test(color) ? color : computerColor({ color });
  return <span className={s.square} style={{ backgroundColor: c ?? 'var(--pk-hover)' }} />;
}

const known = (...facts: Array<PickFact | false | null | undefined>): PickFact[] => facts.filter((f): f is PickFact => !!f);

// ── Project ───────────────────────────────────────────

export interface PickProject extends ProjectChoice {
  realm?: { id?: string; name: string; color?: RealmColor };
  computers?: number | null;
  people?: number | null;
  /** Your role in it, in the page's words ("Owner"). */
  role?: string;
}

/** Choose a project. Takes ProjectPicker's rows. */
export function ProjectPick({ projects, add, placeholder, ...rest }: PickKindProps & { projects: readonly PickProject[] | undefined }) {
  const t = useStrings(strings);
  const pages = usePagesOf();
  const rows = projects?.map((p): PickRow => {
    const count = p.computers != null ? t('computersN', { count: p.computers }) : undefined;
    return {
      id: p.id, name: p.name, mark: <PickSquare color={p.color} />, sign: 'projects',
      ...(p.facts && !count ? { line: p.facts } : { bits: [count, p.realm?.name].filter((x): x is string => !!x).map((text) => ({ text })) }),
      // Realm and computers stand in the row: alone they are no detail.
      facts: p.people == null && !p.role ? [] : known(
        p.realm && { label: t('f.realm'), value: p.realm.name, tip: t('tip.realm'), href: pages.realm(p.realm) },
        p.computers != null && { label: t('f.computers'), value: String(p.computers) },
        p.people != null && { label: t('f.people'), value: String(p.people) },
        !!p.role && { label: t('f.role'), value: p.role },
      ),
      ...(p.disabledReason ? { disabledReason: p.disabledReason } : {}),
    };
  });
  return <Pick {...rest} rows={rows} sign="projects" memory="project" placeholder={placeholder ?? t('project.pick')} searchPlaceholder={t('project.search')} emptyText={t('project.empty')} add={add && { ...add, label: add.label ?? t('project.new') }} />;
}

// ── Realm ─────────────────────────────────────────────

export interface PickRealm {
  id: string;
  name: string;
  color?: RealmColor;
  computers?: number | null;
  shared?: boolean;
  disabledReason?: string;
}

/** Choose a realm. `all`: "All realms" stands on top and gives this id. */
export function RealmPick({ realms, all, add, placeholder, ...rest }: PickKindProps & { realms: readonly PickRealm[] | undefined; all?: string }) {
  const t = useStrings(strings);
  const rows = realms?.map((r): PickRow => ({
    id: r.id, name: r.name, mark: <RealmSign color={r.color} />, scene: <RealmSign color={r.color} size={32} />,
    ...(r.computers != null ? { bits: [{ text: t('computersN', { count: r.computers }) }], flat: true } : {}),
    facts: known(
      r.computers != null && { label: t('f.computers'), value: String(r.computers) },
      r.shared !== undefined && { label: t('f.sharing'), value: t(r.shared ? 'realm.shared' : 'realm.alone') },
    ),
    ...(r.disabledReason ? { disabledReason: r.disabledReason } : {}),
  }));
  const every: PickRow[] = all === undefined ? [] : [{ id: all, name: t('realm.all'), mark: <RealmSign />, line: t('realm.allLine'), note: t('realm.allLine'), scene: <RealmSign size={32} /> }];
  // Few facts: a detail side only where there is something to tell beyond the row's own line.
  const plain = !realms?.some((r) => r.shared !== undefined);
  return <Pick {...rest} plain={plain} rows={rows && [...every, ...rows].map((r) => (plain ? { ...r, facts: [], note: undefined } : r))} sign="office" placeholder={placeholder ?? t('realm.pick')} searchPlaceholder={t('realm.search')} emptyText={t('realm.empty')} add={add && { ...add, label: add.label ?? t('realm.new') }} />;
}

// ── Bot ───────────────────────────────────────────────

export interface PickBot {
  id: string;
  name: string;
  /** What it does now, in the Bots page's words ("Working", "Needs approval"), and how it is coloured. */
  state?: string;
  tone?: PickTone;
  computer?: PickComputer;
  /** The model's name for people. */
  model?: string;
  /** What waits for the person ("Approve a command"); null: nothing. Leave it out where it isn't known. */
  waits?: string | null;
  disabledReason?: string;
}

/** Choose a Bot. */
export function BotPick({ bots, add, placeholder, ...rest }: PickKindProps & { bots: readonly PickBot[] | undefined }) {
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const pages = usePagesOf();
  const rows = bots?.map((b): PickRow => {
    const light = b.computer && lightOf(b.computer.shown, b.computer.computer ?? b.computer.id);
    const host = b.computer && computerFacts(b.computer, t, word, light, pages);
    return {
      id: b.id, name: b.name, mark: <BotMark name={b.name} size="rail" />, sign: 'bot',
      bits: [...(b.state ? [{ text: b.state, tone: b.tone ?? 'off' }] : []), ...(b.computer ? [{ text: b.computer.name }] : [])],
      facts: known(
        !!b.state && { label: t('f.state'), value: b.state, tone: b.tone ?? 'off' },
        b.waits !== undefined && { label: t('f.waits'), value: b.waits ?? t('bot.nothing') },
        !!b.model && { label: t('f.model'), value: b.model },
        b.computer && { label: t('f.computer'), value: b.computer.name, mark: <ComputerLetter name={b.computer.name} color={b.computer.color} />, href: pages.computer({ id: b.computer.computer ?? b.computer.id, name: b.computer.name }) },
        // The Bot's own state stands above; the computer's follows only where it doesn't run.
        ...(host?.facts.filter((f) => f.label !== t('f.system') && (f.label !== t('f.state') || (light && light !== 'running'))).map((f) => (f.label === t('f.state') ? { ...f, label: t('computerState') } : { ...f, big: false })) ?? []),
      ),
      ...(b.disabledReason ? { disabledReason: b.disabledReason } : {}),
    };
  });
  return <Pick {...rest} rows={rows} sign="bot" memory="bot" placeholder={placeholder ?? t('bot.pick')} searchPlaceholder={t('bot.search')} emptyText={t('bot.empty')} add={add && { ...add, label: add.label ?? t('bot.new') }} />;
}

// ── Program ───────────────────────────────────────────

export interface PickProgram extends ProgramChoice {
  port?: number;
  computer?: PickComputer;
  /** Its web address, without https://. */
  address?: string;
  /** Who can open it, in the page's words ("Only you"). */
  access?: string;
  /** Its own mark, 24 px; else `sign`. */
  mark?: ReactNode;
  sign?: PixelSignName;
}

/** Choose a program or a port. Takes ProgramPicker's rows. */
export function ProgramPick({ programs, placeholder, add, ...rest }: PickKindProps & { programs: readonly PickProgram[] | undefined }) {
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const pages = usePagesOf();
  const rows = programs?.map((p): PickRow => {
    const host = p.computer && computerFacts(p.computer, t, word, p.computer.shown, pages);
    const tone: PickTone = p.running ? 'ok' : 'off';
    return {
      id: p.id, name: p.name, mark: p.mark ?? <PixelSign name={p.sign ?? 'window'} size={16} />, sign: p.sign ?? 'window',
      bits: [...(p.state ? [{ text: p.state, tone }] : []), ...(p.computer ? [{ text: p.computer.name }] : p.description ? [{ text: p.description }] : [])],
      ...(p.port !== undefined ? { figure: String(p.port) } : {}),
      facts: known(
        !!p.state && { label: t('f.state'), value: p.state, tone },
        p.port !== undefined && { label: t('f.port'), value: String(p.port), mono: true },
        !!p.address && { label: t('f.address'), value: p.address, mono: true },
        !!p.access && { label: t('f.access'), value: p.access },
        p.computer && { label: t('f.computer'), value: p.computer.name, mark: <ComputerLetter name={p.computer.name} color={p.computer.color} />, href: pages.computer({ id: p.computer.computer ?? p.computer.id, name: p.computer.name }) },
        ...(host?.facts.filter((f) => f.label === t('f.place') || f.label === t('f.server')) ?? []),
      ),
      ...(p.description && p.computer ? { note: p.description } : {}),
      ...(p.group ? { group: p.group } : {}), ...(p.disabledReason ? { disabledReason: p.disabledReason } : {}),
    };
  });
  return <Pick {...rest} rows={rows} sign="window" memory="program" placeholder={placeholder ?? t('program.pick')} searchPlaceholder={t('program.search')} emptyText={t('program.empty')} add={add?.label ? { ...add, label: add.label } : undefined} />;
}

// ── Place ─────────────────────────────────────────────

export interface PickPlace {
  id: string;
  /** Alpha-2 code: the flag, and the country's name in the Hub's language. */
  country: string;
  /** Without it the row is the country itself. */
  city?: string;
  /** A reading at the row's end ("$9 a month"). */
  figure?: string;
  /** What else is known of it ("Servers left", "3"). Without any the list has no detail side. */
  facts?: readonly PickFact[];
  note?: string;
  disabledReason?: string;
}

function countryName(code: string): string {
  const cc = String(asCode(code) ?? '').toUpperCase();
  try {
    return new Intl.DisplayNames([hubLocale()], { type: 'region' }).of(cc) ?? cc;
  } catch {
    return cc;
  }
}

/** Choose a city or a country. */
export function PlacePick({ places, placeholder, add, ...rest }: PickKindProps & { places: readonly PickPlace[] | undefined }) {
  const t = useStrings(strings);
  const told = !!places?.some((p) => p.facts?.length || p.note);
  const rows = places?.map((p): PickRow => {
    const country = countryName(p.country);
    return {
      id: p.id, name: p.city ?? country, flag: p.country, place: p.country, sign: 'map', keywords: [p.country],
      ...(p.city && p.city !== country ? { bits: [{ text: country }] } : {}), ...(p.figure ? { figure: p.figure } : {}),
      ...(told ? { facts: [{ label: t('f.country'), value: country, flag: p.country }, ...(p.facts ?? [])] } : {}), ...(p.note ? { note: p.note } : {}),
      ...(p.disabledReason ? { disabledReason: p.disabledReason } : {}),
    };
  });
  return <Pick {...rest} plain={!told} rows={rows} sign="map" memory="place" placeholder={placeholder ?? t('place.pick')} searchPlaceholder={t('place.search')} emptyText={t('place.empty')} add={add?.label ? { ...add, label: add.label } : undefined} />;
}

// ── Mailbox ───────────────────────────────────────────

/** kit/pickers/pickData.ts `mailboxChoice` gives exactly this. */
export interface PickMailbox {
  id: string;
  /** The address. */
  name: string;
  person?: string;
  unread?: number;
  /** Bytes used, and how many it may hold. */
  used?: number;
  max?: number;
  /** Mail goes out from it where nothing else is chosen. */
  usual?: boolean;
  /** Yours, or one shared with you. */
  own?: boolean;
  realms?: readonly string[];
  disabledReason?: string;
}

/** Choose a mailbox. */
export function MailboxPick({ mailboxes, add, placeholder, ...rest }: PickKindProps & { mailboxes: readonly PickMailbox[] | undefined }) {
  const t = useStrings(strings);
  const rows = mailboxes?.map((m): PickRow => ({
    id: m.id, name: m.name, mark: <PixelSign name="mail" size={16} />, sign: 'mail',
    bits: [...(m.person ? [{ text: m.person }] : []), ...(m.unread ? [{ text: t('mailbox.unread', { count: m.unread }), keep: true }] : [])],
    facts: known(
      m.unread !== undefined && { label: t('f.unread'), value: String(m.unread) },
      m.used !== undefined && { label: t('f.space'), value: m.max ? t('server.used', { used: formatBytes(m.used), max: formatBytes(m.max) }) : formatBytes(m.used), ...(m.max ? { meter: { used: m.used, max: m.max } } : {}) },
      m.own !== undefined && { label: t('f.owner'), value: t(m.own ? 'mailbox.own' : 'mailbox.shared') },
      !!m.realms?.length && { label: t('f.realm'), value: m.realms.join(', '), tip: t('tip.realm') },
    ),
    ...(m.usual ? { tag: t('plain.usual') } : {}), ...(m.disabledReason ? { disabledReason: m.disabledReason } : {}),
  }));
  return <Pick {...rest} rows={rows} sign="mail" memory="mailbox" placeholder={placeholder ?? t('mailbox.pick')} searchPlaceholder={t('mailbox.search')} emptyText={t('mailbox.empty')} add={add && { ...add, label: add.label ?? t('mailbox.new') }} />;
}

// ── Domain ────────────────────────────────────────────

/** kit/pickers/pickData.ts `domainChoice` gives exactly this. */
export interface PickDomain {
  id: string;
  name: string;
  /** Hoody's own domain, or one the person brought. */
  hoody: boolean;
  /** How it stands, in the page's words ("Checking"). */
  state?: string;
  disabledReason?: string;
}

/** Choose a domain. Its two facts stand in the row: no detail side. */
export function DomainPick({ domains, add, placeholder, ...rest }: PickKindProps & { domains: readonly PickDomain[] | undefined }) {
  const t = useStrings(strings);
  const rows = domains?.map((d): PickRow => ({
    id: d.id, name: d.name, mark: <PixelSign name="web" size={16} />,
    bits: [{ text: t(d.hoody ? 'domain.hoody' : 'domain.own') }, ...(d.state ? [{ text: d.state, keep: true }] : [])],
    ...(d.disabledReason ? { disabledReason: d.disabledReason } : {}),
  }));
  return <Pick {...rest} plain rows={rows} sign="web" memory="domain" placeholder={placeholder ?? t('domain.pick')} searchPlaceholder={t('domain.search')} emptyText={t('domain.empty')} add={add && { ...add, label: add.label ?? t('domain.new') }} />;
}

// ── Plain ─────────────────────────────────────────────

export interface PlainPickProps<V extends string> extends Omit<PickKindProps, 'value' | 'onChange' | 'add'> {
  /** Select's options as they are: value, label, description, icon, swatch, sample, aside, isDisabled, group. */
  options: readonly Option<V>[] | undefined;
  value: V | undefined;
  onChange: (value: V) => void;
  /** The usual value, marked so. */
  usual?: V;
  add?: PickerAdd | undefined;
  /** See Pick: a long list that is scrolled through whole. */
  drawn?: number | undefined;
}

/** Choose one of a few simple values. Small, and never with a detail side. */
export function PlainPick<V extends string>({ options, usual, placeholder, onChange, ...rest }: PlainPickProps<V>) {
  const t = useStrings(strings);
  const rows = options?.map((o): PickRow => ({
    id: o.value, name: o.label,
    ...(o.icon ? { mark: <MenuSign icon={o.icon} /> } : o.swatch?.length ? { mark: <span className={s.swatches}>{o.swatch.slice(0, 3).map((c, i) => <PickSquare key={i} color={c} />)}</span> } : {}),
    ...(o.sample ? { font: o.sample.fontFamily } : {}), ...(o.description ? { line: o.description } : {}), ...(o.value === usual ? { tag: t('plain.usual') } : {}),
    ...(o.aside ? { figure: o.aside.text } : {}), ...(o.group?.trim() ? { group: o.group } : {}), ...(o.isDisabled ? { off: true } : {}),
  }));
  return <Pick {...rest} plain rows={rows} onChange={(id) => onChange(id as V)} placeholder={placeholder ?? t('plain.pick')} />;
}
