// The four things as four short lines in the terminal, under the plans (parts/Layout.term.tsx), once it is certain that the account has
// no server, paid or free.
import { Facts, useStrings } from '@kit';
import { useFreeServer, usePaysForServer } from '../data';
import { Section } from '../parts/Bits';
import type * as Web from './WhatYouCanDo';
import strings from './do.strings.en.json';

const THINGS = ['bots', 'computers', 'web', 'ai'] as const;

export const WhatYouCanDo: typeof Web.WhatYouCanDo = () => {
  const t = useStrings(strings);
  const pays = usePaysForServer();
  const free = useFreeServer().data;
  if (pays !== false || free !== null) return null;
  return (
    <Section id="plans-do" title={t('title')}>
      <Facts columns={1} items={THINGS.map((thing) => ({ label: t(thing), value: t(`${thing}.text`) }))} />
    </Section>
  );
};
