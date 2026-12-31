// One account read chooses the program state. Keep the write instances and
// their outcomes above the layout so changing eligibility never hides a hold.
import {
  Band,
  Button,
  CopyButton,
  ErrorState,
  LinkButton,
  NoAccessState,
  RowNote,
  followPageLink,
  useGo,
  useErrorInfo,
  usePageLink,
  useStrings,
} from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { links as billing } from '../billing/links';
import { invalidateMe, useCreateCode, useJoin, useMe, useNote, useReleaseCode, type Say } from './data';
import { pageFaq } from './faq';
import { RULES_URL, codeArea, invites, readState, type Me } from './logic';
import { CodeForm } from './parts/CodeForm';
import { CodesCard } from './parts/CodesCard';
import { Counts } from './parts/Counts';
import { CreditCard } from './parts/CreditCard';
import { EnrolledLayout } from './parts/EnrolledLayout';
import { FirstUse } from './parts/FirstUse';
import { HeldBanners, NoteBanner } from './parts/Held';
import { Outcomes } from './parts/Outcomes';
import { JoinAction } from './parts/JoinCard';
import { LevelTile, Levels } from './parts/LevelLadder';
import { LinkCard } from './parts/LinkCard';
import { Loading } from './parts/Loading';
import { Monthly } from './parts/Monthly';
import { PageFrame } from './parts/PageFrame';
import { PageStack } from './parts/PageStack';
import { ReleaseButton } from './parts/ReleaseConfirm';
import type { T } from './parts/types';
import strings from './strings.en.json';

type State = ReturnType<typeof readState>;
type Read = ReturnType<typeof useMe>;

export default function ReferralsView() {
  const t = useStrings(strings);
  const read = useMe();
  const info = useErrorInfo(read.error);
  const state = readState({ account: read.account, isPending: read.isPending, info, me: read.me });
  if (state === 'token') {
    // A shared-access session: the way to the account is to sign out and sign in with it (as Account settings say).
    return <PageFrame t={t} subtitle={t('subtitle.plain')}><NoAccessState title={t('token.title')} body={t('token.body')} signOut /></PageFrame>;
  }
  return <Writing t={t} state={state} read={read} />;
}

/** One instance of each write for the page: their held banners and the last note sit above whatever state shows. */
function Writing({ t, state, read }: { t: T; state: State; read: Read }) {
  const join = useJoin();
  const create = useCreateCode();
  const release = useReleaseCode();
  const [said, say] = useNote();
  const writes: Writes = { join, create, release, say };
  const { items } = pageFaq(t);
  const action = useLeadAction(t, state, read.me, writes);
  // The outcomes sit at the top of the page and a write is pressed far below them: a new note or a new hold scrolls
  // them into view (Outcomes). Field-level create refusals (taken, invalid, reserved, issuance-closed) stay on the form.
  const holds = [...join.held, ...create.held, ...release.held].map((r) => r.hold);
  const note = said?.note && said.note.kind !== 'held' ? said : null;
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
    <PageFrame
      t={t}
      subtitle={t(invites(state) || state === 'loading' ? 'subtitle' : 'subtitle.plain')}
      action={action}
      // Refresh stands here in every state that shows the program, so it is there before the first earning too. A read
      // that failed has its own Try again below.
      refresh={read.me ? { busy: read.isFetching, onPress: read.refetch } : undefined}
      notice={notice}
      // The questions show exactly where the page invites: not eligible yet, joining paused, can join, and an earning
      // member. Earning paused, removed, token, error and loading show none.
      faq={invites(state) ? { items, appearance: 'quiet' } : undefined}
    >
      <PageStack>
        {(note || holds.length > 0) && (
          <Outcomes note={note} holds={holds}>
            <HeldBanners t={t} join={join} create={create} release={release} />
            <NoteBanner t={t} said={said} onClose={() => say(null)} />
          </Outcomes>
        )}
        <Body t={t} state={state} read={read} writes={writes} action={action} />
      </PageStack>
    </PageFrame>
  );
}

interface Writes {
  join: ReturnType<typeof useJoin>;
  create: ReturnType<typeof useCreateCode>;
  release: ReturnType<typeof useReleaseCode>;
  say: Say;
}

/** The one thing to do now: copy the link, join, or see the plans. The other states have none. */
function useLeadAction(t: T, state: State, me: Me | undefined, writes: Writes): ReactNode {
  const go = useGo();
  const plans = usePageLink('billing');
  if (!me) return undefined;
  if (state === 'member') {
    const link = me.codes.find((c) => c.kind !== 'vanity' && c.state === 'active' && c.link)?.link;
    return link ? <CopyButton variant="primary" text={link} label={t('link.copyMain')} /> : undefined;
  }
  if (state === 'notEligible') {
    return plans ? (
      <Button variant="primary" onPress={() => (plans.kind === 'hub' ? go(billing.plans) : followPageLink(plans, go))}>
        {t('first.seePlans')}
      </Button>
    ) : (
      <LinkButton href={RULES_URL} iconEnd="external">{t('rules')}</LinkButton>
    );
  }
  if (state === 'canJoin') {
    // While a join may have gone through, core's held banner stands in for Join… and this shows its calm checking note.
    return writes.join.held.length > 0
      ? <RowNote>{t('first.checkingJoin')}</RowNote>
      : <JoinAction t={t} rate={me.ratePercent} rateAnswer={pageFaq(t).byId.rate} join={writes.join} onNote={writes.say} />;
  }
  return undefined;
}

function Body({ t, state, read, writes, action }: { t: T; state: State; read: Read; writes: Writes; action: ReactNode }): ReactNode {
  if (state === 'loading') return <Loading t={t} />;
  if (state === 'error' || !read.me) return <ErrorState title={t('error.title')} error={read.error} onRetry={read.refetch} retrying={read.isFetching} />;
  const me = read.me;
  if (state === 'notEligible' || state === 'paused' || state === 'canJoin') return <FirstUse t={t} me={me} state={state} action={action} />;
  return <Enrolled t={t} me={me} state={state} writes={writes} />;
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

function Enrolled({ t, me, state, writes: w }: { t: T; me: Me; state: State; writes: Writes }) {
  const area = codeArea(state, me);
  const [issuanceGone, setIssuanceGone] = useState(false);
  useEffect(() => {
    if (!area.form) setIssuanceGone(false);
  }, [area.form]);
  const own = {
    t,
    me,
    noCustom: area.noCustom || issuanceGone,
    release: area.release ? (code: string, onClose?: () => void) => <ReleaseButton key={code} onClose={onClose} t={t} code={code} release={w.release} onNote={w.say} /> : undefined,
    form: area.form && !issuanceGone ? (
      <CodeForm t={t} create={w.create} onNote={w.say} onGone={() => { setIssuanceGone(true); void invalidateMe(); }} />
    ) : undefined,
  };
  return (
    <EnrolledLayout
      t={t}
      me={me}
      earning={area.copy}
      links={<LinkCard {...own} copy={area.copy} />}
      codes={area.copy ? <CodesCard {...own} /> : undefined}
      credit={<CreditCard t={t} me={me} />}
      levels={area.copy ? <Levels t={t} me={me} /> : <LevelTile t={t} me={me} />}
      people={<Counts t={t} me={me} />}
      monthly={<Monthly t={t} rows={me.monthly} earned={me.earnedCents} />}
    />
  );
}
