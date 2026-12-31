// The Storage tab of one VM: its disk (made bigger, never smaller), its disc drives and its shared folder.
// A bigger disk and a disc changed while the VM is stopped are updates (sent once, the disk size alone). While the VM
// runs or is paused, a drive that held a disc when it started can take another disc or be emptied in place; every
// other drive says why not before the person tries. A change whose answer is lost is held (update.ts): a disc
// swapped in place has no read that proves it, so it stays held until the person stops tracking it.
import { isFramed } from '@core';
import {
  AnatomySection, Band, ConfirmDialog, Drawer, FormFooter, formatBinaryBytes, HeldBand, ItemList, NumberField, Outcome, RowNote, SubSection,
  useStrings, type ActionSpec, type ItemProps, type MenuList,
} from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useVmWindow } from './VmWindows';
import type { Host } from '../data';
import { VmFilePath } from './VmFilePath';
import { vmCode, type VmReady } from '../logic';
import strings from '../strings.en.json';
import { DISK_MAX_GIB, discProblem, discSlots, diskGib, editBlock, growProblem, liveDiscBlock } from '../update-logic';
import { type HeldOp, useVmChanges, type VmChanges } from '../update';
import { heldKey, heldReason, type Key, portsBlockKey, refusalKey } from './Ports';
import { isVmUnsure, useVmUnsure } from './unsure';

const MINE: readonly HeldOp[] = ['disk', 'discs', 'swap', 'eject'];

/** Why one drive's disc cannot be changed now (the words' key), or null. Stopped: an update; running or paused: in place. */
export function discBlockKey(vm: VmReady, ch: Pick<VmChanges, 'held' | 'sending'>, framed: boolean, slot: number): Key | null {
  const stopped = portsBlockKey(vm, ch, framed);
  if (stopped === null || stopped !== 'settings.chg.why.notStopped') return stopped;
  const live = liveDiscBlock(vm, slot);
  return live ? (`settings.chg.why.live.${live}` as Key) : null;
}

/** The drives shown. While the VM runs or is paused: every declared drive, empty ones included (one emptied in this run
 *  can take a disc again). Otherwise: every drive holding a disc and the first empty one after them. */
export function shownSlots(vm: VmReady): number[] {
  const discs = vm.spec.cdroms;
  const max = discSlots(vm.spec);
  const live = editBlock(vm) === 'notStopped';
  const out: number[] = [];
  for (let i = 0; i < Math.min(discs.length, max); i++) if (live || discs[i]) out.push(i);
  if (!live) {
    const free = Array.from({ length: max }, (_, i) => i).find((i) => !discs[i]);
    if (free !== undefined) out.push(free);
  }
  return out.sort((a, b) => a - b);
}

/** Show the disk, attached drives and storage actions for this VM. */
export function Storage({ vm, host }: { vm: VmReady; host: Host }) {
  const t = useStrings(strings);
  const ch = useVmChanges(host.target, vm);
  const framed = isFramed();
  const [grow, setGrow] = useState(false);
  const [disc, setDisc] = useState<number | null>(null);
  /** The drive the eject question is about, and the disc it held when it was asked. */
  const [ejectOf, setEject] = useState<{ slot: number; path: string } | null>(null);
  const eject = ejectOf ? ejectOf.slot : null;
  // The reads on screen do not agree on which VM holds this name: no change is sent by name meanwhile.
  const unsure = useVmUnsure(vm.name);
  const unread: Key | null = unsure ? 'power.why.unread' : null;
  const diskBytes = vm.spec.diskBytes;
  const growWhy = unread ?? portsBlockKey(vm, ch, framed) ?? (diskBytes === null ? 'settings.chg.why.noSettings' : null);
  const free = host.state.kind === 'ready' ? host.state.caps.freeDiskBytes : null;
  const live = editBlock(vm) === 'notStopped';
  const held = ch.held;
  const reason = held?.own && ch.heldError ? heldReason(ch.heldError) : null;
  const result = ch.result && MINE.includes(ch.result.op) ? ch.result : null;
  const say = { vm: vm.name };
  const share = vm.share;
  const drives = useMemo(() => shownSlots(vm).map((slot) => ({ slot, path: vm.spec.cdroms[slot] ?? null })), [vm]);
  const driveItems = useMemo((): ItemProps[] => drives.map((d) => {
    const why = unread ?? discBlockKey(vm, ch, framed, d.slot);
    const off = why ? { isDisabled: true, disabledReason: t(why) } : {};
    const path = d.path;
    const menu: MenuList = [
      { id: 'disc', label: t(d.path ? 'storage.disc.change' : 'storage.disc.insert'), opens: true, onAction: () => { ch.clearResult(); setDisc(d.slot); }, ...off },
      ...(path ? [{ id: 'eject', label: t('storage.disc.eject'), opens: true, onAction: () => { ch.clearResult(); setEject({ slot: d.slot, path }); }, ...off }] : []),
    ];
    const slot = t('storage.slot', { n: d.slot + 1 });
    const holds = d.path ?? t('storage.slot.empty');
    return {
      id: String(d.slot),
      leading: 'file-archive',
      title: slot,
      // The row is still read out as the drive with what it holds, as when both stood in its title.
      name: `${slot} · ${holds}`,
      meta: [holds],
      actions: { menu },
    };
  }), [drives, unread, vm, ch, framed, t]);
  useVmWindow(grow ? 'grow' : null, () => setGrow(false), (key) =>
    key === 'grow' && !growWhy ? growAction.onPress : undefined);
  const driveWindow = disc !== null ? `disc.${disc + 1}` : eject !== null ? `eject.${eject + 1}` : null;
  useVmWindow(driveWindow, () => { setDisc(null); setEject(null); }, (key) => {
    const row = drives.find(({ slot }) => key === `disc.${slot + 1}` || key === `eject.${slot + 1}`);
    if (!row || unread || discBlockKey(vm, ch, framed, row.slot)) return;
    const { slot, path } = row;
    if (key.startsWith('disc.')) return () => { ch.clearResult(); setDisc(slot); };
    if (path) return () => { ch.clearResult(); setEject({ slot, path }); };
  });
  const shareQuota = vm.spec.shareQuotaBytes ?? share?.quotaBytes ?? null;
  const shareUsed = share ? (share.partial ? t('storage.share.partial', { used: formatBinaryBytes(share.bytes) }) : formatBinaryBytes(share.bytes)) : null;
  // It adds no thing, it enlarges the one there is: the arrow, not the plus (chipGlyph).
  const growAction: ActionSpec = { id: 'disk-grow', label: t('storage.grow'), icon: 'plus', chipIcon: 'arrow', opens: 'dialog', onPress: () => { ch.clearResult(); setGrow(true); }, ...(growWhy ? { disabledReason: t(growWhy) } : {}) };
  // What the VM keeps its files on: its disk with the one change it takes, then the folder it shares with the computer.
  const keeps: ItemProps[] = [
    {
      id: 'disk',
      leading: 'database',
      title: t('vm.fact.disk'),
      meta: [diskBytes === null ? t('storage.disk.unknown') : formatBinaryBytes(diskBytes)],
      // Make the disk bigger stays in place when it cannot be used now: greyed, with the reason (growWhy).
      actions: { inline: [growAction] },
    },
    ...(vm.spec.fileSharing
      ? [{
          id: 'share',
          leading: 'files' as const,
          title: t('create.share'),
          meta: [shareUsed === null ? t('storage.disk.unknown') : shareQuota !== null ? t('storage.share.usedValue', { used: shareUsed, quota: formatBinaryBytes(shareQuota) }) : t('storage.share.usedNoLimit', { used: shareUsed })] as const,
        }]
      : []),
  ];

  // The question is about the disc it was asked for: another one in that drive, or none, closes it.
  const otherDisc = ejectOf !== null && vm.spec.cdroms[ejectOf.slot] !== ejectOf.path;
  const sendEject = () => {
    if (!ejectOf) return;
    // Asked at the press: the VM's screen may have lost the name since the question opened, or the drive holds another
    // disc by now. Nothing is sent.
    if (isVmUnsure(vm.name) || otherDisc) { setEject(null); return; }
    if (live) ch.eject(ejectOf.slot);
    else ch.disc(ejectOf.slot, ejectOf.path, null);
  };
  // The eject question closes once its send is out: what came back is the section's note.
  const ejecting = ch.sending === 'eject' || (ch.sending === 'discs' && eject !== null);
  useEffect(() => { if (eject !== null && (held !== null || result !== null || unsure || otherDisc) && !ejecting) setEject(null); }, [eject, held, result, ejecting, unsure, otherDisc]);
  // While the name is unsure, no editor stays open: the name may stand for another VM. The button says why.
  useEffect(() => { if (unsure) { setGrow(false); setDisc(null); } }, [unsure]);

  return (
    <AnatomySection
      id="vm-storage"
      title={t('storage.title')}
      headless
      state={{ kind: 'ready' }}
      notices={
        <>
          {held ? (
            <HeldBand
              /* A newer hold in its place remounts the band: a Stop tracking question open for the older one closes. */
              key={held.hold ?? String(held.change.at)}
              overlayId="vms-storage-held-dismiss"
              text={held.gone ? t('settings.chg.held.gone', say) : `${t(heldKey(held.op), say)}${reason ? ` ${t(reason)}` : ''}`}
              readOnly={!held.own}
              dismissBody={t('settings.chg.held.dismissBody')}
              onCheck={() => ch.check(held)}
              onDismiss={() => ch.dismiss(held)}
            />
          ) : result && !grow && disc === null ? (
            <Outcome
              outcome={{ kind: result.outcome }}
              doneText={t('settings.chg.done')}
              detail={result.outcome === 'failed' ? t(refusalKey(result.error)) : undefined}
              error={result.error}
            />
          ) : null}
          {vm.spec.fileSharing && share?.overQuota ? <Band tone="warn" /* noDetails: a measured fact about the folder */>{t('storage.share.over')}</Band> : null}
        </>
      }
    >
      <ItemList label={t('storage.facts', say)} items={keeps} />
      <SubSection title={t('storage.discs')} state={{ kind: 'ready' }}>
        {/* A VM that runs without a drive shows no free one: the way to a disc is said, never an empty part. */}
        {driveItems.length > 0 ? <ItemList label={t('storage.discs.label', say)} items={driveItems} /> : <RowNote>{t('storage.discs.none', say)}</RowNote>}
      </SubSection>
      {grow && diskBytes !== null && <GrowDrawer vm={vm} diskBytes={diskBytes} ch={ch} free={free} name={host.name || t('computer.this')} onClose={() => setGrow(false)} />}
      {disc !== null && <DiscDrawer host={host} vm={vm} ch={ch} slot={disc} live={live} onClose={() => setDisc(null)} />}
      <ConfirmDialog
        sign="disk"
        overlayId="vms-storage-eject"
        isOpen={eject !== null}
        onOpenChange={(o) => { if (!o && !ejecting) setEject(null); }}
        title={t('storage.disc.ejectTitle', { n: (eject ?? 0) + 1, vm: vm.name })}
        body={t(live ? 'storage.disc.ejectBody' : 'storage.disc.ejectBodyStopped')}
        confirmIcon="minus"
        confirmLabel={t('storage.disc.eject')}
        busy={ejecting}
        onConfirm={sendEject}
      />
    </AnatomySection>
  );
}

/** Closes a drawer once its send is out and answered: held (the tab's note says so) or done. A refusal keeps it open. */
function useCloseWhen(ch: VmChanges, ops: readonly HeldOp[], onClose: () => void) {
  const result = ch.result && ops.includes(ch.result.op) ? ch.result : null;
  const closeNow = (ch.held !== null && !ch.held.gone) || result?.outcome === 'done';
  useEffect(() => { if (closeNow) onClose(); }, [closeNow, onClose]);
  return result && result.outcome !== 'done' ? result : null;
}

function GrowDrawer({ vm, diskBytes, ch, free, name, onClose }: { vm: VmReady; diskBytes: number; ch: VmChanges; free: number | null; name: string; onClose: () => void }) {
  const t = useStrings(strings);
  const now = diskGib(diskBytes);
  // The next size up stands in the field, so + and - start from it and the button works at once.
  const first = now + 1;
  const [gib, setGib] = useState(first);
  const [tried, setTried] = useState(false);
  const problem = growProblem(diskBytes, gib);
  const failure = useCloseWhen(ch, ['disk'], onClose);
  const sending = ch.sending === 'disk';
  const submit = () => {
    setTried(true);
    if (problem || isVmUnsure(vm.name)) return;
    // The program takes a bigger disk only on its own, never with another field.
    if (ch.update('disk', { disk_gib: gib })) setTried(false);
  };
  const help = free !== null
    ? t('storage.grow.nowFree', { now: formatBinaryBytes(diskBytes), free: formatBinaryBytes(free), name })
    : t('storage.grow.now', { now: formatBinaryBytes(diskBytes) });
  const typed = !Object.is(gib, first);
  return (
    <Drawer
      sign="drive"
      overlayId="vms-disk-grow"
      resizeKey="vms-disk-grow"
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('storage.grow.title', { vm: vm.name })}
      subtitle={t('storage.grow.subtitle')}
      size="sm" height="fit"
      dirty={typed}
      busy={sending}
      {...(sending ? {} : { guardParams: ['tab', 'win'] })}
      footer={
        <FormFooter
          dirty={typed}
          requireDirty={false}
          busy={sending}
          submitLabel={t('storage.grow.go')}
          submitDisabled={tried && problem !== null}
          onSubmit={submit}
          outcome={failure ? { kind: failure.outcome } : undefined}
          error={failure?.error}
          /* A refusal reads in the page's words, with Details. */
          failedDetail={failure?.outcome === 'failed' ? t(refusalKey(failure.error)) : undefined}
          /* A held answer is the tab's own note: no second word of it as a toast. */
          toastOnLeave={false}
        />
      }
    >
      <NumberField
        label={t('storage.grow.size')}
        value={gib}
        onChange={setGib}
        formatOptions={{ useGrouping: false, maximumFractionDigits: 0 }}
        description={help}
        errorMessage={tried && problem ? t(`storage.grow.err.${problem}` as Key, { now: formatBinaryBytes(diskBytes), max: DISK_MAX_GIB }) : undefined}
        width="sm"
      />
    </Drawer>
  );
}

function DiscDrawer({ host, vm, ch, slot, live, onClose }: { host: Host; vm: VmReady; ch: VmChanges; slot: number; live: boolean; onClose: () => void }) {
  const t = useStrings(strings);
  const [path, setPath] = useState(vm.spec.cdroms[slot] ?? '');
  const [tried, setTried] = useState(false);
  const problem = discProblem(path);
  const dirty = path.trim() !== (vm.spec.cdroms[slot] ?? '');
  const failure = useCloseWhen(ch, live ? ['swap'] : ['discs'], onClose);
  const sending = ch.sending === (live ? 'swap' : 'discs');
  // A live insert the program refuses as "not now" names a drive that was empty when the VM started: it has no drive in
  // this run. Said in the page's words, never the program's.
  const refusedWords = (e: unknown): Key => (live && vmCode(e) === 'BadState' ? 'settings.chg.why.live.emptyAtStart' : refusalKey(e));
  const submit = () => {
    setTried(true);
    if (problem || !dirty || isVmUnsure(vm.name)) return;
    const p = path.trim();
    const sent = live ? ch.swap(slot, p) : ch.disc(slot, vm.spec.cdroms[slot] || null, p);
    if (sent) setTried(false);
  };
  const currentHelp = `${t('storage.disc.currentHelp', { disc: vm.spec.cdroms[slot] || t('storage.slot.empty') })} ${t('storage.disc.path.help', { name: host.name || t('computer.this') })}`;
  return (
    <Drawer
      sign="disk"
      overlayId="vms-disc"
      resizeKey="vms-disc"
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('storage.disc.title', { n: slot + 1, vm: vm.name })}
      subtitle={t(live ? 'storage.disc.subtitleLive' : 'storage.disc.subtitleStopped')}
      size="md" height="fit"
      dirty={dirty}
      busy={sending}
      {...(sending ? {} : { guardParams: ['tab', 'win'] })}
      footer={
        <FormFooter
          dirty={dirty}
          busy={sending}
          submitLabel={t('storage.disc.go')}
          submitDisabled={tried && problem !== null}
          onSubmit={submit}
          outcome={failure ? { kind: failure.outcome } : undefined}
          error={failure?.error}
          /* A refusal reads in the page's words, with Details. */
          failedDetail={failure?.outcome === 'failed' ? t(refusedWords(failure.error)) : undefined}
          /* A held answer is the tab's own note: no second word of it as a toast. */
          toastOnLeave={false}
        />
      }
    >
      <VmFilePath
        host={host}
        label={t('storage.disc.path')}
        value={path}
        onChange={setPath}
        help={currentHelp}
        errorMessage={tried && problem ? t(`storage.disc.err.${problem}` as Key) : undefined}
      />
    </Drawer>
  );
}
