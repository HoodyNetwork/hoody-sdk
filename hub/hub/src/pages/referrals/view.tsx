// One account read chooses the program state. Keep the write instances and
// their outcomes above the layout so changing eligibility never hides a hold.
import {
  AnatomySection,
  Band,
  Button,
  DetailPage,
  ErrorState,
  LinkButton,
  NoAccessState,
  RowNote,
  followPageLink,
  useGo,
  useErrorInfo,
  usePageLink,
  useShellData,
  useStrings,
} from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { links as billing } from '../billing/links';
import { invalidateMe, useCreateCode, useJoin, useMe, useNote, useReleaseCode, type Say } from './data';
import { pageFaq } from './faq';
import { RULES_URL, codeArea, invites, readState, type Me } from './logic';
import { CodeForm } from './parts/CodeForm';
import { Counts } from './parts/Counts';
import { CreditCard } from './parts/CreditCard';
import { EnrolledLayout } from './parts/EnrolledLayout';
import { FirstUse } from './parts/FirstUse';
import { HeldBanners, NoteBanner } from './parts/Held';
import { Outcomes } from './parts/Outcomes';
import { JoinAction } from './parts/JoinCard';
import { LevelTile, Levels } from './parts/LevelLadder';
import { LinkCard } from './parts/LinkCard';
import { Monthly } from './parts/Monthly';
import { PageStack } from './parts/PageStack';
import { ReleaseButton } from './parts/ReleaseConfirm';
import s from './parts/parts.module.css';
import type { T } from './parts/types';
import strings from './strings.en.json';

export default function ReferralsView() {
  const t = useStrings(strings);
  const read = useMe();
  const info = useErrorInfo(read.error);
  const state = readState({ account: read.account, isPending: read.isPending, info, me: read.me });
  // The questions show exactly where the page invites (where "How you earn" was): not eligible yet, joining paused,
  // can join, and an earning member. Earning paused, removed, token, error and loading show none.
  const { items } = pageFaq(t);
  // Both say "Contact support": the band carries the way there. Earning paused is a warning too (credit stops coming).
  const notice =
    state === 'earningPaused' || state === 'removed' ? (
      <Band
        tone="warn"
        actions={<SupportAction t={t} />}
        // noDetails: a program state the answer reported, not a rejection; nothing failed to show.
      >
        {t(state === 'removed' ? 'band.removed' : 'band.earningPaused')}
      </Band>
    ) : undefined;
  return (
    <DetailPage
      header={{
        title: t('title'),
        subtitle: t(invites(state) || state === 'loading' ? 'subtitle' : 'subtitle.plain'),
        appearance: 'display',
        actions: (
          <LinkButton href={RULES_URL} variant="ghost" iconEnd="external">
            {t('rules')}
          </LinkButton>
        ),
      }}
      notice={notice}
      faq={invites(state) ? { items, appearance: 'quiet' } : undefined}
    >
      {state === 'token' ? <Body t={t} state={state} read={read} /> : <Writing t={t} state={state} read={read} />}
    </DetailPage>
  );
}

/** One instance of each write for the page: their held banners and the last note sit above whatever state shows. */
function Writing({ t, state, read }: { t: T; state: ReturnType<typeof readState>; read: ReturnType<typeof useMe> }) {
  const join = useJoin();
  const create = useCreateCode();
  const release = useReleaseCode();
  const [said, say] = useNote();
  const writes: Writes = { join, create, release, say };
  // The outcomes sit at the top of the page and a write is pressed far below them: a new note or a new hold scrolls
  // them into view (Outcomes). Field-level create refusals (taken, invalid, reserved, issuance-closed) stay on the form.
  const holds = [...join.held, ...create.held, ...release.held].map((r) => r.hold);
  const note = said?.note && said.note.kind !== 'held' ? said : null;
  return (
    <PageStack>
      {(note || holds.length > 0) && (
        <Outcomes note={note} holds={holds}>
          <HeldBanners t={t} join={join} create={create} release={release} />
          <NoteBanner t={t} said={said} onClose={() => say(null)} />
        </Outcomes>
      )}
      <Body t={t} state={state} read={read} writes={writes} />
    </PageStack>
  );
}

interface Writes {
  join: ReturnType<typeof useJoin>;
  create: ReturnType<typeof useCreateCode>;
  release: ReturnType<typeof useReleaseCode>;
  say: Say;
}

function Body({ t, state, read, writes }: { t: T; state: ReturnType<typeof readState>; read: ReturnType<typeof useMe>; writes?: Writes }): ReactNode {
  const go = useGo();
  const plans = usePageLink('billing');
  const { byId } = pageFaq(t);
  if (state === 'loading') {
    return (
      <>
        <div className={s.pair}>
          <div className={s.cell}><AnatomySection id="referral-loading-credit" headless title={t('title')} state={{ kind: 'loading', rows: 4 }} /></div>
          <div className={s.cell}><AnatomySection id="referral-loading-link" headless title={t('title')} state={{ kind: 'loading', rows: 4 }} /></div>
        </div>
        <div className={s.pair}>
          <div className={s.cell}><AnatomySection id="referral-loading-levels" headless title={t('title')} state={{ kind: 'loading', rows: 3 }} /></div>
          <div className={s.cell}><AnatomySection id="referral-loading-counts" headless title={t('title')} state={{ kind: 'loading', rows: 3 }} /></div>
        </div>
      </>
    );
  }
  // A shared-access session: the way to the account is to sign out and sign in with it (as Account settings say).
  if (state === 'token') return <NoAccessState title={t('token.title')} body={t('token.body')} action={<SignOutAction t={t} />} />;
  if (state === 'error' || !read.me) return <ErrorState title={t('error.title')} error={read.error} onRetry={read.refetch} retrying={read.isFetching} />;
  const me = read.me;
  const rate = me.ratePercent;
  // Before joining: the member grid with the Join card, what joining gives, and the level cards.
  if (state === 'notEligible' || state === 'paused' || state === 'canJoin') {
    const action =
      state === 'notEligible' ? (
        plans ? (
          <Button variant="primary" onPress={() => (plans.kind === 'hub' ? go(billing.plans) : followPageLink(plans, go))}>
            {t('first.seePlans')}
          </Button>
        ) : (
          <RulesButton t={t} />
        )
      ) : state === 'canJoin' ? (
        // While a join may have gone through, core's held banner stands in for Join… and the card shows its calm checking note.
        writes ? (
          writes.join.held.length > 0 ? <RowNote>{t('first.checkingJoin')}</RowNote> : <JoinAction t={t} rate={rate} rateAnswer={byId.rate} join={writes.join} onNote={writes.say} />
        ) : (
          <RulesButton t={t} />
        )
      ) : undefined;
    return <FirstUse t={t} me={me} state={state} action={action} />;
  }
  return <Enrolled t={t} me={me} state={state} onRefresh={read.refetch} writes={writes} />;
}

/** Support, for the bands that say to contact it; nothing when this load does not serve the Support page. */
function SupportAction({ t }: { t: T }) {
  const go = useGo();
  const support = usePageLink('support');
  if (!support) return null;
  return (
    <Button size="sm" onPress={() => followPageLink(support, go)}>
      {t('support.open')}
    </Button>
  );
}

/** The way out of a shared-access session: the shell's own Sign out, or nothing when the shell has none. */
function SignOutAction({ t }: { t: T }) {
  const { signOut } = useShellData();
  if (!signOut) return null;
  return (
    <Button icon="logout" onPress={signOut}>
      {t('token.signOut')}
    </Button>
  );
}

function RulesButton({ t }: { t: T }) {
  return (
    <LinkButton href={RULES_URL} iconEnd="external">
      {t('rules')}
    </LinkButton>
  );
}

function Enrolled({ t, me, state, onRefresh, writes }: { t: T; me: Me; state: ReturnType<typeof readState>; onRefresh: () => void; writes?: Writes }) {
  const area = codeArea(state, me);
  const w = writes;
  const [issuanceGone, setIssuanceGone] = useState(false);
  useEffect(() => {
    if (!area.form) setIssuanceGone(false);
  }, [area.form]);
  const noCustom = area.noCustom || issuanceGone;
  const links = {
    t,
    me,
    copy: area.copy,
    noCustom,
    release: w && area.release ? (code: string, onClose?: () => void) => <ReleaseButton onClose={onClose} t={t} code={code} release={w.release} onNote={w.say} /> : undefined,
    form: w && area.form && !issuanceGone ? (
      <CodeForm t={t} create={w.create} onNote={w.say} onGone={() => { setIssuanceGone(true); void invalidateMe(); }} />
    ) : undefined,
  };
  return (
    <EnrolledLayout
      t={t}
      me={me}
      earning={area.copy}
      links={<LinkCard {...links} part="main" />}
      codes={area.copy ? <LinkCard {...links} part="custom" /> : undefined}
      credit={<CreditCard t={t} me={me} />}
      levels={area.copy ? <Levels t={t} me={me} /> : <LevelTile t={t} me={me} />}
      people={<Counts t={t} me={me} />}
      monthly={<Monthly t={t} rows={me.monthly} onRefresh={onRefresh} />}
    />
  );
}
