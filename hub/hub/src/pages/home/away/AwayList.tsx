// "While you were away" as Home draws it: a flat section with one line per thing (rows.ts says which). It never holds the
// page: while its sources answer it is one quiet line, and what could not be asked is named at its end.
import { Icon, Link, Section, TextButton, byLocale, cx, formatTime, useStrings, type IconName } from '@kit';
import { botShape } from '@kit/pure';
import { useState } from 'react';
import type { Away, AwayKind, AwayRow } from './rows';
import s from './away.module.css';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

const DAY_MS = 86_400_000;
const weekday = byLocale((l) => new Intl.DateTimeFormat(l, { weekday: 'short', hour: '2-digit', minute: '2-digit' }));
const older = byLocale((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
/** Names in one sentence, as the reader's language lists them. */
export const names = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
/** The same for a list of any length: up to four are named; of more, three, and how many others there are. */
export const fewNames = (all: readonly string[]): string => (all.length > 4 ? `${names().format(all.slice(0, 3))} +${all.length - 3}` : names().format(all));

/** A clock time today, with its day before that. */
export function shortWhen(at: number, now: number): string {
  if (new Date(at).toDateString() === new Date(now).toDateString()) return formatTime(at);
  return (now - at < 6 * DAY_MS ? weekday() : older()).format(at);
}

const ICON: Readonly<Record<Exclude<AwayKind, 'said'>, IconName>> = {
  mail: 'mail',
  linkNew: 'link',
  linkOn: 'link',
  stopped: 'computer',
  started: 'computer',
  failed: 'computer',
  runDone: 'kit-cron',
  runFailed: 'kit-cron',
  runLost: 'kit-cron',
  ended: 'programs',
};
const BAD: ReadonlySet<AwayKind> = new Set(['failed', 'runFailed', 'ended']);

/** Whose line it is. A thing without a name of its own is called by what it is. */
function whoOf(r: AwayRow, t: T): string {
  if (r.who) return r.who;
  if (r.kind === 'mail') return t('who.mail');
  if (r.kind === 'linkNew' || r.kind === 'linkOn') return t('who.link');
  return t(r.kind === 'ended' ? 'who.program' : 'who.schedule');
}

/** What happened, in the one sentence its source can give. */
export function saidOf(r: AwayRow, t: T): string {
  switch (r.kind) {
    case 'said':
      return t('said', { quote: r.quote ?? '' });
    case 'runDone':
    case 'runFailed':
    case 'runLost':
    case 'ended':
      return t(r.kind, { computer: r.computer ?? '', exit: r.exit ?? 0 });
    default:
      return t(r.kind, { count: r.count });
  }
}

function Mark({ row }: { row: AwayRow }) {
  if (row.kind !== 'said') return <span className={s.mark} data-bad={BAD.has(row.kind) ? '' : undefined} aria-hidden="true"><Icon name={ICON[row.kind]} /></span>;
  const [ink, path] = botShape(row.who);
  return <span className={s.mark} aria-hidden="true"><svg viewBox="0 0 16 16" focusable="false"><path fill={ink} d={path} fillRule="evenodd" /></svg></span>;
}

export interface AwayListProps {
  away: Away;
  now: number;
  /** Where a line leads: the page that holds the whole of it. */
  to: (row: AwayRow) => string;
  /** Lines shown before "more". */
  most?: number;
  /** Asks again what did not answer. */
  onAgain?: () => void;
  className?: string;
}

export function AwayList({ away, now, to, most = 6, onAgain, className }: AwayListProps) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  if (away.state === 'hidden') return null;
  const since = away.since === null ? null : shortWhen(away.since, now);
  const failed = away.missing.length > 0 || away.noAccount;
  // One line too many is shown: "1 more" would take its place.
  const rest = away.rows.length > most + 1 ? away.rows.length - most : 0;
  const shown = all || rest === 0 ? away.rows : away.rows.slice(0, most);
  // Nothing happened: the one line says since when, so the head does not say it a second time.
  const none = away.state === 'reading' ? t('reading') : since === null ? t('nothing.recent') : t(failed ? 'nothing.else' : 'nothing', { time: since });
  return (
    <Section
      className={className}
      title={t(since === null ? 'title.recent' : 'title')}
      actions={away.state === 'rows' && since !== null && <span className={s.quiet}>{t('since', { time: since })}</span>}
    >
      {away.state === 'rows' ? (
        <ol className={s.list}>
          {shown.map((r) => (
            <li key={r.id}>
              <Link variant="plain" className={s.row} href={to(r)}>
                <time className={s.time} dateTime={new Date(r.at).toISOString()}>{shortWhen(r.at, now)}</time>
                <Mark row={r} />
                <span className={s.words}>
                  <strong>{whoOf(r, t)}</strong>
                  <span className={cx(r.kind === 'said' && s.quote)}>{saidOf(r, t)}</span>
                </span>
                {r.kind === 'said' && r.count > 1 && <span className={s.quiet}>{t(r.more ? 'replies.least' : 'replies', { count: r.count })}</span>}
              </Link>
            </li>
          ))}
        </ol>
      ) : <p className={s.quiet} role="status">{/* reason: that nothing happened, or that it is being read, is one line under the title */}{none}</p>}
      {rest > 0 && <p className={s.foot}><TextButton onPress={() => setAll(!all)}>{all ? t('less') : t('more', { count: rest })}</TextButton></p>}
      {away.cut && <p className={s.foot}>{t('cut')}</p>}
      {failed && (
        <p className={s.foot} role="status">{/* reason: names what did not answer under the rows of what did; it has its own Check again */}
          <Icon name="warn" size="sm" />
          <span>{away.noAccount ? t('missing.account') : t('missing', { names: fewNames(away.missing) })}</span>
          {onAgain && <TextButton onPress={onAgain}>{t('again')}</TextButton>}
        </p>
      )}
    </Section>
  );
}
