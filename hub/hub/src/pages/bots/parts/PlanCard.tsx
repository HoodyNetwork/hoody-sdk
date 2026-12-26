// A Bot on a person's plan whose plan cannot answer: its chat says so at the end of the thread, in place of the failed row, with
// the sign-in right there (kit PlanSignIn); once it is done, what the person had written goes again with one press.
//
// When it stands there: the computer's own answer says the plan cannot answer (signed out, missing, or not on for this Bot's
// realm), also before the first message is written; or the thread ends on a turn that failed for that reason (its code, or
// a failed turn without a code while the computer says so). A failed turn asks the computer again first, so the card says what
// holds now. Opening a chat changes nothing on the computer: every step is a press.
// Sending again is a press too: the Hub cannot know what a failed turn did before it stopped. Only the owner's own words go again:
// what came from a chat app, a key or a call would go in the owner's name, so the card says that its sender has to send it.
//
// A turn that ran on another model is never the plan's: a plan chosen after it starts with the next conversation (logic failedOnPlan).
//
// A plan at its limit: until when, where the turn said it in a form that can be read (logic limitEndOf), and a switch to Hoody Free
// as one press (`onFree`, the pane's: it saves the model and asks about the new conversation). Nothing switches back by itself, and
// the card says so. The time over, the message goes again; what the turn did before the limit may have gone through, said beside it.
import { plan } from '@core';
import { Button, OutcomeBanner, PlanSignIn, Row, Stack, StatusLine, TextButton, formatDateTime, formatTime, useNow, usePlanJob, usePlanView, useStrings } from '@kit';
import { useEffect, useMemo, useState, type MutableRefObject, type ReactNode } from 'react';
import { PlanScreen } from '../../board/links';
import { computerTarget, useClaudeSet, type BotView, type LogRow } from '../data';
import { claudeFailOf, failedOnPlan, leadAgentOf, limitEndOf, parseBotKey, unansweredOf } from '../logic';
import { useJoinDraft } from '../sayDrafts';
import strings from '../strings.en.json';
import type { ChatBoxHandle } from './chatBox';

/** Saves Hoody Free and asks for the new conversation; `check`: only reads whether the save before did it. `pending`: it may have
 *  gone through; `failed`: nothing was changed. */
export interface UseFree {
  (check: boolean): Promise<'done' | 'pending' | 'failed'>;
  /** Which save nobody knows the outcome of (its hold): an open "Stop tracking this?" closes when another one takes its place. */
  attempt?: string;
  /** Stops tracking a save nobody knows the outcome of, and reads the Bot again. */
  drop(): void;
  /** Another save of Settings has no known outcome: nothing goes before it is checked there. Opens it. */
  settings?: (() => void) | undefined;
  /** A save of this Bot's Settings is on its way, this switch among them. The pane knows it; the card is made anew with its tab. */
  running?: boolean;
}

/** The card, and the thread's row it stands in place of (null: none). */
export function usePlanCard(bot: BotView, rows: readonly LogRow[] | undefined, computer: string, chatBox: MutableRefObject<ChatBoxHandle | null>, onFree?: UseFree): { card: ReactNode | null; standsFor: number | null } {
  const t = useStrings(strings);
  const member = bot.lead?.backend !== 'acp' ? null : leadAgentOf(bot.lead);
  const at = parseBotKey(bot.key);
  const computerId = at?.computerId ?? '';
  // The computer's address is registered with the page's own read.
  const target = useMemo(() => (member !== null && computerId !== '' ? computerTarget(computerId) : null), [member, computerId]);
  const realm = at?.realm ?? 'global';
  const q = useClaudeSet(bot.key, member !== null);
  const here = q.isError ? null : q.data;
  const state = member === 'antigravity' ? (here?.agy?.signedOut ? 'setup' : here?.agy?.state) : here?.state;
  const login = member === 'antigravity' ? undefined : here?.login;
  const job = usePlanJob(member ?? 'claude', target, realm);

  const failed = member !== null ? unansweredOf(rows) : null;
  const stuck = failed !== null && failedOnPlan(bot, rows?.find((r) => r.seq === failed.seq)) ? failed : null;
  const seq = stuck?.seq ?? null;
  // A failed turn: what the computer says is read again once, so an answer from before it never decides. `at`: when it was asked.
  const [readFor, setReadFor] = useState<{ seq: number; at: number } | null>(null);
  const { refetch } = q;
  useEffect(() => {
    if (seq === null) return undefined;
    let on = true;
    const at = Date.now();
    void Promise.resolve(refetch()).finally(() => { if (on) setReadFor({ seq, at }); });
    return () => { on = false; };
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps -- once per failed row
  const read = readFor?.seq === seq ? readFor : null;
  const says = state === 'setup' || state === 'absent';
  // A sign-in that was done before this turn failed, or before the computer said that it cannot answer, is not this one's.
  const failedAt = stuck?.code === 'auth' && state === 'ready' && read ? Math.min(read.at, Date.parse(rows?.find((r) => r.seq === seq)?.at ?? '')) : null;
  const view = usePlanView(job, !says ? failedAt : seq === null ? q.dataUpdatedAt : (read?.at ?? null));
  // The message that was sent again: its row stays a plain line until the thread goes on.
  const [again, setAgain] = useState<number | null>(null);
  // "Switch to Hoody Free": its save is out, did not hold, or may have gone through.
  const [freeing, setFreeing] = useState<'on' | 'failed' | 'pending' | null>(null);
  const joinDraft = useJoinDraft(bot.key, bot.uid);

  const coded = stuck !== null && claudeFailOf(stuck.code, true)?.next === 'login';
  const answers = view?.at === 'done' || (state === 'ready' && (seq === null || read !== null));
  // The computer reads ready, and the turn still failed on the sign-in: it ended at Claude, and only a new one helps.
  const ended = stuck?.code === 'auth' && state === 'ready' && view?.at !== 'done';
  // Nobody could tell whether a new sign-in worked: the message finds out, so the card is over once nothing waits for an answer.
  const unsure = view?.why === 'unsure';
  const busy = view !== null && (view.at === 'working' || view.at === 'link' || (view.at === 'problem' && !(unsure && stuck === null)));
  const missing = member !== null && (busy || ended || (!answers && (says || coded)));
  const limited = member !== null && stuck !== null && claudeFailOf(stuck.code, true)?.code === 'rate_limit';
  const now = useNow(limited, 30_000);
  // Signed in before, and what the computer says since this turn failed is not read yet: nothing is claimed.
  const unread = view?.at === 'done' && seq !== null && read === null;
  if (member === null || unread || (stuck !== null && again === stuck.seq)) return { card: null, standsFor: null };
  /** The words that were not answered go again; with files, back into the box: only the person can attach those. */
  const sendAgain = (words: string, files: boolean, of: number) => {
    // The card is out of the way while they go, and back when they did not.
    setAgain(of);
    if (files) chatBox.current?.fill(words);
    else void (chatBox.current?.send(words) ?? Promise.resolve(false)).then((kept) => { if (!kept) setAgain((cur) => (cur === of ? null : cur)); });
  };
  if (missing) {
    return {
      card: (
        <Stack gap={2}>
          <PlanSignIn
            member={member}
            target={target}
            realm={realm}
            computer={computer}
            screen={PlanScreen}
            titled
            {...(ended ? { signedIn: 'ended' as const } : login === 'in' ? { signedIn: 'off' as const } : {})}
            onReady={() => void refetch()}
          />
          {unsure && stuck !== null && stuck.text !== '' && (
            <Row>
              <Button variant="secondary" size="sm" onPress={() => sendAgain(stuck.text, stuck.files, stuck.seq)}>{t(stuck.files ? 'plan.fill' : 'plan.again')}</Button>
            </Row>
          )}
        </Stack>
      ),
      standsFor: coded || stuck !== null ? seq : null,
    };
  }
  if (limited && stuck !== null) {
    const row = rows?.find((r) => r.seq === stuck.seq);
    const end = row ? limitEndOf(`${row.raw ?? ''} ${row.text}`, Date.parse(row.at)) : null;
    const over = end !== null && end <= now;
    const time = end === null ? '' : new Date(end).toDateString() === new Date(now).toDateString() ? formatTime(end) : formatDateTime(end);
    const name = t(member === 'antigravity' ? 'plan.google' : 'plan.claude');
    const resend = stuck.text !== '' ? () => sendAgain(stuck.text, stuck.files, stuck.seq) : undefined;
    // The switch is on its way, sent by this card or by the one before it (another tab of the Bot was open meanwhile).
    const out = freeing === 'on' || onFree?.running === true;
    const free = (check: boolean) => {
      setFreeing('on');
      void onFree?.(check).then((r) => {
        setFreeing(r === 'done' ? null : r);
        if (r !== 'done' || stuck.mine === '') return;
        // A new conversation starts empty: what the owner wrote and nobody answered waits in the box, to be sent there, and the
        // card's own way to send it goes, so it never goes twice.
        // Another tab of the Bot may be open by now, with no box on screen: then into the draft itself. A Bot without a uid keeps
        // none while its box is closed (sayDrafts.ts).
        if (chatBox.current) chatBox.current.fill(stuck.mine);
        else if (bot.uid !== '') joinDraft(stuck.mine);
        setAgain(stuck.seq);
      });
    };
    return {
      card: (
        <Stack gap={2}>
          <StatusLine>{over ? t('plan.limit.over', { name }) : end !== null ? t('plan.limit.until', { name, time }) : t('plan.limit.now', { name })}</StatusLine>
          {stuck.foreign && <StatusLine>{t('plan.foreign')}</StatusLine>}
          <Row>
            {!over && onFree && freeing !== 'pending' && (
              <Button
                variant="primary"
                size="sm"
                busy={freeing === 'on'}
                isDisabled={onFree.settings !== undefined || (out && freeing !== 'on')}
                onPress={() => free(false)}
              >
                {t('plan.limit.free')}
              </Button>
            )}
            {/* Off while the switch is on its way: it puts the same words in the box, and they would go twice. */}
            {resend && (over
              ? <Button variant="primary" size="sm" isDisabled={out} onPress={resend}>{t(stuck.files ? 'plan.fill' : 'plan.again')}</Button>
              : <TextButton isDisabled={out} onPress={resend}>{t(stuck.files ? 'plan.fill' : 'plan.again')}</TextButton>)}
          </Row>
          {/* Also when somebody else wrote: what they send again may be done already. */}
          {(resend || stuck.foreign) && <StatusLine>{t('log.claude.done')}</StatusLine>}
          {!over && onFree?.settings && freeing !== 'pending' && <Row wrap><StatusLine>{t('conv.checkFirst')}</StatusLine><TextButton onPress={onFree.settings}>{t('bot.settings')}</TextButton></Row>}
          {!over && onFree && <StatusLine>{t('plan.limit.stays')}</StatusLine>}
          {freeing === 'failed' && <StatusLine>{t('plan.limit.notSaved')}</StatusLine>}
          {freeing === 'pending' && <OutcomeBanner kind="pending" /* noDetails: a lost answer has no error to show */ title={t('settings.maybe')} body={t('settings.maybeBody')} attempt={onFree?.attempt} onCheck={() => free(true)} onDismiss={() => { onFree?.drop(); setFreeing(null); }} />}
        </Stack>
      ),
      standsFor: seq,
    };
  }
  // Ready now, and the last thing written was never answered: it goes again with one press, unless another sender wrote it.
  if (stuck !== null && (stuck.text !== '' || stuck.foreign) && view?.at === 'done') {
    return {
      card: (
        <Stack gap={2}>
          <StatusLine>{t('plan.ready', { model: plan.planModelName(plan.planSpec(member, bot.lead?.delegatedModel ?? '')) })}</StatusLine>
          {stuck.foreign ? <StatusLine>{t('plan.foreign')}</StatusLine> : (
            <Row>
              <Button variant="primary" size="sm" onPress={() => sendAgain(stuck.text, stuck.files, stuck.seq)}>
                {t(stuck.files ? 'plan.fill' : 'plan.again')}
              </Button>
            </Row>
          )}
        </Stack>
      ),
      standsFor: seq,
    };
  }
  return { card: null, standsFor: null };
}
