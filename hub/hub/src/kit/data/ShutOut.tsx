// "Your access rules keep this Hub out": the one notice for it, in the same words wherever a page could not read a computer for
// that reason. core/shut-out.ts knows why, ShutOut.pure.ts puts the computers with the same reason together.
//
// Contract, in plain words:
//   - ShutOutLines: one line per reason, in the look of the list of failed reads it stands in (ComputerReads gives its Line).
//     ShutOutState: the same words in an empty place, where a page has nothing to show because of it. A failed read's
//     ErrorState, Band and ProgramDoor draw it by themselves: a page only passes on the error.
//   - It never offers "Try again" for the refused reads: the same rule gives the same answer. Only rules that could not be read
//     have one, and it reads the rules, and so has a hook's refusal, because nothing tells the Hub that a hook changed. Once the computer let the Hub in, a refusal still on screen is past: its place reads
//     again by itself and draws nothing of the reason meanwhile.
//   - "Look at the rules" opens the rules where the reason stands: the project's, else the computer's own. Whoever does not own
//     the project, and an access key, get a sentence who can change it and no button.
import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { askShutOut, computerSel, hostEnv, probeShutOut, readShutOutAgain, shutOut, shutWhole, useShutOutRev, type ShutOut, type Target } from '@core';
import { useShellData } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { useGo } from '../nav';
import { Band, type BandProps } from '../states/Band';
import { EmptyState, ErrorState, Skeleton, type EmptyStateProps } from '../states/States';
import kitStrings from '../strings.en.json';
import { useStrings } from '../strings';
import { CodeLine } from './Ids';
import { maskId } from './Ids.pure';
import type { ReadLineProps } from './ComputerReads.shared';
import { SaidLines } from './SaidLines';
import type { ComputerReadFailure } from './computerRead';
import { letsWords, namesOf, shutComputerOf, shutGroups, shutIsPast, shutSuspectOf, type ShutGroupView, type ShutRow } from './ShutOut.pure';
import strings from './ShutOut.strings.en.json';
import s from './ShutOut.module.css';

/** So many computers are named; the rest are counted. */
const NAMES_MAX = 8;

/** The groups of these computers, once each has said what is known; reads what is not. */
function useShutGroups(rows: readonly ShutRow[]): readonly ShutGroupView[] {
  const rev = useShutOutRev();
  const ids = rows.map((r) => r.computer).join(' ');
  useEffect(() => { if (ids) askShutOut(ids.split(' ')); }, [ids, rev]);
  return shutGroups(rows);
}

/** For each failed read the computer whose access rules explain it, or null; kept up to date while it is shown. `again` reads one
 *  of them again: called once for a refusal that is past, because the computer let the Hub in since. */
export function useShutErrors(errors: readonly unknown[], again?: (i: number) => unknown): readonly (string | null)[] {
  const rev = useShutOutRev();
  const ask = [...new Set(errors.map(shutSuspectOf))].filter(Boolean).join(' ');
  useEffect(() => { if (ask) askShutOut(ask.split(' ')); }, [ask, rev]);
  const told = useRef(new WeakSet<object>()).current;
  const latest = useRef(again);
  latest.current = again;
  useEffect(() => {
    errors.forEach((e, i) => {
      if (typeof e !== 'object' || e === null || told.has(e) || !shutIsPast(e)) return;
      told.add(e);
      void latest.current?.(i);
    });
  });
  return errors.map(shutComputerOf);
}

/** The words of one reason. */
function useShutWords(): (g: ShutGroupView) => { title: string; why: string; names: string | null } {
  const t = useStrings(strings);
  const listed = useShellData().computers;
  const nameOf = (r: ShutRow): string => r.name || listed.find((c) => c.id === r.computer)?.name || r.computer;
  return ({ rows, own, why }) => {
    const count = rows.length, name = namesOf([nameOf(rows[0]!)]), names = rows.map(nameOf);
    const title = t(why.kind === 'linksOff' ? 'title.off' : why.may === 'owner' ? 'title.own' : 'title.any', { count, name });
    return {
      title,
      why: [whyWords(why, t), own.length > 0 ? t('why.own', { count: own.length, names: namesOf(own.map(nameOf)) }) : ''].filter(Boolean).join(' '),
      // A language with one form for every number only counts in the title.
      names: count === 1 && title.includes(name) ? null : count > NAMES_MAX ? t('names.more', { names: names.slice(0, NAMES_MAX - 1).join(', '), count: count - NAMES_MAX + 1 }) : t('names', { names: namesOf(names) }),
    };
  };
}
function whyWords(w: ShutOut, t: ReturnType<typeof useStrings<typeof strings>>): string {
  if (w.at === 'reading') return '';
  if (w.at === 'unread') return t('why.unread');
  if (w.may === 'key') return t('why.key');
  if (w.may === 'member') return w.projectName ? t('why.member', { project: w.projectName }) : t('why.memberUnnamed');
  if (w.kind === 'script') return t('why.hook');
  if (w.kind === 'linksOff') return '';
  if (!w.closed) return t('why.soon');
  const { kind, words, count } = letsWords(w), project = w.projectName ?? namesOf([w.project]), own = w.where === 'computer';
  if (kind === 'nobody' && w.sites) return own ? t('why.computerSites') : t('why.projectSites', { project });
  if (kind === 'nobody') return own ? t('why.computerNobody') : t('why.projectNobody', { project });
  if (kind === 'ips' && count === 1 && !words.includes('/')) return own ? t('why.computerIp', { groups: words }) : t('why.projectIp', { project, groups: words });
  if (kind === 'ips') return own ? t('why.computerIps', { groups: words }) : t('why.projectIps', { project, groups: words });
  return own ? t('why.computer', { count, groups: words }) : t('why.project', { count, project, groups: words });
}

/** In a terminal the command that shows the rules of the first computer: the one that prints who gets in and no password or key.
 *  Null in a browser, and for whoever can't change the rules. */
function useShutCommand(): (g: ShutGroupView) => ReactNode {
  const t = useStrings(strings);
  const listed = useShellData().computers;
  if (hostEnv().browserPage === true) return () => null;
  return ({ why, rows }) => {
    if (why.at !== 'known' || why.may !== 'owner') return null;
    const { computer, name } = rows[0]!, command = (id: string): string => `hoody computers proxy permissions effective get -c ${id}`;
    return <>{t('command', { name: name || listed.find((c) => c.id === computer)?.name || maskId(computer) })} <CodeLine value={command(maskId(computer))} copy={command(computer)} /></>;
  };
}

/** Where the rules of this reason are changed, or null for whoever can't change them (or while that is not known). */
function useRulesPath(): (g: ShutGroupView) => string | null {
  const page = usePageLink('computers');
  const listed = useShellData().computers;
  return ({ why, rows }) => {
    if (!page || why.may !== 'owner') return null;
    if (why.where !== null && why.where !== 'computer') return `/computers/projects?psel=${encodeURIComponent(`${why.projectName ?? ''}.${why.project.slice(-4)}`)}&win=project-rules`;
    const id = rows[0]!.computer;
    return `/computers?sel=${encodeURIComponent(computerSel({ id, name: listed.find((c) => c.id === id)?.name ?? 'computer' }))}&tab=permissions`;
  };
}

/** What a person can do about one reason. `primary`: in an empty place, where the first is the page's main action. `onRules`: the
 *  computer's own rules stand right there. `onFollow`: the way to the rules was taken. */
function useShutActions(onFollow?: () => void): (g: ShutGroupView, primary?: boolean, onRules?: boolean) => ReactNode {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const go = useGo();
  const pathOf = useRulesPath();
  return (g, primary = false, onRules = false) => {
    const ids = g.rows.map((r) => r.computer), path = onRules && g.why.where === 'computer' ? null : pathOf(g);
    const retry = { words: kt('action.retry'), press: () => readShutOutAgain(ids) }, unread = g.why.at === 'unread';
    const all = [
      unread ? retry : null,
      path ? { words: t('look'), press: () => { onFollow?.(); go(path); } } : null,
      g.why.kind === 'script' && !unread ? retry : null,
    ].filter((a) => a !== null);
    if (all.length === 0) return null;
    return <>{all.map(({ words, press }, i) => (primary ? <Button key={words} literal variant={i === 0 ? 'primary' : 'secondary'} onPress={press}>{words}</Button> : <TextButton key={words} literal onPress={press}>{words}</TextButton>))}</>;
  };
}

export interface ShutOutLinesProps {
  rows: readonly ShutRow[];
  Line: ComponentType<ReadLineProps>;
}

/** One line per reason (see the contract). */
export function ShutOutLines({ rows, Line }: ShutOutLinesProps) {
  const groups = useShutGroups(rows);
  const words = useShutWords();
  const actions = useShutActions();
  const command = useShutCommand();
  return (
    <>
      {groups.map((g) => {
        const { title, why, names } = words(g), said = [why, names].filter(Boolean).join(' '), line = command(g);
        return <Line key={g.key} main live words={title} previous={said || line ? <>{said}{said && line && ' '}{line}</> : undefined} actions={actions(g)} />;
      })}
    </>
  );
}

export interface ShutOutStateProps extends Pick<EmptyStateProps, 'size' | 'place' | 'className'> {
  /** The computers this place could not be filled from. */
  computers: readonly ShutRow[];
}

/** The same words where a page has nothing to show because of it (see the contract). Several reasons: the first with its
 *  buttons, the others as sentences under it. */
export function ShutOutState({ computers, size, place, className }: ShutOutStateProps) {
  const groups = useShutGroups(computers);
  const words = useShutWords();
  const actions = useShutActions();
  const command = useShutCommand();
  const [first, ...rest] = groups;
  // The rules let the Hub in by now: the page is about to read again.
  if (!first) return size === 'compact' ? null : <Skeleton rows={3} />;
  const { title, why, names } = words(first), line = command(first);
  // One line in a small place: the form of a failed read there, which wraps (an empty place's one line is cut).
  if (size === 'compact') return <ErrorState size="compact" title={title} body={null} secondary={actions(first)} {...(className ? { className } : {})} />;
  const said = [why, names, ...rest.flatMap((g) => { const w = words(g); return [[w.title, w.why].filter(Boolean).join(' '), w.names]; })].filter((x): x is string => x !== null && x !== '');
  return (
    <EmptyState
      icon="lock"
      {...(size ? { size } : {})}
      {...(place ? { place } : {})}
      {...(className ? { className } : {})}
      title={title}
      body={<SaidLines lines={said} />}
      action={actions(first, true)}
      hint={line || undefined}
    />
  );
}

export interface ShutOutNoteProps {
  computers: readonly ShutRow[];
  /** With who the rules let in, and the names of the computers. */
  full?: boolean;
  /** The way to the rules was taken: the window this stands in closes. */
  onFollow?: () => void;
}

/** The same words as text, one line per reason: at the end of a list, in a small window. It has the look of the text around it. Nothing
 *  where the Hub gets in. */
export function ShutOutNote({ computers, full = false, onFollow }: ShutOutNoteProps) {
  const groups = useShutGroups(computers);
  const words = useShutWords();
  const actions = useShutActions(onFollow);
  return <>{groups.map((g) => {
    const { title, why, names } = words(g);
    return <p key={g.key} className={s.note}>{(full ? [title, why, names] : [title]).filter(Boolean).join(' ')} {actions(g)}</p>;
  })}</>;
}

/** Only the title, for a button that opens the rest; '' where the Hub gets in. All computers count together, whatever rule it is. */
export function useShutTitle(computers: readonly ShutRow[]): string {
  const t = useStrings(strings);
  const listed = useShellData().computers;
  const groups = useShutGroups(computers);
  const say = (key: 'title.off' | 'title.own' | 'title.any', of: readonly ShutGroupView[]): string => {
    const rows = of.flatMap((g) => g.rows), one = rows[0];
    return one ? t(key, { count: rows.length, name: namesOf([one.name || listed.find((c) => c.id === one.computer)?.name || one.computer]) }) : '';
  };
  const rules = groups.filter((g) => g.why.kind !== 'linksOff');
  return [say(rules.every((g) => g.why.may === 'owner') ? 'title.own' : 'title.any', rules), say('title.off', groups.filter((g) => g.why.kind === 'linksOff'))].filter(Boolean).join(' ');
}

/** For a place that holds nothing but failed reads: ShutOutState when the access rules explain every one of them, else `children`
 *  (the list of failed reads). */
export function ShutOutOr({ failures, children, ...state }: { failures: readonly ComputerReadFailure[]; children: ReactNode } & Pick<ShutOutStateProps, 'size' | 'place'>) {
  const at = useShutErrors(failures.map((f) => (f.reason === undefined ? f.error : null)), (i) => failures[i]?.retry?.());
  const shut = failures.flatMap((f, i) => { const computer = at[i] ?? null; return computer === null ? [] : [{ computer, name: f.name }]; });
  return failures.length > 0 && shut.length === failures.length ? <ShutOutState computers={shut} {...state} /> : children;
}

export interface ShutOutBandProps extends Pick<BandProps, 'size' | 'flush' | 'over' | 'onDismiss' | 'closeLabel' | 'live' | 'className'> {
  computer: string;
  /** It stands above this computer's own rules: no button that leads to them. */
  onRules?: boolean;
}

/** The same words as a band, in the place and size of the band that would have said that the read failed. */
export function ShutOutBand({ computer, onRules = false, ...band }: ShutOutBandProps) {
  const [g] = useShutGroups([{ computer }]);
  const words = useShutWords();
  const actions = useShutActions();
  if (!g) return null;
  const { title, why } = words(g);
  return <Band tone="neutral" icon="lock" {...band} actions={actions(g, false, onRules)}>{[title, why].filter(Boolean).join(' ')}</Band>;
}

/** useShutOut for a place that calls none of a computer's programs by itself (its own page, with the launchers): one of them is asked
 *  once, where the computer has access rules. null: nothing to ask, the answer is false. */
export function useShutCheck(target: Target | null): boolean {
  const id = target?.container.id, latest = useRef(target), rev = useShutOutRev();
  latest.current = target;
  // Again with each change of what is known: the list that says where rules are may come after this place is drawn (core asks once).
  useEffect(() => { if (latest.current) probeShutOut(latest.current); }, [id, rev]);
  return useShutOut(id);
}
/** Its band. Nothing where the Hub gets in, or no answer decides it. */
export function ShutOutCheck({ target, size, onRules }: { target: Target } & Pick<BandProps, 'size'> & Pick<ShutOutBandProps, 'onRules'>) {
  return useShutCheck(target) ? <ShutOutBand computer={target.container.id} {...(size ? { size } : {})} {...(onRules ? { onRules } : {})} /> : null;
}

/** For a page that reads several programs of one computer and keeps of a failed read only that it was refused: whether the access
 *  rules keep this Hub out of it. `again`: reads the page once more when they let the Hub in. */
export function useShutOut(computer: string | undefined, again?: () => unknown): boolean {
  useShutOutRev();
  const shut = computer !== undefined && shutWhole(computer);
  const was = useRef<string | null>(null), latest = useRef(again);
  latest.current = again;
  useEffect(() => {
    if (was.current !== null && was.current === computer && !shut) void latest.current?.();
    was.current = shut ? computer! : null;
  }, [computer, shut]);
  return shut;
}

/** Of these computers, whose read failed, the ones where a refusal is the reason (also of one address only). */
export function useShutComputers(ids: readonly string[]): readonly string[] {
  useShutOutRev();
  return ids.filter((id) => shutOut(id) !== null);
}