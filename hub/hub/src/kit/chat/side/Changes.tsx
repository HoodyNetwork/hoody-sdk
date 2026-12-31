// What the agent's edit tools changed in this chat: the files, each with its change as lines. The newest file is open.
import { useContext, useMemo, useState } from 'react';
import { kitLang, scrubSecrets as hideKeys } from '../../agent/code';
import { useLinkHost, worksAtHome } from '../../agent/linkHost';
import { PathMark, pressable } from '../../agent/PathMark';
import { Icon } from '../../icons';
import { useStrings } from '../../strings';
import { CodeLines } from './CodeLines';
import { linesOf, short, type Edit } from './read.pure';
import { remarkKey, RemarksContext } from './remarks';
import strings from './side.strings.en.json';
import s from './side.module.css';
export function Changes({ edits, more, folder, onRemark, onFile }: { edits: readonly Edit[]; more: number; folder: string; onRemark: ((text: string) => void) | undefined; onFile: (path: string) => void }) {
  const t = useStrings(strings);
  const host = useLinkHost(), home = worksAtHome(host);
  const remarks = useContext(RemarksContext);
  const [shut, setShut] = useState<ReadonlyMap<string, boolean>>(new Map());
  const rows = useMemo(() => edits.map((e) => ({ e, ...linesOf(e) })), [edits]);
  if (!edits.length) return <div className={s.none}><Icon name="kit-code" size="lg" /><p>{t('changes.none')}</p><p className={s.quiet}>{t('changes.noneWhy')}</p></div>;
  const last = rows.length - 1;
  return (
    <div className={s.files}>
      {rows.map(({ e, lines, added, removed }, i) => {
        const path = short(hideKeys(e.path), folder), cut = path.lastIndexOf('/') + 1;
        // A file somebody writes at stays open when a newer one comes, also when its lines are not known any more.
        const written = remarks?.kept.has(remarkKey(remarks.chat, path, e.computer)) ?? false;
        const open = shut.get(e.id) ?? (written || i === last || (rows.length <= 4 && lines.length > 0 && lines.length <= 24));
        const can = lines.length > 0 || written;
        // Files stands on the chat's own computer: a file of another one is only named, and of a deleted one the folder opens.
        // An edit that names no computer was made where the chat works, which may be another one. A path that is not whole leads nowhere
        // for certain.
        const goTo = !home || e.computer || !e.path.startsWith('/') ? undefined : e.verb === 'deleted' ? e.path.slice(0, e.path.lastIndexOf('/') + 1) || undefined : e.path;
        return (
          <section key={e.id} className={s.file} data-open={(open && can) || undefined}>
            <div className={s.fileTop}>
            <button type="button" className={s.fileHead} aria-expanded={can ? open : undefined} disabled={!can && goTo === undefined} onClick={() => (can ? setShut((m) => new Map(m).set(e.id, !open)) : goTo !== undefined && onFile(goTo))}>
              <Icon name={can ? (open ? 'chevron-down' : 'chevron-right') : 'file-code'} size="sm" />
              <span className={s.filePath} translate="no" title={path}><span>{path.slice(0, cut)}</span><strong>{path.slice(cut)}</strong></span>
              {e.unsure ? <span className={s.quiet}>{t('changes.unsure')}</span> : !can && <span className={s.quiet}>{t(`changes.${e.verb}`)}</span>}
              {can && <span className={s.plusMinus}><b data-t="+">+{added}</b><b data-t="-">−{removed}</b></span>}
            </button>
            {host?.runs && !e.computer && e.verb !== 'deleted' && pressable(e.path) && <PathMark target={e.path} exact dots />}
            </div>
            {open && can && <CodeLines path={path} computer={e.computer} lines={lines} lang={kitLang('', e.path)} onRemark={onRemark} />}
            {(e.computer || (open && can && e.cut)) && <p className={s.fileNote}>{open && can && e.cut && t('changes.cut')} {e.computer && t('changes.on', { computer: e.computer })}</p>}
          </section>
        );
      })}
      {more > 0 && <p className={s.fileNote}>{t('changes.more', { n: more })}</p>}
    </div>
  );
}
