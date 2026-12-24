// Free addresses for a computer's Ports & aliases tab: "Give it an address" for an open web app, and the computer's own
// list as a section (its code loads only while free addresses are on).
import { useOthersProject } from '@core';
import { useStrings, type RowActionEntry } from '@kit';
import { lazy, Suspense, useCallback, useState } from 'react';
import type { ComputerAddressesProps } from './Computer';
import { useAddressesShown } from './limits';
import { portReserved } from './logic';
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
      return { id: 'address', label: t('giveName', { port }), short: t('give'), icon: 'globe', opens: true, ...(off ? { isDisabled: true, disabledReason: off } : {}), onAction: () => setAsk({ on: computer, port }) };
    },
    shown: { computer, name, appOf, ask: ask?.on === computer ? ask.port : null, onAsked },
  };
}
