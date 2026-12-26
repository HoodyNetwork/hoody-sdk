// Free addresses for a computer's Ports & aliases tab: "Give it an address" for an open web app, and the computer's own
// list as a section (its code loads only while free addresses are on). And for its Overview: the newest ones by name.
import { useOthersProject } from '@core';
import { CopyButton, Link, Row, RowNote, useStrings, type RowActionEntry } from '@kit';
import { lazy, Suspense, useCallback, useState } from 'react';
import type { ComputerAddressesProps } from './Computer';
import { namedAddresses, useAddressesShown } from './limits';
import { portReserved, shownOf, type Address } from './logic';
import strings from './strings.en.json';
import { noDomainText } from './words';

const Section = lazy(() => import('./Computer'));

/** The computer's addresses as a section; another computer starts it afresh. */
export function ComputerAddresses(props: ComputerAddressesProps) {
  return (
    <Suspense fallback={null}>
      <Section key={props.computer} {...props} />
    </Suspense>
  );
}

/** One computer's free addresses for a line that names them. 'none': it has none, or none can show here (switched off with
 *  none there, no permission, another account's project). 'reading' and 'unknown' (a read failed): nothing is said of them. */
export type NamedAddresses = { readonly is: 'none' | 'reading' | 'unknown' } | { readonly is: 'some'; readonly rows: readonly Address[]; readonly more: boolean };
export function useNamedAddresses({ computer, project }: { computer: string; project: string }): NamedAddresses {
  const { shown, pending, failed } = useAddressesShown();
  const { isOthers } = useOthersProject(shown);
  const on = shown && !isOthers(project);
  const q = namedAddresses.use({ computer }, { enabled: on });
  if (!on) return { is: pending ? 'reading' : failed ? 'unknown' : 'none' };
  if (!q.data) return { is: q.isError ? 'unknown' : 'reading' };
  return q.data.rows.length ? { is: 'some', ...q.data } : { is: 'none' };
}

/** One free address in a line: it opens while it is live, its state is said while it is not, and it can be copied. The
 *  name and its copy button stay together; with no room left the state goes under them whole, never squeezed beside. */
export function NamedAddress({ a }: { a: Address }) {
  const t = useStrings(strings);
  const state = shownOf(a);
  return (
    <Row gap={1} wrap>
      <Row gap={1}>
        {a.state === 'live' ? <Link href={a.url} variant="nav">{a.host}</Link> : <span>{a.host}</span>}
        <CopyButton text={a.url} label={t('act.copy', { host: a.host })} size="sm" />
      </Row>
      {state === 'live' ? null : <RowNote>{t(state === 'getting_ready' ? 'line.getting_ready' : `state.${state}`)}</RowNote>}
    </Row>
  );
}

export interface ComputerAddressesEntry {
  /** The row action of one web app of the person's own. */
  readonly give: (port: number) => RowActionEntry;
  /** What ComputerAddresses shows. */
  readonly shown: ComputerAddressesProps;
}

/** Null while free addresses are not shown (switched off with none there, an API without them, no permission), there is no
 *  computer, or its project is another account's: only its owner can give it addresses, or see the ones it has. */
export function useComputerAddresses({ computer, project, name, appOf }: { computer: string | null; project: string; name: string; appOf: (port: number) => string | null }): ComputerAddressesEntry | null {
  const t = useStrings(strings);
  const { shown, limits } = useAddressesShown();
  const { isOthers } = useOthersProject(shown);
  const [ask, setAsk] = useState<{ readonly on: string; readonly port: number } | null>(null);
  const onAsked = useCallback(() => setAsk(null), []);
  if (!shown || !computer || isOthers(project)) return null;
  const noNew = noDomainText(t, limits?.domains ?? []);
  return {
    give: (port) => {
      const off = portReserved(port) ? t('f.portReserved') : noNew;
      return { id: 'address', label: t('giveName', { port }), short: t('give'), icon: 'link', opens: true, ...(off ? { isDisabled: true, disabledReason: off } : {}), onAction: () => setAsk({ on: computer, port }) };
    },
    shown: { computer, name, appOf, ask: ask?.on === computer ? ask.port : null, onAsked },
  };
}
