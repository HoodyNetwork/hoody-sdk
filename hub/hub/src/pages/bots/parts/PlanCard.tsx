// A Bot on a person's plan whose plan cannot answer: its chat says so at the end of the thread, in place of the failed row, with
// the button to the sign-in's window (kit PlanWindow); once it is done, what the person had written goes again with one press.
//
// When it stands there: the computer's own answer says the plan cannot answer (signed out, missing, or not on for this Bot's
// realm), also before the first message is written; or the thread ends on a turn that failed for that reason (its code, or
// a failed turn without a code while the computer says so). A failed turn asks the computer again first, so the card says what
// holds now. Opening a chat changes nothing on the computer: every step is a press.
// Sending again is a press too: the Hub cannot know what a failed turn did before it stopped. Only the owner's own words go again:
// what came from a chat app, a key or a call would go in the owner's name, so the card says that its sender has to send it.
//
// Claude Code too old for a Bot: "Claude Code on atlas is too old.", with "Update it" (PlanSignIn `old`). Its turn was
// refused before anything of it ran, so once the update pressed here is done, the owner's own words go again by themselves, once.
//
// A turn that ran on another model is never the plan's: a plan chosen after it starts with the next conversation (logic failedOnPlan).
//
// A plan at its limit: until when, where the turn said it in a form that can be read (logic limitEndOf), and a switch to Hoody Free
// as one press (`onFree`, the pane's: it saves the model and asks about the new conversation). Nothing switches back by itself, and
// the card says so. The time over, the message goes again; what the turn did before the limit may have gone through, said beside it.
import { hostEnv, plan } from '@core';
import { rateLimitResetText } from '@kit/agent/RateLimitChip';
import { StateNote } from '@kit/chat/StateNote';
import { ActionMenu, Button, OutcomeBanner, PlanWindow, Row, Stack, StatusLine, TextButton, formatDateTime, formatTime, useNow, usePlanJob, usePlanView, useStrings } from '@kit';
import { useEffect, useMemo, useState, type MutableRefObject, type ReactNode } from 'react';
import { PlanScreen } from '../../board/links';
import { computerTarget, useClaudeSet, type BotView, type LogRow } from '../data';
import { claudeFailOf, claudeTooOld, failedOnPlan, leadAgentOf, limitEndOf, parseBotKey, planCured, unansweredOf } from '../logic';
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

/** The messages that went again by themselves after an update, by Bot and row: never twice, whatever is opened meanwhile. */
const wentAgain = new Set<string>();

/** The Bot answers nobody before something is done about its plan: the sign-in, the switch or the update that its chat offers (the card
 *  below) is needed or goes on. Also while the computer is first asked about the plan. A read: it starts nothing and ends no job. */
export function usePlanWaits(bot: BotView | undefined, rows: readonly LogRow[] | undefined): boolean {
  const member = bot?.lead?.backend !== 'acp' ? null : leadAgentOf(bot.lead);
  const at = parseBotKey(bot?.key ?? '');
  const computerId = at?.computerId ?? '';
  const target = useMemo(() => (member !== null && computerId !== '' ? computerTarget(computerId) : null), [member, computerId]);
  const q = useClaudeSet(bot?.key, member !== null);
  const view = usePlanView(usePlanJob(member ?? 'claude', target, at?.realm ?? 'global'));
  if (!bot || member === null) return false;
  if (view !== null && view.at !== 'idle' && view.at !== 'done') return true;
  if (view?.at === 'done' && !view.old) return false;
  const here = q.isError ? null : q.data;
  if (!here) return q.isPending && q.isFetching;
  const state = member === 'antigravity' ? (here.agy?.signedOut ? 'setup' : here.agy?.state) : here.state;
  if (state === 'setup' || state === 'absent') return true;
  if (member === 'claude' && here.login !== 'out' && here.old === true) return true;
  const failed = unansweredOf(rows);
  const code = failed !== null && failedOnPlan(bot, rows?.find((r) => r.seq === failed.seq)) ? failed.code : undefined;
  return code === 'auth' || (member === 'claude' && claudeTooOld(code) && here.version === undefined);
}

/** The card, and the thread's row it stands in place of (null: none). `note`: the plan's limit in a browser, for the chat box (StateNote),
 *  with the way to another model (`onModel`). */
export function usePlanCard(bot: BotView, rows: readonly LogRow[] | undefined, computer: string, chatBox: MutableRefObject<ChatBoxHandle | null>, onFree?: UseFree, onModel?: () => void): { card: ReactNode | null; standsFor: number | null; note?: ReactNode } {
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
  // The failed turn that stood there when the thread was first drawn: one that failed before the person's eyes is another one.
  const [first, setFirst] = useState<{ bot: string; seq: number | null } | null>(null);
  if (rows !== undefined && first?.bot !== bot.key) setFirst({ bot: bot.key, seq });
  const cameLater = seq !== null && first?.bot === bot.key && first.seq !== seq;
  // A sign-in that was done before this turn failed is not this one's. Nor is an update that was done before a turn was refused as too
  // old: that one did not cure it. When it failed is the computer's own time, except where the page saw it come.
  const planFailed = says || (stuck !== null && (stuck.code === 'auth' || claudeTooOld(stuck.code)) && state === 'ready');
  const failedAt = stuck === null || !read || !planFailed ? null : says && cameLater ? read.at : Math.min(read.at, Date.parse(rows?.find((r) => r.seq === seq)?.at ?? ''));
  // What the computer says ends one only when it was asked long enough after (PlanSaw): an answer that lags behind never does.
  const last = usePlanView(job, { from: here?.from ?? 0, can: says ? false : state === 'ready' && here?.old !== true ? true : null, old: member === 'claude' && login !== 'out' && here?.old === true, failed: failedAt });
  // Done for a chat, on a Claude Code too old for a Bot: that says nothing of this Bot.
  const view = last?.at === 'done' && last.old ? null : last;
  // The message that was sent again.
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
  // Refused as too old: by the version the computer names, or, where it names none, by the refusal itself. Where it names a newer one
  // by now (`newSince`: somebody else updated it), the message can go again.
  const refusedOld = member === 'claude' && stuck !== null && claudeTooOld(stuck.code);
  const old = member === 'claude' && login !== 'out' && view?.at !== 'done' && (here?.old === true || (refusedOld && read !== null && state === 'ready' && here?.version === undefined));
  const newSince = refusedOld && again === null && read !== null && state === 'ready' && here?.version !== undefined && here.old !== true;
  const missing = member !== null && (busy || ended || old || (!answers && (says || coded)));
  const limited = member !== null && stuck !== null && claudeFailOf(stuck.code, true)?.code === 'rate_limit';
  const now = useNow(limited, 30_000);
  // Signed in before, and what the computer says since this turn failed is not read yet: nothing is claimed.
  const unread = view?.at === 'done' && seq !== null && read === null;
  /** The words that were not answered go again; with files, back into the box: only the person can attach those. */
  const sendAgain = (words: string, files: boolean, of: number) => {
    // The card is out of the way while they go, and back when they did not.
    setAgain(of);
    if (files) chatBox.current?.fill(words);
    else void (chatBox.current?.send(words) ?? Promise.resolve(false)).then((kept) => { if (!kept) setAgain((cur) => (cur === of ? null : cur)); });
  };
  // The update was seen to run beside this refused turn.
  const [updatedFor, setUpdatedFor] = useState<number | null>(null);
  const updating = refusedOld && view?.at === 'working' ? seq : null;
  useEffect(() => { if (updating !== null) setUpdatedFor(updating); }, [updating]);
  const goes = refusedOld && view?.at === 'done' && !unread && updatedFor === seq && stuck !== null && stuck.text !== '' && !stuck.files && !stuck.foreign ? stuck : null;
  useEffect(() => {
    if (goes === null) return;
    const id = `${bot.key}|${bot.uid}|${goes.seq}|${rows?.find((r) => r.seq === goes.seq)?.at ?? ''}`;
    if (wentAgain.has(id)) return;
    wentAgain.add(id);
    sendAgain(goes.text, false, goes.seq);
  }, [goes?.seq]); // eslint-disable-line react-hooks/exhaustive-deps -- once per refused turn
  if (member === null || unread) return { card: null, standsFor: null };
  // On its way again. A failed row whose cause is over does not come back meanwhile: once the words stand below, the thread leaves
  // the pair out (logic withoutWentAgain).
  if (stuck !== null && again === stuck.seq) return { card: null, standsFor: planCured(stuck.code) && !stuck.files ? seq : null };
  if (missing) {
    return {
      card: (
        <Stack gap={2}>
          <PlanWindow
            member={member}
            target={target}
            realm={realm}
            computer={computer}
            screen={PlanScreen}
            titled
            use={refusedOld ? 'stuck' : 'bot'}
            {...(old || (refusedOld && busy && login !== 'out') ? { signedIn: 'old' as const } : ended ? { signedIn: 'ended' as const } : login === 'in' ? { signedIn: 'off' as const } : {})}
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
    // At the box in a browser as an agent's limit says it.
    const time = end === null ? '' : hostEnv().browserPage === true ? rateLimitResetText(end / 1000, now) : new Date(end).toDateString() === new Date(now).toDateString() ? formatTime(end) : formatDateTime(end);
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
    if (hostEnv().browserPage === true) {
      const once = resend && { label: t(stuck.files ? 'plan.fill' : 'action.tryAgain'), onPress: resend, ...(out ? { why: t('conv.checkFirst') } : {}) };
      const hoody = !over && onFree && freeing !== 'pending';
      return {
        card: null,
        standsFor: seq,
        note: (
          <StateNote
            kind={over ? 'free' : 'limit'}
            title={over ? t('plan.limit.over', { name }) : end !== null ? t('plan.limit.until', { name, time }) : t('plan.limit.now', { name })}
            // Also when somebody else wrote: what they send again may be done already.
            text={stuck.foreign ? <><span>{t('plan.foreign')}</span> <span>{t('log.claude.done')}</span></> : over ? (resend ? t('log.claude.done') : undefined) : hoody ? t('plan.limit.goes') : undefined}
            main={hoody ? { label: t('plan.limit.free'), tip: t('plan.limit.stays'), onPress: () => free(false), busy: freeing === 'on', ...(onFree.settings !== undefined || (out && freeing !== 'on') ? { why: t('conv.checkFirst') } : {}) } : over ? once : undefined}
            other={over || !(onModel || once) ? undefined : (
              <>
                {onModel && <TextButton onPress={onModel}>{t('plan.limit.model')}</TextButton>}
                {/* The limit may be over sooner than the plan said: the message can go again now too. What it did before may be done. */}
                {once && <ActionMenu size="sm" label={t('bot.more')} items={[{ id: 'again', label: once.label, description: t('log.claude.done'), onAction: once.onPress, ...(out ? { isDisabled: true, disabledReason: t('conv.checkFirst') } : {}) }]} />}
              </>
            )}
            more={over || !(onFree?.settings || freeing === 'failed' || freeing === 'pending') ? undefined : (
              <Stack gap={2}>
                {onFree?.settings && freeing !== 'pending' && <Row wrap><StatusLine>{t('conv.checkFirst')}</StatusLine><TextButton onPress={onFree.settings}>{t('bot.settings')}</TextButton></Row>}
                {freeing === 'failed' && <StatusLine>{t('plan.limit.notSaved')}</StatusLine>}
                {freeing === 'pending' && <OutcomeBanner kind="pending" /* noDetails: a lost answer has no error to show */ title={t('settings.maybe')} body={t('settings.maybeBody')} attempt={onFree?.attempt} onCheck={() => free(true)} onDismiss={() => { onFree?.drop(); setFreeing(null); }} />}
              </Stack>
            )}
          />
        ),
      };
    }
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
  // Ready now, and the last thing written was never answered: it goes again with one press, unless another sender wrote it. The same
  // where Claude Code was updated by somebody else since the turn was refused as too old; not after a message sent again from here
  // was refused all the same: then the row says what the agent said.
  if (stuck !== null && (stuck.text !== '' || stuck.foreign) && (view?.at === 'done' || newSince)) {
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
