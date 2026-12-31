// The Code tab: the editor fills the pane, Save sits in the save bar (the detail draws it), problems list under the
// editor, and the versions kept are a 320 px side panel. Below 600 px the editor is read only.
// The code is coloured by its file's language, and the editor's toolbar copies it and saves it as a file. The assistant
// is the header's button, which shows on this tab too.
import { useEffect, useState } from 'react';
import { hostEnv, save } from '@core';
import { Band, Button, CodeEditor, CopyButton, EmptyState, ErrorState, IconButton, ItemList, OutcomeBanner, RestartLine, Skeleton, SubSection, TextButton, formatBytes, formatDateTime, formatRelative, useFieldAboveFoot, useStrings } from '@kit';
import { windowMember, type WindowRoute } from './windowRoute';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem, Version } from '../types';
import { ChangeBanner } from './Bits';
import { VersionPreview } from './VersionPreview';
import type { EditorState } from './useEditor';
import { olderSaidAbove, readOnlyNote, readOnlyText } from './readOnly';
import s from './parts.module.css';
import b from './Bench.module.css';

/** The most a script saved as a file may weigh; a longer one is refused and a banner over the editor says so. */
export const CODE_SAVE_MAX = 4 * 1024 * 1024;

/** The colours of a script, from its file name: TypeScript and JavaScript are coloured, any other file stays plain. */
export function codeLangOf(path: string): 'ts' | 'js' | undefined {
  const m = /\.([a-z]{2,3})$/.exec(path.toLowerCase());
  const ext = m?.[1];
  return ext === 'ts' || ext === 'mts' || ext === 'cts' || ext === 'tsx' ? 'ts' : ext === 'js' || ext === 'mjs' || ext === 'cjs' || ext === 'jsx' ? 'js' : undefined;
}

/** A version row's second line: its size, when the computer said. The version's own id is never shown: it names the stored
 *  copy, not anything a person saved. */
export function versionMeta(v: Version): readonly [string] | undefined {
  return typeof v.size === 'number' && Number.isFinite(v.size) && v.size >= 0 ? [formatBytes(v.size)] : undefined;
}

/** The file a download is saved as: the script's own file name, without its folders. */
export function codeFileName(path: string): string {
  return path.split('/').pop() || path;
}

/** `bench`: the editor fills the middle of the bench, and the versions open under it from its own button. */
export function CodeTab({ windowRoute, item, comp, ed, bench = false }: { bench?: boolean; windowRoute?: WindowRoute; item: ScriptItem; comp: CompScripts; ed: EditorState }) {
  const t = useStrings(strings);
  // The version being read before it is restored (null: none).
  const [preview, setPreview] = useState<{ version: string | number; at: string } | null>(null);
  const [requested, consume] = windowRoute ?? [];
  useEffect(() => {
    if (!requested?.startsWith('version-') || !consume || ed.versions.isPending || ed.file.isPending) return;
    const target = windowMember(ed.versions.data ?? [], (v) => String(v.version), requested.slice('version-'.length));
    consume(undefined, { replace: true, keepScroll: true });
    if (!target || !comp.caps?.history || ed.versions.isError || ed.file.isError || !ed.file.data) return;
    if (target.revision !== undefined && target.revision === ed.file.data.revision) return;
    setPreview({ version: target.version, at: formatDateTime(target.savedAt) });
  }, [requested, consume, ed.versions.data, ed.versions.isPending, ed.versions.isError, ed.file.data, ed.file.isPending, ed.file.isError, comp.caps?.history]);
  const [unsaved, setUnsaved] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  // The bench has no form footer: the line being written stays above the phone's bar (the scroll padding of the box around it).
  const lineInView = useFieldAboveFoot<HTMLDivElement>(undefined, { within: ':scope' });
  if (ed.file.isPending) return <div className={bench ? b.scrollBody : undefined}><Skeleton rows={8} /></div>;
  if (ed.file.isError || !ed.file.data || ed.text === null) return <div className={bench ? b.scrollBody : undefined}><ErrorState onRetry={() => void ed.file.refetch()} size="sm" /></div>;
  const readOnly = !ed.canWrite || ed.locked;
  const problems = ed.verdict?.verdict === 'needs_fix' ? ed.verdict.errors.map((e) => ({ line: e.line ?? null, message: e.message })) : [];

  const text = ed.text;
  // A download the browser was not given (the code is too long to save as one file) is said, never silent.
  const download = () => setUnsaved('refused' in save(codeFileName(item.path), [text], { maxBytes: CODE_SAVE_MAX }));
  // Icon buttons, each named by its tooltip: the toolbar keeps to one row beside Find, also in the narrow detail pane.
  // Download only where the Hub is a web page: a terminal has no file save (the download reads `document`); Copy stays.
  const files = hostEnv().browserPage === true;
  const tools = (
    <>
      <CopyButton text={text} label={t('code.copy')} exact />
      {files ? <IconButton size="sm" icon="download" label={t('code.download')} onPress={download} /> : null}
      {bench && comp.caps?.history ? <IconButton size="sm" icon="history" label={t('versions.title')} pressed={versionsOpen} onPress={() => setVersionsOpen((v) => !v)} /> : null}
    </>
  );

  const readOnlyFor = readOnlyNote(item, comp) ?? { title: 'code.oldKit', body: 'code.oldKitBody' };
  const readOnlyWhy = readOnlyText(t, readOnlyFor);

  return (
    <div className={bench ? b.code : s.codeGrid}>
      <div ref={bench ? lineInView : undefined} className={bench ? b.code : s.codeMain}>
        <div className={bench ? b.codeNotes : s.codeMain}>
        {!ed.canWrite && !olderSaidAbove(item, comp) ? (
          <Band size="table">
            {readOnlyFor.title === 'code.oldKit' ? <RestartLine computer={comp}>{readOnlyWhy}</RestartLine> : readOnlyWhy}
          </Band>
        ) : null}
        {ed.conflict ? (
          <OutcomeBanner
            kind="stale"
            title={t('code.conflict')}
            body={t('code.conflictBody')}
            actions={
              <>
                {ed.dirty ? (
                  <Button size="sm" isDisabled={ed.locked} onPress={() => void ed.keepMine()}>
                    {t('code.keepMine')}
                  </Button>
                ) : null}
                <Button size="sm" isDisabled={ed.locked} onPress={() => void ed.loadTheirs()}>
                  {t('code.loadTheirs')}
                </Button>
              </>
            }
          />
        ) : null}
        {ed.note ? <OutcomeBanner kind={ed.note.kind} title={ed.note.text} attempt={ed.note} onDismiss={ed.note.kind === 'pending' ? undefined : () => ed.setNote(null)} /> : null}
        <ChangeBanner out={ed.out?.kind === 'failed' ? ed.out : null} what="save" onDismiss={ed.dismiss} />
        {unsaved ? <OutcomeBanner kind="failed" title={t('code.downloadRefused')} onDismiss={() => setUnsaved(false)} /* noDetails: no request was made; the code is over the size the browser is given as one file */ /> : null}
        </div>
        <CodeEditor {...(bench ? { className: b.editor, rows: 8 } : {})} value={ed.text} onChange={ed.setText} label={t('code.label')} readOnly={readOnly} problems={problems} onSave={() => void ed.save()} lang={codeLangOf(item.path)} tools={tools} />
        <div className={bench ? b.codeNotes : s.codeMain}>
        {ed.verdict?.verdict === 'ready' && ed.verdict.missing.length > 0 ? <Band size="table">{t('code.willInstall', { names: ed.verdict.missing.join(', ') })}</Band> : null}
        {ed.dirty && ed.changes.length > 0 ? (
          <SubSection title={t('code.worthKnowing')} state={{ kind: 'ready' }}>
            <ItemList label={t('code.worthKnowing')} items={ed.changes.map((c) => ({ id: c.code, title: t(`change.${c.code}` as never, { detail: c.detail ?? '' }) }))} />
          </SubSection>
        ) : null}
        </div>
      </div>
      {comp.caps?.history && (!bench || versionsOpen) ? (
        <aside className={bench ? b.versions : s.versions} aria-label={t('versions.title')}>
          <SubSection title={t('versions.title')} description={t('versions.body')} state={{ kind: 'ready' }}>
            {ed.versions.isPending ? (
              <Skeleton rows={3} />
            ) : (
              <>
                {/* A list that could not be read is never "no saved versions": it says so, with Try again (a read only), above
                    the rows an earlier read kept too (they may be out of date). */}
                {ed.versions.isError ? (
                  <Band size="table" tone="warn" error={ed.versions.error} actions={<TextButton onPress={() => void ed.versions.refetch()}>{t('versions.retry')}</TextButton>}>{t('versions.readFailed')}</Band>
                ) : null}
                {ed.versions.data && ed.versions.data.length > 0 ? (
              <ItemList
                label={t('versions.title')}
                items={ed.versions.data.map((v) => {
                  // Each save leads with relative time; the exact date-time and size sit in quiet meta.
                  const at = formatDateTime(v.savedAt);
                  const rel = formatRelative(v.savedAt);
                  const size = versionMeta(v);
                  const meta = size ? ([at, size[0]] as const) : ([at] as const);
                  return {
                    id: String(v.version),
                    title: rel,
                    meta,
                    // The list holds the code each save replaced, newest first, never the code in use: a version is the one in use
                    // only while it holds the same code (its revision is the file's, as right after it was restored). Every other
                    // one, the newest included, can be read before it is restored.
                    ...(v.revision !== undefined && v.revision === ed.file.data?.revision
                      ? { status: { tone: 'ok' as const, label: t('versions.current') } }
                      : { actions: { inline: [{ id: 'preview', icon: 'eye', label: t('versions.preview'), name: t('versions.previewName', { at }), opens: 'dialog' as const, onPress: () => setPreview({ version: v.version, at }) }] as const } }),
                  };
                })}
              />
                ) : ed.versions.isError ? null : (
                  <EmptyState size="sm" title={t('versions.empty')} />
                )}
              </>
            )}
          </SubSection>
        </aside>
      ) : null}
      {preview !== null ? (
        <VersionPreview
          id={item.id}
          version={preview.version}
          at={preview.at}
          current={ed.file.data.content}
          canRestore={ed.canWrite && !ed.locked && !ed.dirty}
          onRestore={() => void ed.restoreVersion(preview.version)}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </div>
  );
}
