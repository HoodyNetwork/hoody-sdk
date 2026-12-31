// A new key for a storage that is connected already (Manage, Key). The program tries it on the service first and keeps the old one
// when it is refused. It says a refusal with a gateway's status and no code of its own, so the Hub can't tell one from a lost answer:
// the window says both, frees that one send at once and lets the person save again (the same key twice is "No changes" there).
// What is typed lives in this window's state only: gone when it closes, when it is saved and when another computer is shown.
import { refusal, subjectOf, useRunner } from '@core';
import { Band, Button, Drawer, HeldBand, MoreSettings, Outcome, Stack, TextButton, useStrings, useWipeOn, type OutcomeLike } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { Commands } from '../storage/Commands';
import { KEY_LOCK, useChangeKey } from '../storage/data';
import { FieldInput } from '../storage/FieldInput';
import { byToken, sentValues } from '../storage/first';
import { keyBody, keyFields, keyMissing } from '../storage/key';
import { tokenText, validName, type Backend } from '../storage/logic';
import { providerOf, type Field } from '../storage/providers';
import storageStrings from '../storage/strings.en.json';
import type { NamedComputer } from '../storage/ways';
import { fieldLabel, provName } from '../storage/words';
import strings from './key.strings.en.json';

/** What is asked for is a password, and nothing else. */
export const isPassword = (fields: readonly Field[]): boolean => fields.length > 0 && fields.every((f) => f.key === 'pass' || f.key === 'password');

/** The send of a new key on this computer, for the row and the window. */
export function useKeyChange(c: NamedComputer, b: Backend | null | undefined) {
  const change = useChangeKey();
  const runner = useRunner(change, {
    lock: KEY_LOCK,
    pick: (i) => i.computer === c.id && i.backend === b?.id,
    vars: (i) => ({ ...subjectOf(c), backend: String(i.backend ?? ''), name: String(i.name ?? ''), body: {} }),
  });
  const [saving, setSaving] = useState(false);
  /** true: saved. An answer that says neither yes nor no is freed here, so the next press is sent. */
  const save = async (name: string, body: Record<string, string | null>): Promise<{ ok: boolean; outcome?: OutcomeLike }> => {
    if (!b || saving) return { ok: false };
    const v = { ...subjectOf(c), backend: b.id, name, body };
    setSaving(true);
    try {
      const r = await change.mutateAsync(v);
      if (r.outcome === 'done') return { ok: true };
      if (r.outcome === 'pending' && r.hold) await change.dismiss({ ...v, body: {} }, r.hold);
      return { ok: false, outcome: { kind: r.outcome,...(r.code ? { code: r.code } : {}) } };
    } catch {
      return { ok: false, outcome: { kind: 'pending' } };
    } finally {
      setSaving(false);
      // Core keeps the last variables of a send: the key goes with them.
      change.reset();
    }
  };
  return { runner, saving, save };
}
export type KeyChange = ReturnType<typeof useKeyChange>;

export function ChangeKey({ c, b, name, isOpen, change, onClose, onSaved }: {
  c: NamedComputer; b: Backend; name: string; isOpen: boolean; change: KeyChange; onClose: () => void; onSaved: () => void;
}) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const [values, setValues] = useState<Record<string, string>>({});
  const [withKey, setWithKey] = useState(false);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<OutcomeLike | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const wipe = () => setValues({});
  useWipeOn(wipe, c.id);
  useEffect(() => { setValues({}); setWithKey(false); setTried(false); setRefused(undefined); }, [isOpen, b.id]);

  const provider = providerOf(b.type);
  const token = byToken(provider);
  const both = !!provider?.oneOf?.includes('key_pem');
  const { main, more } = useMemo(() => keyFields(b.type), [b.type]);
  // A password or a private key: one of them stands there, the other is a press away.
  const shown = both ? main.filter((f) => (withKey ? f.key !== 'pass' : f.key === 'pass')) : main;
  const fields = [...shown, ...more];
  const sent = sentValues(b.type, values);
  const missing = keyMissing(fields, sent);
  const body = keyBody(b.type, fields, sent);
  // The sign-in kinds: what to run on the person's own computer (Commands), and what it prints.
  const one = b.type === 'onedrive';
  const typed = !!(values.token ?? '').trim();
  const id = (values.client_id ?? '').trim();  const held = change.saving ? null : change.runner.held;
  const set = (key: string, v: string) => { setRefused(undefined); setValues((x) => ({ ...x, [key]: v })); };
  const field = (f: Field) => (
    <FieldInput
      key={f.key} t={ts} f={f} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} resetKey={c.id}
      needsMissing={!!f.needs && !(values[f.needs] ?? '').trim()} locked={change.saving}
      missing={tried && missing.includes(f.key) ? ts('add.missing', { field: fieldLabel(ts, f) }) : undefined}
      {...(both && (f.key === 'pass' || f.key === 'key_pem')
        ? { action: <TextButton onPress={() => { setWithKey(!withKey); wipe(); setTried(false); setRefused(undefined); }}>{ts(withKey ? 'add.usePassword' : 'add.useKey')}</TextButton> }
        : {})}
    />
  );
  const save = async () => {
    setTried(true);
    if (!body || held) return;
    setRefused(undefined);
    const r = await change.save(name, body);
    if (r.ok) { wipe(); setTried(false); setSaved(true); } else setRefused(r.outcome);
  };
  // Closed once nothing is typed or under way any more: until then the window counts as unsaved and would stay.
  const closing = saved && !change.saving && !Object.values(values).some((v) => v !== '');
  useEffect(() => { if (closing) { setSaved(false); onSaved(); } }, [closing]);
  return (
    <Drawer sign="disk" overlayId="files-storage-key" resizeKey="files-storage-key" height="fit" size="md"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o && !change.saving) onClose(); }}
      title={t(token ? 'title.token' : isPassword(shown) ? 'title.password' : 'title', { name: provName(ts, b.type) })}
      subtitle={b.user || undefined}
      busy={change.saving}
      dirty={Object.values(values).some((v) => v !== '')}
      guardParams={['win', 'sel', 'tab', 'place', 'a', 'acid']}
      {...(held ? {} : {
        safe: t('safe'),
        primary: <Button variant="primary" busy={change.saving} onPress={() => void save()}>{t(change.saving ? 'saving' : 'save')}</Button>,
        ...(refused && refused.kind !== 'pending' ? { outcome: <Outcome outcome={refused} error={refusal(refused)} /> } : {}),
      })}
    >
      {held ? (
        <HeldBand overlayId="files-storage-dismiss-key" text={t('held', { name })} dismissBody={t('held.dismiss')} readOnly={!!change.runner.elsewhere}
          onCheck={async () => { await change.runner.check(); }} attempt={change.runner.hold} onDismiss={change.runner.dismiss} />
      ) : (
        <Stack gap={4}>
          {token
            ? (
              <>
                <Commands t={ts} type={b.type} service={provName(ts, b.type)} clientId={validName(id) ? id : ''} />
                <FieldInput t={ts} f={{ key: 'token', kind: 'token', required: true, label: ts(one ? 'add.paste.one' : 'add.paste') }} value={values.token ?? ''} onChange={(v) => set('token', v)} resetKey={c.id} needsMissing={false} locked={change.saving}
                  missing={typed ? (tokenText(sent.token ?? '') === null ? ts(one ? 'add.paste.oneBad' : 'f.token.bad') : undefined) : tried ? ts('add.missing', { field: ts('f.token') }) : undefined} />
              </>
            )
            : shown.map(field)}
          {/* The mark tells the shell that this window says it, so it adds no note of its own. */}
          {refused?.kind === 'pending' ? <div data-outcome="pending"><Band tone="warn" size="table">{t('unsure', { service: provName(ts, b.type) })}</Band></div> : null}
          {more.length ? <MoreSettings title={ts('add.more')}><Stack gap={3}>{more.map(field)}</Stack></MoreSettings> : null}
        </Stack>
      )}
    </Drawer>
  );
}
