// One address and what is known of it: what stands behind it, who can open it, is it online. The list (Board.tsx), a domain's
// own page and the left menu (../menu.ts) read them from here, so all say the same.
// "Online" = published, and its computer runs. Whether the program behind it answers is not asked, so it is never said.
import { aliasAtPort, computerSel } from '@core';
import type { Tone } from '@kit';
import { links as computerLinks } from '../../computers/links';
import type { ShortName } from '../shortNames';
import { links } from '../links';
import { shownOf, type Address } from '../addresses/logic';
import addressStrings from '../addresses/strings.en.json';
import { STATE_TONE, opensText } from '../addresses/words';
import { pillOf, type Domain } from '../logic';
import { renewalLine } from './Collection';
import { concern, ended, rowHref, type Concern } from './List';
import { pointShown } from './Point';
import { domainPillWords, formatDay, type T } from './common';
import type { Translate } from '@kit/strings';

/** An address is online, connected (`unsure`: published, but whether its computer runs is not known), needs a look first, comes by
 *  itself (registering, getting ready, moving), or nothing stands behind it. */
export type Answer = 'on' | 'unsure' | 'look' | 'soon' | 'none';
export const ANSWERS: readonly Answer[] = ['on', 'unsure', 'look', 'soon', 'none'];

/** `off`: its computer is known not to run; `runs`: known to run. Neither: its state was not read. */
export interface Behind { readonly name: string; readonly color: string | null; readonly what: string; readonly sel: string | null; readonly off: boolean; readonly runs: boolean }
export interface Held {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  /** Where it opens, once something stands behind it. */
  readonly url: string | null;
  readonly kind: string;
  readonly answer: Answer | 'ended';
  readonly word: string;
  readonly tone: Tone;
  readonly behind: Behind | null;
  /** Said where no computer stands behind it. */
  readonly instead: string;
  readonly d?: Domain;
  readonly a?: Address;
  readonly short?: ShortName;
  readonly issue?: Concern;
}
/** Any list of computers with an id, a name and a status. */
export type Computers = readonly { readonly id?: unknown; readonly name?: unknown; readonly status?: unknown }[] | null | undefined;

/** The colour a listed computer carries, when the answer has one. */
const colorOf = (c: object | undefined): string | null => (c && 'color' in c && typeof c.color === 'string' ? c.color : null);

export function behindOf(computers: Computers, id: string, unknown: string, what: string): Behind {
  const c = computers?.find((x) => x.id === id);
  const name = typeof c?.name === 'string' && c.name ? c.name : null;
  const status = typeof c?.status === 'string' ? c.status : null;
  return { name: name ?? unknown, color: colorOf(c), what, sel: name ? computerSel({ id, name }) : null, off: status !== null && status !== 'running', runs: status === 'running' };
}

/** A published address with a computer behind it. */
function published(t: T, behind: Behind | null): Pick<Held, 'answer' | 'word' | 'tone'> {
  if (behind?.off) return { answer: 'look', word: t('adr.asleep', { name: behind.name }), tone: 'warn' };
  return behind?.runs ? { answer: 'on', word: t('adr.online'), tone: 'ok' } : { answer: 'unsure', word: t('adr.connected'), tone: 'neutral' };
}

/** A free address from Hoody. */
export function ofFree(t: T, a: Translate<typeof addressStrings>, x: Address, computers: Computers): Held {
  const state = shownOf(x);
  const behind = x.computerId ? behindOf(computers, x.computerId, a('computer.other'), opensText(a, x.target)) : null;
  const base = { id: x.id, name: x.host, href: `${links.addresses}?address=${encodeURIComponent(x.host)}`, url: x.url, kind: t('ways.free'), a: x, behind, instead: t('adr.nothing') };
  if (state === 'live') return { ...base, ...published(t, behind) };
  // Turned off by the person: nothing to look at, as with a short name that is off. Off with its whole domain is not their doing.
  return { ...base, answer: state === 'detached' || (state === 'off' && !x.domainOff) ? 'none' : STATE_TONE[state] === 'info' ? 'soon' : 'look', word: a(`state.${state}`), tone: state === 'detached' ? 'neutral' : STATE_TONE[state] };
}

const PROGRAMS = ['agent', 'terminal', 'display', 'files', 'browser', 'code', 'notes', 'workspaces', 'sqlite', 'pipe', 'cron', 'notifications', 'curl', 'watch'] as const;
/** What a short name opens, as its record says it: whether a script is still there is not asked here. */
function opensOf(t: T, x: ShortName): string {
  if (aliasAtPort(x)) return t('adr.port', { port: x.port });
  if (x.program === 'exec') return x.anyPath ? t('adr.scriptAny') : t('adr.script', { path: x.target ?? '/' });
  const program = PROGRAMS.find((p) => p === x.program);
  return program ? t('adr.program', { name: t(`adr.program.${program}`), n: x.port }) : t('adr.program.other');
}

/** A short name of a computer. It is changed on that computer's Programs page, where its windows are. */
export function ofShort(t: T, x: ShortName, computers: Computers): Held {
  const behind = x.computer ? behindOf(computers, x.computer, t('point.computer'), opensOf(t, x)) : null;
  const base = {
    // Its own word only: the rest of the host is its computer's, which stands beside it.
    id: x.id, name: x.name || new URL(x.url).host, url: x.url, kind: t('adr.kind.short'), short: x, behind, instead: opensOf(t, x),
    href: behind?.sel ? shortWindow(behind.sel, 'edit', x.id) : computerLinks.list,
  };
  if (x.over) return { ...base, answer: 'none', word: t('adr.over'), tone: 'neutral' };
  if (x.on === false) return { ...base, answer: 'none', word: t('adr.turnedOff'), tone: 'neutral' };
  return { ...base, ...published(t, behind) };
}
export const shortWindow = (sel: string, what: 'edit' | 'domain' | 'remove', id: string): string => `${computerLinks.programs(sel)}&win=${encodeURIComponent(`alias-${what}.${id}`)}`;

export function ofDomain(t: T, d: Domain, computers: Computers): Held {
  const issue = concern(t, d);
  const over = ended(d);
  const p = over ? null : d.point;
  const behind = p ? behindOf(computers, p.computerId, t('point.computer'), p.port === null ? '' : t('adr.port', { port: p.port })) : null;
  const shown = p ? pointShown(d) : null;
  const date = d.verification?.status === 'pending' && d.verification.deadlineAt ? t('portfolio.by', { date: formatDay(d.verification.deadlineAt) }) : renewalLine(t, d);
  const mail = d.mail?.status === 'active' ? t('adr.mailOnly') : d.mail?.status === 'pending' ? t('portfolio.emailPending') : '';
  const base = {
    id: d.id, name: d.name, href: rowHref(d), url: p ? `https://www.${d.name}/` : null, d, behind,
    kind: over ? t('adr.kind.own') : [date || t('adr.kind.own'), d.status === 'active' && d.renewal?.autoRenew === false ? t('portfolio.autoOff') : ''].filter(Boolean).join(', '),
    instead: mail || (d.nameservers?.mode === 'custom' ? t('ns.custom') : d.pointKnown ? t('adr.nothing') : t('notYet')),
    ...(issue && { issue }),
  };
  if (over) return { ...base, answer: 'ended', word: domainPillWords(t, d), tone: 'neutral' };
  // On its way by itself (registering, a renewal under way): three dots, not the dash of what is not connected.
  if (issue?.icon === 'hourglass') return { ...base, answer: 'soon', word: issue.label, tone: 'info' };
  if (issue) return { ...base, answer: 'look', word: issue.label, tone: issue.tone };
  if (!p) return { ...base, answer: 'none', word: t('adr.notYet'), tone: 'neutral' };
  if (behind?.off || shown === 'active') return { ...base, ...published(t, behind) };
  return { ...base, answer: 'look', word: shown === 'waiting_dns' ? t('portfolio.dns') : t(`point.st.${shown ?? 'other'}`), tone: 'warn' };
}

/** Known to open for nobody right now, whatever its computer's rules say: turned off, over, paused or stopped by Hoody. */
export const closedNow = (r: Held): boolean =>
  r.answer === 'none' || r.answer === 'ended' || r.tone === 'danger' || (!!r.d && pillOf(r.d).key === 'paused') || (!!r.a && ['off', 'detached', 'frozen', 'suspended'].includes(shownOf(r.a)));

/** Online first, then what needs a look (the most urgent on top), then the ones with nothing behind them, then the ended. */
export const orderOf = (r: Held, urgency: (d: Domain) => number): number =>
  r.answer === 'on' ? 0 : r.answer === 'unsure' ? 0.5 : r.answer === 'look' ? 1 + (r.d ? urgency(r.d) : 3) / 10 : r.answer === 'soon' ? 1.95 : r.answer === 'none' ? 2 : 3;
