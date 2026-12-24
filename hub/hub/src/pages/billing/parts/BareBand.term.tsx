// Bare metal in the terminal: two lines after the plans. Its name with its price and its button at the end of the line, as
// a plan's; then "▸ Your own physical server", which opens what a whole machine is for. No price stands here before the
// market is read.
import { Button, CountryFlag, Disclosure } from '@kit';
import { Box, Text } from '@term/prim';
import { money } from '../servers/logic';
import type * as Web from './BareBand';
import { barePillars } from './BareBand.pure';
import { EmailLine } from './PlanOffer';
import { OFFER_CELLS } from './PlanOffer.pure';

export type { BareBandProps } from './BareBand';

/** Terminal BareBand: Bare metal's name, price and way to the machines; its advantages under one fold. */
export const BareBand: typeof Web.BareBand = ({ t, open, facts, quiet, email }) => {
  const codes = facts?.countryCodes ?? [];
  return (
    <Box dir="column" shrink={0} maxWidth={OFFER_CELLS} pad={{ right: 1 }} sem={{ role: 'group', name: t('plans.bareMetal') }}>
      <Box dir="row" wrap gapX={2} shrink={0}>
        <Text bold sem={{ role: 'heading', level: 3 }}>{t('plans.bareMetal')}</Text>
        <Box dir="row" wrap gapX={2} grow={1} shrink={1} minWidth={0} justify="end">
          {facts && <Text><Text colour="muted">{t('bare.from')}</Text>{' '}<Text bold>{t('buy.perMonthShort', { price: money(facts.fromCents) })}</Text></Text>}
          <Button variant={quiet ? 'secondary' : 'primary'} iconEnd="arrow-right" onPress={open}>{t('plans.browseMachines')}</Button>
        </Box>
      </Box>
      <Box dir="column" shrink={0} pad={{ left: 2 }}>
        <Disclosure title={t('bare.title')} description={t('bare.instant')} heading={false}>
          <Text>{t('bare.lede')}</Text>
          {email && <EmailLine t={t} limits={email.limits} />}
          {barePillars(t, codes.length).map((p) => (
            <Box key={p.id} dir="column" shrink={0} pad={{ top: 1 }}>
              <Text bold>{p.head}</Text>
              <Text colour="muted">{p.body}</Text>
              {p.id === 'where' && codes.length > 0 && (
                <Box dir="row" wrap gapX={1} shrink={0}>{codes.map((c) => <CountryFlag key={c} code={c} />)}</Box>
              )}
            </Box>
          ))}
        </Disclosure>
      </Box>
    </Box>
  );
};
