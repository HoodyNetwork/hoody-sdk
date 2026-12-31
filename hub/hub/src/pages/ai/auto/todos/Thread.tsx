// One opened TODO: what an agent asks, the details, the proposed runs and the activity
// thread, oldest first. Its own read (GET /todos/{id}) is re-read with the list when the store cursor moves.
// What a person can do is Actions.tsx: the one that fits its state in the header beside that state, the rest in the menu; the answer to
// what it asks is the box of its card (Reply.tsx), first. The waiting runs stand once under it, so "Proposed runs" lists only the others; the Hub claims no TODO.
import { hostEnv } from '@core';
import { Button, ErrorState, Row, Skeleton, Stack, StatusPill, Tag, When, formatDateTime, useMedia, useStrings } from '@kit';
import { Cols, OpenedBody as DetailBody, OpenedHead as DetailHeader, Part as Section } from '../../place/Place';
import { useEffect } from 'react';
import { useView } from '../kept';
import { TodoActions, useTodoActions } from './Actions';
import { useTodo } from './data';
import { asksWords, type Proposal, type ThreadEntry, type TodoRow } from './logic';
import { Reply } from './Reply';
import { useStepWords } from './stepWords';
import strings from './List.strings.en.json';
import actionStrings from './Actions.strings.en.json';
import s from './List.module.css';

const KINDS = ['filed', 'comment', 'note', 'triage', 'state', 'run_start', 'run_end', 'proposal', 'agent_msg', 'lease', 'snooze'] as const;
type Kind = (typeof KINDS)[number] | 'other';
/** Who wrote an entry, for a person: somebody, an agent (whatever part it played: the one that sorts TODOs, the one that
 *  proposes runs, the one that does the work), or Hoody itself. */
const ACTORS = { human: 'human', agent: 'agent', triage: 'agent', orchestrator: 'agent', worker: 'agent', daemon: 'daemon' } as const;
type Actor = (typeof ACTORS)[keyof typeof ACTORS] | 'other';
const kindOf = (k: string): Kind => ((KINDS as readonly string[]).includes(k) ? (k as Kind) : 'other');
const actorOf = (a: string): Actor => (Object.hasOwn(ACTORS, a) ? ACTORS[a as keyof typeof ACTORS] : 'other');
const STATES = ['inbox', 'ready', 'blocked', 'in_progress', 'review', 'done', 'dropped'] as const;
const P_TONE = { pending: 'warn', approved: 'ok', denied: 'neutral', expired: 'neutral', unknown: 'neutral' } as const;

const when = (iso: string) => (Number.isFinite(Date.parse(iso)) ? <When at={iso} /> : null);

/** A TODO's state as one pill, in the list's state column and its detail header, in words a person can act on: an answer an
 *  agent waits for, finished work to check, the runs that need an OK, an agent working on it, put off for later, else its state. */
export function TodoStatePill({ tab, needsHuman, pending, state }: { tab: TodoRow['tab']; needsHuman: boolean; pending: number; state: string }) {
  const t = useStrings(strings);
  if (tab === 'waiting') return <StatusPill tone="accent" dot>{needsHuman ? t('waiting.answer') : state === 'review' ? t('st.review') : t('waiting.proposals', { count: pending })}</StatusPill>;
  if (tab === 'running') return <StatusPill tone="ok" dot>{t('st.in_progress')}</StatusPill>;
  // Put off, yet stuck: that is said first (the tab and the line "Snoozed until" say the rest).
  if (tab === 'snoozed' && state !== 'blocked') return <StatusPill>{t('tab.snoozed')}</StatusPill>;
  const known = (STATES as readonly string[]).includes(state) ? (state as (typeof STATES)[number]) : 'other';
  return <StatusPill tone={known === 'blocked' ? 'warn' : 'neutral'}>{t(`st.${known}`)}</StatusPill>;
}

/** `onGone`: it was deleted here. */
export function TodoThread({ row, onGone }: { row: TodoRow; onGone?: () => void }) {
  const t = useStrings(strings);
  const tt = useStrings(actionStrings);
  const q = useTodo(row.id);
  const th = q.data;
  const acts = useTodoActions(row);
  const v = useView(acts.ctl.store);
  const gone = v.phase === 'done' && v.action === 'remove';
  // Left once, when it is gone; the caller's function may be a new one at every drawing.
  useEffect(() => { if (gone) onGone?.(); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const asks = asksWords(row) && !row.running && !acts.ctl.closed;
  const others = th ? th.proposals.filter((p) => !acts.waiting.has(p.id)) : [];
  // On a phone the head would hide it behind "...": there it stands on the page, with its words.
  const phone = useMedia('(width < 768px)') && hostEnv().browserPage === true;
  const act = acts.head?.action === 'cancelRun' ? (
    <Button variant="secondary" tone="danger" chip={false} isDisabled={acts.head.busy} onPress={acts.head.open}>
      {tt(acts.head.label)}
    </Button>
  ) : acts.head ? (
    <Button variant="secondary" isDisabled={acts.head.busy} onPress={acts.head.open}>
      {tt(acts.head.label)}
    </Button>
  ) : null;
  return (
    <>
      <DetailHeader
        title={row.title}
        status={<><Tag>{t('num', { n: row.num })}</Tag><TodoStatePill tab={row.tab} needsHuman={asksWords(row)} pending={row.pendingProposals} state={row.state} /></>}
        actions={phone ? undefined : act}
        menu={acts.menu}
        menuLabel={tt('more.label')}
      />
      <DetailBody>
        <Cols
          even
          main={(
            <>
          {(row.question || asks) && (
            <Section title={t('t.question')}>
              <Stack gap={3}>
                {row.question && <p className={s.prose}><bdi>{row.question}</bdi></p>}
                {asks && <Reply row={row} lead />}
              </Stack>
            </Section>
          )}
          <TodoActions ctl={acts.ctl} lead={!asks} />
          {phone && act && <Row>{act}</Row>}
          {row.wakeAt !== null && <p className={s.note}>{t('t.snoozed', { when: formatDateTime(row.wakeAt) })}</p>}
          {q.isPending ? (
            <Section title={t('t.body')}><Skeleton rows={4} variant="text" /></Section>
          ) : q.error ? (
            <ErrorState size="sm" title={t('t.error')} error={q.error} onRetry={() => void q.refetch()} />
          ) : !th ? null : (
            <>
              {th.body && (
                <Section title={t('t.body')}>
                  <p className={s.prose}>
                    <bdi>{th.body}</bdi>
                  </p>
                </Section>
              )}
              {others.length > 0 && (
                <Section title={t('t.proposals')}>
                  <ul className={s.entries}>
                    {others.map((p) => (
                      <ProposalLine key={p.id} p={p} />
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
            </>
          )}
          side={(
              <Section title={t('t.thread')} sign="clock">
                {!th ? <Skeleton rows={4} variant="text" /> : th.entries.length === 0 ? (
                  <p className={s.note}>{t('t.empty')}</p>
                ) : (
                  <ol className={s.entries}>
                    {th.entries.map((e, i) => (
                      <EntryLine key={e.id || i} e={e} />
                    ))}
                  </ol>
                )}
              </Section>
          )}
        />
      </DetailBody>
    </>
  );
}

function ProposalLine({ p }: { p: Proposal }) {
  const t = useStrings(strings);
  const words = useStepWords();
  return (
    <li className={s.entry}>
      <div className={s.entryHead}>
        <span>{p.step ? words.title(p.step) : p.agent ? t('t.proposal', { agent: p.agent }) : t('t.proposalAny')}</span>
        <StatusPill tone={P_TONE[p.status]}>{t(`p.${p.status}`)}</StatusPill>
      </div>
      {[p.step?.ended ? words.ended(p.step.ended) : '', p.prompt ? <bdi>{p.prompt}</bdi> : ''].map((said, i) => said && (
        <p key={i} className={s.prose}>
          {said}
        </p>
      ))}
    </li>
  );
}

function EntryLine({ e }: { e: ThreadEntry }) {
  const t = useStrings(strings);
  return (
    <li className={s.entry}>
      <div className={s.entryHead}>
        <span>{t('by', { what: t(`k.${kindOf(e.kind)}`), who: t(`a.${actorOf(e.actor)}`) })}</span>
        <span className={s.when}>{when(e.ts)}</span>
      </div>
      {e.body && (
        <p className={s.prose}>
          <bdi>{e.body}</bdi>
        </p>
      )}
    </li>
  );
}
