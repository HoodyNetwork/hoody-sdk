// Add storage: the one window for it in the whole Hub, in three steps. Where the files are, how to get in, the folder's name; then
// it connects and opens the folder in one go. Nothing is sent before the last step's Connect.
// Keys, passwords and tokens live only in this window's state while it is open: never prefilled, gone once the storage is connected,
// when the window closes, when a change is held and when another computer is shown (the page gives it key={id}). After a refusal they
// stay in their fields, so one wrong letter does not cost the whole form.
// Connecting is the test: the program answers "connected" only after it listed the storage's top folder; refused, it saved nothing.
// Google Drive, Dropbox, OneDrive, Box and the others with a sign-in: the files program has none of its own, so the person runs one
// command on their own computer and pastes what it prints. So there is no Sign in button here.
import { refusal, subjectOf, useRunner } from '@core';
import { Button, Drawer, Heading, HeldBand, MoreSettings, Outcome, RowNote, Stack, TextButton, TextField, useStrings, useWipeOn } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { ServiceTiles } from '../../../kit/data/ServiceTiles';
import { Commands } from './Commands';
import type { ConnectVars, MountVars } from './data';
import { FieldInput } from './FieldInput';
import { FROM_CONFIG, START, byToken, fieldsOf, oneDrivePaste, sentValues } from './first';
import { LABEL_MAX, connectBody, suggestLabel, tokenText, validLabel, validName, type Mount } from './logic';
import { StorageLogo } from './StorageLogo';
import { Pick } from '../../../kit/pick';
import { BEST_KNOWN, CHOICES, SECRET_KEYS, STORAGE_KINDS, choiceOf, providerOf, type Field, type ProviderId } from './providers';
import { choiceLabel, dismissBodyFor, fieldLabel, heldName, initialValues, withoutSecrets } from './words';
import deskStrings from '../places/desk.strings.en.json';
import strings from './strings.en.json';

type Runner<V> = ReturnType<typeof useRunner<V>>;
/** One change of the page: its runner, whether this tab may stop tracking it, and the read that settles it. */
export interface Send<V> { runner: Runner<V>; own: boolean; check: () => Promise<void> }
/** What came of opening the folder: open (and the way to its files), or connected without its folder (and the way to try again).
 *  null: the page took over, the window closes. */
export type Opened = { kind: 'open'; show?: () => void } | { kind: 'half'; again: () => Promise<Opened> } | null;

export interface AddStorageProps {
  c: { id: string; name?: string; color?: string | null | undefined; project_id: string; server_name?: string };
  isOpen: boolean;
  /** Opened for one service (a picker value): it starts at the second step. */
  start?: string | undefined;
  onClose: () => void;
  connect: Send<ConnectVars>;
  mount: Send<MountVars>;
  /** Drops what the send still holds of the keys, once it settled. */
  forget: () => void;
  canSend: boolean;
  /** Why it can't be sent now; absent: this person can't change the computer. */
  why?: string | undefined;
  mounts: readonly Mount[];
  /** Connected: opens it as a folder of this name. `made`: the connection the answer named, or null. */
  open: (made: { id: string } | null, type: ProviderId, label: string) => Promise<Opened>;
  /** The way to the folder's files, where the page knows it only once its list has the folder. */
  show?: (() => void) | undefined;
}

type Phase = 'form' | 'sending' | 'open' | 'half';

export function AddStorage({ c, isOpen, start, onClose, connect, mount, forget, canSend, why, mounts, open, show }: AddStorageProps) {
  const t = useStrings(strings);
  const td = useStrings(deskStrings);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [choice, setChoice] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  /** Keys that were typed are gone, and none was typed since: after a refusal nothing is sent again straight from the fields. */
  const [lost, setLost] = useState(false);
  const [label, setLabel] = useState('');
  const [withKey, setWithKey] = useState(false);
  const [edited, setEdited] = useState(false);
  const [phase, setPhase] = useState<Phase>('form');
  const [result, setResult] = useState<Opened>(null);
  /** The name this window sent under: a hold of another send keeps the program's own name for its kind. */
  const [sentAs, setSentAs] = useState('');

  const picked = choiceOf(choice);
  const type: ProviderId = picked?.type ?? '';
  const provider = providerOf(type);
  const name = picked ? choiceLabel(t, picked) : '';
  const others = useMemo(() => CHOICES.filter((x) => !BEST_KNOWN.includes(x.value)).map((x) => ({
    id: x.value, name: choiceLabel(t, x), mark: <StorageLogo choice={x.value} />, keywords: [x.value], ...(x.s3 ? { group: t('pick.s3') } : {}),
  })), [t]);
  const pick = (next: string) => {
    // Chosen anew: what was answered before is not about it.
    connect.runner.reset();
    setSentAs('');
    setChoice(next);
    setValues({ ...initialValues(next), ...START[choiceOf(next)?.type ?? ''] });
    setWithKey(false);
    setLost(false);
    setStep(next ? 2 : 1);
  };
  useEffect(() => {
    // Closed: nothing typed survives, secrets least of all.
    pick(isOpen && start && choiceOf(start) ? start : '');
    setLabel('');
    setEdited(false);
    setPhase('form');
    setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only opening, closing and the service it opens for
  }, [isOpen, start]);

  const dropSecrets = () => setValues((x) => (SECRET_KEYS.some((k) => x[k]) ? withoutSecrets(x) : x));
  // What was typed is gone, and not by the person: from the last step back to the fields. Many services take a sign-in without a
  // password too, so the rest alone could still be sent.
  const wiped = () => {
    if (SECRET_KEYS.some((k) => values[k])) {
      setLost(true);
      if (step === 3) setStep(2);
    }
    dropSecrets();
  };
  useWipeOn(wiped);
  const held = connect.runner.held ?? mount.runner.held;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only as a change is held
  useEffect(() => { if (held) wiped(); }, [held]);

  const fields = useMemo(() => fieldsOf(choice), [choice]);
  // SFTP takes a password or a key: one of them stands there, the other is a press away.
  const isKey = (f: Field) => f.key === 'key_pem' || f.key === 'key_file_pass';
  const main = provider?.oneOf ? fields.main.filter((f) => (withKey ? f.key !== 'pass' : !isKey(f))) : fields.main;
  const body = choice ? connectBody(type, sentValues(type, values)) : null;
  // The keys went while the last step stood there (wiped, or a held change): it can send nothing without them, back to the fields.
  const emptied = step === 3 && phase === 'form' && !body;
  useEffect(() => { if (emptied) setStep(2); }, [emptied]);
  const set = (key: string, v: string) => { setEdited(true); if (v && SECRET_KEYS.includes(key)) setLost(false); setValues((x) => ({ ...x, [key]: v })); };
  // Why Next waits, said in the footer: the first empty field, or the one that is marked wrong already.
  const empty = main.find((f) => !(values[f.key] ?? '').trim() && (!!f.required || !!provider?.oneOf?.includes(f.key)));
  const need = body ? undefined : !empty ? t('add.check') : empty.kind === 'token' ? t('add.paste.need') : t('add.need', { field: fieldLabel(t, empty) });
  const field = (f: Field) => (
    <FieldInput
      key={`${choice}.${f.key}`} t={t} f={f} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} resetKey={c.id}
      needsMissing={!!f.needs && !(values[f.needs] ?? '').trim()} locked={phase === 'sending'}
      {...(provider?.oneOf && (f.key === 'pass' || f.key === 'key_pem')
        ? { action: <TextButton onPress={() => { setWithKey(!withKey); setValues(withoutSecrets); }}>{t(withKey ? 'add.usePassword' : 'add.useKey')}</TextButton> }
        : {})}
    />
  );

  const next = () => {
    if (!body) return;
    // Refused before: the folder has its name already, so it tries again at once. A name taken meanwhile is asked for again.
    if (failed && nameOk && !lost) { void send(); return; }
    if (!label) setLabel(suggestLabel(name, mounts));
    setStep(3);
  };
  const clean = label.trim();
  const nameOk = validLabel(clean, mounts);
  // Why Connect waits in the last step; a name that is taken says so under its field too.
  const unnamed = !canSend ? why ?? t('noWrite') : !clean ? t('add.need', { field: t('mount.label') }) : nameOk ? undefined : t('add.check');
  const settle = (r: Opened) => { if (!r) { onClose(); return; } setResult(r); setPhase(r.kind); };
  const send = async () => {
    if (!body || !nameOk || !canSend || phase === 'sending' || held) return;
    setPhase('sending');
    setSentAs(name);
    const r = await connect.runner.run({ ...subjectOf(c), type, body });
    forget();
    if (r.outcome !== 'done') {
      // Refused: back to the fields as they were typed. Without an answer the held band shows, and the keys go.
      if (r.outcome !== 'pending') setSentAs('');
      setStep(2);
      setPhase('form');
      return;
    }
    dropSecrets();
    settle(await open((r.data as { id: string } | null | undefined) ?? null, type, clean));
  };
  // An open whose answer was lost is proved by the list: the folder is there under its name, which no other folder has.
  const there = phase === 'half' && !mount.runner.held && mounts.some((m) => m.label === clean && m.status === 'active');
  useEffect(() => { if (there) { setResult({ kind: 'open' }); setPhase('open'); } }, [there]);
  const again = async () => {
    if (result?.kind !== 'half') return;
    setPhase('sending');
    settle(await result.again());
  };

  const failed = connect.runner.outcome?.kind === 'failed' && step === 2 ? connect.runner.outcome : undefined;
  const wait = need ?? (failed && !canSend ? why ?? t('noWrite') : undefined);
  const pc = c.name || c.id;
  const showNow = (result?.kind === 'open' ? result.show : undefined) ?? show;
  const back = <Button key="back" variant="secondary" chip={false} onPress={() => setStep(step === 3 ? 2 : 1)}>{t('add.back')}</Button>;
  const foot = held ? {}
    : phase === 'open' ? { cancel: t('add.close'), primary: showNow ? <Button variant="primary" onPress={showNow}>{t('m.show')}</Button> : undefined }
    : phase === 'half' ? { cancel: t('add.later'), primary: <Button variant="primary" onPress={() => void again()}>{t('add.openFolder')}</Button> }
    : phase === 'sending' ? { cancel: false as const, primary: <Button variant="primary" busy>{t('connect.busy')}</Button> }
    : step === 1 ? { cancel: true }
    : step === 2 ? { cancel: false as const, secondary: back, reasonIcon: 'info' as const, reason: wait, primary: <Button variant="primary" isDisabled={!!wait} disabledReason={wait} onPress={next}>{t(failed && nameOk && !lost ? 'connect.go' : 'add.next')}</Button> }
    : { cancel: false as const, secondary: back, reasonIcon: 'info' as const, reason: unnamed, primary: <Button variant="primary" isDisabled={!nameOk || !canSend} disabledReason={unnamed} onPress={() => void send()}>{t('connect.go')}</Button> };

  return (
    <Drawer sign="folder" overlayId="files-storage-connect" resizeKey="computers-storage-connect" height="fit" size="md"
      isOpen={isOpen}
      onOpenChange={(o) => !o && phase !== 'sending' && onClose()}
      // Its short name: the long one takes a second line beside the drawing.
      title={picked && step > 1 ? td('connect', { name: type === 'onedrive' ? t('add.title.onedrive') : name }) : t('add')}
      {...(picked && step > 1 ? { titleMark: <StorageLogo choice={choice} size="lg" /> } : {})}
      subtitle={phase === 'form' && !held ? t('add.step', { at: step, of: 3 }) : undefined}
      busy={phase === 'sending'}
      dirty={edited && phase === 'form' && !held}
      guardParams={['win', 'sel', 'tab', 'place', 'a', 'acid']}
      {...(step === 1 || phase !== 'form' || held || failed ? {} : { safe: step === 2 ? t('add.keys', { name: pc }) : t('connect.nothingSent') })}
      {...foot}
    >
      {connect.runner.held ? (
        <HeldBand overlayId="files-storage-dismiss-confirm-connect-form" text={t('held.connect', { name: sentAs || heldName(t, connect.runner.held) })} readOnly={!connect.own}
          dismissBody={dismissBodyFor(t, String(connect.runner.held.type ?? ''))} onCheck={connect.check} attempt={connect.runner.hold} onDismiss={connect.runner.dismiss} />
      ) : mount.runner.held ? (
        <HeldBand overlayId="files-storage-dismiss-confirm-add-folder" text={t('held.mount', { name: String(mount.runner.held.label ?? '') })} readOnly={!mount.own}
          onCheck={mount.check} attempt={mount.runner.hold} onDismiss={mount.runner.dismiss} />
      ) : phase !== 'form' ? (
        <div role="status">
          <Stack gap={1}>
            <Heading>{phase === 'sending' ? t('add.making', { name }) : phase === 'open' ? t('add.done', { name }) : t('add.half')}</Heading>
            {phase === 'half' ? <RowNote>{t('add.half.why', { name })}</RowNote> : phase === 'open' ? <RowNote>{t('add.sudo')}</RowNote> : null}
          </Stack>
        </div>
      ) : (
        <Stack gap={4}>
          {step === 1 ? (
            <>
              <Heading>{t('add.where')}</Heading>
              <ServiceTiles label={t('add.where')} onPress={pick} items={BEST_KNOWN.map((v) => ({ id: v, name: choiceLabel(t, choiceOf(v)!), mark: <StorageLogo choice={v} size="lg" /> }))} />
              <Pick label={t('f.type')} rows={others} value={undefined} onChange={pick} placeholder={t('add.others', { n: STORAGE_KINDS - BEST_KNOWN.length })} />
            </>
          ) : step === 2 ? (
            <>
              {failed ? <Outcome outcome={failed} detail={t('connect.failed')} error={refusal(connect.runner.outcome)} variant="block" /> : null}
              <div role="status">{lost ? <RowNote>{t('add.cleared')}</RowNote> : null}</div>
              {byToken(provider) ? <Paste t={t} type={type} clientId={values.client_id ?? ''} value={values.token ?? ''} onChange={(v) => set('token', v)} name={name} resetKey={c.id} /> : FROM_CONFIG.includes(type) ? <><Commands t={t} type={type} service={name} />{main.map(field)}</> : main.map(field)}
              {fields.more.length ? (
                <MoreSettings key={choice} title={t('add.more')}><Stack gap={3}>
                  {type === 'drive' ? <RowNote>{t('token.retiring')} {t('token.retiring.fix')}</RowNote> : null}
                  {fields.more.map(field)}
                </Stack></MoreSettings>
              ) : null}
            </>
          ) : (
            <>
              <Heading>{t('add.name')}</Heading>
              <TextField aria-label={t('mount.label')} value={label} onChange={(v) => { setEdited(true); setLabel(v); }} maxLength={LABEL_MAX} autoFocus
                description={`${t('add.name.where', { name: pc })}${type === 'box' || type === 'onedrive' ? ` ${t('token.box')}` : ''}`}
                errorMessage={clean && !nameOk ? t('add.name.taken') : undefined} />
            </>
          )}        </Stack>
      )}
    </Drawer>
  );
}

/** A storage with a sign-in, today's way: what to run on the person's own computer, one field for what it prints. */
function Paste({ t, type, name, clientId, value, onChange, resetKey }: { t: ReturnType<typeof useStrings<typeof strings>>; type: ProviderId; name: string; clientId: string; value: string; onChange: (v: string) => void; resetKey: unknown }) {
  const one = type === 'onedrive';
  // A plain token is fine for OneDrive too, with its drive under More.
  const good = tokenText(value) !== null || (one && oneDrivePaste(value) !== null);
  const wrong = value.trim() && !good ? t(one ? 'add.paste.oneBad' : 'f.token.bad') : undefined;
  return (
    <>
      <Commands t={t} type={type} service={name} clientId={validName(clientId.trim()) ? clientId.trim() : ''} />
      {type === 'drive' ? <RowNote>{t('add.google')}</RowNote> : null}
      <FieldInput t={t} f={{ key: 'token', kind: 'token', required: true, label: t(one ? 'add.paste.one' : 'add.paste') }} value={value} onChange={onChange} resetKey={resetKey} needsMissing={false} locked={false} missing={wrong} />
    </>
  );
}
