// The quiet page of one place: what waits to be uploaded first, while something does; then what the place is, once; then what can
// be done with it (test, close, remove), each with what it does beside it. It is also where a place leads whose files can't be
// opened now, with the reason and the way on.
import { AnatomySection, Button, ConfirmDialog, Facts, HeldBand, LinkRows, Outcome, SettingGroup, SettingRow, StatusPill, useIsPhone, useStrings, type Fact } from '@kit';
import { refusal } from '@core';
import { useState } from 'react';
import type { FilesComputer } from '../data';
import shareStrings from '../shares/strings.en.json';
import { useBackendTest } from '../storage/data';
import { isMounted, shortPath } from '../storage/logic';
import { backendName, dismissBodyFor, PendingSection, provName, removedInPart, type DeliverNames } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import type { Place } from './places.pure';
import { uploadWords, type PlacesRead } from './usePlaces';
import type { StorageWork } from './work';
import strings from './strings.en.json';

const TEST_TONE = { checking: 'info', unknown: 'neutral', connected: 'ok', disconnected: 'warn' } as const;
/** The letters of a path that fit on one line beside its label on a phone. */
const PHONE_PATH = 22;

/** What may have gone through, on this computer's storage: shown on every page about a place, whichever one sent it. */
export function StorageNotices({ read, work }: { read: PlacesRead; work: StorageWork }) {
  const ts = useStrings(storageStrings);
  const checked = (r: { check: () => Promise<boolean> }) => async () => { if (await r.check()) read.retry(); };
  const { connect, mount, unmount, remove, own } = work;
  return (
    <>
      {connect.held ? <HeldBand overlayId="files-place-dismiss-connect" text={ts('held.connect', { name: backendName(ts, String(connect.held.type ?? ''), String(connect.held.user ?? '')) })} readOnly={!own.connect} dismissBody={dismissBodyFor(ts, String(connect.held.type ?? ''))} onCheck={checked(connect)} attempt={connect.hold} onDismiss={connect.dismiss} /> : null}
      {mount.held
        ? <HeldBand overlayId="files-place-dismiss-mount" text={ts('held.mount', { name: String(mount.held.label ?? '') })} readOnly={!own.mount} onCheck={checked(mount)} attempt={mount.hold} onDismiss={mount.dismiss} />
        : mount.outcome && mount.outcome.kind !== 'done' ? <Outcome outcome={mount.outcome} error={refusal(mount.outcome)} /> : null}
      {unmount.held
        ? <HeldBand overlayId="files-place-dismiss-unmount" text={ts('held.unmount', { name: String(unmount.held.label ?? '') })} readOnly={!own.unmount} onCheck={checked(unmount)} attempt={unmount.hold} onDismiss={unmount.dismiss} />
        : <Outcome outcome={unmount.outcome} doneText={ts('unmount.done')} error={refusal(unmount.outcome)} />}
      {remove.held
        ? <HeldBand overlayId="files-place-dismiss-remove" text={ts('held.remove', { name: String(remove.held.name ?? '') })} readOnly={!own.remove} onCheck={checked(remove)} attempt={remove.hold} onDismiss={remove.dismiss} />
        : <Outcome outcome={remove.outcome} doneText={ts('remove.done')} error={refusal(remove.outcome)} detail={removedInPart(remove.outcome) ? ts('remove.partial') : undefined} />}
    </>
  );
}

/** What waits to be uploaded on a computer, with what can be done about it: `of` a place alone, or without one everything there is,
 *  whatever is still connected (that page says so when it is nothing). Deliver replaces files at the storage, so its question names
 *  the account, the folder the files come from and how many there are. */
export function WaitingFiles({ c, read, canWrite, of }: { c: FilesComputer; read: PlacesRead; canWrite: boolean; of?: Place }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const [asked, setAsked] = useState<{ names: DeliverNames; send: () => void } | null>(null);
  const account = asked?.names.account ?? '';
  return (
    <>
      <PendingSection
        c={c}
        canWrite={canWrite}
        live={read.live}
        held={read.held}
        backends={read.backends.data?.items ?? []}
        mounts={read.mounts.data?.items ?? []}
        storageWhole={!read.backends.isError && !!read.backends.data?.complete}
        foldersWhole={!read.mounts.isError && !!read.mounts.data?.complete}
        onDeliver={(names, send) => setAsked({ names, send })}
        {...(of ? { only: (h) => of.holds.includes(h.id) } : { always: true })}
      />
      <ConfirmDialog
        overlayId="files-place-deliver"
        isOpen={asked !== null}
        onOpenChange={(o) => { if (!o) setAsked(null); }}
        title={t('deliver.title', { account })}
        body={t('deliver.body', { count: asked?.names.files ?? 0, account, name: c.name, folder: asked?.names.folder || t('deliver.closed') })}
        confirmIcon="upload"
        confirmLabel={ts('pu.deliver.go')}
        onConfirm={() => { setAsked(null); asked?.send(); }}
      />
    </>
  );
}

/** `onNamed`: opens the storage as a folder under a name the person types. `onClosed`, `onRemoved`: the page this place gives way
 *  to once it is gone from the list. */
export function PlacePage({ c, place, read, work, canWrite, allWaiting, onNamed, onShared, onOriginal, onClosed, onRemoved }: {
  c: FilesComputer; place: Place; read: PlacesRead; work: StorageWork; canWrite: boolean; /** Where everything that waits on this computer stands. */ allWaiting: string; onNamed: () => void; onShared: () => void; onOriginal: (() => void) | undefined; onClosed: () => void; onRemoved: () => void;
}) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const th = useStrings(shareStrings);
  const { backend: b, mount: m, share } = place;
  const [testing, setTesting] = useState(false);
  const test = useBackendTest(c, b?.id ?? '', testing);
  const [asking, setAsking] = useState<'close' | 'remove' | null>(null);
  const [unread, setUnread] = useState(false);
  const answer = !testing ? null : test.isFetching ? 'checking' : test.isError ? 'unknown' : test.data ?? null;
  const service = b ? provName(ts, b.type) : '';
  const full = b ? backendName(ts, b.type, b.user) : place.name;

  const phone = useIsPhone();
  const facts: Fact[] = [
    ...(service ? [{ label: t('about.service'), value: service }] : []),
    ...(b?.user ? [{ label: t('about.account'), value: b.user }] : []),
    ...(share ? [{ label: t('about.from'), value: place.from },{ label: t('about.access'), value: th(`access.${share.mode}`) }] : []),
    ...(place.path ? [{ label: t('about.folder', { name: c.name }), value: place.path, short: shortPath(place.path, phone ? PHONE_PATH : undefined), copy: place.path }] : []),
    // An open folder says how its uploads stand, also where its files can't be opened from here (a storage found by a bucket's name).
    ...(m && (!place.why || m.status === 'active') ? [{ label: t('about.uploads'), value: uploadWords(t, place.up) }] : []),
  ];
  const waits = read.held.data?.items ?? [];
  // Others than this place's wait too: this page shows its own, and leads to all of them.
  const elsewhere = waits.some((h) => !place.holds.includes(h.id));
  // Everything of this connection that waits, from whichever of its folders: it loses its way to the service with it.
  const losing = b ? waits.filter((h) => h.backend === b.id).reduce((n, h) => n + h.files, 0) : 0;
  // Files still on their way, or a list of them that is not whole: what stays here is said of them all, with no number.
  const unsure = place.up.told !== 'yes' || place.up.moving > 0 || place.up.busy || read.held.isError || !read.held.data?.complete;
  const closing = unsure ? ts('unmount.body', { path: m?.path ?? '' }) : place.waiting ? t('close.waiting', { count: place.waiting }) : t('close.help', { name: c.name });
  const removing = unsure ? ts('remove.body', { name: full }) : t('remove.help', { name: c.name, service });
  const writeWhy = !canWrite ? ts('noWrite') : !work.ready ? ts('why.unread') : work.locked ? ts('why.busy') : undefined;
  const removeWhy = b && isMounted(b, read.mounts.data?.items ?? []) ? ts('row.removeBlocked') : writeWhy;
  const off = (why: string | undefined) => (why ? { isDisabled: true, disabledReason: why } : {});
  const confirmClose = () => {
    setAsking(null);
    if (m) void work.close(m).then((ok) => { if (ok) onClosed(); });
  };
  const confirmRemove = () => {
    setAsking(null);
    setUnread(false);
    if (b) void work.removeNow(b, full).then((r) => { if (r === 'done') onRemoved(); else if (r === 'unread') setUnread(true); });
  };
  return (
    <>
      <StorageNotices read={read} work={work} />
      {place.kind === 'storage' ? <WaitingFiles key={c.id} c={c} read={read} canWrite={canWrite} of={place} /> : null}
      {place.kind === 'storage' && elsewhere ? <LinkRows label={t('waiting.on', { name: c.name })} rows={[{ id: 'waiting', icon: 'upload', label: t('waiting.on', { name: c.name }), href: allWaiting }]} /> : null}
      <AnatomySection id="place-about" title={t('about')} {...(place.why ? { description: place.why } : {})} state={{ kind: 'ready' }}>
        <Facts layout="spec" label={t('about')} items={facts} />
      </AnatomySection>
      <AnatomySection id="place-manage" title={t('manage')} {...(unread ? { description: ts('remove.unread') } : {})}>
        <SettingGroup label={t('manage')}>
          {b ? (
            <SettingRow label={t('test')} help={t('test.help', { name: c.name })} actions={<Button size="sm" busy={test.isFetching} {...off(read.live ? undefined : ts('notRunning'))} onPress={() => (testing ? void test.refetch() : setTesting(true))}>{t('test.start')}</Button>}>
              {answer ? <StatusPill plain dot tone={TEST_TONE[answer]}>{ts(`test.pill.${answer}`)}</StatusPill> : null}
            </SettingRow>
          ) : null}
          {b ? <SettingRow label={m ? t('another') : t('named')} help={m ? t('another.help') : t('named.help')} actions={<Button size="sm" {...off(writeWhy)} onPress={onNamed}>{t('named.go')}</Button>} /> : null}
          {m ? <SettingRow label={t('close', { name: c.name })} help={t('close.help', { name: c.name })} actions={<Button size="sm" {...off(writeWhy)} onPress={() => setAsking('close')}>{t('close.go')}</Button>} /> : null}
          {b ? <SettingRow label={t('remove')} help={t('remove.help', { name: c.name, service })} actions={<Button size="sm" tone="danger" {...off(removeWhy)} onPress={() => setAsking('remove')}>{t('remove.go')}</Button>} /> : null}
          {share && onOriginal ? <SettingRow label={t('shared.original', { name: place.from ?? '' })} actions={<Button size="sm" onPress={onOriginal}>{t('open.go')}</Button>} /> : null}
          {share ? <SettingRow label={t('shared.change')} actions={<Button size="sm" onPress={onShared}>{t('manage')}</Button>} /> : null}
        </SettingGroup>
      </AnatomySection>
      <ConfirmDialog
        overlayId="files-place-close"
        isOpen={asking === 'close'}
        onOpenChange={(o) => { if (!o) setAsking(null); }}
        title={t('close.title', { name: full })}
        body={closing}
        confirmIcon="x"
        confirmLabel={t('close.yes')}
        tone="danger"
        onConfirm={confirmClose}
      />
      <ConfirmDialog
        overlayId="files-place-remove"
        isOpen={asking === 'remove'}
        onOpenChange={(o) => { if (!o) setAsking(null); }}
        title={ts('remove.title', { name: full })}
        body={removing}
        consequences={losing ? [t('remove.waiting', { count: losing, name: c.name })] : []}
        confirmIcon="trash"
        confirmLabel={ts('remove.go')}
        tone="danger"
        onConfirm={confirmRemove}
      />
    </>
  );
}
