import { hostEnv } from '@core';
import { ActionMenu, AttachChip, AttachList, Band, ConfirmDialog, IconButton, OutcomeBanner, Row, Stack, TextButton, formatBytes, useStrings, useWipeOn } from '@kit';
import { LinkAsk } from '@kit/path/LinkAsk';
import { CanOneFile } from '@kit/path/oneFile';
import { useEffect, useRef, useState } from 'react';
import { readFilePreview, saveBotFile, useFileDelete } from '../data';
import { cardsOf, fileGone, type BotFileRef } from '../files.logic';
import strings from '../strings.en.json';
import { useFileWays } from './fileWays';

type BotTarget = { key: string; uid: string; editable: boolean; folder?: string };

export function FileCards({ files, bot }: { files: readonly BotFileRef[] | null; bot?: BotTarget }) {
  const t = useStrings(strings);
  if (files === null) return <Band size="table" tone="warn" /* noDetails: no request failed, the row's file data was unreadable */>{t('files.unreadable')}</Band>;
  const web = hostEnv().browserPage && bot;
  if (web) {
    const cards = cardsOf(files);
    // One file per card: the picture the Hub drew of a file is not a file of the person's own.
    const here = cards.map((c) => c.file).filter((f) => !fileGone(f.state));
    return (
      <Stack gap={1}>
        {cards.map(({ file, seen }) => <FileCard key={`${web.key}:${web.uid}:${file.id}:${file.ref}`} file={file} seen={seen} bot={web} />)}
        {here.length > 1 && <DownloadAll files={here} botKey={web.key} />}
      </Stack>
    );
  }
  return (
    <AttachList label={t('files.attachments')} big>
      {cardsOf(files).map(({ file }) => <FileLine key={file.id} file={file} />)}
    </AttachList>
  );
}

/** Every file of one message, one after the other; the first that fails is said, and the rest still come. */
function DownloadAll({ files, botKey }: { files: readonly BotFileRef[]; botKey: string }) {
  const t = useStrings(strings);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ cause: unknown } | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useWipeOn(() => stop.current?.abort());
  const go = async () => {
    const mine = new AbortController();
    stop.current = mine;
    setBusy(true);
    setFailed(null);
    for (const f of files) {
      if (mine.signal.aborted) break;
      try { await saveBotFile(botKey, f, mine.signal); } catch (cause) { if (!mine.signal.aborted) setFailed((was) => was ?? { cause }); }
    }
    setBusy(false);
  };
  return (
    <>
      <Row><TextButton icon="download" isDisabled={busy} onPress={() => void go()}>{t('files.downloadAll')}</TextButton></Row>
      {failed && <OutcomeBanner kind="failed" title={t('files.downloadFailed')} error={failed.cause} attempt={failed} onDismiss={() => setFailed(null)} />}
    </>
  );
}

/** A held send's files, from its manifest: names and sizes only (the hold never keeps the bytes). */
export function HeldFiles({ files }: { files: readonly { name: string; size: number; image?: true }[] }) {
  const t = useStrings(strings);
  return (
    <AttachList label={t('files.attachments')}>
      {files.map((f, i) => <AttachChip key={i} kind={f.image ? 'image' : 'text'} name={f.name} meta={formatBytes(f.size)} />)}
    </AttachList>
  );
}

function FileLine({ file }: { file: BotFileRef }) {
  const t = useStrings(strings);
  const kind = t(`files.kind.${file.kind}`);
  const state = t(`files.state.${file.state}`);
  // A gone file's size is 0 on the wire: it says its state only.
  const meta = file.size === undefined || fileGone(file.state) ? t('files.metaState', { kind, state }) : t('files.metaFull', { kind, state, size: formatBytes(file.size) });
  return <AttachChip kind="text" name={file.name} meta={meta} />;
}

/** `seen`: the picture the Hub drew of this file for the Bot (files.read.ts `drawn`): it is the preview, and is deleted with the file. */
function FileCard({ file, seen, bot }: { file: BotFileRef; seen?: BotFileRef; bot: BotTarget }) {
  const shown = seen && !fileGone(seen.state) ? seen : file;
  const t = useStrings(strings);
  const row = useRef<HTMLLIElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [unproved, setUnproved] = useState(false);
  const [error, setError] = useState<{ key: 'files.downloadFailed' | 'files.deleteFailed' | 'files.keepFailed'; cause: unknown } | null>(null);
  const downloadPress = useRef<AbortController | null>(null);
  const previewStop = useRef<(() => void) | null>(null);
  const deleting = useFileDelete({ botKey: bot.key, uid: bot.uid, id: file.id, ref: file.ref });
  const deletingSeen = useFileDelete({ botKey: bot.key, uid: bot.uid, id: shown.id, ref: shown.ref });
  /** The delete whose answer was lost: the file's own, or that of the picture drawn from it. */
  const held = deleting.hold ? deleting : deletingSeen.hold ? deletingSeen : null;
  const sending = deleting.sending || deletingSeen.sending;
  const state = removed ? 'deleted' : file.state;
  const gone = fileGone(state);
  const canDelete = !!bot.uid && bot.editable && !gone && !held && !sending;
  const confirmFor = `${file.id}:${file.ref}:${file.state}`;

  useWipeOn(() => {
    downloadPress.current?.abort();
    previewStop.current?.();
    setConfirm(null);
  });

  useEffect(() => {
    if (!canDelete || (confirm !== null && confirm !== confirmFor)) setConfirm(null);
  }, [canDelete, confirm, confirmFor]);

  useEffect(() => {
    if (gone || shown.kind !== 'image') return undefined;
    const stop = new AbortController();
    let url: string | null = null;
    let observer: IntersectionObserver | undefined;
    const load = () => {
      observer?.disconnect();
      void readFilePreview(bot.key, shown.id, stop.signal).then((blob) => {
        if (!blob || stop.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      }).catch(() => undefined);
    };
    const dispose = () => {
      stop.abort();
      observer?.disconnect();
      if (url) URL.revokeObjectURL(url);
      url = null;
    };
    previewStop.current = () => { dispose(); setPreview(null); };
    if (row.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) load(); }, { rootMargin: '300px' });
      observer.observe(row.current);
    } else load();
    return () => {
      dispose();
      previewStop.current = null;
      downloadPress.current?.abort();
    };
  }, [bot.key, shown.id, shown.kind, gone]);

  const download = async () => {
    if (gone || deleting.hold || deleting.sending || downloadPress.current) return;
    const stop = new AbortController();
    downloadPress.current = stop;
    setBusy(true);
    setError(null);
    try { await saveBotFile(bot.key, file, stop.signal); }
    catch (cause) { if (!stop.signal.aborted) setError({ key: 'files.downloadFailed', cause }); }
    finally {
      if (downloadPress.current === stop) downloadPress.current = null;
      setBusy(false);
    }
  };

  const remove = async () => {
    if (confirm !== confirmFor || !canDelete) return;
    setConfirm(null);
    setError(null);
    setUnproved(false);
    downloadPress.current?.abort();
    // The drawn picture first: while it is there the file still stands here to be deleted once more.
    const copy = shown === file ? null : await deletingSeen.remove();
    if (copy && copy.outcome !== 'done') {
      if (copy.outcome === 'failed' || copy.outcome === 'not_sent') setError({ key: 'files.deleteFailed', cause: copy });
      return;
    }
    const r = await deleting.remove();
    if (r.outcome === 'done') setRemoved(true);
    else if (r.outcome === 'failed' || r.outcome === 'not_sent') setError({ key: 'files.deleteFailed', cause: r });
    // The menu that had the keyboard is gone now: the file's own item takes it, so the place in the log is kept.
    const item = row.current;
    if (item && (document.activeElement === null || document.activeElement === document.body)) {
      item.tabIndex = -1;
      item.focus({ preventScroll: true });
    }
  };

  const check = async () => {
    if (checking || !held) return;
    setChecking(true);
    try {
      const found = await held.check();
      // With only the drawn picture gone the file itself is still there, to be deleted.
      if (found && held === deleting) setRemoved(true);
      setUnproved(!found);
    } finally { setChecking(false); }
  };

  const ways = useFileWays(file, bot, { download: () => void download(), onError: (cause) => setError(cause === null ? null : { key: 'files.keepFailed', cause }) });
  const status = t(`files.state.${state}`);
  const kind = t(`files.kind.${shown.kind}`);
  const meta = gone ? status : file.size === undefined ? kind : t('files.meta', { kind, size: formatBytes(file.size) });
  return (
    <Stack gap={1}>
      <Row gap={1} wrap>
        <AttachList label={t('files.attachments')} big>
          <AttachChip itemRef={row} kind={shown.kind === 'image' ? 'image' : 'text'} url={gone || deleting.hold ? null : preview} name={file.name} meta={meta}
            onOpen={gone || deleting.hold || deleting.sending ? undefined : ways.beside} onBroken={() => previewStop.current?.()} />
        </AttachList>
        {!gone && !deleting.hold && !deleting.sending && (
          <IconButton icon="download" size="sm" label={t('files.download', { name: file.name })} isDisabled={busy} onPress={() => void download()} />
        )}
        {!gone && !deleting.hold && !deleting.sending && (
          <ActionMenu size="sm" label={t('files.actions', { name: file.name })} about={{ name: file.name, fact: meta }} onOpenChange={ways.opened} items={ways.menu(
            canDelete ? [{ id: 'delete', label: t('files.deleteAction'), icon: 'trash', tone: 'danger', onAction: () => setConfirm(confirmFor) }] : [],
          )} />
        )}
      </Row>
      <ConfirmDialog overlayId="bots-file-delete" isOpen={confirm === confirmFor && canDelete} onOpenChange={(open) => { if (!open) setConfirm(null); }}
        title={t('files.deleteTitle', { name: file.name })} body={t('files.deleteBody')}
        confirmLabel={t('files.delete')} tone="danger" onConfirm={() => void remove()} />
      {ways.asks && <LinkAsk {...ways.asks} />}
      {ways.probe && <CanOneFile {...ways.probe} />}
      {held && (
        <OutcomeBanner kind="pending" /* noDetails: the delete has no conclusive answer */
          known={t('files.deleteUnknown')} attempt={held.hold}
          checking={checking} onCheck={() => void check()} onDismiss={() => void held.dismiss(held.hold)} />
      )}
      {held && unproved && <Band size="table">{t('files.deleteUnread')}</Band>}
      {error && <OutcomeBanner kind="failed" title={t(error.key)} error={error.cause} />}
    </Stack>
  );
}
