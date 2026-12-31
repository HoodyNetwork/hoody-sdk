// The Images view of the list screen: the installer images kept on the shown computer, and the downloads that fetch
// them from a link. Two sections; "Add from a link" opens a drawer.
//
// Contract, in plain words:
//   - Nothing is asked of the VM program until it answers for this computer (host.state ready): never on a shared
//     server, a stopped or expired computer, or with no computer picked.
//   - Downloads are long: their progress comes from reading the list again, fast while one is at work. Nothing here
//     waits on a request for them.
//   - Delete asks first, naming the image, and is bound to it: if the computer changes or the image leaves the list,
//     the question closes and nothing is sent. Cancel asks first the same way, bound to its download; Clear (a finished
//     row, never the image it made) does not ask.
//   - Every change is sent once. A lost answer is held (images.ts): the section shows it with Check again, which only
//     reads, and Stop tracking. A held "add" cannot be proved by a read, and says to look at the list first.
//   - A refusal says what to do in the view's own words where it has them, and keeps its details.
//   - In a Hub shown inside another page every change is off, with the reason.
import { hostEnv, isFramed, refusal, useRunner, type HeldChange, type RunnerOutcome, type Target } from '@core';
import {
  AnatomySection, Band, Beside, Button, ConfirmDialog, formatBytes, formatDate, HeldBand, ItemList, LinkButton,
  Outcome, usePageLink, useStrings, type AnyAction, type ItemProps, type MenuList, type SectionState, type Tone,
} from '@kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Area } from '../../../kit/look';
import type { Host } from '../data';
import {
  IMAGES_LOCK, imagesHeldBy, useDownloads, useImages, useRemoveImage, useStopDownload,
  type RemoveVars, type StopVars,
} from '../images';
import {
  downloadAction, imageErrKey, shortSha, systemKindOf, systemMark,
  type Download, type DownloadState, type Image, type ImageChange,
} from '../images-logic';
import strings from '../strings.en.json';
import { useVmWindow } from './VmWindows';
import { useAddImage } from './AddImage';
import { ComingRows, ImageTiles, type ComingRow, type ImageTile } from './ImageTiles';

const NO_IMAGES: readonly Image[] = [];
const NO_DOWNLOADS: readonly Download[] = [];

// Cut off waits for the person (clear it, add the link again): the lamp "!".
const DOWNLOAD_TONE: Record<DownloadState, Tone> = { running: 'info', verifying: 'info', ready: 'ok', failed: 'danger', cancelled: 'neutral', interrupted: 'accent' };

const heldByRemove = (h: HeldChange) => imagesHeldBy('remove', h);
const heldByStop = (h: HeldChange) => imagesHeldBy('stop', h);

/** Capitalise the first letter of a short daemon sentence without rewriting its words. */
const sentence = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

type Shown = (RunnerOutcome & { facts?: Parameters<typeof refusal>[0] extends infer O ? (O extends { facts?: infer F } ? F : never) : never }) | undefined;

/** The Images view of the VMs list screen: stored installer images and active/recent link downloads. */
export function Images({ host, onMake }: { host: Host; onMake?: ((image: string, system: ReturnType<typeof systemKindOf>) => void) | undefined }) {
  const t = useStrings(strings);
  const ready = host.state.kind === 'ready';
  const target = host.target;
  const computer = target?.container.id ?? '';
  const name = host.name || t('computer.this');
  const framed = isFramed();
  const files = usePageLink('files');

  const images = useImages(ready);
  const downloads = useDownloads(ready);
  const imageRows = images.data ?? NO_IMAGES;
  const downloadRows = downloads.data ?? NO_DOWNLOADS;

  // Each change's holds are those of this computer that name its own subject (an image, a job, a link's site).
  const pickRemove = useCallback((i: Record<string, unknown>) => computer !== '' && i.computer === computer && typeof i.image === 'string', [computer]);
  const pickStop = useCallback((i: Record<string, unknown>) => computer !== '' && i.computer === computer && typeof i.job === 'string', [computer]);
  const remove = useRunner<RemoveVars>(useRemoveImage(), {
    lock: IMAGES_LOCK, pick: pickRemove, heldBy: heldByRemove,
    vars: (i) => ({ computer: String(i.computer ?? ''), target: target as Target, sha256: String(i.image ?? '') }),
  });
  const stop = useRunner<StopVars>(useStopDownload(), {
    lock: IMAGES_LOCK, pick: pickStop, heldBy: heldByStop,
    vars: (i) => ({ computer: String(i.computer ?? ''), target: target as Target, id: String(i.job ?? ''), how: i.how === 'clear' ? 'clear' : 'cancel' }),
  });
  const adder = useAddImage(host, () => void downloads.refetch(), 'image');
  const { add, adding } = adder;

  // The image the delete question names, and the download the cancel question names: confirming acts on exactly it.
  const [askRemove, setAskRemove] = useState<{ computer: string; sha256: string; title: string } | null>(null);
  const [askStop, setAskStop] = useState<{ computer: string; id: string; site: string } | null>(null);
  // What stopped a confirmed press before anything was sent (the row changed under the question).
  const [stale, setStale] = useState<'remove' | 'stop' | null>(null);
  // The kind of the stop this page sent: a cancelled download stays listed (as cancelled), a cleared one leaves the list.
  // Unknown (a stop found held after a reload): the general words.
  const [stopHow, setStopHow] = useState<'cancel' | 'clear' | null>(null);

  const titleOf = useCallback((im: Pick<Image, 'system' | 'volumeId'>) => im.system ?? im.volumeId ?? t('images.unnamed'), [t]);
  // A download is named by its site and image file ("releases.ubuntu.com/…/ubuntu.iso"), so two from one site differ.
  const siteOf = useCallback((d: Pick<Download, 'place'>) => d.place || t('images.dl.site.unknown'), [t]);

  // A question is bound to what opened it: another computer, or a row that left or moved on, closes it.
  useEffect(() => {
    if (askRemove && (askRemove.computer !== computer || (images.data !== undefined && !images.data.some((x) => x.sha256 === askRemove.sha256)))) setAskRemove(null);
  }, [askRemove, computer, images.data]);
  useEffect(() => {
    if (askStop && (askStop.computer !== computer || (downloads.data !== undefined && downloads.data.find((x) => x.id === askStop.id)?.state !== 'running'))) setAskStop(null);
  }, [askStop, computer, downloads.data]);
  // Nothing kept from another computer.
  const resetRemove = remove.reset, resetStop = stop.reset;
  useEffect(() => {
    setStale(null);
    setStopHow(null);
    resetRemove();
    resetStop();
  }, [computer, resetRemove, resetStop]);

  const whyOff = (r: { busy: boolean; held: unknown }): string | undefined =>
    framed ? t('images.why.framed') : r.busy ? t('images.why.busy') : r.held ? t('images.why.held') : undefined;

  const imageKey = (sha: string) => `delete-image.${sha.slice(0, 12)}`;
  const stopKey = (id: string) => `cancel-download.${id.slice(-12)}`;
  useVmWindow(askRemove ? imageKey(askRemove.sha256) : null, () => setAskRemove(null), (key) => {
    if (!ready || whyOff(remove)) return;
    const matches = imageRows.filter((row) => imageKey(row.sha256) === key);
    const row = matches.length === 1 ? matches[0] : undefined;
    if (row) return () => setAskRemove({ computer, sha256: row.sha256, title: titleOf(row) });
  });
  useVmWindow(askStop ? stopKey(askStop.id) : null, () => setAskStop(null), (key) => {
    if (!ready || whyOff(stop)) return;
    const matches = downloadRows.filter((row) => stopKey(row.id) === key);
    const row = matches.length === 1 ? matches[0] : undefined;
    if (row && downloadAction(row) === 'cancel') return () => setAskStop({ computer, id: row.id, site: siteOf(row) });
  });

  const removeNow = (ask: { computer: string; sha256: string }) => {
    setAskRemove(null);
    if (!target || ask.computer !== computer || remove.busy || remove.held) return;
    // The image is its own identity: still listed under it is still that image.
    if (!images.data?.some((x) => x.sha256 === ask.sha256)) { setStale('remove'); return; }
    setStale(null);
    void remove.run({ computer, target, sha256: ask.sha256 }).then((r) => { if (r.outcome === 'done') void images.refetch(); });
  };
  const stopNow = (ask: { computer: string; id: string }, expect: 'cancel' | 'clear') => {
    setAskStop(null);
    if (!target || ask.computer !== computer || stop.busy || stop.held) return;
    const cur = downloads.data?.find((x) => x.id === ask.id);
    if (!cur || downloadAction(cur) !== expect) { setStale('stop'); return; }
    setStale(null);
    setStopHow(expect);
    void stop.run({ computer, target, id: ask.id, how: expect }).then((r) => { if (r.outcome === 'done') void downloads.refetch(); });
  };

  // A refusal's own sentence where the view has one; the kit's words for the rest. Details ride on `error`.
  const detailOf = (change: ImageChange, o: Shown): string | undefined => {
    const key = o?.kind === 'failed' ? imageErrKey(change, o.code) : null;
    return key ? t(key) : undefined;
  };

  const imageItems = useMemo((): ItemProps[] => {
    const off = whyOff(remove);
    return imageRows.map((im) => {
      const title = titleOf(im);
      const status =
        im.phase === 'uploading'
          ? { tone: 'info' as const, label: t('images.state.uploading') }
          : im.bootable === false
            ? { tone: 'warn' as const, label: t('images.state.otherArch') }
            : { tone: 'ok' as const, label: t('images.state.ready') };
      const menu: MenuList = [
        { id: 'copy-sha', label: t('images.row.copySha'), icon: 'copy', copy: im.sha256, description: shortSha(im.sha256), onAction: () => undefined },
        '-',
        {
          id: 'delete',
          label: t('images.row.deleteName', { name: title }),
          icon: 'trash',
          opens: true,
          tone: 'danger',
          onAction: () => setAskRemove({ computer, sha256: im.sha256, title }),
          ...(off ? { isDisabled: true, disabledReason: off } : {}),
        },
      ];
      return {
        id: im.sha256,
        leading: 'file-archive',
        title,
        meta: [formatBytes(im.bytes), formatDate(im.modifiedUnix * 1000)] as const,
        status,
        actions: { menu },
      };
    });
  }, [imageRows, remove, titleOf, computer, t, framed]); // eslint-disable-line react-hooks/exhaustive-deps -- whyOff is re-made each render and reads only framed, t and remove, which are listed

  const downloadItems = useMemo((): ItemProps[] => {
    const off = whyOff(stop);
    const dis = off ? { isDisabled: true, disabledReason: off } : {};
    return downloadRows.map((d) => {
      const site = siteOf(d);
      const kind = downloadAction(d);
      let progress: string | null = null;
      switch (d.state) {
        case 'running': {
          const done = formatBytes(d.fetchedBytes);
          if (d.expectedBytes && d.expectedBytes > 0) {
            const pct = Math.min(100, Math.floor((d.fetchedBytes / d.expectedBytes) * 100));
            progress = `${done} / ${formatBytes(d.expectedBytes)} (${pct}%)`;
          } else {
            progress = done;
          }
          break;
        }
        case 'verifying':
        case 'cancelled':
          // Status already names Checking / Cancelled; omit redundant progress sentence.
          progress = null;
          break;
        case 'ready':
          progress = t(d.checked ? 'images.dl.words.checked' : 'images.dl.words.unchecked');
          break;
        case 'failed':
          progress = d.error ? sentence(d.error) : t('images.dl.words.failed');
          break;
        default:
          progress = t('images.dl.words.interrupted');
          break;
      }
      const hostMeta = d.file && d.host ? d.host : null;
      const meta: ItemProps['meta'] =
        hostMeta && progress ? [hostMeta, progress] : hostMeta ? [hostMeta] : progress ? [progress] : undefined;
      // Being checked: no action at all; the row's state says it is being checked.
      const menu: MenuList | undefined =
        kind === 'wait'
          ? undefined
          : kind === 'cancel'
            ? [{ id: 'cancel', label: t('images.dl.cancelName', { site }), icon: 'x', opens: true, onAction: () => setAskStop({ computer, id: d.id, site }), ...dis }]
            : [{ id: 'clear', label: t('images.dl.clearName', { site }), icon: 'trash', onAction: () => stopNow({ computer, id: d.id }, 'clear'), ...dis }];
      return {
        id: d.id,
        title: d.file || site,
        leading: 'download',
        meta,
        status: { tone: DOWNLOAD_TONE[d.state], label: t(`images.dl.state.${d.state}`), ...(d.place ? { tip: site } : {}) },
        ...(menu ? { actions: { menu } } : {}),
      };
    });
  }, [downloadRows, stop, siteOf, computer, t, framed]); // eslint-disable-line react-hooks/exhaustive-deps -- whyOff and stopNow are re-made each render; they read framed, t, stop, computer and the download list, which are listed

  const web = hostEnv().browserPage === true;
  const tiles: ImageTile[] = imageRows.map((im, n) => {
    const item = imageItems[n]!;
    const own = titleOf(im);
    // An installer known only by Microsoft's own label is shown as what it is; the label is the name's tooltip.
    const bare = !im.system && systemMark(own) === 'windows';
    const usable = im.phase === 'ready' && im.bootable !== false;
    return {
      id: im.sha256,
      name: bare ? (systemKindOf(im) === 'windows-server' ? 'Windows Server' : 'Windows') : own,
      words: own,
      full: bare ? own : undefined,
      line: [formatBytes(im.bytes), formatDate(im.modifiedUnix * 1000)].join(' \u00b7 '),
      state: item.status as ImageTile['state'],
      why: im.phase === 'ready' && im.bootable === false ? t('images.otherWhy') : undefined,
      menu: (item.actions as { menu: MenuList }).menu,
      onMake: usable && onMake ? () => onMake(im.sha256, systemKindOf(im)) : undefined,
    };
  });
  // What went wrong first, then what is being fetched, what is done last.
  const RANK: Record<DownloadState, number> = { failed: 0, interrupted: 0, running: 1, verifying: 1, cancelled: 2, ready: 3 };
  const coming: ComingRow[] = downloadRows.map((d, n) => ({ d, item: downloadItems[n]! })).sort((a, b) => RANK[a.d.state] - RANK[b.d.state]).map(({ d, item }) => {
    const site = siteOf(d);
    const kind = downloadAction(d);
    const off = whyOff(stop);
    return {
      id: d.id,
      name: d.file || site,
      line: (item.meta as readonly string[] | undefined)?.join(' \u00b7 ') ?? '',
      state: { tone: DOWNLOAD_TONE[d.state], label: t(`images.dl.state.${d.state}`) },
      ...(d.state === 'running' ? { percent: d.expectedBytes ? Math.min(100, (d.fetchedBytes / d.expectedBytes) * 100) : null } : {}),
      act: kind === 'cancel' ? { label: t('images.dl.cancel'), name: t('images.dl.cancelName', { site }), off, onPress: () => setAskStop({ computer, id: d.id, site }) }
        : kind === 'clear' ? { label: t('images.dl.clear'), name: t('images.dl.clearName', { site }), off, onPress: () => stopNow({ computer, id: d.id }, 'clear') } : undefined,
    };
  });

  const stateOf = (q: { data: unknown; isError: boolean; error: unknown; isFetching: boolean; refetch: () => unknown }, shown: number): SectionState => {
    const retry = () => void q.refetch();
    if (q.data !== undefined) return q.isError ? { kind: 'stale', shown, error: q.error, onRetry: retry, busy: q.isFetching } : { kind: 'ready' };
    return q.isError ? { kind: 'failed', error: q.error, onRetry: retry, busy: q.isFetching } : { kind: 'loading', rows: 3, variant: 'rows' };
  };

  const addAction: AnyAction = { id: 'add', label: t('images.add.open'), icon: 'plus', opens: 'dialog', onPress: adder.open, ...(adder.off ? { disabledReason: adder.off } : {}) };

  const heldImage = remove.held ? imageRows.find((x) => x.sha256 === remove.held?.image) : undefined;
  const heldRemoveName = heldImage ? titleOf(heldImage) : shortSha(String(remove.held?.image ?? ''));
  const heldJob = stop.held ? downloadRows.find((x) => x.id === stop.held?.job) : undefined;
  const addBand = add.held ? (
    <HeldBand
      overlayId="vms-images-held-add"
      elsewhere={null}
      text={t('images.held.add', { site: String(add.held.site ?? '') || t('images.dl.site.unknown') })}
      note={adder.reason ? t(adder.reason) : undefined}
      readOnly={add.elsewhere !== null}
      onCheck={async () => { await add.check(); await downloads.refetch(); }}
      attempt={add.hold}
      onDismiss={add.dismiss}
    />
  ) : null;

  const dlNotices = Boolean(add.held || stop.held || stale === 'stop' || (!adding && !add.held && add.outcome?.kind === 'done') || (!stop.held && stop.outcome));
  const imgNotices = Boolean(remove.held || stale === 'remove' || (!remove.held && remove.outcome));
  const bothEmpty =
    ready &&
    !images.isError &&
    !downloads.isError &&
    images.data !== undefined &&
    downloads.data !== undefined &&
    imageRows.length === 0 &&
    downloadRows.length === 0 &&
    !imgNotices &&
    !dlNotices;

  const imagesState: SectionState = !ready
    ? { kind: 'loading', rows: 3, variant: 'rows' }
    : bothEmpty
      ? { kind: 'notHere', icon: 'hoody-kit', title: t('images.empty.title'), body: `${t('images.empty.body')} ${t('images.note', { name })}`, action: addAction }
      : images.data !== undefined && !images.isError && imageRows.length === 0
        ? { kind: 'notHere', icon: 'hoody-kit', title: t('images.empty.title'), body: t('images.empty.body') }
        : stateOf(images, imageRows.length);

  const downloadsState: SectionState = !ready
    ? { kind: 'loading', rows: 3, variant: 'rows' }
    : downloads.data !== undefined && !downloads.isError && downloadRows.length === 0
      ? { kind: 'notHere', icon: 'download', title: t('images.dl.empty'), body: '' }
      : stateOf(downloads, downloadRows.length);

  return (
    <>
      <Area
        title={web && !bothEmpty ? t('images.here', { name }) : t('images.title')}
        count={imageRows.length || undefined}
        note={bothEmpty || web ? undefined : t('images.about', { name })}
        // Where an own file goes: the last line, beside the way there.
        foot={bothEmpty ? undefined : t('images.note', { name })}
        action={
          <>
            {files ? <LinkButton size="sm" href={files.href}>{t('images.files')}</LinkButton> : null}
            {bothEmpty ? null : <Button size="sm" variant="primary" icon="plus" isDisabled={adder.off !== undefined} disabledReason={adder.off} onPress={adder.open}>{t('images.add.open')}</Button>}
          </>
        }
      >
      <AnatomySection
        id="vms-images"
        title={t('images.title')}
        headless
        state={imagesState}
        notices={
          <>
            {remove.held ? (
              <HeldBand overlayId="vms-images-held-remove" elsewhere={null} text={t('images.held.remove', { name: heldRemoveName })} readOnly={remove.elsewhere !== null} onCheck={remove.check} attempt={remove.hold} onDismiss={remove.dismiss} />
            ) : null}
            {stale === 'remove' ? <Band size="table" onDismiss={() => setStale(null)}>{t('images.remove.gone')}</Band> : null}
            {remove.held ? null : <Outcome outcome={remove.outcome} doneText={t('images.remove.done')} detail={detailOf('remove', remove.outcome)} error={refusal(remove.outcome)} onDismiss={remove.reset} />}
          </>
        }
      >
        {web ? <ImageTiles label={t('images.label', { name })} items={tiles} /> : <ItemList label={t('images.label', { name })} items={imageItems} />}
      </AnatomySection>
      </Area>
      {!bothEmpty ? (
        <Area title={t('images.dl.title')} count={downloadRows.length || undefined} note={web ? undefined : t('images.dl.about')}>
        <AnatomySection
          id="vms-downloads"
          title={t('images.dl.title')}
          headless
          state={downloadsState}
          notices={
            <>
              {addBand}
              {stop.held ? (
                <HeldBand overlayId="vms-images-held-stop" elsewhere={null} text={t('images.held.stop', { site: heldJob ? siteOf(heldJob) : t('images.dl.site.unknown') })} readOnly={stop.elsewhere !== null} onCheck={stop.check} attempt={stop.hold} onDismiss={stop.dismiss} />
              ) : null}
              {stale === 'stop' ? <Band size="table" onDismiss={() => setStale(null)}>{t('images.stop.gone')}</Band> : null}
              {adding || add.held ? null : <Outcome /* noDetails: only the done outcome is drawn here; a refusal shows in the drawer's footer with its details */ outcome={add.outcome?.kind === 'done' ? add.outcome : undefined} doneText={t('images.add.done')} onDismiss={add.reset} />}
              {stop.held ? null : <Outcome outcome={stop.outcome} doneText={t(stopHow === 'cancel' ? 'images.stop.cancelled' : 'images.stop.done')} detail={detailOf('stop', stop.outcome)} error={refusal(stop.outcome)} onDismiss={stop.reset} />}
            </>
          }
        >
          {web ? <ComingRows label={t('images.dl.label', { name })} items={coming} /> : <ItemList label={t('images.dl.label', { name })} items={downloadItems} />}
        </AnatomySection>
        </Area>
      ) : null}
      <ConfirmDialog
        sign="disk"
        overlayId="vms-images-remove"
        isOpen={askRemove !== null}
        onOpenChange={(o) => !o && setAskRemove(null)}
        title={t('images.remove.title', { name: askRemove?.title ?? '' })}
        body={t('images.remove.body', { computer: name })}
        confirmIcon="trash"
        confirmLabel={t('images.remove.go')}
        tone="danger"
        onConfirm={() => { if (askRemove) removeNow(askRemove); }}
      />
      <ConfirmDialog
        sign="drive"
        overlayId="vms-images-stop"
        isOpen={askStop !== null}
        onOpenChange={(o) => !o && setAskStop(null)}
        title={t('images.stop.title')}
        body={t('images.stop.body', { site: askStop?.site ?? '' })}
        confirmIcon="x"
        confirmLabel={t('images.stop.go')}
        cancelLabel={t('images.stop.keep')}
        tone="danger"
        onConfirm={() => { if (askStop) stopNow(askStop, 'cancel'); }}
      />
      <Beside panel={adder.panel} />
    </>
  );
}
