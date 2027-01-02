// Chat apps, Chats: the chats the Bot is in on one app. Approve or mute a chat, choose where the Bot's updates go (the home chat),
// and forget a chat. Every send is a held change. Approving a group says first that everyone in it can read the Bot's replies,
// and what whoever writes there can ask the Bot for.
import { hostEnv } from '@core';
import { UnderHead } from '../../../kit/calm/Stands';
import { Stack, AnatomySection, Band, Button, ConfirmDialog, DataTable, Dialog, EmptyState, RowNote, StatusPill, Tag, When, createColumnHelper, LeaveGuard, useDrawerParam, useSearchParam, useStrings, type ActionSpec, type RowActionEntry } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { chatStatus, keptOut } from '../chatStatus';
import { homeInForce, ownerless, type BotView, type Change, type Channel, type ChannelChange, type ChannelVars, type ChatRow } from '../data';
import { groupMode, homeCanTake, homeKeptOut, homeLack, lostSend, privacyOn } from '../chatFlow';
import strings from '../strings.en.json';
import { homeChatOptions, settingRows } from '../chatSettings';
import { dialogOutcome } from './Bits';
import { GroupHowTo, PrivacyBand, ReadLine, RequestedLine } from './ChatFlow';
import { useFeedWarning, GroupClosed, GroupStatusPill, GroupWho } from './GroupClosed';
import groupWords from './GroupClosed.strings.en.json';
import { APP_NAME } from './apps/Guide';
import openWords from './ChatOpen.strings.en.json';
import guideWords from './apps/guide.strings.en.json';
import { isOwnChat } from './chatOwner';
import { homeListFields } from './HomeField';
import { FACTS_IN_CELL, rowFactFields } from './RowFacts';
import { DiscardAsk, SettingsForm, draftAfterSave, draftDirty, draftSendable, emptyDraft, refusalDetail, useRefusal, withRefusal, type SettingsDraft } from './ChatSettings';
import l from './link.module.css';

const colC = createColumnHelper<ChatRow>();
type T = ReturnType<typeof useStrings<typeof strings>>;
const chatName = (c: ChatRow, t: T) => c.title || c.platformChat || t('chan.chat.noTitle');
const stateWord = (st: string, t: T) => (st === 'approved' ? t('chan.chat.approved') : st === 'muted' ? t('chan.chat.muted') : st === 'requested' ? t('chan.chat.requested') : st);
type ChangeT = Change<ChannelChange, ChannelVars>;
// The settings dialog keeps only the chat's id: what it shows is resolved from the current list, so a save that refreshes the chat is seen.
type Dlg = { kind: 'approve'; chat: ChatRow } | { kind: 'feed'; chat: ChatRow } | { kind: 'forget'; chat: ChatRow } | { kind: 'settings'; id: string } | null;

/** A chat's state as its pill: beside the name on the web, the first fact of line 2 in the terminal (a long title cut it there). */
function ChatState({ state }: { state: string }) {
  const t = useStrings(strings);
  return (
    <StatusPill tone={state === 'approved' ? 'ok' : state === 'requested' ? 'warn' : 'neutral'} dot>
      {stateWord(state, t)}
    </StatusPill>
  );
}

/** The home chat in force for a row (homeInForce): the agent's, automatic or set; on an agent that does not say, the one the
 *  setting names while the app has it; none while the agent says there is none. */
const homeOfRow = (channel: Channel, c: ChatRow): 'set' | 'auto' | null => {
  const h = homeInForce(channel);
  return h?.chatId === c.id ? (h.auto ? 'auto' : 'set') : null;
};

/** While updates are not sent: the agent says there is no home chat (its note), or it recorded a drop (its last error). The
 *  hint, with the fix. Only an approved chat can take updates, so only approved chats are offered: one, Make it the home chat,
 *  here; several, Choose a home chat (Settings); none but one muted direct message, Unmute it first; none, the words say to
 *  approve or unmute one (or, with no chat at all, to wait for one). A drop while a home is in force names that home and points
 *  to what lets it receive. Nothing on an agent that says neither, and nothing before the app has an owner (the owner step is
 *  the fix there, and its code makes the owner's direct message the home). */
function HomeBand({ channel, busy, onMake, onUnmute, onSettings }: { channel: Channel; busy: boolean; onMake: (id: string) => void; onUnmute: (id: string) => void; onSettings?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const w = useStrings(groupWords);
  if (homeKeptOut(channel)) return <Band tone="warn" size="table" /* noDetails: the owner's own answer about a Feed; nothing was refused */>{w('home.out')}</Band>;
  const lack = homeLack(channel);
  if (lack === null || ownerless(channel)) return null;
  if (lack === 'undelivered') {
    const id = homeInForce(channel)?.chatId;
    const home = channel.chatRows.find((x) => x.id === id);
    return (
      <Band tone="neutral" size="table" /* noDetails: the agent's last error code about the app's home chat, not a rejection of a request */>
        {t('chan.home.undelivered', { chat: home ? chatName(home, t) : (id ?? '') })}
      </Band>
    );
  }
  // Only a chat the agent would send updates to (homeCanTake: approved, its access settings, its person's right to chat).
  const options = homeChatOptions(channel.chatRows).filter((c) => homeCanTake(channel, c));
  const muted = channel.chatRows.filter((c) => c.kind === 'dm' && c.state === 'muted' && homeCanTake(channel, c, true));
  const only = options.length === 1 ? options[0] : undefined;
  const unmute = options.length === 0 && muted.length === 1 ? muted[0] : undefined;
  const action = only ? (
    <Button size="sm" variant="secondary" literal isDisabled={busy} onPress={() => onMake(only.id)}>
      {t('chan.home.makeOne', { chat: chatName(only, t) })}
    </Button>
  ) : unmute ? (
    <Button size="sm" variant="secondary" literal isDisabled={busy} onPress={() => onUnmute(unmute.id)}>
      {t('chan.home.unmute', { chat: chatName(unmute, t) })}
    </Button>
  ) : options.length > 1 && onSettings ? (
    <Button size="sm" variant="secondary" isDisabled={busy} onPress={onSettings}>
      {t('chan.home.choose')}
    </Button>
  ) : undefined;
  // Approved chats that still cannot take updates: their access settings or their person's rights are the fix, not approval.
  const barred = options.length === 0 && unmute === undefined && channel.chatRows.some((c) => c.state === 'approved');
  // Approved groups that a Feed keeps the Bot out of: the owner's yes is the fix, not the access settings.
  const kept = barred && channel.chatRows.some((c) => c.state === 'approved' && c.feedOut === true);
  const fix = channel.chatRows.length === 0 ? 'chan.home.noChats' : barred ? 'chan.home.noneEligible' : options.length === 0 ? 'chan.home.approveFirst' : action === undefined ? 'chan.home.fixMany' : null;
  return (
    <Band
      // noDetails: the agent's note and last error code about the app's home chat, not a rejection of a request: there is nothing to show.
      tone={lack === 'missing' ? 'warn' : 'neutral'}
      size="table"
      actions={action}
    >
      {t(lack === 'missing' ? 'chan.home.missing' : 'chan.home.dropped')}
      {kept ? ` ${w('home.feed')}` : fix ? ` ${t(fix)}` : null}
    </Band>
  );
}

/** What else the app's last error tells (lostSend), with its time. The agent's own sentence is English and never shown; one this page
 *  does not know is named by its code. */
function LostBand({ channel }: { channel: Channel }) {
  const t = useStrings(strings);
  const lost = lostSend(channel);
  if (lost === null || !channel.lastError) return null;
  const { code, at } = channel.lastError;
  const say = (when: string) => (lost === 'result' ? t('chan.lost.result', { when }) : t('chan.lost.other', { code, when }));
  return (
    <Band tone="neutral" size="table" /* noDetails: the agent's last error code about the app, not a rejection of a request */>
      <When at={at} live="past" label={say} dateLabel={say} />
    </Band>
  );
}

/** Asks the agent again after a lost answer: once it shows that the change went through, its question is over. */
async function checked(change: ChangeT, onClose: () => void): Promise<boolean> {
  const settled = await change.readBack();
  if (settled) onClose();
  return settled;
}

/** The question before a group is let in, with its own send: from the list, and from the assistant that adds a group. */
export function ApproveGroup({ bot, channel, chat, change, onClose }: { bot?: BotView | undefined; channel: Channel; chat: ChatRow; change: ChangeT; onClose: () => void }) {
  const t = useStrings(strings);
  const o = useStrings(openWords);
  const w = useStrings(groupWords);
  const [sent, setSent] = useState(false);
  // For a Bot with a Feed the approval is its yes too: approved without one it would still answer nobody there. What the person read
  // decides: a Feed that turns up while the question is open changes neither the words nor what is sent.
  const [feedBot] = useState(() => (bot && keptOut(chat, bot.closed) ? bot : undefined));
  const warning = useFeedWarning(feedBot, APP_NAME[channel.kind]);
  return (
    <ConfirmDialog sign="shield"
      overlayId="bots-chats-approve"
      isOpen
      onOpenChange={(x) => !x && onClose()}
      title={t('chan.chat.approveTitle', { name: chatName(chat, t) })}
      body={feedBot ? <>{warning} {w('ask.later')}</> : t('chan.chat.approveBody')}
      consequences={[o('warn')]}
      confirmLabel={feedBot ? w('ask.approve') : t('chan.chat.approveGo')}
      busy={change.running}
      outcome={sent ? dialogOutcome(change) : undefined}
      onCheck={() => checked(change, onClose)}
      onConfirm={() => {
        setSent(true);
        void change.run({ channelId: channel.id, action: 'chatApprove', target: chat.id, acknowledgeGroup: true, ...(feedBot ? { feedAnswer: 'yes' as const } : {}) }).then((r) => { if (r.outcome === 'done') onClose(); });
      }}
    >
      <GroupWho channel={channel} shut={bot?.shut} />
    </ConfirmDialog>
  );
}

/** Whether a Bot with a Feed may answer in a group its owner approved before: which group, which app, and what others could read. */
export function FeedAsk({ bot, channel, chat, change, onClose }: { bot: BotView; channel: Channel; chat: ChatRow; change: ChangeT; onClose: () => void }) {
  const t = useStrings(strings);
  const w = useStrings(groupWords);
  const [sent, setSent] = useState(false);
  const warning = useFeedWarning(bot, APP_NAME[channel.kind]);
  const answer = (feedAnswer: 'yes' | 'no') => {
    setSent(true);
    void change.run({ channelId: channel.id, action: 'chatFeed', target: chat.id, feedAnswer }).then((r) => { if (r.outcome === 'done') onClose(); });
  };
  // All three answers stand in the foot, in one row (hence `lg`). After a no, only a yes is left to give.
  const open = chat.feedAnswer !== 'no';
  return (
    <Dialog sign="shield"
      role="alertdialog"
      centered
      size="lg"
      overlayId="bots-chats-feed"
      isOpen
      onOpenChange={(x) => !x && onClose()}
      title={w('ask.title', { bot: bot.name || bot.id, group: chatName(chat, t) })}
      body={<>{warning} {w('ask.later')}</>}
      {...(open ? { cancelLabel: w('ask.wait'), footer: <Button variant="secondary" literal chip={false} isDisabled={change.running || change.outcome === 'pending'} onPress={() => answer('no')}>{w('ask.no')}</Button> } : {})}
      primaryLabel={w('ask.yes')}
      busy={change.running}
      outcome={sent ? dialogOutcome(change) : undefined}
      onCheck={() => checked(change, onClose)}
      onPrimary={() => answer('yes')}
    />
  );
}

/** What a browser's page of its own adds to the list: the button that adds a group, and each group's repair beside it. */
export interface ChatsPage {
  /** What just happened, said once: it stands under the page's title. */
  news?: ReactNode;
  add: ActionSpec;
  onReads: () => void;
}

/** `draft` is the draft of the open chat's settings, kept by the drawer so its guard counts it. */
export function ChatsSection({ bot, channel, change, draft, onDraft, onSetup, onSettings, onHome = onSettings, page }: { /** Whose app it is: it may be closed in groups (GroupClosed). */ bot?: BotView | undefined; channel: Channel; change: ChangeT; draft: SettingsDraft; onDraft: (d: SettingsDraft) => void; onSetup?: () => void; onSettings?: () => void; /** Where the home chat is chosen, when it has a page of its own. */ onHome?: (() => void) | undefined; page?: ChatsPage | undefined }) {
  const t = useStrings(strings);
  const [win, showChat, hideChat] = useDrawerParam('win');
  const [captured, setCaptured] = useState<{ address: string; dialog: NonNullable<Dlg> } | null>(null);
  // An address (a link, a reload) can open the app's window and a question over it in one draw. The window would then count as the upper
  // one: nothing in the question could be pressed. So the question comes one draw later.
  const [windowUp, setWindowUp] = useState(false);
  useEffect(() => setWindowUp(true), []);
  const dlg = windowUp && captured && captured.address === win ? captured.dialog : null;
  if (captured && captured.address !== win) setCaptured(null);
  if (!captured && win?.startsWith('bot-chat-')) {
    for (const kind of ['approve', 'feed', 'forget', 'settings'] as const) {
      const chat = channel.chatRows.find((c) => win === `bot-chat-${kind}:${c.id}`);
      if (!chat || (kind === 'approve' && (chat.kind !== 'group' || chat.state === 'approved'))) continue;
      if (kind === 'feed' && (chat.kind !== 'group' || !keptOut(chat, bot?.closed))) continue;
      setCaptured({ address: win, dialog: kind === 'settings' ? { kind, id: chat.id } : { kind, chat } });
    }
  }
  const setDlg = (d: NonNullable<Dlg>) => showChat(`bot-chat-${d.kind}:${d.kind === 'settings' ? d.id : d.chat.id}`);
  // Which change the shared hook last ran: a dialog shows its own outcome, never another action's.
  const [last, setLast] = useState('');
  const [discard, setDiscard] = useSearchParam('discard');
  const setAsking = (o: boolean) => setDiscard(o ? 'chat' : undefined, { replace: true });
  const refusal = useRefusal();
  const busy = change.running || change.outcome === 'pending';
  const nameOf = (c: ChatRow) => chatName(c, t);
  const run = (vars: Omit<ChannelVars, 'channelId'>) => {
    setLast(`${vars.action}:${vars.target ?? ''}`);
    return change.run({ ...vars, channelId: channel.id });
  };
  const own = (action: string, target: string) => (last === `${action}:${target}` ? dialogOutcome(change) : undefined);
  const done = (r: { outcome: string }) => {
    if (r.outcome === 'done') hideChat();
  };
  // Closing the settings of a chat drops its draft with it; with changes typed in, it asks first.
  // Each settings dialog is one generation: a Save answered after its dialog closed, or its chat went away, writes no draft.
  const gen = useRef(0);
  useEffect(
    () => () => {
      gen.current += 1;
    },
    [],
  );
  const leaveSettings = () => {
    gen.current += 1;
    onDraft(emptyDraft);
    hideChat();
  };
  const closeSettings = (o: boolean) => {
    if (o) return;
    if (draftDirty(draft)) setAsking(true);
    else leaveSettings();
  };
  const settingsChat = dlg?.kind === 'settings' ? channel.chatRows.find((c) => c.id === dlg.id) : undefined;
  // Back can leave the settings through LeaveGuard without calling the dialog's close handler.
  const previousChat = useRef(settingsChat?.id);
  useEffect(() => {
    if (previousChat.current !== undefined && previousChat.current !== settingsChat?.id) {
      gen.current += 1;
      onDraft(emptyDraft);
    }
    previousChat.current = settingsChat?.id;
  }, [settingsChat?.id, onDraft]);
  // A refresh that takes the open chat away ends its dialog; its draft goes with it, so no hidden draft keeps the drawer dirty.
  const settingsGone = dlg?.kind === 'settings' && settingsChat === undefined;
  useEffect(() => {
    if (settingsGone) hideChat();
  }, [settingsGone, hideChat]);
  // Approve, the Feed's question and Forget are bound to their chat: once no send is running, a refresh that takes the chat away (or
  // shows it approved, or answered with a yes, already) closes the dialog, so Confirm never sends for a chat that is gone or settled.
  const asked = dlg !== null && dlg.kind !== 'settings' ? dlg : null;
  const askChat = asked ? channel.chatRows.find((c) => c.id === asked.chat.id) : undefined;
  const askGone = asked !== null && (askChat === undefined || (asked.kind === 'approve' && askChat.state === 'approved') || (asked.kind === 'feed' && !keptOut(askChat, bot?.closed)));
  useEffect(() => {
    if (askGone && !change.running) hideChat();
  }, [askGone, change.running, hideChat]);
  const approve = (c: ChatRow) => {
    if (c.kind === 'group') {
      setLast('');
      setDlg({ kind: 'approve', chat: c });
    } else void run({ action: 'chatApprove', target: c.id });
  };

  // Groups that ask to be approved come first: they are what the person came for.
  const rows = useMemo(() => [...channel.chatRows].sort((a, b) => Number(b.state === 'requested') - Number(a.state === 'requested')), [channel.chatRows]);
  const g = useStrings(guideWords);
  const w = useStrings(groupWords);
  const closed = bot?.closed;
  const shut = bot?.shut;
  // Once every group has its yes or its no, nothing waits for the person: the band would only repeat what they decided.
  const groups = channel.chatRows.filter((c) => c.kind === 'group');
  const band = closed !== undefined && (groups.length === 0 || groups.some((c) => c.feedAnswer === undefined));
  const paged = page !== undefined;
  const columns = useMemo(() => {
    // The owner's own chat is "You" here, as the settings say "me".
    const rowName = (c: ChatRow): string => (!isOwnChat(channel, c) ? chatName(c, t) : c.title ? t('chan.chat.you', { name: c.title }) : t('chan.chat.youOnly'));
    // A group says whether the Bot answers there: "Approved" alone does not.
    const stateOf = (c: ChatRow) => (c.kind === 'group' ? <GroupStatusPill channel={channel} chat={c} closed={closed} shut={shut} /> : <ChatState state={c.state} />);
    // While a group waits for the yes a Feed asks for, that is the one thing its row says: what the Bot reads there changes nothing yet.
    const asks = (c: ChatRow) => <RequestedLine channel={channel} kind={c.kind} state={c.state} out={c.kind === 'group' && keptOut(c, closed)} shut={shut} />;
    const reads = (c: ChatRow) => (keptOut(c, closed) ? null : <ReadLine channel={channel} kind={c.kind} canRead={c.canRead} />);
    return [
      colC.accessor((c) => chatName(c, t), {
        id: 'chat',
        enableSorting: false,
        header: t('chats.col.chat'),
        meta: { pinned: true, list: 'primary', listWraps: true, label: t('chats.col.chat') },
        cell: (x) => {
          const c = x.row.original;
          const home = homeOfRow(channel, c);
          // The home chat is marked in the row itself, so no width drops the mark: the short Home chat tag after the name,
          // and for the automatic one (the owner's direct message while nobody chose a home) a note that says so.
          return (
            <div className={l.doorRow}>
              <div className={l.doorHead}>
                <span className={l.name}>{rowName(c)}</span>
                {FACTS_IN_CELL && home !== null && <Tag>{t('chan.chat.home')}</Tag>}
                {FACTS_IN_CELL && stateOf(c)}
              </div>
              {FACTS_IN_CELL && (
                <>
                  <RowNote>{t(c.kind === 'group' ? 'chan.chat.group' : 'chan.chat.dm')}</RowNote>
                  {home === 'auto' && <RowNote>{t('chan.chat.homeAuto')}</RowNote>}
                  {/* On a page of its own the state says both already, with the repair beside it. */}
                  {!paged && asks(c)}
                  {!paged && reads(c)}
                </>
              )}
            </div>
          );
        },
      }),
      ...rowFactFields<ChatRow>([{ id: 'state', cell: stateOf }]),
      ...homeListFields((c) => homeOfRow(channel, c), { set: t('chan.chat.home'), auto: t('chan.chat.homeAutoField'), label: t('chan.chat.home') }),
      ...rowFactFields<ChatRow>([
        { id: 'kind', cell: (c) => t(c.kind === 'group' ? 'chan.chat.group' : 'chan.chat.dm') },
        { id: 'asks', cell: asks },
        // Not below a state that says the same.
        { id: 'reads', cell: (c) => (c.kind === 'group' && chatStatus(channel, c, closed).code === 'commandsOnly' ? null : reads(c)) },
      ]),
    ];
  }, [t, channel, closed, shut, paged]);
  // A menu item turned off says why (the menu's rule): a change still running, or one whose answer was lost.
  const busyWhy = change.running ? { disabledReason: t('model.wait') } : busy ? { disabledReason: t('chan.pause.maybeBody') } : {};
  const entries = (c: ChatRow): RowActionEntry[] => {
    const settings: RowActionEntry = { id: 'settings', label: t('set.chat.open'), icon: 'settings', opens: true, isDisabled: busy, ...busyWhy, onAction: () => { setLast(''); gen.current += 1; onDraft(emptyDraft); setDlg({ kind: 'settings', id: c.id }); } };
    const toggle: RowActionEntry =
      c.state === 'approved'
        ? { id: 'mute', label: t('chan.chat.mute'), isDisabled: busy, ...busyWhy, onAction: () => void run({ action: 'chatMute', target: c.id }) }
        : { id: 'approve', label: t('chan.chat.approve'), opens: c.kind === 'group', isDisabled: busy, ...busyWhy, onAction: () => approve(c) };
    const out = c.kind === 'group' && keptOut(c, closed);
    const noHome = out && c.state === 'approved' ? w('home.yes') : homeChatOptions([c]).length === 0 ? t('chan.chat.homeNeedsApproval') : undefined;
    const home: RowActionEntry =
      channel.homeChat === c.id
        ? { id: 'home', label: t('chan.chat.clearHome'), isDisabled: busy, ...busyWhy, onAction: () => void run({ action: 'homeClear' }) }
        : { id: 'home', label: t('chan.chat.makeHome'), isDisabled: busy || noHome !== undefined, ...(noHome ? { disabledReason: noHome } : busyWhy), onAction: () => void run({ action: 'homeSet', target: c.id }) };
    const forget: RowActionEntry = { id: 'forget', label: t('chan.chat.forget'), icon: 'trash', tone: 'danger', opens: true, isDisabled: busy, ...busyWhy, onAction: () => { setLast(''); setDlg({ kind: 'forget', chat: c }); } };
    // Whether a Bot with a Feed may answer here: asked beside the state until it is answered. A yes is taken back with one press in
    // the same place; a no is changed from the menu. Under open group access the Bot answers in a group nobody approved, too.
    const mayAnswer = c.state === 'approved' || c.feedAnswer !== undefined || groupMode(channel) === 'open';
    const openFeed = () => { setLast(''); setDlg({ kind: 'feed', chat: c }); };
    // Out of every Feed a yes changes nothing now, but it would count again in the next one: it can be taken back from the menu.
    const feed: RowActionEntry[] = c.kind !== 'group' || !mayAnswer ? []
      : !closed ? (c.feedAnswer === 'yes' ? [{ id: 'feed', label: w('ask.back'), isDisabled: busy, ...busyWhy, onAction: () => void run({ action: 'chatFeed', target: c.id, feedAnswer: 'no' }) }] : [])
      : c.feedAnswer === 'yes' ? [{ id: 'feed', label: w('ask.stop'), inline: true, isDisabled: busy, onAction: () => void run({ action: 'chatFeed', target: c.id, feedAnswer: 'no' }) }]
        : c.feedAnswer === 'no' ? [{ id: 'feed', label: w('ask.allow'), opens: true, isDisabled: busy, ...busyWhy, onAction: openFeed }]
          : [{ id: 'feed', label: w('ask.decide'), opens: true, inline: true, isDisabled: busy, onAction: openFeed }];
    // What keeps a group from being answered or read is put right from its own row, beside the state that says so. A Feed's ways out
    // stand once, over the list; an approval has its own button below.
    const fix = page && c.kind === 'group' ? chatStatus(channel, c, closed).fix : undefined;
    const mend: RowActionEntry[] = fix === 'reads' && page ? [{ id: 'fix', label: g('fix.reads'), inline: true, onAction: page.onReads }]
      : fix === 'settings' && onSettings ? [{ id: 'fix', label: t('flow.group.settings'), inline: true, onAction: onSettings }] : [];
    // A row shows its first inline action only, the others are in its menu. The Feed's question and taking its yes back come first, but
    // approving comes before them where the Bot answers in no group without it.
    // Approve stays inline while a chat asks to join; all other actions live inside the frameless ⋯ menu.
    if (c.state === 'requested') {
      const { disabledReason: _inMenuOnly, ...approveInline } = toggle as Exclude<RowActionEntry, '-'>;
      const join: RowActionEntry = { ...approveInline, inline: true };
      return [...(groupMode(channel) === 'open' ? [...feed, join] : [join, ...feed]), settings, home, '-', forget];
    }
    return [...feed, ...mend, settings, toggle, home, '-', forget];
  };

  // The home-chat notice, the last error and the Telegram privacy warning each decide for themselves; all that apply show.
  const hasHomeNotice = homeKeptOut(channel) || (homeLack(channel) !== null && !ownerless(channel));
  // A page of its own says the privacy at the group it concerns, not here once more.
  const privacyBand = !page && privacyOn(channel);
  const chatsNotice =
    page?.news || band || hasHomeNotice || lostSend(channel) !== null || privacyBand ? (
      <UnderHead on={hostEnv().browserPage === true}><Stack gap={3}>
        {page?.news}
        {bot && band && <GroupClosed bot={bot} />}
        <LostBand channel={channel} />
        <HomeBand channel={channel} busy={busy} onMake={(id) => void run({ action: 'homeSet', target: id })} onUnmute={(id) => void run({ action: 'chatApprove', target: id })} onSettings={onHome} />
        {privacyBand && <PrivacyBand channel={channel} steps={false} onSteps={onSetup} quiet={band} />}
      </Stack></UnderHead>
    ) : undefined;

  return (
    <Stack gap={4}>
      <AnatomySection id="bot-chats" title={t('chan.rail.chats')} description={t('chan.chatsHelp')} {...(page ? { actions: { primary: page.add } } : {})} state={{ kind: 'ready' }} flush={rows.length > 0}>
        {chatsNotice}
        <UnderHead on={hostEnv().browserPage === true}><DataTable
          bare
          fill={false}
          label={t('chan.chats.list', { name: channel.label })}
          presentation="list"
          data={rows}
          columns={columns}
          getRowId={(c) => c.id}
          noViewMenu
          sortParam={false}
          onRowAction={(c) => {
            if (busy) return;
            setLast('');
            gen.current += 1;
            onDraft(emptyDraft);
            setDlg({ kind: 'settings', id: c.id });
          }}
          actions={entries}
          empty={<EmptyState size="sm" icon="mail" title={t('chan.chats.empty')} />}
        /></UnderHead>
      </AnatomySection>
      {groups.some((c) => !keptOut(c, closed)) && <GroupWho channel={channel} shut={shut} />}
      {!page && <GroupHowTo channel={channel} feed={closed ? 'asks' : shut ? 'shut' : undefined} onSettings={onSettings} />}

      <LeaveGuard active={!!settingsChat && draftDirty(draft)} saving={change.running} params={['win']} />
      {settingsChat && (
        <Dialog sign="chat"
          overlayId="bots-chats-settings"
          isOpen
          onOpenChange={closeSettings}
          title={t('set.chat.title', { name: nameOf(settingsChat) })}
          body={t('set.chat.help')}
          size="lg"
          primaryLabel={t('set.save')}
          primaryDisabled={!draftSendable(draft)}
          busy={change.running}
          outcome={withRefusal(own('chatSettings', settingsChat.id), refusal(change.details))}
          outcomeDetail={refusalDetail(own('chatSettings', settingsChat.id), refusal(change.details))}
          onCheck={() => change.readBack()}
          onPrimary={() => {
            const g = gen.current;
            void run({ action: 'chatSettings', target: settingsChat.id, settings: draft.edits }).then((r) => {
              if (r.outcome !== 'done' || gen.current !== g) return;
              if (draft.bad.length > 0) onDraft(draftAfterSave(draft));
              else leaveSettings();
            });
          }}
        >
          {draft.bad.length > 0 && <Band tone="warn" size="table" /* noDetails: typed values the form holds back; no request was refused */>{t('set.skipsBad')}</Band>}
          <SettingsForm scope="chat" kind={channel.kind} view={settingsChat.view} rows={settingRows('chat', channel.kind)} notes={settingsChat.notes} draft={draft} onDraft={onDraft} disabled={busy} />
        </Dialog>
      )}
      <DiscardAsk
        isOpen={!!settingsChat && discard === 'chat' && draftDirty(draft)}
        onOpenChange={setAsking}
        onDiscard={leaveSettings}
      />
      {dlg?.kind === 'approve' && <ApproveGroup key={dlg.chat.id} bot={bot} channel={channel} chat={dlg.chat} change={change} onClose={hideChat} />}
      {dlg?.kind === 'feed' && bot && <FeedAsk key={dlg.chat.id} bot={bot} channel={channel} chat={dlg.chat} change={change} onClose={hideChat} />}
      {dlg?.kind === 'forget' && (
        <ConfirmDialog sign="chat"
          overlayId="bots-chats-forget"
          isOpen
          onOpenChange={(o) => !o && hideChat()}
          title={t('chan.chat.forgetTitle', { name: nameOf(dlg.chat) })}
          body={t('chan.chat.forgetBody')}
          confirmLabel={t('chan.chat.forgetGo')}
          tone="danger"
          busy={change.running}
          outcome={own('chatForget', dlg.chat.id)}
          onCheck={() => change.readBack()}
          onConfirm={() => void run({ action: 'chatForget', target: dlg.chat.id }).then(done)}
        />
      )}
    </Stack>
  );
}
