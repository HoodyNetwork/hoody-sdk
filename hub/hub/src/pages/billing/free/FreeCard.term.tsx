// Free on the terminal's Plans, over the paid plans: the web card's states, words and presses (part.ts, NextSteps.tsx), without its
// picture. The short check runs in a web browser, so its address stands here instead of a button. A terminal hears no return
// to the page: every state that can change while one waits has Check again. Who holds a free server has its line under the plans (PlansSection.tsx).
import { Band, Button, Disclosure, Handoff, Link, OutcomeBanner, Row, RowNote, Stack, TextButton, formatDateTime, formatMemory, formatNumber, formatStorage, usePageLink, useShortScreen, useStrings } from '@kit';
import { Area } from '@kit/look';
import { PLANS_PATH } from '@kit/plansAddress';
import { useClaimCheck } from '@core';
import { Box } from '@term/prim';
import { useState, type ReactNode } from 'react';
import { links as computers } from '../../computers/links';
import lineup from '../lineup/strings.en.json';
import { priceShort } from '../logic';
import { ContactSupport } from './ContactSupport';
import { useCountryWords } from './Countries';
import type * as Web from './FreeCard';
import own from './FreeCard.term.strings.en.json';
import { ClaimStep, CodeStep } from './NextSteps';
import { WaitStar } from './WaitStar';
import { useClaim, type Send } from './claim';
import { FREE, asksAgain, type FreeView } from './free.pure';
import { freeDetail, type FreePart } from './part';
import strings from './strings.en.json';

export const FreeCard: typeof Web.FreeCard = ({ free }) => {
  const t = useStrings(strings);
  const { view, refresh } = free;
  const claim = useClaim(refresh);
  const page = usePageLink('computers');
  if (view === null || view === 'have') {
    return claim.says === 'done' && view === 'have'
      ? <OutcomeBanner kind="done" title={t('claim.done')} body={null} actions={page?.kind === 'hub' ? <Link href={computers.list}>{t('claim.computers')}</Link> : undefined} />
      : null;
  }
  if (view === 'reading') return <RowNote>{t('loading')}</RowNote>;
  if (view === 'unread') return <Band tone="warn" actions={<TextButton onPress={refresh}>{t('again')}</TextButton>}>{t('unread')}</Band>;
  if (view === 'not') return <NotOffered country={free.country} />;
  return <Offered view={view} free={free} claim={claim} />;
};

/** The card. On a short screen the paid plans keep the first screen (plans-one-screen.term.test.tsx): the state is one line there, the rest opens on a press. */
function Card({ title, children }: { title: string; children: ReactNode }) {
  const short = useShortScreen();
  const [open, setOpen] = useState(false);
  if (!short) return <Area id="plans-free" title={title}>{children}</Area>;
  // Closed, it takes the blank row under it: how the plans are paid stays on the first screen too.
  return <Box dir="column" shrink={0} {...(open ? {} : { raw: { marginBottom: -1 } })}><Disclosure title={title} isExpanded={open} onExpandedChange={setOpen}>{children}</Disclosure></Box>;
}

/** Where Free is offered: the line, and the whole list on a press. No country is marked: Hoody does not know here where the person lives. */
function Places({ bare }: { bare?: boolean }) {
  const t = useStrings(strings);
  const read = useCountryWords(bare);
  if (!read) return null;
  return (
    <Disclosure title={read.words} id="free-countries">
      <Stack gap={1}>
        {read.groups.map((g) => <RowNote key={g.id}>{t(`group.${g.id}`)}: {g.codes.map(read.name).join(', ')}</RowNote>)}
      </Stack>
    </Disclosure>
  );
}

function Offered({ view, free, claim }: { view: Exclude<FreeView, 'have' | 'not'>; free: FreePart; claim: Send<void> }) {
  const t = useStrings(strings);
  const w = useStrings(lineup);
  const h = useStrings(own);
  const { state, refresh } = free;
  const onPhone = useClaimCheck().phone === true || state?.kind === 'checkPhone';
  const denied = state?.kind === 'review' && state.denied === true;
  const said = denied ? 'denied' : view;
  const phone = view === 'check' && onPhone;
  const detail = freeDetail(state);
  const rereads = view === 'check' || view === 'list' || view === 'checkWaiting' || view === 'checkReview' || asksAgain(view);
  const supports = view === 'review' || view === 'checkRefused' || view === 'mailbox';
  return (
    <Card title={t(phone ? 'check.phone' : `${said}.title`)}>
      <Stack gap={1}>
        <p>{t(phone ? 'check.phone.body' : `${said}.body`)}{view === 'list' && ` ${t('list.close')}`}</p>
        {detail && <p>{'reason' in detail ? t('invite.reason', detail) : 'said' in detail ? detail.said : t('held.until', { time: formatDateTime(detail.until) })}</p>}
        {view === 'ready' && <ClaimStep claim={claim} />}
        {view === 'invite' && <CodeStep failed={state?.signupCodeFailed === true} refresh={refresh} />}
        {view === 'check' && <Handoff size="line" reason={h('check.reason')} what={h('check.what')} to={PLANS_PATH} />}
        {(rereads || supports) && (
          <Row gap={4} wrap>
            {rereads && <Button variant="secondary" onPress={refresh}>{t('again')}</Button>}
            {supports && <ContactSupport subject={t('not.otherSubject')} />}
          </Row>
        )}
        {phone && <RowNote>{t('check.whyPhone')}</RowNote>}
        <RowNote>
          {[`${priceShort(0)} ${t('month')}`, t('noCard'), `${FREE.computers} ${t('computers', { count: FREE.computers })}`, `${FREE.cores} ${w('line.vcpu')}`, `${formatMemory(FREE.ramGb)} ${w('line.ram')}`,
            `${formatStorage(FREE.diskGb)} ${w('line.storage')}`, t('speed', { n: formatNumber(FREE.mbits) })].join(' · ')}
        </RowNote>
        <Places />
        {view === 'list' && <RowNote>{t('list.limit')} {t('list.rent')}</RowNote>}
        {view === 'ready' && <RowNote>{t('ready.rent')}</RowNote>}
        <WaitStar />
      </Stack>
    </Card>
  );
}

function NotOffered({ country }: { country: boolean }) {
  const t = useStrings(strings);
  const places = useCountryWords(true);
  return (
    <Card title={t(country ? 'not.title' : 'not.other')}>
      <Stack gap={1}>
        <Places bare />
        <Row gap={4} wrap><span>{t(places ? 'not.living' : 'not.wrong')}</span><ContactSupport subject={t(country ? 'not.subject' : 'not.otherSubject')} /></Row>
      </Stack>
    </Card>
  );
}
