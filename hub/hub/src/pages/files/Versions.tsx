// Earlier versions of a file: the list, then one of them with what changed since, and the press that brings it back.
//
//   - Bringing back writes over the file only while nothing can be lost by it: the program's newest record is the file as it is
//     now (so that text stays in this list), and the write is bound to the very file that was compared (its ETag). In every
//     other case the version is saved beside the file, under a free name, and the file is not touched.
//   - It is sent as an upload (uploadRun.ts), so an answer that got lost is held and checked as every upload is.
import { Band, Button, CodeBlock, Drawer, EmptyState, ErrorState, ItemList, RowNote, SegmentedControl, Skeleton, Stack, formatBytes, formatDateTime, useIsPhone, useStrings, type ItemProps } from '@kit';
import { useMemo, useState } from 'react';
import { freshListing, useCanChange, type FilesComputer } from './data';
import { previewLang } from './lang';
import { displayName, parentOf } from './logic';
import { useWriteOff } from './places/off';
import { keepBothName } from './plan';
import { Where } from './places/Where';
import { resultWords } from './Upload';
import uploadStrings from './Upload.strings.en.json';
import { forgetItems, useUpload } from './uploadRun';
import { readSince, readVersion, readVersions, useRead, type Version } from './versions';
import strings from './Versions.strings.en.json';

const PAGE = 50;
const statusOf = (e: unknown): unknown => (e as { status?: unknown } | null)?.status;

export function VersionsWindow({ c, path, name, onClose }: { c: FilesComputer; path: string; name: string; onClose: () => void }) {
  const t = useStrings(strings);
  const tu = useStrings(uploadStrings);
  const up = useUpload();
  const canChange = useCanChange();
  const off = useWriteOff(c)(parentOf(path));
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<Version | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [look, setLook] = useState<'since' | 'whole'>('since');
  const phone = useIsPhone();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: 'ok' | 'warn'; words: string } | null>(null);
  const list = useRead(`${c.id}|${path}|${round}`, (signal) => readVersions(c, path, signal));
  const since = useRead(picked ? `${c.id}|${path}|${round}|${picked.seq}` : null, (signal) => readSince(c, path, picked!.seq, signal));
  const whole = useRead(picked && look === 'whole' ? `${c.id}|${path}|${round}|${picked.seq}` : null, async (signal) => (await readVersion(c, path, picked!.seq, signal)).text());
  const all = list.at === 'read' ? list.value : null;
  const now = all?.known ? all.items[0] : undefined;
  const same = since.at === 'read' && since.value.text === '';
  // Over the file only when its text of now is kept too and is the one compared; else beside it.
  const etag = all?.known && since.at === 'read' ? since.value.etag : null;
  const again = () => { setPicked(null); setRound((n) => n + 1); };

  const items = useMemo((): ItemProps[] => (all?.items ?? []).slice(0, shown).map((v) => ({
    id: String(v.seq),
    title: formatDateTime(v.at),
    name: t('open', { when: formatDateTime(v.at) }),
    leading: 'clock',
    meta: (v === now ? [v.size === null ? '' : formatBytes(v.size), t('now')] : [v.size === null ? '' : formatBytes(v.size)]) as readonly [string] | readonly [string, string],
    ...(v === now ? {} : { onOpen: () => { setSaid(null); setPicked(v); } }),
  })), [all, shown, now, t]);

  const bring = async () => {
    if (!picked || busy) return;
    setBusy(true);
    const when = formatDateTime(picked.at);
    try {
      const file = await readVersion(c, path, picked.seq);
      let as: string | null = name;
      if (!etag) {
        const l = await freshListing(c, parentOf(path));
        as = l === 'failed' ? null : keepBothName(name, l.entries.map((e) => e.name));
      }
      if (as === null) { setSaid({ tone: 'warn', words: t('failed') }); return; }
      const b = await up.start(c, parentOf(path), [{ as, file, ...(etag ? { ifMatch: etag } : {}) }]);
      const state = b.items[0]?.state;
      forgetItems(b.id, ['refused', 'taken']);
      if (state === 'done') setSaid({ tone: 'ok', words: etag ? t('back', { when }) : t('beside', { when, name: displayName(as) }) });
      else if (state === 'taken') setSaid({ tone: 'warn', words: t('changed') });
      else setSaid({ tone: 'warn', words: resultWords(tu, b) });
      if (state === 'done' || state === 'taken') again();
    } catch (e) {
      setSaid({ tone: 'warn', words: statusOf(e) === 422 || statusOf(e) === 404 ? t('notKept') : t('failed') });
    } finally { setBusy(false); }
  };

  const note = said ? <Band tone={said.tone} size="table" /* noDetails: the answer's meaning in words */>{said.words}</Band> : null;
  let body;
  if (picked) {
    const why = since.at === 'failed' ? statusOf(since.error) : null;
    body = since.at === 'reading' ? <Skeleton variant="text" rows={6} />
      : since.at === 'failed'
        ? why === 400 || why === 404 || why === 410 || why === 422
          ? <EmptyState size="sm" icon="notes" title={t('noCompare')} />
          : <ErrorState size="sm" title={t('compareFailed')} error={since.error} onRetry={() => setRound((n) => n + 1)} />
        : same ? <EmptyState size="sm" icon="check" title={t('same')} />
          : (
            <>
              <SegmentedControl<'since' | 'whole'> label={t('look.how')} value={look} onChange={setLook} items={[{ id: 'since', label: t('look.since') }, { id: 'whole', label: t('look.whole') }]} />
              {look === 'since' ? (
                <>
                  <RowNote>{t('since')}</RowNote>
                  <CodeBlock code={since.value.text} lang="diff" diffOf={previewLang(name, '')} label={t('sinceLabel', { name: displayName(name) })} wrap maxHeight="md" />
                </>
              ) : whole.at === 'reading' ? <Skeleton variant="text" rows={6} />
                : whole.at === 'failed' ? <ErrorState size="sm" title={t('failed')} error={whole.error} onRetry={() => setRound((n) => n + 1)} />
                  : <CodeBlock code={whole.value} lang={previewLang(name, whole.value) ?? 'plain'} // reason: a file of no known language (or too long to colour) shows as typed
                      label={displayName(name)} wrap maxHeight="md" />}
              <Where c={c} folder={parentOf(path)} />
              {etag ? null : <RowNote>{t('besideWhy')}</RowNote>}
            </>
          );
  } else if (list.at === 'reading') body = <Skeleton variant="text" rows={5} />;
  else if (list.at === 'failed') {
    body = statusOf(list.error) === 403 || statusOf(list.error) === 404
      ? <EmptyState size="sm" icon="clock" title={t('off')} />
      : <ErrorState size="sm" title={t('listFailed')} error={list.error} onRetry={again} />;
  } else if (!items.length) body = <EmptyState size="sm" icon="clock" title={t('none')} body={t('which')} />;
  else {
    body = (
      <>
        <ItemList label={t('title')} items={items} />
        {list.value.items.length > shown ? <Button variant="ghost" size="sm" onPress={() => setShown((n) => n + PAGE)}>{t('more')}</Button> : null}
        <RowNote>{t('which')}</RowNote>
      </>
    );
  }
  const can = !!picked && since.at === 'read' && !same && canChange && !off;
  return (
    <Drawer sign="folder" resizeKey="files-versions" overlayId="files-versions" height="fit" size="md"
      isOpen
      onOpenChange={(open) => { if (!open && !busy) onClose(); }}
      busy={busy}
      guardParams={['win', 'asel', 'bsel', 'ap', 'bp', 'a', 'b', 'acid', 'bcid', 'place', 'tab']}
      /* On a phone the date would break the title in two. */
      title={picked && !phone ? formatDateTime(picked.at) : t('title')}
      why={picked && phone ? `${displayName(name)} · ${formatDateTime(picked.at)}` : displayName(name)}
      {...(picked ? { onBack: () => { setSaid(null); setPicked(null); }, backLabel: t('all') } : {})}
      {...(picked && since.at === 'read' && !same ? { primary: <Button variant="primary" busy={busy} isDisabled={!can} {...(off ? { disabledReason: off } : {})} onPress={() => void bring()}>{etag ? t('bring') : t('save')}</Button> } : {})}
    >
      <Stack gap={3}>{note}{body}</Stack>
    </Drawer>
  );
}
