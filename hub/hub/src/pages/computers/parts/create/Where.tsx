// The same location-first row for new computers and their copies. Only a new computer can
// move between servers. A copy only offers the source computer's server.
import { Band, Button, formatStorage, PickerField, PickerPanel, Row, Stack, UpgradeLink, useCanUpgrade, useStrings, type PickerItem } from '@kit';
import { links as billingLinks } from '../../../billing/links';
import { serverWords, serverCpuKind, serverFull, sizeText, type PaidWait } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Server } from '../../types';
import type { Upgrade } from '../upgrade';
import { PaidNotice } from './PaidNotice';

interface Choices {
  servers: readonly Server[] | undefined;
  value: string;
  onChange: (id: string) => void;
  computers?: readonly Pick<Computer, 'server_id'>[] | undefined;
  inRealm: boolean;
  errorMessage?: string | undefined;
}

export function ServerPicker({ servers, value, onChange, computers, inRealm, errorMessage }: Choices) {
  const t = useStrings(strings);
  const active = (servers ?? []).filter((x) => x.status === 'active' || !x.status);
  const row = (x: Server): PickerItem => {
    const full = serverFull(x);
    const size = sizeText({ cores: x.cpu ?? null, ramGb: x.ram ?? null, kind: serverCpuKind(x) }, t);
    const disk = x.disk == null ? '' : t('create.diskSize', { size: formatStorage(x.disk) });
    const n = !x.cap && !x.free && !inRealm && computers ? computers.filter((c) => c.server_id === x.id).length : null;
    const city = x.place?.split(',')[0] || t('create.placeUnknown');
    // Counts are only meaningful outside a realm. Keep the name visible even on disabled rows.
    const room = inRealm || full ? undefined : x.cap ? t('create.roomLeft', { count: x.cap.max - x.cap.used }) : n !== null ? t('create.serverCount', { count: n }) : undefined;
    const reason = x.cap && x.cap.max <= 0 ? t('create.serverPaused') : t('srv.capFull');
    const shown = serverWords(x);
    const detail = [shown.named ? shown.label : null, full ? reason : room].filter(Boolean).join(' · ');
    return {
      id: x.id,
      flag: x.cc,
      label: [shown.named ? city : shown.collision?.base ?? shown.label, !shown.includesSize && size, disk,
        !size && !disk ? t('create.sizeUnavailable') : '', shown.collision?.suffix].filter(Boolean).join(' · '),
      ...(full ? { isDisabled: true, disabledReason: detail } : { description: detail }),
      keywords: [shown.label, city],
    };
  };
  const rows = [...active.filter((x) => !serverFull(x)).map(row), ...active.filter(serverFull).map(row)];
  return (
    <PickerField label={t('field.server')} showLabel={false} {...(errorMessage ? { errorMessage } : {})}>
      <PickerPanel label={t('field.server')} mode="single" keepOrder items={servers === undefined ? undefined : rows} value={value ? [value] : []} onChange={(ids) => { const id = ids[0] ?? value; if (id) onChange(id); }} maxRows={5} />
    </PickerField>
  );
}

export type ServerIssue = 'loading' | 'unread' | 'empty' | 'full' | 'pick' | PaidWait;

export function ServerReadError({ error, retry }: { error?: unknown; retry?: (() => void) | undefined }) {
  const t = useStrings(strings);
  return (
    <Band tone="warn" size="table" error={error}
      actions={retry ? <Button size="sm" variant="secondary" onPress={retry}>{t('create.serverRetry')}</Button> : undefined}
    >
      {t('create.serversFail')}
    </Band>
  );
}

export function Where({ issue, error, retry, anyServer, paused, upgrade, onMarket, ...choices }: Choices & {
  issue: ServerIssue | null;
  error?: unknown;
  retry?: (() => void) | undefined;
  anyServer: boolean;
  paused: boolean;
  upgrade: Upgrade;
  onMarket?: (() => void) | undefined;
}) {
  const t = useStrings(strings);
  const canGrow = useCanUpgrade(upgrade.available);
  const more = issue === 'unread' || !canGrow ? null : <UpgradeLink available={upgrade.available} prominence={upgrade.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />;
  const rent = onMarket ? <Button size="sm" variant={issue ? 'secondary' : 'ghost'} icon="plus" onPress={onMarket}>{t('create.newServer')}</Button> : null;
  const paid = issue === 'unread' || issue === 'loading' || issue === 'pick' || issue === 'empty' || issue === 'full' ? null : issue;
  return (
    <Stack gap={2}>
      {issue === 'unread' ? <ServerReadError error={error} retry={retry} /> : anyServer || issue === 'loading' ? (
        <ServerPicker {...choices} errorMessage={issue === 'pick' ? t('create.serverGone') : undefined} />
      ) : null}
      {paid ? <PaidNotice wait={paid} /> : null}
      {issue === 'empty' || issue === 'full' ? (
        <Band size="table" /* noDetails: capacity comes from the server list */>
          {/* With no way to get more room in view, the line also says how to make some: one sentence pair, one string. */}
          {issue === 'empty' ? t('create.noServers') : paused ? t('create.noCapacity') : !more && !rent ? t('create.noRoomFix') : t('field.noRoom')}
        </Band>
      ) : null}
      {more || rent ? (
        <Row gap={3} wrap>
          {rent}
          {more}
        </Row>
      ) : null}
    </Stack>
  );
}
