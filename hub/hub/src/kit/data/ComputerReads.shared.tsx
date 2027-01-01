// One disclosure for the whole list. The terminal and web only differ in how a line wraps.
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { loginWanted, onLoginSaved, openLogin, reachOf, routeScopeOf, SourceError, useLoginRev } from '@core';
import { Disclosure } from '../controls/Disclosure';
import { TextButton } from '../controls/Link';
import { ErrorDetails } from '../states/ErrorDetails';
import { errorSentence, infoOf } from '../states/errorDetails.pure';
import { RestartLine } from '../states/RestartComputer';
import stateStrings from '../states/strings.en.json';
import { useStrings } from '../strings';
import { When } from './When';
import { maskId } from './Ids.pure';
import { groupReads, readReason, type ComputerReadFailure, type ReadReason, type ReadSource, type ReadWords } from './computerRead';
import { ShutOutLines, useShutErrors } from './ShutOut';
import strings from './GroupNotes.strings.en.json';

export interface ComputerReadsProps {
  failures: readonly ComputerReadFailure[];
  /** The page's own sentence for a reason it can say more precisely, for every failure with that reason (ReadWords). */
  words?: ReadWords;
}

export interface ReadLineProps {
  context?: string;
  previous?: ReactNode;
  words: ReactNode;
  actions?: ReactNode;
  main?: boolean;
  /** The server's wait ("Try again in 3 s."), drawn after the words and never inside the live region: it ticks every
   *  second. */
  wait?: string;
  /** A single failure: its words (with the context) are the polite live region, so a screen reader hears them when the
   *  notice appears and when the reason changes. */
  live?: boolean;
  /** A group: the summary a screen reader hears (a polite status of its own), never the opened list. */
  announce?: string;
}

/** Who refused, from the declared route the error kept: the Hoody API or a program on the computer. */
function sourceOf(route: string | null): ReadSource {
  const scope = routeScopeOf(route);
  return scope === 'base' || scope === 'realm' ? 'hoody' : scope === 'agent' || scope === 'kit' ? 'program' : null;
}

/** Keep the wait anchored to the rejection through a redraw, a fold and a held retry. */
function describeRead(row: ComputerReadFailure, now: number) {
  const info = row.error == null ? null : infoOf(row.error);
  const source = sourceOf(info?.route ?? (row.error instanceof SourceError ? row.error.route : null));
  const classified = info ? readReason(info, reachOf(row.error), source) : 'unknown';
  const forbidden = classified === 'unknown' && row.error instanceof SourceError && row.error.kind === 'forbidden';
  const reason: ReadReason = row.reason ?? (forbidden ? (source === 'program' ? 'refused' : 'access') : classified);
  const until = info?.retryAfterMs ? (row.at || Date.parse(info.at)) + info.retryAfterMs : 0;
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  const name = row.name?.replace(/[a-f0-9]{24}/gi, maskId);
  return { ...row, name, info, reason, seconds };
}

type Read = ReturnType<typeof describeRead>;

/** The failed reads, with those the computers' own access rules explain said once per reason (ShutOut.tsx) and never offered to
 *  be read again: the same rule gives the same answer. A page's own reason stands before them, but not "no answer": a Hub opened
 *  from disk can't read a refusal and gets none (ShutOut.pure.ts refusedAt). */
export function ReadList({ failures, words, Line }: ComputerReadsProps & { Line: ComponentType<ReadLineProps> }) {
  const at = useShutErrors(failures.map((f) => (f.reason === undefined || f.reason === 'unreachable' ? f.error : null)), (i) => failures[i]?.retry?.());
  const shut = failures.flatMap((f, i) => { const computer = at[i] ?? null; return computer === null ? [] : [{ f, computer, name: f.name }]; });
  const others = shut.length ? failures.filter((f) => !shut.some((s) => s.f === f)) : failures;
  if (!shut.length) return <OtherReads failures={others} words={words} Line={Line} />;
  return (
    <>
      <ShutOutLines rows={shut} Line={Line} />
      {others.length > 0 && <OtherReads failures={others} words={words} Line={Line} />}
    </>
  );
}

function OtherReads({ failures, words, Line }: ComputerReadsProps & { Line: ComponentType<ReadLineProps> }) {
  const t = useStrings(strings);
  const ts = useStrings(stateStrings);
  const [clock, tick] = useState(0);
  const now = Math.max(clock, Date.now());
  const reads = failures.map((f) => describeRead(f, now));
  const waiting = reads.some((r) => r.seconds > 0);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  // Keep the press busy across collapse and regrouping. Only retry callbacks enter this set.
  const inFlight = useRef(new Set<string>()).current;
  const [, redraw] = useState(0);
  const busy = (row: Read) => row.busy || inFlight.has(row.id);
  const retry = (rows: Read[]) => {
    // An inventory refresh can be shared by several rows. Send it just once.
    const calls = new Map<() => unknown, string[]>();
    for (const r of rows) {
      if (!r.retry || busy(r) || r.seconds) continue;
      inFlight.add(r.id);
      const ids = calls.get(r.retry);
      if (ids) ids.push(r.id);
      else calls.set(r.retry, [r.id]);
    }
    if (!calls.size) return;
    redraw((n) => n + 1);
    for (const [call, ids] of calls) {
      const settled = () => {
        for (const id of ids) inFlight.delete(id);
        redraw((n) => n + 1);
      };
      void Promise.resolve().then(() => call()).then(settled, settled);
    }
  };
  const many = reads.length > 1;
  // A computer that asks for a login (core/computer-login.ts): the row of the refused read leads to the Hub's form for that
  // address, and it is read again once the login was given.
  useLoginRev();
  const loginOf = (r: Read) => (r.info?.loginAt === undefined ? null : loginWanted(r.info.loginAt));
  const askedLogin = useRef<(computers: (at: string) => boolean) => void>(() => undefined);
  askedLogin.current = (has) => retry(reads.filter((r) => r.info?.loginAt !== undefined && has(r.info.loginAt)));
  useEffect(() => onLoginSaved((has) => askedLogin.current(has)), []);
  /** The reason's sentence: the page's own words first, then the kit's. */
  const sentence = (r: Read): string => {
    const own = words?.[r.reason];
    if (own) return own;
    if (r.info && ((r.reason === 'permission' && r.info.perm) || (r.reason === 'unknown' && r.info.status === 500))) return errorSentence(r.info);
    // An inventory read that got no reply says nothing about any one computer: the person's own connection may be down.
    return t(r.inventory && r.reason === 'unreachable' ? 'read.noAnswer' : `read.${r.reason}`);
  };
  const line = (r: Read) => {
    const action = r.action;
    const place = loginOf(r);
    const label = (text: string) => many && r.name ? t('groupNotes.actionOn', { action: text, name: r.name }) : undefined;
    const message = sentence(r);
    const plain = r.name ? t('groupNotes.named', { name: r.name, note: message }) : message;
    const words = r.restart && r.reason === 'update' ? <RestartLine {...r.restart}>{plain}</RestartLine> : plain;
    return (
      <Line key={r.id} main={!many} live={!many} wait={r.seconds ? t('read.wait', { seconds: r.seconds }) : undefined} context={r.context} previous={r.previous != null && <>{t('read.previous')} <When at={r.previous} /></>} words={words} actions={<>
        {place && <TextButton aria-label={label(ts('state.signIn'))} onPress={() => openLogin(place)}>{ts('state.signIn')}</TextButton>}
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- only a terminal page sets it (STATE_FIRST_FOCUS), when this state is all it shows */}
        {action && <TextButton literal aria-label={label(action.label)} busy={action.busy} isDisabled={action.disabled} autoFocus={action.autoFocus} onPress={action.onPress}>{action.label}</TextButton>}
        {r.retry && <TextButton aria-label={label(t('read.retry'))} busy={busy(r)} isDisabled={r.seconds > 0} onPress={() => retry([r])}>{t('read.retry')}</TextButton>}
        {r.info && <ErrorDetails error={r.info} mode="button" />}
      </>} />
    );
  };
  if (!many) return reads[0] ? line(reads[0]) : null;

  const groups = [...groupReads(reads)];
  const visible = groups.slice(0, 3);
  const rest = reads.length - visible.reduce((n, [, group]) => n + group.length, 0);
  const summary = visible.map(([reason, group]) => t(`read.group.${reason}`, { count: group.length }));
  if (rest) summary.push(t('read.rest', { count: rest }));
  const title = summary.join(' ');
  const retryable = reads.filter((r) => r.retry);
  // Ready: rows a press would retry now. A row still busy or waiting never holds back the others.
  const ready = retryable.filter((r) => !busy(r) && !r.seconds);
  const wait = ready.length ? 0 : Math.min(...retryable.filter((r) => !busy(r)).map((r) => r.seconds), Infinity);
  const waitShown = Number.isFinite(wait) ? wait : 0;
  return (
    <Line main announce={title} words={
      <Disclosure title={title} heading={false}>
        {groups.flatMap(([, group]) => group.map(line))}
      </Disclosure>
    } actions={retryable.length > 0 && (
      <TextButton literal busy={!ready.length && !waitShown} isDisabled={waitShown > 0} onPress={() => retry(ready)}>
        {waitShown ? t('read.wait', { seconds: waitShown }) : t('read.retryAll')}
      </TextButton>
    )} />
  );
}
