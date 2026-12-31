// Add an image from a link: the form, its one send and what is held of it. The Images view and the New VM form (over it) use the
// same one. The rules of a send are the Images view's (Images.tsx): sent once, a lost answer is held, no read proves it.
import { isFramed, refusal, useRunner, type HeldChange, type Target } from '@core';
import { ActionMenu, Band, Drawer, Form, FormFooter, TextField, useShellData, useStrings } from '@kit';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PlaceLine } from '../../../kit/path/PlaceLine';
import { useVmWindow } from './VmWindows';
import type { Host } from '../data';
import { IMAGES_LOCK, imagesHeldBy, useAddDownload, useCatalogue, type AddVars } from '../images';
import { imageErrKey, imageReasonKey, linkCheck, shaCheck, type Download, type ImageReasonKey } from '../images-logic';
import strings from '../strings.en.json';

const heldByAdd = (h: HeldChange) => imagesHeldBy('add', h);

export interface ImageAdder {
  add: ReturnType<typeof useRunner<AddVars>>;
  /** The form is open. */
  adding: boolean;
  open: () => void;
  /** Why nothing can be added now; undefined: it can. */
  off: string | undefined;
  /** What the computer reported with a held add's 5xx, for the held note. */
  reason: ImageReasonKey | null;
  /** The form. Beside the drawer that opened it, never inside its Form. */
  panel: ReactNode;
}

/** `onSent`: the send was answered or held, so the downloads are worth reading; with the download it started, when the answer named it. */
export function useAddImage(host: Host, onSent: (started: Download | null) => void, key: 'installer' | 'image' | null): ImageAdder {
  const t = useStrings(strings);
  const ready = host.state.kind === 'ready';
  const target = host.target;
  const computer = target?.container.id ?? '';
  const color = useShellData().computers.find((x) => x.id === computer)?.color;
  const framed = isFramed();
  const pick = useCallback((i: Record<string, unknown>) => computer !== '' && i.computer === computer && typeof i.site === 'string', [computer]);
  // A held add is named again by its site alone: the link itself is never kept.
  const add = useRunner<AddVars>(useAddDownload(), {
    lock: IMAGES_LOCK, pick, heldBy: heldByAdd,
    vars: (i) => ({ computer: String(i.computer ?? ''), target: target as Target, url: `https://${String(i.site ?? '')}/`, sha256: null }),
  });
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState('');
  const [sha, setSha] = useState('');
  const [reason, setReason] = useState<ImageReasonKey | null>(null);
  const catalogue = useCatalogue(ready && adding && key !== null);
  useEffect(() => {
    if (key === null) setAdding(false);
  }, [key]);

  // Nothing kept from another computer.
  const reset = add.reset;
  useEffect(() => {
    setAdding(false);
    setUrl('');
    setSha('');
    setReason(null);
    reset();
  }, [computer, reset]);
  useEffect(() => {
    if (!add.held) setReason(null);
  }, [add.held]);

  const link = linkCheck(url);
  const digest = shaCheck(sha);
  const valid = link === 'ok' && digest !== undefined && !framed && target !== null;
  const send = () => {
    if (!valid || !target || digest === undefined || add.busy || add.held) return;
    void add.run({ computer, target, url: url.trim(), sha256: digest }).then((r) => {
      if (r.outcome === 'done') {
        setAdding(false);
        setUrl('');
        setSha('');
        onSent((r.data as Download | null | undefined) ?? null);
      } else if (r.outcome === 'pending') {
        // Held: the drawer closes and the page shows it, with the list to look at.
        setReason(imageReasonKey(r.code));
        setAdding(false);
        onSent(null);
      }
    });
  };

  const options = useMemo(
    () => (catalogue.data?.choices ?? []).map((c) => {
      const full = c.variant ? t('images.add.system.variant', { name: c.name, variant: c.variant }) : c.name;
      return { id: c.url, icon: 'computer' as const, label: c.live ? t('images.add.system.live', { name: full }) : full, onAction: () => setUrl(c.url) };
    }),
    [catalogue.data, t],
  );
  // Under the link: the system its link belongs to once one is picked, or why there is no list to pick from.
  const linkHelp = options.find((o) => o.id === url)?.label
    ?? (catalogue.isError ? t('images.add.system.unread') : catalogue.data && options.length === 0 ? t('images.add.system.none') : t('images.add.url.help'));
  // A refusal's own sentence where the page has one; the kit's words for the rest. Details ride on `error`.
  const refused = add.outcome?.kind === 'failed' ? imageErrKey('add', add.outcome.code) : null;

  const panel = (
    <Drawer
      sign="disk"
      why={t('images.about', { name: host.name || t('computer.this') })}
      overlayId="vms-images-add"
      resizeKey="vms-images-add"
      isOpen={adding && ready && !add.held}
      onOpenChange={(o) => !o && !add.busy && setAdding(false)}
      title={t('images.add.title')}
      size="sm" height="fit"
      dirty={(url.trim() !== '' || sha.trim() !== '') && !add.held && !add.busy}
      guardParams={['view', 'new', 'win']}
      footer={
        <FormFooter
          dirty={url.trim() !== ''}
          requireDirty={false}
          submitDisabled={!valid}
          /* The link is the one required field and an empty one has no error: the footer says what Add image waits for. */
          {...(link === 'empty' && !add.busy ? { reason: t('images.add.need') } : {})}
          busy={add.busy}
          busyLabel={t('images.add.busy')}
          outcome={add.outcome}
          pendingDetail={undefined}
          error={imageErrKey('add', add.outcome?.code) ? undefined : refusal(add.outcome)}
          /* noDetails: a refusal the view has its own sentence for shows that sentence (its code names it); every other refusal passes error= */
          submitLabel={t('images.add.go')}
          onSubmit={send}
        />
      }
    >
      <Form onSubmit={send} busy={add.busy}>
        {host.name ? <PlaceLine computer={{ name: host.name, color }} /> : null}
        {/* One question, one field: a link typed or pasted, or a system picked from the list in the field, which writes its maker's link. */}
        <TextField
          label={t('images.add.url')}
          value={url}
          onChange={setUrl}
          placeholder="https://"
          suffix={options.length > 0 ? <ActionMenu items={options} label={t('images.add.system')} icon="chevron-down" size="sm" placement="bottom end" /> : undefined}
          description={linkHelp}
          errorMessage={link === 'invalid' ? t('images.add.url.invalid') : undefined}
          inputMode="url"
        />
        <TextField
          label={t('images.add.sha')}
          value={sha}
          onChange={setSha}
          description={t('images.add.sha.help')}
          errorMessage={digest === undefined ? t('images.add.sha.invalid') : undefined}
        />
        {refused ? <Band tone="danger" size="table" /* noDetails: the view's own sentence for this refusal's code; the footer names the outcome */>{t(refused)}</Band> : null}
      </Form>
    </Drawer>
  );

  const off = framed ? t('images.why.framed') : add.busy ? t('images.why.busy') : add.held ? t('images.why.held') : undefined;
  const open = () => setAdding(true);
  useVmWindow(adding ? key : null, () => setAdding(false), (value) =>
    value === key && ready && !off ? open : undefined);
  return { add, adding, open, off, reason, panel };
}
