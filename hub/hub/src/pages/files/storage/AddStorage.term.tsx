// Add storage in the terminal: one form instead of the web's three steps (AddStorage.tsx), with the same sends and the same words. The
// folder is opened under the suggested name in the same go.
import { subjectOf } from '@core';
import { Band, Combobox, Disclosure, Drawer, FormFooter, FormSection, HeldBand, MoreSettings, RowNote, Stack, SubSection, useStrings, useWipeOn, type OutcomeLike } from '@kit';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PlaceLine } from '../../../kit/path/PlaceLine';
import type * as Web from './AddStorage';
import { Commands } from './Commands';
import { FieldInput } from './FieldInput';
import { FROM_CONFIG, START, fieldsOf, oneDrivePaste, sentValues } from './first';
import { connectBody, suggestLabel, tokenText, validName } from './logic';
import { CHOICES, SECRET_KEYS, choiceOf, providerOf, type Field, type ProviderId } from './providers';
import { choiceLabel, dismissBodyFor, heldName, initialValues, withoutSecrets } from './words';
import deskStrings from '../places/desk.strings.en.json';
import strings from './strings.en.json';

export type { AddStorageProps, Opened, Send } from './AddStorage';

/** The add form. Order: where the keys go (the verdict), the storage's type, then its fields; a sign-in storage puts
 *  them in the one open step that says how to get its token. Rarely needed fields are folded under More options. Its
 *  secret fields are never prefilled and are cleared on send, close, failure and computer change. `start`: the service it opens
 *  with (a picker value); S3 without one; '' asks for the service first and shows no fields until it is chosen. `onDone`: connected, with the connection the answer named (none: null) and the kind that
 *  was sent. */
export const AddStorage: typeof Web.AddStorage = ({ c, isOpen, start, onClose, connect, forget, canSend, mounts, open }) => {
  const { runner, own: mine, check: onCheck } = connect;
  const t = useStrings(strings);
  const td = useStrings(deskStrings);
  const [choice, setChoice] = useState('s3');
  // Opened for one service: the window is that service's, and does not ask for it again.
  const named = start ? choiceOf(start) : undefined;
  const type: ProviderId = choiceOf(choice)?.type ?? 's3';
  const [values, setValues] = useState<Record<string, string>>(() => initialValues('s3'));
  const [edited, setEdited] = useState(false);
  const p = providerOf(type) ?? providerOf('s3')!;
  const picked = choiceOf(choice);
  const name = picked ? choiceLabel(t, picked) : '';
  const body = choice ? connectBody(type, sentValues(type, values)) : null;
  const reset = (next: string = choice) => {
    setChoice(next);
    setValues({ ...initialValues(next), ...START[choiceOf(next)?.type ?? ''] });
    setEdited(false);
  };
  const choices = useMemo(() => CHOICES.map((c) => ({ value: c.value, label: choiceLabel(t, c), ...(c.s3 ? { group: t('pick.s3') } : {}) })), [t]);
  // OneDrive takes token, drive and kind of drive out of one paste, as on the web; a plain token is fine too, with its drive under More.
  const paste = type === 'onedrive' ? (values.token ?? '') : '';
  const badPaste = paste.trim() !== '' && tokenText(paste) === null && oneDrivePaste(paste) === null;
  const field = (f: Field) => (
    <FieldInput
      key={`${type}.${f.key}`}
      t={t}
      f={type === 'onedrive' && f.key === 'token' ? { ...f, label: t('add.paste.one') } : f}
      missing={badPaste && f.key === 'token' ? t('add.paste.oneBad') : undefined}
      value={values[f.key] ?? ''}
      onChange={(v) => set(f.key, v)}
      resetKey={c.id}
      needsMissing={!!f.needs && !(values[f.needs] ?? '').trim()}
      locked={runner.busy}
    />
  );
  // The same first fields as on the web (first.ts); a storage with a token keeps its own order, its step is another one here;
  // OneDrive's one paste holds its drive too, so only that is asked at once.
  const { main, more: extra } = p.token && type !== 'onedrive' ?{ main: p.fields.filter((f) => !f.more), more: p.fields.filter((f) => f.more) } : fieldsOf(choice);
  // Most people have no client ID of their own: its two optional fields are in the fold of that name (OneDrive has no such fold).
  const isOwn = (f: Field) => p.token && type !== 'onedrive' && (f.key === 'client_id' || f.key === 'client_secret');
  // Closed: nothing typed survives, secrets least of all (another computer remounts the form: key={id}).
  useEffect(() => {
    if (!isOpen) reset('s3');
    else if (start === '' || (start && choiceOf(start))) reset(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, start]);
  // The typed values live here, so their wipe does too: a hold band unmounts the fields and their own wipe with them.
  const dropSecrets = () => setValues((x) => (SECRET_KEYS.some((k) => x[k]) ? withoutSecrets(x) : x));
  useWipeOn(dropSecrets);
  // A hold (this form's send or another) replaces the form: secrets typed and not sent leave with it.
  const heldNow = runner.held !== null;
  useEffect(() => {
    if (heldNow) dropSecrets();
  }, [heldNow]);
  const set = (k: string, v: string) => {
    setEdited(true);
    setValues((x) => ({ ...x, [k]: v }));
  };
  const send = () => {
    if (!body || !canSend || runner.busy || runner.held) return;
    // The secrets leave the form now: the body below is the only copy, handed to the one send.
    setValues((x) => withoutSecrets(x));
    void runner.run({ ...subjectOf(c), type, body }).then((r) => {
      // Settled, whatever the outcome: the send's variables (the keys) leave the mutation cache now, and nothing
      // secret is left in the form (the fields are locked while the send is out; this holds even if one was not).
      forget();
      setValues((x) => withoutSecrets(x));
      // One form here, so the folder takes the name the Storage list suggests; the page says how its opening went.
      if (r.outcome === 'done') { onClose(); void open((r.data as { id: string } | null | undefined) ?? null, type, suggestLabel(name, mounts)); }
    });
  };
  const outcome: OutcomeLike | undefined = runner.outcome?.kind === 'failed' ? { ...runner.outcome, message: t('connect.failed') } : runner.outcome;
  return (
    <Drawer sign="disk" overlayId="files-storage-connect" resizeKey="computers-storage-connect"
      isOpen={isOpen}
      onOpenChange={(o) => !o && !runner.busy && onClose()}
      title={named ? td('connect', { name: choiceLabel(t, named) }) : t('add')}
      safe={runner.held ? undefined : t('connect.nothingSent')}
      why={t('where', { name: c.name || t('computer.this') })}
      size="md"
      dirty={edited && !runner.held && !runner.busy}
      guardParams={['win', 'sel', 'tab', 'place', 'a', 'acid']}
      footer={
        runner.held ? undefined : (
          <FormFooter
            dirty={!!body}
            requireDirty={false}
            submitDisabled={!body || !canSend}
            busy={runner.busy}
            busyLabel={t('connect.busy')}
            doneText={t('connect.done')}
            outcome={outcome}
            onCheck={onCheck}
            submitLabel={t('connect.go')}
            onSubmit={send}
          />
        )
      }
    >
      {runner.held ? (
        <HeldBand overlayId="files-storage-dismiss-confirm-connect-form"
          text={t('held.connect', { name: heldName(t, runner.held) })}
          readOnly={!mine}
          dismissBody={dismissBodyFor(t, String(runner.held.type ?? ''))}
          onCheck={onCheck}
          attempt={runner.hold}
          onDismiss={runner.dismiss}
        />
      ) : (
        <Stack gap={0}>
          {c.name ? <FormSection><PlaceLine computer={{ name: c.name, color: c.color }} /></FormSection> : null}
          {named ? (type === 'box' || type === 'onedrive' ? <FormSection><RowNote>{t('token.box')}</RowNote></FormSection> : null) : <FormSection>
            <Combobox<string>
              label={t('f.type')}
              value={choice || undefined}
              placeholder={t('pick.which')}
              onChange={(v) => { if (choiceOf(v)) { reset(v); setEdited(true); } }}
              options={choices}
              emptyText={t('pick.none')}
              isDisabled={runner.busy}
              {...(type === 'box' || type === 'onedrive' ? { description: t('token.box') } : {})}
            />
          </FormSection>}
          {choice && FROM_CONFIG.includes(type) ? (
            <FormSection>
              <Commands t={t} type={type} service={name} />
            </FormSection>
          ) : null}
          {choice ? <FormSection><FieldsCard token={p.token ? { type, service: name, clientId: validName((values.client_id ?? '').trim()) ? (values.client_id ?? '').trim() : '' } : null} own={main.filter(isOwn).map(field)}>
            {main.filter((f) => !isOwn(f)).map(field)}
          </FieldsCard></FormSection> : null}
          {choice && p.oneOf ? <Band tone="neutral">{t('f.oneOf')}</Band> : null}
          {choice && extra.length ? (
            <MoreSettings key={choice} title={t('f.more', { count: extra.length })}>
              <FormSection>{extra.map(field)}</FormSection>
            </MoreSettings>
          ) : null}
        </Stack>
      )}
    </Drawer>
  );
};

/** The storage's main fields: inside the token step for a sign-in storage, as they are for a key storage. */
function FieldsCard({ token, own, children }: { token: { type: ProviderId; service: string; clientId: string } | null; own: ReactNode; children: ReactNode }) {
  return token ? <TokenStep {...token} own={own}>{children}</TokenStep> : <>{children}</>;
}

/** The token instructions for a sign-in storage: what to run on the person's own machine, a line per command (Commands.tsx, the same
 *  list as on the web), followed by the token fields. Drive warns that rclone's shared app is being retired. */
function TokenStep({ type, service, clientId, own, children }: { type: ProviderId; service: string; clientId: string; own: ReactNode; children: ReactNode }) {
  const t = useStrings(strings);
  const ownClient = `${t('token.ownClient')}${type === 'drive' ? ` ${t('token.retiring.fix')}` : ''}`;
  const oneDrive = type === 'onedrive';
  return (
    <SubSection
      title={t('token.title')}
      {...(oneDrive ? { description: t('token.od.why') } : {})}
    >
      {type === 'drive' ? (
        <Band tone="warn" size="table" /* noDetails: notice about rclone's retiring shared app, not an error */>
          {t('token.retiring')}
        </Band>
      ) : null}
      <Commands t={t} type={type} service={service} clientId={clientId} />
      {children}
      {oneDrive ? null : <Disclosure title={t('token.ownClient.q')}><Stack gap={3}><span>{ownClient}</span>{own}</Stack></Disclosure>}
    </SubSection>
  );
}

