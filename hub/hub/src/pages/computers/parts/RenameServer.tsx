import { useEffect, useRef, useState } from 'react';
import { serverNameChanged, useCore, type SourceResult } from '@core';
import { Button, Dialog, Facts, Form, HeldBand, Outcome, Row, TextField, useStrings } from '@kit';
import { checkRename, useRenameServer } from './ServerDetail.data';
import { canonical, type Rename } from './ServerDetail.rename';
import type { ServerFacts } from './ServerDetail.logic';
import { refusal, useRunner } from './runner';
import strings from './ServerDetail.strings.en.json';

type Props = { id: string; detail: ServerFacts | null; reading: boolean; refresh: () => Promise<unknown>; /** A change is not confirmed: the fold around this opens. */ onHeld?: (() => void) | undefined };

export function RenameServer({ id, detail, reading, refresh, onHeld }: Props) {
  const t = useStrings(strings);
  const { account, realm } = useCore();
  const runner = useRunner(useRenameServer(), {
    lock: 'server.rename', change: 'renameServer', pick: (i) => i.serverId === id,
    vars: (i) => i as unknown as Rename,
  });
  const [draft, setDraft] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [stale, setStale] = useState('');
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [unproved, setUnproved] = useState(false);
  const sending = useRef(false);
  const wait = Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  const held = runner.held as unknown as Rename | null;
  const waits = held !== null;
  const told = useRef(onHeld);
  told.current = onHeld;
  // Once per held change, not on every drawing of the window: the person may close the fold again.
  useEffect(() => { if (waits) told.current?.(); }, [waits]);
  if (held) {
    const otherRealm = held.realm !== realm;
    return <HeldBand overlayId="computers-server-rename-stop" text={t('sd.renameUnknown')}
      dismissTitle={t('sd.renameStop')} dismissBody={t('sd.renameWarning')}
      readOnly={!!runner.elsewhere} attempt={runner.hold} onDismiss={runner.dismiss}
      {...(otherRealm ? { note: t('sd.renameRealm') } : unproved ? { note: t('sd.renameUnproved') } : {})}
      onCheck={async () => {
        const applied = await runner.prove(() => checkRename(held));
        if (applied) serverNameChanged(account);
        setUnproved(!applied);
      }} />;
  }
  if (!account || !detail?.version || !detail.displayName || !detail.name || detail.serverId !== id) return null;
  const version = detail.version;
  const desired = canonical(draft ?? '');
  const changed = draft !== null && desired !== detail.displayName;
  const invalid = !desired || !/[\p{L}\p{Nd}]/u.test(desired) || [...(draft ?? '')].length > 48 || [...desired].length > 48;
  const blocked = reading || !changed || invalid || !!wait || stale === version || runner.busy;
  const save = async () => {
    if (blocked || draft === null || sending.current) return;
    sending.current = true;
    try {
      const result: SourceResult<unknown> = await runner.run({ serverId: id, rentalId: detail.rentalId, free: detail.free,
        technical: detail.name, version, desired: draft, realm });
      if (result.outcome === 'done' || result.outcome === 'pending') setDraft(null);
      if (result.outcome !== 'failed') return;
      setReason(result.refusalData?.reason?.[0] ?? '');
      if (result.status === 429) {
        const start = Date.now();
        setNow(start);
        setUntil(start + (result.retryAfter ?? 60) * 1000);
      }
      if (result.code === 'SERVER_DISPLAY_NAME_STALE') {
        // The mutation invalidates all name reads, including this detail. A retry needs a different revision.
        setStale(version);
      } else if (result.status === 403 || result.status === 404) await refresh();
    } finally { sending.current = false; }
  };
  const error = refusal(runner.outcome);
  const message = () => {
    if (wait) return t('sd.nameWait', { count: wait });
    switch (error?.code) {
      case 'SERVER_DISPLAY_NAME_TAKEN': return t('sd.takenName');
      case 'SERVER_DISPLAY_NAME_INVALID': return t('sd.invalidName');
      case 'SERVER_DISPLAY_NAME_STALE': return t('sd.staleName');
      case 'ACCOUNT_DELETION_IN_PROGRESS':
      case 'SERVER_DELETION_IN_PROGRESS': return t('sd.nameDeleting');
      case 'NAME_NOT_ALLOWED':
        return t(reason === 'symbol' ? 'sd.symbolName' : reason === 'mixed-script' ? 'sd.scriptName' :
          reason === 'reserved' ? 'sd.reservedName' : reason === 'invisible' ? 'sd.invisibleName' : 'sd.namePolicy');
    }
    if (error?.status === 401 || error?.status === 403) return t('sd.nameDenied');
    if (error?.status === 404) return t('sd.nameGone');
    if (error?.status === 422) return t('sd.invalidName');
    return undefined;
  };
  return (
    <>
      <Row>
        <Button size="sm" variant="secondary" isDisabled={reading || runner.busy} onPress={() => {
          if (!wait) runner.reset();
          setDraft(detail.displayName!);
          setUnproved(false);
        }}>{t('sd.rename')}</Button>
      </Row>
      {runner.outcome?.kind === 'done' && <Outcome outcome="done" doneText={t('sd.savedName')} />}
      <Dialog sign="server" overlayId="computers-server-rename" isOpen={draft !== null}
        onOpenChange={(open) => { if (!open && !runner.busy) setDraft(null); }}
        title={t('sd.renameTitle')} size="sm" body={t('sd.renameHelp')}
        primaryLabel={t('sd.saveName')} primaryDisabled={blocked} busy={runner.busy} onPrimary={() => void save()}>
        <Form busy={runner.busy} onSubmit={save}>
          {error && <Outcome outcome={runner.outcome} variant="block" detail={message()} error={error} />}
          <Facts layout="spec" columns={1} items={[{ label: t('sd.currentName'), value: <bdi>{detail.displayName}</bdi> }]} />
          <TextField label={t('sd.displayName')} description={t('sd.renameRule')} value={draft ?? ''}
            errorMessage={draft !== null && invalid ? t('sd.invalidName') : undefined}
            onChange={(v) => { setDraft(v); if (!wait) runner.reset(); }} />
          {stale === version && !reading && <Button variant="secondary" onPress={() => void refresh()}>{t('sd.refreshName')}</Button>}
        </Form>
      </Dialog>
    </>
  );
}
