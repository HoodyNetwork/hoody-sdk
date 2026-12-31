// A program's ports as a compact row list inside the detail panel: one line per port (number, dot+word state,
// running link or plain non-link idle text, aliases) with one frameless ⋯ menu (Start/Restart/Copy/Address & QR/
// Create alias/Logs/Stop). Ranges larger than 10 ports show the first 10 with "Show all N" (paginated for huge
// ranges). Create alias is offered only on the person's own programs (aliasOffered) and when onAlias is provided.
import type { AliasRow } from '@core';
import {
  AddressField, AnatomySection, Band, Button, Dialog, Form, ItemList, Link, ComputerReads, Row, NumberTextField, RowNote, TextButton, formatNumber, openOutside, useGo, useStrings, type Fact, type ItemProps, type MenuEntry,
} from '@kit';
import { useState } from 'react';
import { ThingLink } from '../../../kit/thing';
import { type Action, type Part, type Row as ProgramRow, parsePort, portText, tone } from '../logic';
import strings from '../strings.en.json';
import runStrings from '../run/strings.en.json';
import sbStrings from '../sandbox/strings.en.json';
import { stateLabel } from './words';

const PORTS_CAP = 10;
const PORTS_DIRECT_MAX = 64;
const PORTS_PAGE = 20;

export interface AliasesFailedProps {
  error: unknown;
  retry: () => void;
}

/** The alias read failed: one read notice (its reason, Details, Try again), so a failure never reads as "no aliases". */
export function AliasesFailed({ failed }: { failed: AliasesFailedProps }) {
  const t = useStrings(strings);
  return <ComputerReads failures={[{ id: 'aliases', context: t('address.aliasesFailed'), error: failed.error, retry: failed.retry }]} />;
}

/**
 * Create alias is offered only on the person's own programs. A Hoody Kit program's address still tells which computer
 * it is on, so an alias there would look private without being private: no offer, one quiet line instead.
 */
export const aliasOffered = (row: ProgramRow): boolean => row.scope !== 'system';

/** The ports of the inclusive range, clamped to 1..65535. */
function bounds(range: { start: number; end: number }): { lo: number; n: number } {
  const lo = Math.max(1, Math.floor(range.start));
  const hi = Math.min(65535, Math.floor(range.end));
  return { lo, n: Math.max(0, hi - lo + 1) };
}

/** One row of the list: a port and its part if the range model reports one. */
interface PortLine {
  port: number;
  part: Part | null;
}

export interface PortsProps {
  /** The window an address asked for (?win=): "start-port" or "address-<port>". */
  initialWindow?: string | undefined;
  row: ProgramRow;
  nameText: string;
  /** This page's op or a sandbox save holds the program's actions (`sbHeld`: the sandbox one, whose reason is said). */
  held: boolean;
  sbHeld: boolean;
  /** The page's press path for one port of a range. */
  onAct: (action: Action, opts: { port: number | null; range: boolean }) => void;
  /** Absent: no Logs page on this load. */
  onLogs?: (port: number) => void;
  /** A port's web address on this computer ('' while the computer's server is not known). */
  addressOf?: (port: number) => string;
  /** Create an alias for exactly one port (Computers' alias drawer); absent while it cannot be offered. */
  onAlias?: (port: number) => void;
  aliases?: ReadonlyMap<number, readonly AliasRow[]>;
  /** Where the computer's addresses are kept: the way there stands in the port's menu and on the address's card. The address itself always opens the site. */
  addressesHref?: string;
  aliasesFailed?: AliasesFailedProps;
  aliasesLoading?: boolean;
}

/** Keyed by the program row, so another program starts collapsed with no dialog open. */
export function Ports({ row, initialWindow, nameText, held, sbHeld, onAct, onLogs, addressOf, onAlias, aliases, addressesHref, aliasesFailed, aliasesLoading = false }: PortsProps) {
  const t = useStrings(strings);
  const ts = useStrings(sbStrings);
  const tr = useStrings(runStrings);
  const go = useGo();
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const [starting, setStarting] = useState(initialWindow === 'start-port' && row.can.portStart && !held && !sbHeld);
  const [draft, setDraft] = useState('');
  const [addressPort, setAddressPort] = useState<number | null>(() => {
    const port = Number(/^address-([1-9]\d{0,4})$/.exec(initialWindow ?? '')?.[1]);
    if (!(port >= 1 && port <= 65535)) return null;
    return (row.range ? port >= row.range.start && port <= row.range.end : row.port === port) ? port : null;
  });
  const offered = aliasOffered(row);
  const alias = offered ? onAlias : undefined;
  const range = row.range;
  const single = !range && row.port !== null ? row.port : null;
  if (!range && single === null) return null;

  const { lo, n } = range ? bounds(range) : { lo: single ?? 0, n: 1 };
  const capped = range && n > PORTS_CAP && !expanded;
  const paged = range && expanded && n > PORTS_DIRECT_MAX;
  const pages = paged ? Math.max(1, Math.ceil(n / PORTS_PAGE)) : 1;
  const at = Math.min(page, pages - 1);
  const first = paged ? at * PORTS_PAGE : 0;
  const count = capped ? PORTS_CAP : paged ? Math.min(PORTS_PAGE, n - first) : n;
  const parts = new Map<number, Part>(row.parts.map((p) => [p.port, p]));
  const lines: PortLine[] = range ? Array.from({ length: Math.max(0, count) }, (_, i) => ({ port: lo + first + i, part: parts.get(lo + first + i) ?? null })) : [{ port: lo, part: null }];

  const off = held || sbHeld;
  const why = sbHeld ? ts('sb.actionsWait') : t('ports.held');
  const offProps = off ? { isDisabled: true, disabledReason: why } : {};
  const rangeV = range ? { a: portText(range.start), b: portText(range.end) } : null;
  const portValue = range ? parsePort(draft, row) : null;
  const urlOf = (port: number): string => (addressOf ? addressOf(port) : '');

  const menuOf = (l: PortLine): MenuEntry[] => {
    const v = { name: nameText, port: portText(l.port) };
    const url = urlOf(l.port);
    const can = range ? (l.part?.can ?? { start: row.can.portStart, stop: false, restart: false }) : { start: false, stop: false, restart: false };
    const act = (a: 'start' | 'restart' | 'stop', icon: 'play' | 'reload' | 'stop') => ({
      id: a,
      label: t(`action.${a}Port` as 'action.startPort', v),
      icon,
      // One port only (range false): a whole-program press is the header's (links.ts programOp widens range presses).
      onAction: () => onAct(a, { port: l.port, range: false }),
      ...offProps,
    });
    const out: MenuEntry[] = [];
    if (can.start) out.push(act('start', 'play'));
    if (can.restart) out.push(act('restart', 'reload'));
    if (url) {
      const runs = range ? l.part?.state === 'running' : row.state === 'running';
      if (runs) out.push({ id: 'open', label: t('address.open', { port: v.port }), icon: 'external', onAction: () => openOutside(url, { shownAs: t('address.open', { port: v.port }) }) });
      out.push({ id: 'copy', label: t('pa.ports.copyName', { port: v.port }), icon: 'copy', copy: url, onAction: () => undefined });
      out.push({ id: 'address', label: t('address.details'), icon: 'qr', opens: true, onAction: () => setAddressPort(l.port) });
    }
    if (alias) out.push({ id: 'alias', label: t('address.aliasFor', { port: v.port }), icon: 'link', opens: true, onAction: () => alias(l.port) });
    if (offered && addressesHref && aliases?.get(l.port)?.length) out.push({ id: 'addresses', label: t('address.all'), icon: 'globe', onAction: () => go(addressesHref) });
    if (range && onLogs) out.push({ id: 'logs', label: t('action.logsPort', v), icon: 'logs', onAction: () => onLogs(l.port) });
    if (can.stop) out.push('-', act('stop', 'stop'));
    return out;
  };

  const items: ItemProps[] = lines.map((l) => {
    const port = portText(l.port);
    const url = urlOf(l.port);
    const runs = range ? l.part?.state === 'running' : row.state === 'running';
    const status = !range
      ? { label: stateLabel(t, row.state, row.exitCode, row.downloading), tone: tone(row.state) }
      : l.part
        ? { label: stateLabel(t, l.part.state, null), tone: tone(l.part.state) }
        : { label: t('address.notStarted'), tone: 'neutral' as const };
    const portAliases = offered ? (aliases?.get(l.port) ?? []) : [];
    const meta: readonly [string] | undefined = runs && url ? undefined : [t('address.idlePlain')];
    const details: readonly Fact[] | undefined = portAliases.length > 0
      ? [{
          label: t('pa.ports.col.aliases'),
          value: (
            <Row gap={2} wrap>
              {portAliases.map((a) => (addressesHref ? (
                <ThingLink key={a.id} kind="address" name={a.name} href={a.url} sign={false} state={{ tone: runs ? 'on' : 'rest', label: status.label }} actions={[{ label: tr('addr.go'), icon: 'external', href: a.url }, { label: t('address.all'), icon: 'globe', href: addressesHref }]} />
              ) : (
                <Link key={a.id} href={a.url} variant="nav" aria-label={t('address.aliasLink', { name: a.name, port })}>
                  {a.name}
                </Link>
              )))}
            </Row>
          ),
        }]
      : undefined;
    const menu = menuOf(l);
    return {
      id: port,
      // A system program has no address of its own to read beside the number: the number says what it is.
      title: offered ? port : t('address.title', { port }),
      status,
      ...(meta ? { meta } : {}),
      ...(details ? { details } : {}),
      ...(menu.length > 0 ? { actions: { menu } } : {}),
    };
  });

  const notices = (
    <>
      {sbHeld && range ? <Band size="table">{ts('sb.actionsWait')}</Band> : null}
      {alias && aliasesLoading ? <Band size="table" /* noDetails: a read still out, not a rejection */>{t('address.aliasesReading')}</Band> : null}
      {aliasesFailed ? <AliasesFailed failed={aliasesFailed} /> : null}
    </>
  );

  const description = !offered && onAlias ? t('address.noAlias') : range ? t('parts', { up: row.partsUp, n: Math.max(0, n) }) : undefined;
  const start = range && row.can.portStart && rangeV
    ? { id: 'start-port', label: t('port.startA'), opens: 'dialog' as const, onPress: () => setStarting(true), ...(off ? { disabledReason: why } : {}) }
    : undefined;
  const cantSend = off || portValue === null;
  const sendable = !cantSend;
  const send = () => {
    if (cantSend || portValue === null) return;
    setStarting(false);
    setDraft('');
    onAct('start', { port: portValue, range: true });
  };

  const shownUrl = addressPort !== null ? urlOf(addressPort) : '';
  const shownRuns = addressPort !== null && (range ? parts.get(addressPort)?.state === 'running' : row.state === 'running');

  return (
    <AnatomySection id="ports" title={t('detail.ports')} state={{ kind: 'ready' }} {...(description ? { description } : {})} {...(start ? { actions: { primary: start } } : {})} notices={notices}>
      <ItemList label={t('detail.portsOf', { name: nameText })} items={items} />
      {capped && (
        <Row gap={2} align="center">
          <TextButton onPress={() => setExpanded(true)}>{t('address.showAll', { n: formatNumber(n) })}</TextButton>
        </Row>
      )}
      {paged && pages > 1 && (
        <Row gap={2} align="center" wrap>
          <RowNote>{t('address.page', { a: portText(lines[0]?.port ?? lo), b: portText(lines[lines.length - 1]?.port ?? lo), n })}</RowNote>
          <Row gap={2} align="center" wrap>
            <Button size="sm" variant="secondary" isDisabled={at === 0} onPress={() => setPage(at - 1)}>
              {t('address.prev')}
            </Button>
            <Button size="sm" variant="secondary" isDisabled={at === pages - 1} onPress={() => setPage(at + 1)}>
              {t('address.next')}
            </Button>
          </Row>
        </Row>
      )}
      {addressPort !== null && shownUrl && (
        <Dialog
          overlayId="programs-port-address"
          centered
          isOpen
          onOpenChange={(o) => !o && setAddressPort(null)}
          title={t('address.title', { port: portText(addressPort) })}
        >
          <PortAddress url={shownUrl} port={addressPort} idle={!shownRuns} resetKey={row.key} />
          <RowNote>{t('address.hidden')}</RowNote>
        </Dialog>
      )}
      {start && rangeV && (
        <Dialog
          overlayId="programs-start-port"
          centered
          primaryIcon="play"
          isOpen={starting}
          onOpenChange={(o) => {
            setStarting(o);
            if (!o) setDraft('');
          }}
          title={t('port.field', rangeV)}
          primaryLabel={t('port.start')}
          primaryDisabled={!sendable}
          onPrimary={send}
        >
          {/* Enter starts, as the dialog's primary does. */}
          <Form onSubmit={send}>
            <NumberTextField
              label={t('port.start')}
              value={draft}
              onChange={setDraft}
              minValue={range?.start}
              maxValue={range?.end}
              placeholder={t('port.placeholder', rangeV)}
              reserveError
              // Read-only, not disabled, while the actions wait: a disabled field drops the focus out of the dialog and
              // Escape no longer reaches it (the primary and Enter stay refused by cantSend).
              isReadOnly={off}
              errorMessage={draft.trim() !== '' && portValue === null ? t('port.invalid', rangeV) : undefined}
            />
          </Form>
        </Dialog>
      )}
    </AnatomySection>
  );
}

/** One port's address in full: the kit field (masked, Copy, Open, QR code). */
function PortAddress({ url, port, idle, resetKey }: { url: string; port: number; idle: boolean; resetKey: string }) {
  const t = useStrings(strings);
  return <AddressField url={url} label={t('address.port', { port: portText(port) })} idle={idle} resetKey={resetKey} />;
}
