// ResultRow: what a finished turn made, under its last reply. `Site atlas · port 3000
// [Open] [⋯]` when the reply links a running web port of yours (Open: a new tab until Live view exists; ⋯: Copy and, where the host
// allows, Put on Board), and `6 files changed [Show edits]` when the turn's edit tools changed files (it opens Details on Edits; "review" is only
// the second model's, ReviewStrip.tsx).
// Nothing is guessed: no link, no site; no edit, no count. The count is all a block carries: the files are the snapshot's own,
// in memory only. A turn's question or approval stays first: the row is part of the reply, which follows it.
import { memo, useMemo, useRef, useState } from 'react';
import { Button } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { ActionMenu, type MenuAction } from '../overlays/Overlays';
import { openOutside } from '../states/openOutside';
import { useStrings } from '../strings';
import { useLinkHost, worksAtHome } from './linkHost';
import { markLabel } from './markLabel';
import { PathMark, pressable } from './PathMark';
import { siteMark } from './Reply';
import { PixelSign } from '../PixelSign';
import { clean, scrubSecrets } from './code';
import { Icon } from '../icons';
import type { EditView, StepView } from './source';
import { ThingRoom, ThingRows } from './things/ThingMark';
import { NO_THINGS } from './things/things.pure';
import { useNearThings, useTouched, useWaiting } from './things/Things';
import { changedIn, checksOf, linesIn } from './turnFacts.pure';
import markStrings from './LinkMark.strings.en.json';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

export interface ResultRowProps {
  /** The finished reply's text: its site is read from its own links. */
  text: string;
  /** How many files the turn's edit tools changed (or may have); absent or 0: none. */
  files?: number;
  /** Opens Details on Edits; absent where the chat has no Details (the dock, a Board tile): the count stays, without Show edits. */
  onReview?: () => void;
  /** The chat's known edits, oldest first, for the newest turn only: the last `files` files of them are this turn's, by name. */
  edits?: readonly EditView[];
  /** The turn's own steps: what was checked, and the lines of a file it changed once. */
  steps?: readonly StepView[];
}

const NONE: readonly StepView[] = [];
const NAMES = 3;
const CHECKS = 2;
const OLDER = 2;
/** This turn's files, newest last, when the list holds them all; none when it does not (nothing is guessed). */
function turnEdits(edits: readonly EditView[] | undefined, n: number): readonly EditView[] {
  if (!edits || n === 0) return [];
  const seen = new Map<string, EditView>();
  for (let i = edits.length - 1; i >= 0 && seen.size < n; i -= 1) { const e = edits[i]!; if (!seen.has(e.path)) seen.set(e.path, e); }
  return seen.size === n ? [...seen.values()].reverse() : [];
}

// A computer's address holds its ids: it is never put in the page (the Link rule), so Open is a button, as a mark's Open is.
const openTab = (href: string) => {
  openOutside(href);
};

/** Only a turn that changed a note listens for the notes' names, and when these come only its rows of notes are drawn again, not the whole card. */
export function ResultRow(props: ResultRowProps) {
  return props.steps?.some((r) => r.notes?.some((x) => x.did === 'changed')) ? <NotesResult {...props} /> : <Result {...props} notes={0} />;
}
function NotesResult(props: ResultRowProps) {
  return <Result {...props} notes={useTouched(props.steps).length + useWaiting(props.steps)} />;
}
/** The rows of the notes, near the screen; until then only their room (things/Things.tsx). */
function NoteRows({ steps, count }: { steps: readonly StepView[]; count: number }) {
  const box = useRef<HTMLDivElement>(null);
  const near = useNearThings(box, `notes|${steps[0]?.id ?? ''}`) !== NO_THINGS;
  return near ? <NearNotes steps={steps} /> : <ThingRoom count={count} box={box} />;
}
function NearNotes({ steps }: { steps: readonly StepView[] }) {
  return <ThingRows touched={useTouched(steps)} waiting={useWaiting(steps)} />;
}

/** `notes`: so many notes stand in it, or will once their names are known. */
const Result = memo(function Result({ text, files, edits, steps = NONE, onReview, notes }: ResultRowProps & { notes: number }) {
  const t = useStrings(strings);
  const mt = useStrings(markStrings);
  const host = useLinkHost();
  const [all, setAll] = useState(false);
  // Read once per reply: the transcript draws every finished reply again while a new one streams.
  const site = useMemo(() => siteMark(text, host), [text, host]);
  const n = files && files > 0 ? files : 0;
  // A turn that made nothing has no result to show; its checks stand in its opened work.
  if (!site && !n && !notes) return null;
  const checks = checksOf(steps).slice(-CHECKS);
  const names = turnEdits(edits, n);
  // An older turn: its files by name in the same line, from its own steps, where these name them all.
  const past = edits || n === 0 ? [] : changedIn(steps);
  const older = past.length === n ? past : [];
  const moreOlder = older.length > OLDER ? older.length - OLDER : 0;
  // The sum only where every file's lines are known, and only of several: one file's own row says it already.
  const known = names.length > 1 ? names.map((e) => linesIn(e, steps)) : [];
  const total = known.length > 0 && known.every((x) => x !== null) ? known.reduce((a, x) => ({ plus: a.plus + x!.plus, minus: a.minus + x!.minus }), { plus: 0, minus: 0 }) : null;
  const label = site ? markLabel(site, mt) : '';
  const href = site?.open?.k === 'tab' ? site.open.href : '';
  // Beside the chat where the host has a place for it; the new tab is then in the menu.
  const beside = href ? host?.beside : undefined;
  const items: MenuAction[] = [];
  if (site) {
    if (beside) items.push({ id: 'tab', label: mt('mark.newTab'), icon: 'external', onAction: () => openTab(href) });
    items.push({ id: 'copy', label: mt('mark.copy'), icon: 'external', copy: site.copy, onAction: () => undefined });
    const board = site.board && host?.boardAdd ? host.boardAdd({ ...site.board, label }) : '';
    if (board) items.push({ id: 'board', label: mt('mark.board'), icon: 'board', onAction: () => host?.openHub(board) });
  }
  return (
    <div className={s.result} data-result-row>
      {notes > 0 && <NoteRows steps={steps} count={notes} />}
      {href && (
        <div className={s.resultPart} data-result-site>
          <PixelSign name="web" size={18} />
          <span className={s.resultWords} translate="no">{t('result.site', { label })}</span>
          <Button size="sm" variant="secondary" aria-label={t(beside ? 'result.openBeside' : 'result.openName', { label })} onPress={() => (beside ? beside({ url: href }) : openTab(href))}>{t('result.open')}</Button>
          <ActionMenu items={items} label={mt('mark.more', { label })} size="sm" />
        </div>
      )}
      {n > 0 && (
        <div className={s.resultPart} data-result-files>
          <PixelSign name="list" size={18} />
          <span className={s.resultWords}>{t(n === 1 ? 'result.file' : 'result.files', { n })}{total && <span className={s.resultSum}><span className={s.plus}>+{total.plus}</span> <span className={s.minus}>−{total.minus}</span></span>}
            {older.length > 0 && <span className={s.resultOlder}><bdi dir="ltr" translate="no" title={older.map((x) => clean(scrubSecrets(x.path), 300).text).join('\n')}>{older.slice(0, OLDER).map((x) => clean(scrubSecrets(x.name), 120).text).join(', ')}</bdi>{moreOlder > 0 && <span>{t('result.andMore', { n: moreOlder })}</span>}</span>}
          </span>
          {onReview && <TextButton onPress={onReview} aria-label={t('result.reviewName', { files: t(n === 1 ? 'result.file' : 'result.files', { n }) })}>{t('result.review')}</TextButton>}
        </div>
      )}
      {names.length > 0 && (
        <ul className={s.resultFiles}>
          {(all ? names : names.slice(-NAMES)).map((e) => {
            const lines = linesIn(e, steps);
            const name = clean(scrubSecrets(e.path.slice(e.path.lastIndexOf('/') + 1)), 120).text;
            return (
              <li key={e.id}>
                <bdi dir="ltr" translate="no" title={clean(scrubSecrets(e.path), 300).text}>{e.open && e.verb !== 'deleted' ? host && pressable(e.path) ? <PathMark target={e.path} exact>{name}</PathMark> : !worksAtHome(host) ? name : <Link href={e.open} variant="plain" className={s.resultFile} aria-label={t('result.openFile', { name })}>{name}</Link> : name}</bdi>
                {lines ? <span><span className={s.plus}>+{lines.plus}</span> <span className={s.minus}>−{lines.minus}</span></span> : <span className={s.resultVerb}>{t(`result.verb.${e.verb}`)}</span>}
              </li>
            );
          })}
          {!all && names.length > NAMES && <li><TextButton onPress={() => setAll(true)}>{t('result.more', { n: names.length - NAMES })}</TextButton></li>}
        </ul>
      )}
      {checks.map((c) => (
        <div key={c.id} className={s.resultPart} data-result-check>
          <Icon name={c.ok ? 'check' : 'x'} size="sm" className={c.ok ? s.checkOk : s.checkBad} />
          <span className={s.resultWords}>{t(c.ok ? 'result.checked' : 'result.checkFailed')} <code className={s.resultCode} dir="ltr" translate="no">{clean(scrubSecrets(c.command), 160).text}</code></span>
          {c.time && <span className={s.resultVerb}>{c.time}</span>}
        </div>
      ))}
    </div>
  );
});
