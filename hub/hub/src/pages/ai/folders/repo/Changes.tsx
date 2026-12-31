// What changed in the folder, as a good git program shows it: the files at the start with the commit box under them, the chosen file's
// change beside them (the first one by itself). Where both do not fit they come one after the other: the list, then the file with a way back.
//   - A file stands there once, whatever part of it is staged: a commit takes everything, so staged is one quiet word on its row and
//     the head of its part in the change.
//   - New files are only counted by the computer, never named: they are one row, so the number in the tab and the rows agree.
import { codeLangOfPath, Button, CopyButton, EmptyState, Icon, Skeleton, useDataView, useSearchParam, useStrings, type IconName } from '@kit';
import { CodeLines } from '@kit/chat/side/CodeLines';
import { ListSearch } from '@kit/data/ListSearch';
import { useContentNarrow } from '@kit/media';
import { useMemo, useState, type ReactNode } from 'react';
import type { FileDiff } from '../logic';
import strings from '../strings.en.json';
import { nameAndPlace, piecesOf, type ChangedFile } from './patch.pure';
import s from './repo.module.css';

const NO_COLUMNS: readonly never[] = [];
/** The row of the new files the computer only counts. */
const NEW = '+new';
/** A name longer than this keeps its last letters in sight where it is cut. */
const LONG_NAME = 26;
const NAME_END = 11;
/** From this many files on, a field finds one by its name. */
const FIND_FROM = 12;
/** Lines of one part drawn at first; the rest at a press, so that a file of 50,000 lines opens at once. */
const FIRST_LINES = 800;
/** Narrower than this the list and the change stand one after the other. */
const BOTH_FIT = 820;

const SIGN: Record<FileDiff['kind'], IconName> = { M: 'pen', A: 'plus', D: 'minus', R: 'arrow-right', U: 'warn' };

export interface ChangesProps {
  /** Both reads as one list; undefined while they are out. */
  readonly files: readonly ChangedFile[] | undefined;
  /** How many new files the computer counts beside them. */
  readonly fresh: number;
  /** The change was longer than what the computer sends. */
  readonly truncated: boolean;
  /** The commit box, under the files. */
  readonly commit: ReactNode;
}

export function Changes({ files, fresh, truncated, commit }: ChangesProps) {
  const t = useStrings(strings);
  const [box, narrow] = useContentNarrow(BOTH_FIT);
  const [asked, setAsked] = useSearchParam('file');
  const all = files ?? [];
  const view = useDataView<(typeof all)[number]>({ rows: files, columns: NO_COLUMNS, getRowId: (f) => f.path, search: (f) => [f.path], param: 'ch' });
  const words = view.q.trim();
  const shown = view.matchedRows;
  const picked = asked === NEW && fresh > 0 ? NEW : all.find((f) => f.path === asked)?.path;
  // By itself the first file that has lines to read opens, a conflict before any other.
  const first = all.find((f) => f.kind === 'U') ?? all.find((f) => f.kind !== 'D' && f.added + f.removed > 0) ?? all[0];
  const open = picked ?? (narrow ? undefined : first?.path ?? (fresh > 0 ? NEW : undefined));
  const file = all.find((f) => f.path === open);
  const pick = (id: string | undefined) => setAsked(id, { keepScroll: true, replace: !narrow });

  if (files && !all.length && !fresh) return <div ref={box} className={s.calm}><EmptyState size="sm" icon="check" title={t('changes.none')} body={t('changes.noneWhy')} /></div>;
  const listed = !narrow || open === undefined;
  return (
    <div ref={box} className={s.both} data-one={narrow || undefined}>
      {listed ? (
        <div className={s.side}>
          {all.length >= FIND_FROM ? <div className={s.find}><ListSearch view={view} label={t('changes.find')} size="md" /></div> : null}
          {files ? (
            <ul className={s.files} aria-label={t('changes.table')}>
              {shown.map((f) => <li key={f.path}><FileRow file={f} on={f.path === open} onPress={() => pick(f.path)} /></li>)}
              {fresh > 0 && !words ? (
                <li>
                  <button type="button" className={s.row} aria-current={open === NEW || undefined} onClick={() => pick(NEW)}>
                    <span className={s.sign} data-kind="A"><Icon name="plus" size="sm" /></span>
                    <span className={s.name}>{t('changes.fresh', { count: fresh })}</span>
                    <span className={s.place}>{t('changes.freshWord')}</span>
                  </button>
                </li>
              ) : null}
              {words && !shown.length ? <li className={s.nothing}>{t('changes.findNone')}</li> : null}
            </ul>
          ) : <div className={s.waits}><Skeleton variant="table" rows={4} columns={1} /></div>}
          {truncated ? <p className={s.cut}>{t('changes.truncated')}</p> : null}
          <div className={s.commit}>{commit}</div>
        </div>
      ) : null}
      {!narrow || open !== undefined ? (
        <div className={s.main}>
          {narrow ? <div className={s.back}><Button size="sm" variant="ghost" icon="chevron-left" onPress={() => pick(undefined)}>{t('changes.back')}</Button></div> : null}
          {open === NEW ? <FreshFiles count={fresh} /> : file ? <FileChange key={file.path} file={file} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function PlusMinus({ file }: { file: Pick<ChangedFile, 'added' | 'removed' | 'binary'> }) {
  if (file.binary || (!file.added && !file.removed)) return null;
  return <span className={s.lines}>{file.added ? <b data-t="+">+{file.added}</b> : null}{file.removed ? <b data-t="-">−{file.removed}</b> : null}</span>;
}

function FileRow({ file, on, onPress }: { file: ChangedFile; on: boolean; onPress: () => void }) {
  const t = useStrings(strings);
  const { name, place } = nameAndPlace(file.path);
  return (
    <button type="button" className={s.row} aria-current={on || undefined} title={file.path} onClick={onPress}>
      <span className={s.sign} data-kind={file.kind}><Icon name={SIGN[file.kind]} size="sm" /></span>
      {name.length > LONG_NAME ? <span className={s.name} translate="no" data-long=""><span>{name.slice(0, -NAME_END)}</span><span>{name.slice(-NAME_END)}</span></span> : <span className={s.name} translate="no">{name}</span>}
      <PlusMinus file={file} />
      <span className={s.place}>
        {place ? <bdi dir="ltr" translate="no">{place}</bdi> : null}
        <span>{t(`changes.kind.${file.kind}` as const)}</span>
      </span>
      {file.staged ? <span className={s.staged}>{t('changes.group.staged')}</span> : null}
    </button>
  );
}

function FreshFiles({ count }: { count: number }) {
  const t = useStrings(strings);
  return <div className={s.calm}><EmptyState size="sm" icon="plus" title={t('changes.fresh', { count })} body={t('changes.freshWhy')} /></div>;
}

function FileChange({ file }: { file: ChangedFile }) {
  const t = useStrings(strings);
  const { name, place } = nameAndPlace(file.path);
  const parts = [file.staged, file.open].filter((p): p is FileDiff => p !== null);
  return (
    <section className={s.change} aria-label={t('changes.diffOf', { path: file.path })}>
      <header className={s.top}>
        <h3 className={s.path} translate="no" title={file.path}>{place ? <span>{place}/</span> : null}<strong>{name}</strong></h3>
        <PlusMinus file={file} />
        <span className={s.quiet}>{file.from ? t('changes.renamedFrom', { from: file.from }) : t(`changes.kind.${file.kind}` as const)}</span>
        <CopyButton label={t('changes.copy')} getValue={() => parts.map((p) => p.text).join('\n')} exact className={s.copy} />
      </header>
      {parts.map((p) => (
        <Part key={p === file.staged ? 'staged' : 'open'} part={p} title={parts.length > 1 ? t(p === file.staged ? 'changes.group.staged' : 'changes.group.unstaged') : null} />
      ))}
    </section>
  );
}

function Part({ part, title }: { part: FileDiff; title: string | null }) {
  const t = useStrings(strings);
  const [whole, setWhole] = useState(false);
  const pieces = useMemo(() => piecesOf(part.text), [part.text]);
  const total = pieces.reduce((n, p) => n + p.lines.length, 0);
  const lang = codeLangOfPath(part.path) ?? '';
  let room = whole ? Infinity : FIRST_LINES;
  const drawn = pieces.flatMap((p) => {
    if (room <= 0) return [];
    const lines = p.lines.length > room ? p.lines.slice(0, room) : p.lines;
    room -= lines.length;
    return [{ ...p, lines }];
  });
  return (
    <div className={s.part}>
      {title ? <h4 className={s.partName}>{title}</h4> : null}
      {!pieces.length ? <p className={s.noLines}>{t(part.binary ? 'changes.binaryWhy' : 'changes.noLines')}</p> : null}
      {drawn.map((p, i) => (
        <div key={i} className={s.piece}>
          {i > 0 || (p.from ?? 1) > 1 ? <p className={s.where}>{p.from !== null ? t('changes.fromLine', { line: p.from }) : null}{p.within ? <code translate="no">{p.within}</code> : null}</p> : null}
          <CodeLines path={part.path} lines={p.lines} lang={lang} onRemark={undefined} />
        </div>
      ))}
      {!whole && total > FIRST_LINES ? <div className={s.rest}><Button size="sm" variant="secondary" onPress={() => setWhole(true)}>{t('changes.showAll', { count: total })}</Button></div> : null}
    </div>
  );
}
