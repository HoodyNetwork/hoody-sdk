// New VM. Top to bottom: the one line that applies above the form (framed, reading, not made), the VM's name, its system
// and what goes on its disk as choice lists (an image from the store or a path on the computer), its size and screen,
// "Advanced" for what is fixed for the VM's life, and last what you get (system, memory, CPUs, disk, firmware, screen).
// A field is sent only when it differs from what the VM program picks by itself (create-logic.ts check).
//
// One create at a time. An accepted create closes the drawer and opens the VM's own screen, which shows it being made.
// A create whose answer was lost, or that the computer answered with a server error, may have gone through: the form
// gives way to a held state naming what was sent, with Check again (reads the VM list, never sends); a create another
// tab sent says so, since only that tab can stop tracking it. The list is read every few seconds for the first minute;
// a read that shows the VM opens it, one that proves it was not made brings the form back as typed. While it is held nothing can be sent or discarded: the footer offers
// Close, and Stop tracking for this form's own send.
// A refusal about the name (taken, not valid) marks the Name field and moves the focus there, until the name changes;
// the footer then does not say it again. In a Hub shown inside another page nothing is sent, and the form says so.
import { hostEnv, refusal } from '@core';
import {
  AnatomySection, Band, Beside, CardScope, Checkbox, ChoiceCards, ConfirmDialog, PickerField, RadioGroup, Disclosure, Drawer, DrawerCancel, Form, FormFooter, FormSection, ComputerReads, formatBinaryBytes, formatBytes,
  PixelSign, MarkCell, NumberField, Row, RowNote, SegmentedControl, Select, SettingGroup, SettingRow, SettingSwitch, Stack, TextButton, TextField, useStrings,
  type ChoiceCard, type PixelSignName, type OutcomeLike,
} from '@kit';
import { useDownloads } from '../images';
import type { Download } from '../images-logic';
import s from './CreateForm.module.css';
import { useVmWindow } from './VmWindows';
import { useAddImage } from './AddImage';
import { VmFilePath } from './VmFilePath';
import { useEffect, useRef, useState } from 'react';
import { freshVmList, useCreateGate, useCreateVm, useImages, useTemplates } from '../create';
import { BOUNDS, check, copySources, createVerdict, DEFAULT_FORM, gates, memoryRoomMib, resolve, sentOf, sizeOf, SOURCES, SYSTEMS, type CreateForm, type CreateSent, type Field, type FieldError } from '../create-logic';

type SystemKind = CreateForm['system'];
type SourceKind = CreateForm['source'];
/** "Start from" on the web: an image file is a choice of its own beside the computer's images. */
type From = SourceKind | 'imagePath';
import type { Host, VmListRead } from '../data';
import { POLL_FAST_MS, vmCode, type VmCode } from '../logic';
import strings from '../strings.en.json';

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
/** The refusals this form has its own sentence for. */
const CODES = ['AlreadyExists', 'SpecInvalid', 'NameInvalid', 'OperationInProgress', 'SourceBusy', 'NotFound', 'DisplayRangeExhausted', 'DisplayInUse', 'DisplayUnavailable', 'Orphaned'] as const;
type OwnCode = (typeof CODES)[number];
const ownCode = (c: VmCode | null): OwnCode | null => CODES.find((k) => k === c) ?? null;
/** The refusals about the name itself, and the Name field's words for each. */
const NAME_REFUSALS: Partial<Record<OwnCode, 'create.error.nameTaken' | 'create.refused.NameInvalid'>> = { AlreadyExists: 'create.error.nameTaken', NameInvalid: 'create.refused.NameInvalid' };
/** How long after a send the form reads the VM list by itself (reads only); after it, the person's Check again does. */
const AUTO_CHECK_MS = 60_000;
/** The drawn sign of each choice. */
export const SYSTEM_SIGN: Record<SystemKind, PixelSignName> = { linux: 'terminal', 'windows-11': 'screen', 'windows-server': 'server', other: 'disk' };
const SOURCE_SIGN: Record<SourceKind, PixelSignName> = { image: 'disk', template: 'projects', blank: 'drive', copy: 'vm', file: 'folder' };

/** Drawer for creating a new virtual machine on the selected computer. */
export function CreateDrawer({ isOpen, system, image, host, list, onClose, onMade }: {
  isOpen: boolean;
  /** The system picked before the form opened (a tile on the page): the form starts with it. */
  system?: SystemKind | undefined;
  /** The image picked before the form opened (its tile under Images). */
  image?: string | undefined;
  host: Host;
  list: VmListRead;
  onClose: () => void;
  /** A create was accepted, or a held one proved: the VM by this name is being made (or made). */
  onMade: (name: string) => void;
}) {
  const t = useStrings(strings);
  // The Hub is shown inside another page: nothing is sent, and the form says so.
  const gate = useCreateGate();
  const framed = gate.framed;
  const caps = host.state.kind === 'ready' ? host.state.caps : null;
  // The memory still free for a VM that starts now; null with no answer or no memory limit (no hint then).
  const roomMib = caps ? memoryRoomMib(caps) : null;
  const reads = isOpen && caps !== null;
  const images = useImages(reads);
  const templates = useTemplates(reads && caps.provisioning.templates);
  const create = useCreateVm(host.target);
  const [form, setForm] = useState<CreateForm>(DEFAULT_FORM);
  const [shown, setShown] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  // What the last check said while the create stays held.
  const [checkNote, setCheckNote] = useState<string | undefined>(undefined);
  const [checking, setChecking] = useState(false);
  // The computer whose held create Stop tracking was asked about.
  const [askedOn, setAskedOn] = useState<string | null>(null);
  // A held create that a read proved was not made: said once above the form, until the next send.
  const [notMade, setNotMade] = useState<string | null>(null);
  // The person changed a field since the form opened (plain flag: closing asks before it drops typed values).
  const [touched, setTouched] = useState(false);
  // The VM this form made, on the computer it was made on: the drawer stops asking about typed values first (a render),
  // then the VM's screen opens, only while that computer is still the one shown.
  const [made, setMade] = useState<{ readonly name: string; readonly computer: string } | null>(null);
  // A held create that left without Stop tracking, waiting for the VM list to show which way it went.
  const [settling, setSettling] = useState<CreateSent | null>(null);
  // The press's own read of the VM list (right before a send): under way, or why it sent nothing.
  const [preflight, setPreflight] = useState<{ readonly why: 'reading' | 'listUnread' | 'noId' | 'copyReplaced'; readonly name: string } | null>(null);
  const reading = preflight?.why === 'reading';
  // The name the last create was sent with: a refusal about the name marks the field while it still says that name.
  const [sentName, setSentName] = useState<string | null>(null);
  useEffect(() => {
    if (made === null) return;
    // After this render's effects: the drawer's own leave guard has let go of the typed values by then. A VM made on a
    // computer no longer shown opens nothing (its name may be another VM's here).
    const id = setTimeout(() => { if (computerRef.current === made.computer && openRef.current) onMade(made.name); }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);
  const patch = (p: Partial<CreateForm>) => { setTouched(true); setPreflight(null); setForm((f) => ({ ...f, ...p })); };

  // ── an image added from here ──
  // The Images view's own form opens over this one. What it started is followed until it is done, then it is picked here.
  const [coming, setComing] = useState<Download | null>(null);
  const downloads = useDownloads(reads && coming !== null);
  const adder = useAddImage(host, setComing, isOpen && !create.held ? 'installer' : null);
  const comes = coming === null ? null : (downloads.data?.find((d) => d.id === coming.id) ?? coming);
  const came = comes?.state === 'ready' ? comes.sha256 : null;
  const listed = came !== null && (images.data ?? []).some((i) => i.sha256 === came && i.ready && i.bootable !== false);
  const readImages = images.refetch;
  useEffect(() => { if (came !== null) void readImages(); }, [came, readImages]);
  useEffect(() => {
    if (!listed || came === null) return;
    setComing(null);
    // One picked meanwhile stays.
    setForm((f) => (f.image === '' ? { ...f, image: came } : f));
  }, [listed, came]);
  const heldImage = adder.add.held;
  const comingWords = heldImage ? t('images.held.add', { site: String(heldImage.site ?? '') || t('images.dl.site.unknown') })
    : comes === null ? undefined
    : comes.state === 'failed' || comes.state === 'cancelled' || comes.state === 'interrupted' ? t(`images.dl.state.${comes.state}`)
    : t('create.imageComing', { site: comes.place || t('images.dl.site.unknown') });

  useEffect(() => {
    if (isOpen && system) setForm((f) => ({ ...f, system }));
  }, [isOpen, system]);
  useEffect(() => {
    if (isOpen && image) setForm((f) => ({ ...f, source: 'image', imageFrom: 'store', image }));
  }, [isOpen, image]);
  useEffect(() => {
    if (isOpen) return;
    setForm(DEFAULT_FORM);
    setTouched(false);
    setMade(null);
    setShown(false);
    setAdvanced(false);
    setNotMade(null);
    setSettling(null);
    setPreflight(null);
    setSentName(null);
    setAskedOn(null);
    setComing(null);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ── a create that may have gone through ──
  const held = create.held;
  const heldName = held ? String(held.name ?? '') : null;
  const heldAt = held ? Number(held.at ?? 0) : 0;
  const own = held !== null && create.elsewhere === null;
  // The list as last read without a failure; undefined: no such read (nothing is created, nothing is proved from it).
  const rows = list.failed ? undefined : list.rows;
  const computerId = host.target?.container.id ?? null;
  const computerRef = useRef(computerId);
  computerRef.current = computerId;
  const askStop = askedOn !== null && askedOn === computerId;
  const openRef = useRef(isOpen);
  openRef.current = isOpen;
  // What the form said about one computer's create is not said about another's, and a VM made there opens nothing here.
  useEffect(() => {
    setNotMade(null);
    setSettling(null);
    setPreflight(null);
    setAskedOn(null);
    setMade((m) => (m && m.computer !== computerId ? null : m));
  }, [computerId]);
  // Another id holds the picked VM's name (it was replaced): the pick is dropped and asked for again, never carried
  // over to the other VM.
  useEffect(() => {
    if (form.copyOf === '' || !rows) return;
    const row = rows.find((x) => x.name === form.copyOf);
    if (row && row.vmId !== form.copyOfId) setForm((f) => (f.copyOf === form.copyOf ? { ...f, copyOf: '', copyOfId: null } : f));
  }, [rows, form.copyOf, form.copyOfId]);
  // The held send this form showed last: what it sent, and whether the person stopped tracking it.
  const was = useRef<{ sent: CreateSent; dismissed: boolean } | null>(null);
  useEffect(() => {
    const before = was.current;
    const sent = sentOf(held);
    if (sent !== null) {
      const same = before && before.sent.name === sent.name && before.sent.at === sent.at && before.sent.computer === sent.computer;
      was.current = same ? before : { sent, dismissed: false };
      // A newer create is held (this form's or another sender's): an earlier one still waiting on the list is not
      // judged over it, and the earlier one's "not created" is no longer the news; a Stop tracking question asked
      // about the earlier hold closes.
      if (!same) { setSettling(null); setNotMade(null); setAskedOn(null); }
      return;
    }
    was.current = null;
    setCheckNote(undefined);
    setAskedOn(null);
    // The hold is gone. A hold that was this computer's and not stopped by the person is judged by the VM list below;
    // a hold that left with the computer shown says nothing.
    if (!before || before.dismissed || before.sent.computer !== computerRef.current) return;
    setSettling(before.sent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldName, heldAt]);
  // The read that freed the hold lands in the page's VM list a render or more after the hold is gone, so the list is
  // judged as it arrives, by the rule the read proved it with (createVerdict: a new id under the name). Until it shows
  // that row nothing is said; another computer shown, a new send or a closed form ends the wait.
  useEffect(() => {
    if (settling === null) return;
    if (settling.computer !== computerId) { setSettling(null); return; }
    const verdict = createVerdict(settling, rows ? [rows] : []);
    if (verdict === undefined) return;
    setSettling(null);
    if (verdict === 'applied') { if (isOpen) setMade({ name: settling.name, computer: settling.computer }); }
    else setNotMade(settling.name);
  }, [settling, rows, computerId, isOpen]);
  // The list is read again every few seconds for the first minute after the send (reads only); after that the person's
  // Check again does it.
  const checkRef = useRef(create.check);
  checkRef.current = create.check;
  useEffect(() => {
    if (!own || heldAt <= 0) return;
    const id = setInterval(() => {
      if (Date.now() - heldAt > AUTO_CHECK_MS) { clearInterval(id); return; }
      void checkRef.current();
    }, POLL_FAST_MS);
    return () => clearInterval(id);
  }, [own, heldAt, heldName]);

  const ctx = caps ? { caps, rows, images: images.data, templates: templates.data } : null;
  const result = ctx ? check(form, ctx) : null;
  const errors: { readonly [K in Field]?: FieldError } = result && !result.ok ? result.errors : {};
  // A field's error shows once the person pressed Create, and for the name as soon as it is typed.
  const err = (k: Field): string | undefined => {
    const e = errors[k];
    if (!e || (!shown && !(k === 'name' && form.name !== '' && e !== 'listUnread'))) return undefined;
    return t(`create.error.${e}`);
  };

  const refuse = (errs: { readonly [K in Field]?: FieldError }) => {
    setShown(true);
    if (errs.firmware || errs.secureBoot || errs.tpm || errs.share) setAdvanced(true);
  };
  // One press: the form as shown is checked, the VM list is read now (the ids already under the name are the create's
  // baseline, and the name is checked against that list again), then one create is sent. A list that cannot be read
  // now, or that holds the name without an id, sends nothing: a later read could not tell this create from that row.
  async function submit() {
    if (create.busy || reading || held || framed || !ctx || !host.target) return;
    const first = check(form, ctx);
    if (!first.ok) { refuse(first.errors); return; }
    const target = host.target;
    const name = first.body.name;
    setNotMade(null);
    setSettling(null);
    create.reset();
    setPreflight({ why: 'reading', name });
    const got = await freshVmList();
    // The form closed or shows another computer meanwhile: that press sends nothing.
    if (!openRef.current || computerRef.current !== target.container.id) { setPreflight(null); return; }
    if (!got) { setPreflight({ why: 'listUnread', name }); return; }
    const r = check(form, { ...ctx, rows: got.data });
    if (!r.ok && r.errors.copyOf === 'copyReplaced') {
      // The VM picked to copy was replaced under its name: nothing is sent, and the pick is asked for again.
      setForm((f) => ({ ...f, copyOf: '', copyOfId: null }));
      setPreflight({ why: 'copyReplaced', name });
      return;
    }
    if (!r.ok) { setPreflight(null); refuse(r.errors); return; }
    const same = got.data.filter((x) => x.name === name);
    if (same.some((x) => x.vmId === null)) { setPreflight({ why: 'noId', name }); return; }
    setPreflight(null);
    setSentName(name);
    const x = await create.run({ target, name, body: r.body, before: same.map((y) => y.vmId as string), at: Date.now() });
    // Made on the computer of the press: its screen opens only while the form is open on that computer.
    if (x.outcome === 'done' && openRef.current && computerRef.current === target.container.id) setMade({ name, computer: target.container.id });
  }

  const failedCode = create.outcome?.kind === 'failed' ? ownCode(vmCode({ code: create.outcome.code })) : null;
  const ownWords = failedCode !== null;
  // A refusal about the name, while the field still holds the name it was about: the field's own error.
  const nameKey = failedCode !== null && !held && sentName !== null && sentName === form.name ? NAME_REFUSALS[failedCode] : undefined;
  // Deduplicate: when a name refusal is already shown inline on the Name field, leave the footer clean.
  const outcome: OutcomeLike | undefined = create.outcome && !held && create.outcome.kind !== 'done' && nameKey === undefined
    ? { kind: create.outcome.kind, ...(failedCode !== null ? { message: t(`create.refused.${failedCode}`) } : {}) }
    : undefined;

  const g = caps ? gates(caps) : null;
  const r = caps ? resolve(form, caps) : null;
  const size = sizeOf(form.system);
  const computer = host.name;
  const onHost = { name: computer || t('computer.this') };
  const hostFirst = { name: computer || t('computer.thisStart') };
  const pathField = (k: 'imagePath' | 'filePath', label: string, help: string) => (
    <VmFilePath
      host={host}
      inRow
      label={label}
      value={form[k]}
      onChange={(v) => patch(k === 'imagePath' ? { imagePath: v } : { filePath: v })}
      help={help}
      errorMessage={err(k)}
    />
  );
  const stopped = copySources(rows);
  const sized = form.source === 'image' || form.source === 'blank';

  // The one line above the form, the first that applies.
  const top: { tone: 'neutral' | 'warn'; text: string } | null = framed ? { tone: 'neutral', text: t('create.framed') }
    : preflight !== null && !reading ? { tone: 'warn', text: t(`create.preflight.${preflight.why}`, { vm: preflight.name }) }
    : notMade !== null ? { tone: 'warn', text: t('create.notMade', { vm: notMade }) }
    : !caps ? { tone: 'neutral', text: t('create.wait') }
    : null;

  // Single concise meta line for the unframed summary block.
  const summaryMeta = r && g ? [
    t('list.spec.ram', { size: formatBinaryBytes(r.memoryMib * MIB) }),
    t('list.spec.cores', { count: r.vcpus, n: r.vcpus }),
    r.diskGib !== null ? t('list.spec.disk', { size: formatBinaryBytes(r.diskGib * GIB) }) : t(form.source === 'template' ? 'create.f.disk.template' : form.source === 'copy' ? 'create.f.disk.copy' : 'create.f.disk.file'),
    t(r.biosFallback ? 'create.f.firmware.fallback' : `vm.firmware.${r.firmware}`, onHost),
    t(r.screen ? 'create.sum.screenOn' : 'create.sum.screenOff'),
    ...(r.tpm ? [t('create.sum.tpm')] : []),
    ...(r.driverDisc ? [t('create.f.discs.driver')] : []),
  ].join(' · ') : '';

  const web = hostEnv().browserPage === true;
  const imagesFailed = images.isError ? (
    <ComputerReads failures={[{
      id: computerId ?? 'images', context: t('create.imagesFail'), error: images.error,
      retry: images.refetch, at: images.errorUpdatedAt, busy: images.isFetching,
    }]} />
  ) : null;
  const imagePick = (
    <Select
      aria-label={t('create.image')}
      placeholder={t('create.image.pick')}
      value={form.image || undefined}
      onChange={(v) => patch({ image: v })}
      options={(images.data ?? []).map((i) => ({ value: i.sha256, label: i.label ?? t('create.image.unnamed', { id: i.sha256.slice(0, 12) }), description: !i.ready ? t('create.image.uploading') : i.bootable === false ? t('create.image.otherMachine') : formatBytes(i.bytes), isDisabled: !i.ready || i.bootable === false }))}
      add={adder.off ? undefined : { label: t('images.add.open'), onPress: adder.open }}
      description={comingWords ?? (images.isError ? undefined : images.data === undefined ? t('create.imagesLoading') : images.data.length === 0 ? t(web ? 'create.imagesNoneWeb' : 'create.imagesNone') : undefined)}
      errorMessage={err('image')}
    />
  );
  const imageReveal = (
    <Stack gap={3}>
      <SegmentedControl<'store' | 'path'>
        label={t('create.imageFrom')}
        fit="content"
        value={form.imageFrom}
        onChange={(v) => patch({ imageFrom: v })}
        items={[
          { id: 'store', label: t('create.imageFrom.store') },
          { id: 'path', label: t('create.imageFrom.path') },
        ]}
      />
      {form.imageFrom === 'store' && imagesFailed}
      {form.imageFrom === 'store' ? imagePick : (
        pathField('imagePath', t('create.imagePath'), t('create.imagePath.help', onHost))
      )}
    </Stack>
  );
  const templateReveal = (
    <Select
      aria-label={t('create.template')}
      placeholder={t('create.template.pick')}
      value={form.template || undefined}
      onChange={(v) => patch({ template: v })}
      options={(templates.data ?? []).map((x) => ({ value: x.id, label: x.id, description: formatBinaryBytes(x.diskBytes) }))}
      errorMessage={err('template')}
    />
  );
  const copyReveal = (
    <Select
      aria-label={t('create.copyOf')}
      placeholder={t('create.copyOf.pick')}
      value={form.copyOf || undefined}
      onChange={(v) => patch({ copyOf: v, copyOfId: (rows ?? []).find((x) => x.name === v)?.vmId ?? null })}
      options={stopped.map((n) => ({ value: n, label: n }))}
      description={stopped.length === 0 ? t('create.copyOf.none') : t('create.copyOf.help')}
      errorMessage={err('copyOf')}
    />
  );
  const fileReveal = pathField('filePath', t('create.filePath'), t('create.filePath.help', onHost));
  // A template is offered only where the computer has some.
  const sources = SOURCES.filter((k) => k !== 'template' || (g?.templates === true && (templates.data ?? []).length > 0));

  const systemCards: ChoiceCard<SystemKind>[] = SYSTEMS.map((k) => {
    const why = g?.system[k];
    const def = sizeOf(k);
    // Where the computer has no UEFI, every system it still offers starts with BIOS (create-logic resolve).
    const fw = k === 'windows-11' ? t('vm.firmware.uefi-secure-boot') : g?.uefi === false ? t('vm.firmware.bios') : t('vm.firmware.uefi');
    return {
      value: k,
      name: t(`create.system.${k}`),
      picture: SYSTEM_SIGN[k],
      line: why ? t(`create.system.${why}`, onHost) : t('create.system.line', { ram: formatBinaryBytes(def.memoryGib * GIB), cpus: def.vcpus, disk: formatBinaryBytes(def.diskGib * GIB), firmware: fw }),
      ...(why ? { isDisabled: true } : {}),
    };
  });

  const sourceCards: ChoiceCard<SourceKind>[] = sources.map((k) => ({
    value: k,
    name: t(`create.source.${k}`),
    picture: SOURCE_SIGN[k],
    line: t(`create.source.${k}.line` as 'create.source.image.line', onHost),
    detail: k === 'image' ? imageReveal : k === 'template' ? templateReveal : k === 'copy' ? copyReveal : k === 'file' ? fileReveal : undefined,
    detailWide: true,
  }));

  // ── the web's form: every question once, short fields side by side ──
  // Where the image is (the computer's images or a file) is part of the one "Start from", not a second switch.
  const from: From = form.source === 'image' ? (form.imageFrom === 'path' ? 'imagePath' : 'image') : form.source;
  const setFrom = (v: From) => patch(v === 'image' ? { source: 'image', imageFrom: 'store' } : v === 'imagePath' ? { source: 'image', imageFrom: 'path' } : { source: v });
  const fromOptions = sources.flatMap((k): { value: From; label: string }[] => (k === 'image'
    ? [{ value: 'image', label: t('create.from.store') }, { value: 'imagePath', label: t('create.from.path') }]
    : [{ value: k, label: t(`create.source.${k}`) }]));
  const what = from === 'image' ? <PickerField label={t('create.image')}>{imagePick}</PickerField>
    : from === 'template' ? <PickerField label={t('create.template')}>{templateReveal}</PickerField>
    : from === 'copy' ? <PickerField label={t('create.copyOf')}>{copyReveal}</PickerField>
    : null;
  const webFields = !web ? null : (
    <>
      <TextField label={t('create.name')} description={t('create.name.help')} mono value={form.name} onChange={(v) => patch({ name: v })} placeholder={t('create.name.placeholder')} errorMessage={err('name') ?? (nameKey ? t(nameKey) : undefined)} focusOnError={nameKey !== undefined} spellCheck="false" autoComplete="off" />
      <RadioGroup<SystemKind>
        variant="cards"
        columns={2}
        label={t('create.system')}
        value={form.system}
        onChange={(v) => patch({ system: v })}
        options={SYSTEMS.map((k) => {
          const no = g?.system[k];
          return { value: k, label: t(`create.system.${k}`), picture: SYSTEM_SIGN[k], ...(no ? { isDisabled: true, description: t(`create.system.${no}`, onHost) } : {}) };
        })}
        errorMessage={err('system')}
      />
      <div className={what ? s.pair : undefined}>
        <Select<From> label={t('create.source')} value={from} onChange={setFrom} options={fromOptions} {...(from === 'blank' ? { description: t('create.source.blank.line') } : {})} />
        {what}
      </div>
      {from === 'imagePath' ? <PickerField label={t('create.imagePath')}>{pathField('imagePath', t('create.imagePath'), t('create.imagePath.help', onHost))}</PickerField> : null}
      {from === 'file' ? <PickerField label={t('create.filePath')}>{fileReveal}</PickerField> : null}
      {from === 'image' ? imagesFailed : null}
      <Stack gap={2}>
        <div className={s.sizes}>
          <NumberField label={t('create.memory')} value={form.memoryGib ?? size.memoryGib} onChange={(v) => patch({ memoryGib: Number.isFinite(v) ? v : null })} minValue={BOUNDS.memoryGib.min} step={0.5} errorMessage={err('memory')} />
          <NumberField label={t('create.vcpus')} value={form.vcpus ?? size.vcpus} onChange={(v) => patch({ vcpus: Number.isFinite(v) ? v : null })} minValue={BOUNDS.vcpus.min} step={1} errorMessage={err('vcpus')} />
          {sized ? <NumberField label={t('create.disk')} value={form.diskGib ?? size.diskGib} onChange={(v) => patch({ diskGib: Number.isFinite(v) ? v : null })} minValue={BOUNDS.diskGib.min} step={1} errorMessage={err('disk')} /> : null}
        </div>
        {caps ? (
          <RowNote>
            {roomMib !== null
              ? t('create.size.freeBoth', { memory: formatBinaryBytes(roomMib * MIB), disk: formatBinaryBytes(caps.freeDiskBytes) })
              : t('create.size.freeDisk', { disk: formatBinaryBytes(caps.freeDiskBytes) })}
          </RowNote>
        ) : null}
        {r?.driverDisc ? <RowNote>{t('create.driverDisc')}</RowNote> : null}
      </Stack>
      <div className={s.pair}>
        <Checkbox label={t('create.screen')} description={t('create.screen.help')} isSelected={form.screen} onChange={(v) => patch({ screen: v })} />
        <Checkbox label={t('create.autostart')} description={t('create.autostart.help')} isSelected={form.autostart} onChange={(v) => patch({ autostart: v })} />
      </div>
    </>
  );

  // "Advanced" on the web: the same fields, two on a line.
  const webFixed = !web ? null : (
    <div className={s.pair}>
      <Select
        label={t('create.firmware')}
        value={r?.firmware === 'bios' ? 'bios' : 'uefi'}
        onChange={(v) => patch({ firmware: v, ...(v === 'bios' ? { secureBoot: null } : {}) })}
        options={[{ value: 'uefi', label: t('vm.firmware.uefi'), isDisabled: g?.uefi === false }, { value: 'bios', label: t('vm.firmware.bios') }]}
        description={t('create.firmware.help')}
        errorMessage={err('firmware')}
      />
      <Select label={t('create.bus')} description={t('create.bus.help')} value={r?.bus ?? 'virtio'} onChange={(v) => patch({ bus: v })} options={[{ value: 'virtio', label: t('create.bus.virtio') }, { value: 'sata', label: t('create.bus.sata') }]} />
      <Checkbox label={t('create.secureBoot')} description={t(g?.secureBoot === false ? 'create.secureBoot.unavailable' : r?.firmware === 'bios' ? 'create.secureBoot.bios' : 'create.secureBoot.help', hostFirst)} isSelected={r?.firmware === 'uefi-secure-boot'} isDisabled={r?.firmware === 'bios' || g?.secureBoot === false} onChange={(v) => patch({ secureBoot: v })} />
      <Checkbox label={t('create.tpm')} description={t(g?.tpm === false ? 'create.tpm.unavailable' : 'create.tpm.help', hostFirst)} isSelected={r?.tpm === true} isDisabled={g?.tpm === false} onChange={(v) => patch({ tpm: v })} />
      <Checkbox label={t('create.hostCpu', onHost)} description={t('create.hostCpu.help')} isSelected={form.hostCpu} onChange={(v) => patch({ hostCpu: v })} />
      <Checkbox label={t('create.agent')} description={t('create.agent.help')} isSelected={form.agent} onChange={(v) => patch({ agent: v })} />
      <Checkbox label={t('create.console')} description={t('create.console.help')} isSelected={form.console} onChange={(v) => patch({ console: v })} />
      {g?.share ? <Checkbox label={t('create.share')} description={t('create.share.help', onHost)} isSelected={form.share} onChange={(v) => patch({ share: v })} /> : null}
    </div>
  );

  const onCheckHeld = async () => {
    setChecking(true);
    try {
      const ok = await create.check();
      if (!ok) setCheckNote(t('create.held.notYet'));
    } finally {
      setChecking(false);
    }
  };
  const onStopConfirmed = async () => {
    setAskedOn(null);
    if (was.current) was.current.dismissed = true;
    const freed = await create.stopTracking();
    if (!freed && was.current) was.current.dismissed = false;
  };
  useVmWindow(askStop ? 'stop-tracking' : null, () => setAskedOn(null), (key) =>
    key === 'stop-tracking' && isOpen && own ? () => setAskedOn(computerId) : undefined);
  const heldBody = `${t('create.held', { vm: heldName ?? '', name: computer })}${own ? '' : ` ${t('create.held.elsewhere')}`}${checkNote ? ` ${checkNote}` : ''}`;

  return (
    <>
    <Drawer
      sign="vm"
      why={held ? undefined : t(web ? 'create.whyWeb' : 'create.why', onHost)}
      overlayId="vms-create"
      resizeKey="vms-create"
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      title={computer ? t('create.title', { name: computer }) : t('create.title.none')}
      size="lg"
      dirty={touched && heldName === null && made === null}
      // The footer reports the running create, and the page stays free to leave during one.
      {...(create.busy || reading ? {} : { guardParams: ['new'] })}
      footer={
        held ? (
          <Row gap={3} align="center" justify="end">
            {own && <TextButton onPress={() => setAskedOn(computerId)}>{t('create.held.stop')}</TextButton>}
            <DrawerCancel label={t('power.close')} />
          </Row>
        ) : (
          <FormFooter
            dirty={touched && made === null}
            requireDirty={false}
            submitDisabled={!!create.held || gate.framed}
            busy={create.busy || reading}
            outcome={outcome}
            error={nameKey || ownWords ? undefined : refusal(create.outcome)} /* noDetails: name refusals show on the field; own refusal codes use page sentences */
            submitLabel={t('create.go')}
            onSubmit={() => void submit()}
            onCancel={onClose}
          />
        )
      }
    >
      {held ? (
        <CardScope panelSections>
          <AnatomySection
            id="vms-create-held-state"
            title={t('create.held.title')}
            headless
            state={{
              kind: 'notHere',
              icon: 'hourglass',
              title: t('create.held.title'),
              body: heldBody,
              action: { id: 'create-check', label: t('create.held.check'), busy: checking, onPress: () => void onCheckHeld() },
            }}
          />
          <ConfirmDialog
            sign="clock"
            overlayId="vms-create-held"
            isOpen={askStop}
            onOpenChange={(o) => !o && setAskedOn(null)}
            title={t('create.held.stopTitle')}
            body={t('create.held.stopBody')}
            confirmIcon="x"
            confirmLabel={t('create.held.stopGo')}
            tone="danger"
            onConfirm={() => void onStopConfirmed()}
          />
        </CardScope>
      ) : (
        <Form layout="bare" busy={create.busy || reading} onSubmit={() => void submit()}>
          <Stack gap={4}>
            {top ? <Band tone={top.tone} size="table" /* noDetails: form preflight or not-made state; no rejection to show */>{top.text}</Band> : null}
            {web ? webFields : <>
            {/* The leading group: its one field names it, so no heading stands above the word Name. */}
            <FormSection label={t('create.g.vm')}>
              <SettingGroup variant="field" label={t('create.g.vm')}>
                <SettingRow label={t('create.name')} help={t('create.name.help')}>
                  {(ids) => <TextField aria-label={t('create.name')} aria-describedby={ids.helpId} mono value={form.name} onChange={(v) => patch({ name: v })} placeholder={t('create.name.placeholder')} errorMessage={err('name') ?? (nameKey ? t(nameKey) : undefined)} focusOnError={nameKey !== undefined} spellCheck="false" autoComplete="off" />}
                </SettingRow>
              </SettingGroup>
            </FormSection>

            <FormSection title={t('create.system')} description={t('create.system.help')}>
              <ChoiceCards<SystemKind>
                joined
                label={t('create.system')}
                options={systemCards}
                value={form.system}
                onChange={(v) => patch({ system: v })}
                errorMessage={err('system')}
              />
            </FormSection>

            <FormSection title={t('create.g.disk')}>
              <ChoiceCards<SourceKind>
                joined
                label={t('create.source')}
                options={sourceCards}
                value={form.source}
                onChange={(v) => patch({ source: v })}
              />
            </FormSection>

            <SettingGroup variant="field" title={t('create.g.size')}>
              <SettingRow label={t('create.memory')} help={roomMib !== null ? t('create.memory.help', { free: formatBinaryBytes(roomMib * MIB) }) : t('size.memoryHelp')}>
                <NumberField aria-label={t('create.memory')} value={form.memoryGib ?? size.memoryGib} onChange={(v) => patch({ memoryGib: Number.isFinite(v) ? v : null })} minValue={BOUNDS.memoryGib.min} step={0.5} errorMessage={err('memory')} />
              </SettingRow>
              <SettingRow label={t('create.vcpus')} help={t('size.cpuHelp')}>
                <NumberField aria-label={t('create.vcpus')} value={form.vcpus ?? size.vcpus} onChange={(v) => patch({ vcpus: Number.isFinite(v) ? v : null })} minValue={BOUNDS.vcpus.min} step={1} errorMessage={err('vcpus')} />
              </SettingRow>
              {sized ? (
                <SettingRow label={t('create.disk')} help={caps ? t('create.disk.help', { free: formatBinaryBytes(caps.freeDiskBytes), ...onHost }) : undefined}>
                  <NumberField aria-label={t('create.disk')} value={form.diskGib ?? size.diskGib} onChange={(v) => patch({ diskGib: Number.isFinite(v) ? v : null })} minValue={BOUNDS.diskGib.min} step={1} errorMessage={err('disk')} />
                </SettingRow>
              ) : null}
              <SettingSwitch label={t('create.screen')} help={t('create.screen.help')} isSelected={form.screen} onChange={(v) => patch({ screen: v })} />
              <SettingSwitch label={t('create.autostart')} help={t('create.autostart.help')} isSelected={form.autostart} onChange={(v) => patch({ autostart: v })} />
            </SettingGroup>
            </>}

            <Disclosure title={t('create.advanced')} description={t('create.advanced.what')} isExpanded={advanced} onExpandedChange={setAdvanced}>
              {web ? webFixed : <SettingGroup variant="field" title={t('create.g.fixed')}>
                <SettingRow label={t('create.firmware')} help={t('create.firmware.help')}>
                  <Select
                    aria-label={t('create.firmware')}
                    value={r?.firmware === 'bios' ? 'bios' : 'uefi'}
                    onChange={(v) => patch({ firmware: v, ...(v === 'bios' ? { secureBoot: null } : {}) })}
                    options={[{ value: 'uefi', label: t('vm.firmware.uefi'), isDisabled: g?.uefi === false }, { value: 'bios', label: t('vm.firmware.bios') }]}
                    errorMessage={err('firmware')}
                  />
                </SettingRow>
                <SettingSwitch label={t('create.secureBoot')} help={t(g?.secureBoot === false ? 'create.secureBoot.unavailable' : r?.firmware === 'bios' ? 'create.secureBoot.bios' : 'create.secureBoot.help', hostFirst)} isSelected={r?.firmware === 'uefi-secure-boot'} isDisabled={r?.firmware === 'bios' || g?.secureBoot === false} onChange={(v) => patch({ secureBoot: v })} />
                <SettingSwitch label={t('create.tpm')} help={t(g?.tpm === false ? 'create.tpm.unavailable' : 'create.tpm.help', hostFirst)} isSelected={r?.tpm === true} isDisabled={g?.tpm === false} onChange={(v) => patch({ tpm: v })} />
                <SettingRow label={t('create.bus')} help={t('create.bus.help')}>
                  <Select aria-label={t('create.bus')} value={r?.bus ?? 'virtio'} onChange={(v) => patch({ bus: v })} options={[{ value: 'virtio', label: t('create.bus.virtio') }, { value: 'sata', label: t('create.bus.sata') }]} />
                </SettingRow>
                <SettingSwitch label={t('create.hostCpu', onHost)} help={t('create.hostCpu.help')} isSelected={form.hostCpu} onChange={(v) => patch({ hostCpu: v })} />
                <SettingSwitch label={t('create.agent')} help={t('create.agent.help')} isSelected={form.agent} onChange={(v) => patch({ agent: v })} />
                <SettingSwitch label={t('create.console')} help={t('create.console.help')} isSelected={form.console} onChange={(v) => patch({ console: v })} />
                {g?.share ? <SettingSwitch label={t('create.share')} help={t('create.share.help', onHost)} isSelected={form.share} onChange={(v) => patch({ share: v })} /> : null}
              </SettingGroup>}
            </Disclosure>

            {/* The review of the whole choice closes the form (HUB-GUIDE "Side panels"): it never stands over the fields. On the
                web every choice is in sight already, so it is not said again. */}
            {web ? null : (
              <FormSection title={t('create.sum.label')}>
                <Stack gap={0}>
                  <MarkCell weight="strong" mark={<PixelSign name={SYSTEM_SIGN[form.system]} size={24} />}>{t('create.sum', { system: t(`create.system.${form.system}`), name: computer })}</MarkCell>
                  {summaryMeta ? <RowNote>{summaryMeta}</RowNote> : null}
                </Stack>
              </FormSection>
            )}
          </Stack>
        </Form>
      )}
    </Drawer>
    {isOpen && <Beside panel={adder.panel} />}
    </>
  );
}
