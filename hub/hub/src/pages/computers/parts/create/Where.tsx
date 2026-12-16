// Where it runs: the servers a new computer can go on, each with its flag, city, size and remaining room as trailing
// aligned figures (kit PickerPanel). Servers with room come first, then full ones (disabled with why). Under the list:
// any empty/no-room reason and the ways out (a plan upgrade and, when the market can be reached, a new server).
// Inside a realm no room count is shown because the API and list only see that realm.
import { Button, formatMemory, PickerField, PickerPanel, Row, Stack, UpgradeLink, useStrings, type PickerItem, type UpgradeAvailable, type UpgradeProminence } from '@kit';
import { links as billingLinks } from '../../../billing/links';
import { coresText, serverCpuKind, serverFull, specsText } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Server } from '../../types';
import { QuietNote } from '../TabA';

export function Where({ servers, serversError, value, onChange, computers, inRealm, onMarket, upgrade, emptyWords, errorMessage }: {
  servers: readonly Server[] | undefined;
  serversError: boolean;
  /** The picked server's id; '' while none is. */
  value: string;
  onChange: (id: string) => void;
  /** The person's computers: how many a dedicated server holds. */
  computers: readonly Pick<Computer, 'server_id'>[] | undefined;
  inRealm: boolean;
  /** Opens the market for a new server; absent when it cannot be reached, or a paid server waits and none is in use. */
  onMarket?: (() => void) | undefined;
  /** The quiet room upgrade, only when a server is full or no room is left. */
  upgrade: { available: UpgradeAvailable; prominence: UpgradeProminence };
  /** Why no server can be picked (none, none with room, a paid server that waits); undefined while one can. */
  emptyWords: string | undefined;
  errorMessage?: string | undefined;
}) {
  const t = useStrings(strings);
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  const active = (servers ?? []).filter((x) => x.status === 'active' || !x.status);
  const row = (x: Server): PickerItem => {
    const full = serverFull(x);
    const kind = serverCpuKind(x);
    // A size the server does not say is left out, never shown as 0; memory by the kit's formatMemory.
    const specs = x.cpu === null ? undefined : x.ram === null ? coresText(x.cpu, kind, tt) : specsText(x.cpu, formatMemory(x.ram), kind, tt);
    const n = !x.cap && !x.free && !inRealm && computers ? computers.filter((c) => c.server_id === x.id).length : null;
    const city = x.place ? x.place.split(',')[0] : undefined;
    // Trailing figures: size and remaining room (when known and not in a realm).
    const room = inRealm || full ? undefined : x.cap ? t('create.roomLeft', { count: Math.max(0, x.cap.max - x.cap.used) }) : n !== null ? t('create.serverCount', { count: n }) : undefined;
    const figures = [specs, room].filter((v): v is string => !!v);
    return {
      id: x.id,
      label: x.name,
      // The kit's flag before the name (decorative: the name and the city say where).
      flag: x.cc,
      ...(city ? { note: city } : {}),
      // When every server is full, emptyWords already explains why; keep each row's disabled note short ("Full").
      ...(full ? { isDisabled: true, disabledReason: emptyWords ? t('srv.capFull') : t('create.serverFull') } : figures.length ? { figures } : {}),
      keywords: [x.place],
    };
  };
  const rows = [...active.filter((x) => !serverFull(x)).map(row), ...active.filter(serverFull).map(row)];
  const more = serversError || upgrade.available === 'none' ? null : <UpgradeLink available={upgrade.available} prominence={upgrade.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />;
  // The ways out: more room (a plan step) and a new server (the market).
  const rent = onMarket ? <Button size="sm" variant={emptyWords ? 'secondary' : 'ghost'} icon="plus" onPress={onMarket}>{t('create.newServer')}</Button> : null;
  return (
    <Stack gap={2}>
      {serversError ? (
        <QuietNote>{t('create.serversFail')}</QuietNote>
      ) : servers !== undefined && rows.length === 0 ? null : (
        // The kit's field around the list carries the error line; the row already shows the name.
        <PickerField label={t('field.server')} showLabel={false} {...(errorMessage ? { errorMessage } : {})}>
          <PickerPanel label={t('field.server')} mode="single" keepOrder items={servers === undefined ? undefined : rows} value={value ? [value] : []} onChange={(ids) => { const id = ids[0] ?? value; if (id) onChange(id); }} maxRows={5} />
        </PickerField>
      )}
      {emptyWords ? <QuietNote>{emptyWords}</QuietNote> : null}
      {more || rent ? (
        <Row gap={3} wrap>
          {rent}
          {more}
        </Row>
      ) : null}
    </Stack>
  );
}
