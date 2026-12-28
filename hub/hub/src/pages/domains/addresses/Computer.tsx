// One computer's free addresses, for its "Ports & aliases" tab: the list beside the aliases, and "Give it an address" on an
// open web app (the page hands the port in `ask`). Mounted only while free addresses are on.
import { AnatomySection, Band, DataTable, EmptyState, HeldBand, useStrings, type SectionState } from '@kit';
import { useCallback, useState } from 'react';
import { AddressDrawers, useAddressBook } from './Book';
import type { CreateAsk } from './Create';
import { useAddresses } from './data';
import strings from './strings.en.json';
import { RefusedBand } from './use';

export interface ComputerAddressesProps {
  readonly computer: string;
  readonly name: string;
  readonly appOf: (port: number) => string | null;
  /** Why nobody reaches that port now ("Blocked by the firewall"), when the page around it knows. */
  readonly blockedAt?: (port: number) => string | null;
  /** The port an app's "Give it an address" was pressed on. */
  readonly ask: number | null;
  readonly onAsked: () => void;
  /** The heading of the sections around it, where they are groups of one page (the computer's own tab). */
  readonly headingStyle?: 'group';
}

export default function ComputerAddresses({ computer, name, appOf, blockedAt, ask, onAsked, headingStyle }: ComputerAddressesProps) {
  const t = useStrings(strings);
  const list = useAddresses(computer);
  const [open, setOpen] = useState<string | null>(null);
  const [own, setOwn] = useState(false);
  const create: CreateAsk | null = ask !== null ? { computer, port: ask } : own ? { computer } : null;
  const setCreate = useCallback((v: CreateAsk | null) => {
    if (v) return setOwn(true);
    setOwn(false);
    onAsked();
  }, [onAsked]);
  const book = useAddressBook({ computer, appOf, ...(blockedAt ? { blockedAt } : {}), rows: list.data, open, setOpen, create, setCreate, onMade: (a) => { setCreate(null); setOpen(a.host); } });
  const { limits } = book.now;
  const state: SectionState = list.data ? { kind: 'ready' }
    : list.error ? { kind: 'failed', error: list.error, onRetry: list.refetch, busy: list.isFetching }
      : { kind: 'loading', rows: 2, variant: 'table' };
  const note = !limits ? undefined
    : limits.used === null || limits.changesLeft === null ? t('limit.lineTotal', { total: limits.total })
      : t('limit.line', { used: limits.used, total: limits.total, left: limits.changesLeft });
  return (
    <>
      <AnatomySection
        {...(headingStyle ? { headingStyle } : {})}
        id="addresses"
        title={t('title')}
        description={t('helpHere')}
        actions={{ secondary: [{ id: 'getAddress', label: t('get'), icon: 'link', opens: 'dialog', ...(book.createOff ? { disabledReason: book.createOff } : {}), onPress: () => setOwn(true) }] }}
        notices={
          <>
            {Array.from(book.changes.held).map((h) => (
              <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="addresses-held-computer" inFlight={h.checking} attempt={h.key} />
            ))}
            <RefusedBand refused={book.busyHere ? null : book.refused.shown} onDismiss={book.refused.clear} />
            {book.noNew ? <Band tone="neutral" icon="info">{book.noNew}</Band> : null}
          </>
        }
        state={state}
        {...(note && state.kind === 'ready' ? { note, notePlacement: 'header' as const } : {})}
        flush
      >
        {state.kind === 'ready' ? (
          <DataTable
            label={t('title')}
            data={list.data ?? []}
            columns={book.columns}
            getRowId={(a) => a.id}
            fill={false}
            bare
            noViewMenu
            sortParam={false}
            empty={<EmptyState icon="link" size="sm" title={t('empty.title')} body={t('empty.here', { name })} />}
            actions={book.actions}
          />
        ) : null}
      </AnatomySection>
      <AddressDrawers book={book} />
    </>
  );
}
