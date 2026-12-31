// New entry and Replace value, in a drawer. The value and passwords are never prefilled: Replace starts empty and
// never shows the old value (only the metadata field, when asked for, starts from the entry's metadata). The value and the passwords live only in this drawer's state; the passwords are cleared after every
// press, the value once it was sent; closing the drawer drops all of it. A Retry-After wait locks the form.
//
// One press sends at most once: a synchronous guard stops a second pipeline, data.ts savePut checks the
// partition, reads the list fresh and encrypts before its one run. A pending answer locks the form; Check
// again reads the vault for this write's id (the hold banner on the page offers the same, and the warned
// Dismiss). Once the drawer closes, that banner is the one place the hold shows: no kit leave-toast.
//
// Metadata, "Details" to the person (their own JSON object; the Hub keeps `encrypted` and `write_id` itself; nothing in
// Hoody reads the rest, it is shown with the entry and handed to programs that read it): New may set it, as rows of a
// name and a text or as JSON (DetailRows); Replace keeps the entry's current ones unless "Change details" is ticked.
// The tick waits for the list (unknown metadata is never shown as none, which would clear it on save). Metadata too
// deep to write out here cannot be shown or sent: ticking opens an empty field that replaces it (empty removes it),
// said in the field's description; with the box off such a save is refused, nothing sent.
// All of it sits in a closed "Details (optional)" fold: they are rare and not encrypted. It is open by default only
// on Replace when the entry already has metadata. A press blocked by the metadata (a field error, or a refusal before sending:
// too large, too deep) opens it, so the field to fix is in view; closed with "Change details" ticked, its line says the save
// replaces or removes the entry's metadata.
//
// Layout: at most one Band (a refusal and a held save never show together), the fields, the fold, then one closed Why
// that holds the three questions the form raises (what a value takes, encrypting, metadata), each ending in its answer.
import { Band, Checkbox, ChoiceCards, Disclosure, Drawer, FaqLink, Form, FormFooter, FormSection, SecretInput, Stack, TextField, Why, showToast, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canEncrypt } from '../crypto';
import { pageFaq } from '../faq';
import { checkHold, currentEpoch, moveEpoch, savePut, useVaultHolds, type Change, type CheckResult } from '../data';
import { keyProblem, metadataText, parseMetadata, type Partition } from '../logic';
import strings from '../strings.en.json';
import { DetailRows, detailsOf, detailsProblem } from './DetailRows';
import { changeText, rateUntil, useCountdown } from './words';

export interface EditDrawerProps {
  partition: Partition;
  partitionName: string;
  /** Replace: the entry's name. Absent: New. */
  entryKey?: string;
  /** Replace: the entry's metadata as listed, to start the metadata field from; undefined while the list loads. */
  metadata?: Readonly<Record<string, unknown>> | null;
  /** Replace: start with "Encrypt with a password" ticked (opened from an entry's Encrypt… row). Only the box's first
   *  state: the person may untick it, and the save reads the box as it stands at the press. */
  encryptFirst?: boolean;
  /** Replace: the entry is marked encrypted now, so the box starts ticked: a new value never becomes readable without the
   *  person choosing it. */
  wasEncrypted?: boolean;
  /** Replace: the entry's version (updated_at) as listed; undefined while the list loads, or when it has no such entry. */
  version?: string;
  /** Replace: read the page's list (again), for a Save pressed before it is there. A read already out is not started anew. */
  onReadList?: () => void;
  onClose: () => void;
  onSaved: (key: string) => void;
}

/** The address value this drawer lives in (view.tsx). This page's address without it (the command palette's "Vault") would
 *  close a form half written, so it counts as leaving: "Discard changes?" comes first, as for Close. */
const OWN_GUARD = ['edit'] as const;

/** Collect a new value or replacement in the selected partition. */
export function EditDrawer({ partition, partitionName, entryKey, metadata, encryptFirst = false, wasEncrypted = false, version, onReadList, onClose, onSaved }: EditDrawerProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const isNew = entryKey === undefined;
  // The epoch this form works under: a partition change, a realm switch or a close moves it (data.ts).
  const [epoch] = useState(() => currentEpoch());
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  // The person's own choice once they make one; before that, ticked for an entry that is encrypted. Ticked once, it stays
  // so for this draft: a later list that shows the entry plain (replaced elsewhere) never makes this value readable.
  const [encryptChosen, setEncrypt] = useState<boolean | null>(null);
  const [encryptKept, setEncryptKept] = useState(false);
  if (!encryptKept && (encryptFirst || wasEncrypted)) setEncryptKept(true);
  const encrypt = encryptChosen ?? (encryptKept || encryptFirst || wasEncrypted);
  // Replace: the version of the entry the person saw, the first one listed while this drawer is open. A later read of the
  // list never moves it; only a save refused as "changed since" does, so the next press replaces the newer value knowingly.
  const [seen, setSeen] = useState(version);
  if (seen === undefined && version !== undefined) setSeen(version);
  // The version such a refusal named. It counts as seen once the list shows it: the box for encrypting follows the list, so
  // until then the next press is refused the same way and reads the list again.
  const [told, setTold] = useState<string>();
  if (told !== undefined && told === version) {
    setTold(undefined);
    setSeen(told);
  }
  // A browser that cannot encrypt here (no secure context) says so on the box, briefly (the form's explanation budget),
  // before any password is typed; an entry already encrypted keeps its box (turning it off is still the person's choice).
  const [cryptoOk] = useState(canEncrypt);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  // Replace: whether this save sets the metadata (else the entry's current metadata is kept). New always may.
  const [changeMeta, setChangeMeta] = useState(false);
  // The details as typed, rows and JSON: kept here, so closing the fold loses nothing (a terminal takes its fields away).
  const [details, setDetails] = useState(() => detailsOf(''));
  const meta = details.text;
  const rowProblem = detailsProblem(details);
  const [tried, setTried] = useState(false);
  // Why the last press refused the passwords: the fields are empty again by then, so the reason is kept apart.
  const [pwRefused, setPwRefused] = useState<'required' | 'mismatch' | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Change | null>(null);
  const [settled, setSettled] = useState(false);
  // The held save whose hold went elsewhere (proved or stopped there; the drawer cannot tell which): nothing is held
  // for it and nothing here proved it, so the form opens again without calling it saved. Kept per result: a later
  // save of this drawer whose answer is lost is held and shown as held.
  const [freed, setFreed] = useState<Change | null>(null);
  // What the last Check again found when it proved nothing: said here in the same words as the page banner.
  const [checkNote, setCheckNote] = useState<CheckResult | null>(null);
  // The name this drawer saved: from then on it holds nothing to discard and takes no more input or presses (the
  // form locks). onSaved runs after that render, so the drawer's leave guard is gone before the page closes it (the
  // close may step back in history, which lands later).
  const [saved, setSaved] = useState<string | null>(null);
  const [until, setUntil] = useState<number | null>(null);
  const left = useCountdown(until);
  const sending = useRef(false);
  const holds = useVaultHolds();

  const key = entryKey ?? name;
  const nameErr = isNew && (tried || name) ? keyProblem(name) : null;
  const valueErr = tried && !value ? t('value.required') : undefined;
  const pwErr = encrypt && pwRefused === 'required' && !password ? t('password.required') : undefined;
  const repeatErr = encrypt && pwRefused === 'mismatch' && !password && !repeat ? t('password.mismatch') : undefined;
  // Replace: the metadata field's starting text; undefined while unknown, null when it cannot be edited here.
  const metaStart = useMemo(() => (isNew || metadata === undefined ? undefined : metadataText(metadata)), [isNew, metadata]);
  const setsMeta = isNew || changeMeta;
  const metaParsed = rowProblem ? { ok: false as const, why: rowProblem } : parseMetadata(meta);
  // A row half filled in is no mistake yet: it is said at the press.
  const metaErr = setsMeta && (tried || (meta && !rowProblem)) && !metaParsed.ok ? t(`meta.${metaParsed.why}`) : undefined;
  // The Advanced fold: the person's own choice once they open or close it (a press blocked by the metadata opens it, as if
  // chosen); before that, open only when Replace shows an entry that has metadata (null: too deep to show here, still metadata).
  // Unknown (the list loading) stays closed until it is known.
  const [advChosen, setAdvChosen] = useState<boolean | null>(null);
  const hasMeta = !isNew && metaStart !== undefined && metaStart !== '';
  const advOpen = advChosen ?? hasMeta;
  const advLine = !isNew && changeMeta ? t(metaParsed.ok && metaParsed.value === null ? 'edit.advancedRemoves' : 'edit.advancedReplaces') : t('edit.advancedDesc');
  const pending = result?.outcome === 'pending' && !settled && freed !== result;
  const dirty = saved === null && !!(name || value || password || repeat || (setsMeta && (meta || rowProblem)) || changeMeta);
  const discard = () => {
    setName('');
    setValue('');
    setEncrypt(null);
    setEncryptKept(false);
    setPassword('');
    setRepeat('');
    setChangeMeta(false);
    setDetails(detailsOf(''));
    setTried(false);
    setPwRefused(null);
    setResult(null);
  };

  const submit = async () => {
    // Every press clears both password fields, whatever happens next, a refused press included; the checks
    // read the snapshot.
    const pw = encrypt ? password : '';
    const again = encrypt ? repeat : '';
    setPassword('');
    setRepeat('');
    if (sending.current || pending || left > 0) return;
    setTried(true);
    const pwProblem = !encrypt ? null : !pw ? 'required' : pw !== again ? 'mismatch' : null;
    setPwRefused(pwProblem);
    if (setsMeta && !metaParsed.ok) setAdvChosen(true);
    if ((isNew && keyProblem(name)) || !value || pwProblem || (setsMeta && !metaParsed.ok)) return;
    const metaOut = setsMeta && metaParsed.ok ? { metadata: metaParsed.value } : {};
    // Replace before the list is there: neither the entry's version nor whether it is encrypted is known, so nothing is
    // sent. The press asks for the list, and one after it is in goes on.
    if (!isNew && metadata === undefined) {
      setResult({ outcome: 'not_sent', why: 'unread' });
      onReadList?.();
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const c = await savePut({ partition, key, mode: isNew ? 'new' : 'replace', value, password: pw, epoch, ...(!isNew ? { seen: seen ?? '' } : {}), ...metaOut });
      if ((c.outcome === 'not_sent' || c.outcome === 'refused') && c.now !== undefined) setTold(c.now);
      setResult(c);
      setUntil(rateUntil(c));
      if (c.outcome === 'not_sent' && (c.why === 'metadata' || c.why === 'unwritable' || c.why === 'unwritableOwn')) setAdvChosen(true);
      if (c.outcome === 'done' || c.outcome === 'pending') {
        // Sent: the field is empty because the value left, not because the person forgot it.
        setValue('');
        setTried(false);
      }
      if (c.outcome === 'done') {
        showToast({ tone: 'ok', title: t('done.saved') });
        setSaved(key);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  // Check again: only for this press's own hold (its token), by a fresh read of this partition.
  const check = async () => {
    if (result?.outcome !== 'pending' || !result.hold) return false;
    const h = holds.find((x) => x.change.hold === result.hold);
    if (!h) {
      // Freed already (Check or Dismiss on the page's banner): nothing is held for this press, and nothing is proved.
      setFreed(result);
      return true;
    }
    setCheckNote(null);
    const r = await checkHold(h);
    setCheckNote(r === 'applied' ? null : r);
    if (r === 'applied') {
      setSettled(true);
      setSaved(key);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (saved !== null) onSaved(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per save, whatever the parent passes later
  }, [saved]);

  const close = () => {
    moveEpoch();
    setValue('');
    setPassword('');
    setRepeat('');
    onClose();
  };
  const text = result ? changeText(t, result, left) : null;
  const rateOver = result?.outcome === 'failed' && result.problem.kind === 'rate' && left === 0;
  const outcome = settled ? 'done' : pending ? 'pending' : undefined;
  // A held save says what happened and why the value field is empty (it was sent, then dropped here). Once its
  // hold was freed elsewhere (checked or dismissed on the page), Check again reads nothing, so it is not promised.
  const heldNow = !!result && result.outcome === 'pending' && !!result.hold && holds.some((h) => h.change.hold === result.hold);
  const checkText = heldNow && checkNote === 'unproven' ? t('hold.unproven') : heldNow && checkNote === 'unread' ? t('hold.unread') : null;
  // One fact per line (what may have happened, what we know, why the field is empty, the check), never joined.
  const pendingLines = pending
    ? [t('hold.title.put', { key, partition: partitionName }), heldNow ? t('hold.bodyPut') : t('edit.freedElsewhere'), t('edit.sentCleared'), checkText].filter(
        (l): l is string => !!l,
      )
    : null;
  // A refusal's one line, or the held save's lines: changeText is null for a pending change, so only one of them shows.
  const refusal = text && !rateOver ? text : null;
  // Save and Cancel stand in the foot from the start; for an entry that is there Save is off until something is changed.
  const untouched = !isNew && !dirty && !pending && !busy && left <= 0 && !refusal;
  const web = hostEnv().browserPage === true;
  // As in every window: Save waits for a field that is still empty, and the foot names it. What is typed is checked by the
  // press. The terminal keeps the press that answers at the field.
  const missing = !web || untouched || pending || busy || left > 0 || saved !== null ? null
    : isNew && !name ? t('name.empty') : !value ? t('value.required') : encrypt && !password ? t('password.required') : null;
  const metaFields = (
    <FormSection label={t('edit.advanced')}>
      {!isNew && (
        <Checkbox
          isSelected={changeMeta}
          isDisabled={!changeMeta && metaStart === undefined}
          onChange={(on) => {
            if (on && metaStart === undefined) return;
            setChangeMeta(on);
            setDetails(detailsOf(on ? (metaStart ?? '') : ''));
          }}
          label={t('edit.changeMeta')}
          description={web && changeMeta ? advLine : metaStart === null ? t('edit.metaTooDeep') : metaStart === undefined ? t('edit.metaLoading') : t('edit.changeMetaDesc')}
        />
      )}
      {setsMeta && (
        <DetailRows
          value={details}
          onChange={setDetails}
          help={metaStart === null ? t('edit.metaUnshownDesc') : t('details.help')}
          error={metaErr}
        />
      )}
    </FormSection>
  );
  return (
    <Drawer overlayId="vault-edit" resizeKey="vault-edit-drawer"
      sign="lock"
      isOpen
      onOpenChange={(o) => (o ? undefined : close())}
      title={isNew ? t('edit.newTitle') : t('edit.replaceTitle')}
      // The web says it in one sentence; a terminal has its two lines.
      why={web ? undefined : isNew ? t('edit.newWhy') : t('edit.destination', { partition: partitionName })}
      subtitle={
        isNew
          ? t(web ? 'edit.newLine' : 'edit.destination', { partition: partitionName })
          : web ? t('edit.replaceLine', { key: entryKey, partition: partitionName }) : t('edit.replaceSubtitle', { key: entryKey, replaces: t('edit.promiseReplaces'), hidden: t('edit.promiseOldHidden') })
      }
      size="md" height="fit"
      dirty={dirty && !pending}
      busy={busy}
      // Only while there is text to lose: during a save too, since a refused one leaves the value here and nowhere else. With
      // a save held (it may have gone through) this page may be opened again as before.
      {...(dirty && !pending ? { guardParams: OWN_GUARD } : {})}
      footer={
        <FormFooter
          dirty={dirty}
          requireDirty={untouched}
          explain={untouched || missing !== null}
          reason={missing ?? undefined}
          onDiscard={discard}
          busy={busy}
          outcome={outcome}
          onCheck={check}
          toastOnLeave={false}
          onSubmit={() => void submit()}
          submitDisabled={left > 0 || missing !== null}
          submitLabel={left > 0 ? t('problem.rateButton', { seconds: left }) : busy ? t('edit.saving') : t('edit.save')}
        />
      }
    >
      <Form onSubmit={() => void submit()} busy={busy} outcome={outcome} onCheck={check} locked={left > 0 || saved !== null}>
        <Stack gap={3}>
          <FormSection label={isNew ? t('edit.newTitle') : t('edit.replaceTitle')}>
            {(pendingLines || refusal) && (
              <Band tone="warn" error={!pendingLines && result?.outcome === 'failed' ? result.error : undefined}>
                {pendingLines ? (
                  <Stack gap={1}>
                    {pendingLines.map((l, i) => (i === 0 ? <strong key={i}>{l}</strong> : <span key={i}>{l}</span>))}
                  </Stack>
                ) : (
                  refusal
                )}
              </Band>
            )}
            {isNew && (
              <TextField
                label={t('edit.name')}
                description={t('edit.nameDesc')}
                placeholder={t('edit.nameEg')}
                value={name}
                onChange={setName}
                errorMessage={nameErr ? t(`name.${nameErr}`) : undefined}
                mono
              />
            )}
            <SecretInput
              label={t('edit.value')}
              // The empty field names the eye itself.
              description={web ? undefined : t('edit.valueDesc')}
              value={value}
              onChange={setValue}
              errorMessage={valueErr}
              resetKey={partition}
              multiline
              rows={3}
            />
          </FormSection>
          <FormSection title={t('edit.protection')}>
            <ChoiceCards
              label={t('edit.protection')}
              value={encrypt ? 'encrypted' : 'plain'}
              onChange={(v) => {
                const on = v === 'encrypted';
                setEncrypt(on);
                if (!on) {
                  setPassword('');
                  setRepeat('');
                  setPwRefused(null);
                }
              }}
              options={[
                { value: 'plain', icon: 'file', name: t('edit.plain'), line: t('edit.plainDesc') },
                {
                  value: 'encrypted',
                  icon: 'lock',
                  detailWide: true,
                  name: t('edit.encrypt'),
                  line: cryptoOk ? t('edit.encryptDesc') : t('edit.encryptNoCrypto'),
                  isDisabled: !cryptoOk && !encrypt,
                  detail: (
                    <Stack gap={3}>
                      <SecretInput label={t('edit.password')} value={password} onChange={setPassword} errorMessage={pwErr} resetKey={partition} />
                      <SecretInput label={t('edit.repeat')} value={repeat} onChange={setRepeat} errorMessage={repeatErr} resetKey={partition} />
                    </Stack>
                  ),
                },
              ]}
            />
          </FormSection>
          <Stack gap={1}>
            {/* On the web Replace has the one tick, not a fold around it: opening and ticking asked the same thing twice. */}
            {web && !isNew ? metaFields : (
              <Disclosure title={t('edit.advanced')} description={advLine} isExpanded={advOpen} onExpandedChange={setAdvChosen}>
                {metaFields}
              </Disclosure>
            )}
            {/* The links follow the answer's order (value, encrypting, metadata): Why draws its faq link last. */}
            <Why question={t('edit.why.q')} faq={{ item: byId.metadata, label: t('edit.metaMore') }}>
              {t('edit.why.a')}
              <FaqLink item={byId.valueInput}>{t('edit.valueMore')}</FaqLink>
              <FaqLink item={byId.encrypt}>{t('edit.encryptMore')}</FaqLink>
            </Why>
          </Stack>
        </Stack>
      </Form>
    </Drawer>
  );
}
