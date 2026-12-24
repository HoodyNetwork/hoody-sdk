// A shared plan in the terminal: a few lines without a frame, so two plans stand on one 80x24 screen.
// - Line 1: the name and what it is ("✦ Recommended"), then its price and its button at the end of the line. What does
//   not fit goes to a line of its own, whole.
// - Under it: what the billing term gives, the four figures, computers and email (and its places, when the plans differ
//   in them), what the plan is for.
// - Never folded: a warning, why this plan is the pick, why there is no action. The rest opens under "Everything in …".
// The words and numbers are the web card's own (PlanOffer.pure.ts); the web's drawing of the machine has no terminal form.
import { CountryFlag, Disclosure, Icon, InfoTip, PageLinkTo, Row, useStrings } from '@kit';
import { Box, Text, cellWidth } from '@term/prim';
import { links as mailLinks } from '../../mail/links';
import { emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import { OfferLine } from './OfferLine';
import type * as Web from './PlanOffer';
import { figureWords, offerFacts, offerPlaces } from './PlanOffer.pure';
import words from './PlanOffer.term.strings.en.json';

export type { PlanOfferProps } from './PlanOffer';

/** Terminal PlanOffer: one plan in lines, its action beside its price, the rest of its limits under one fold. */
export const PlanOffer: typeof Web.PlanOffer = ({ t, plan, pick, owned, price, purpose, action, actionNote, warning, reason, places, email }) => {
  const termT = useStrings(words);
  const { title, eyebrow, figures, computers, ai, limits } = offerFacts(t, plan, { pick, owned });
  // An unread email is said by name with a dash: beside the computers a dash alone would say nothing.
  const mail = email && (email.limits ? emailValue(email.limits, t) : `${t('plans.email')} —`);
  const hardware = figureWords(t, figures).join(' · ');
  const holds = [computers, mail].filter(Boolean).join(' · ');
  const more = [email?.limits && ownDomainsIncluded(email.limits) ? t('plans.emailOwnDomain') : null, ai, ...limits.map((l) => l.text)].filter((x): x is string => x !== null);
  const folded = more.length > 0 || !!email?.limits;
  const tip = email?.limits ? emailTip(email.limits, t) : [];
  const tipLabelW = Math.max(0, ...tip.map((r) => cellWidth(r.label))) + 2;
  return (
    <Box dir="column" shrink={0} sem={{ role: 'group', name: title }}>
      <Box dir="row" wrap gapX={2} shrink={0}>
        <Box dir="row" wrap gapX={2} shrink={1} minWidth={0}>
          <Text bold sem={{ role: 'heading', level: 3 }}>{title}</Text>
          <Text colour={pick ? undefined : 'muted'}>
            {pick && <><Icon name="sparkle" size="sm" />{' '}</>}
            {eyebrow}
          </Text>
        </Box>
        {/* It takes the rest of the line, so prices and buttons stand at one right edge in every plan. */}
        <Box dir="row" wrap gapX={2} grow={1} shrink={1} minWidth={0} justify="end">
          <Text><Text bold>{price.amount}</Text>{' '}<Text colour="muted">{price.per}</Text></Text>
          {action ? <Box dir="row" shrink={1} minWidth={0}>{action}</Box> : <Text colour="muted">{actionNote ?? t('plans.notListed')}</Text>}
        </Box>
      </Box>
      <Box dir="column" shrink={0} pad={{ left: 2 }}>
        <Box dir="row" wrap gapX={2} shrink={0}>
          {price.note && <Text colour="muted">{price.note}</Text>}
          <OfferLine price={price} />
        </Box>
        {hardware && <Text>{hardware}</Text>}
        {/* The places stand here only when the plans differ in them; else PlanOffers says them once. */}
        <Box dir="row" wrap gapX={2} shrink={0}>
          {holds && <Text>{holds}</Text>}
          {!!places?.length && <Places t={t} places={places} />}
        </Box>
        <Text>{purpose}</Text>
        {reason && <Text colour="muted">{reason}</Text>}
        {warning && <Text colour="warn"><Icon name="warn" size="sm" tone="warn" />{' '}{warning}</Text>}
        {/* A button that is off says why only while it has the focus: the way on stands here too. */}
        {action && actionNote && <Text colour="muted">{actionNote}</Text>}
        {folded && (
          <Disclosure title={termT('offer.everything', { plan: title })} heading={false}>
            {more.map((x) => <Text key={x}>{x}</Text>)}
            {/* What the web says in the email line's tip. */}
            {tip.map((r) => (
              <Box key={r.label} dir="row" shrink={0}>
                <Box width={tipLabelW} shrink={0}><Text colour="muted">{r.label}</Text></Box>
                <Text shrink={1}>{r.note ? `${r.value} · ${r.note}` : r.value}</Text>
              </Box>
            ))}
            {email?.limits && <Box dir="row" shrink={0}><PageLinkTo href={mailLinks.usage} variant="inline">{t('plans.emailUsage')}</PageLinkTo></Box>}
          </Disclosure>
        )}
      </Box>
    </Box>
  );
};

/** Where a plan can run: each country's two letters, then how many locations. */
export const Places: typeof Web.Places = ({ t, places }) => {
  const { countries, label, count } = offerPlaces(t, places);
  return (
    <Box dir="row" wrap gapX={1} shrink={0}>
      <Box dir="row" gap={1} shrink={0} sem={{ role: 'img', name: label }}>
        {countries.map((c) => c.code && <CountryFlag key={c.code} code={c.code} label={c.names} />)}
      </Box>
      <Text>{count}</Text>
    </Box>
  );
};

/** The email line of the Free row and of Bare metal: the value with its tip, and the account's own domains when included. */
export const EmailLine: typeof Web.EmailLine = ({ t, limits }) => (
  <Box dir="column" shrink={0}>
    <Row gap={2}>
      <Icon name="mail" size="sm" label={t('plans.email')} />
      {limits ? (
        <InfoTip text={emailTip(limits, t)} subject={t('plans.email')} link={{ href: mailLinks.usage, label: t('plans.emailUsage') }}>
          {emailValue(limits, t)}
        </InfoTip>
      ) : (
        <Text>—</Text>
      )}
    </Row>
    {limits && ownDomainsIncluded(limits) && (
      <Row gap={2}>
        <Icon name="check" size="sm" tone="ok" />
        <Text>{t('plans.emailOwnDomain')}</Text>
      </Row>
    )}
  </Box>
);
