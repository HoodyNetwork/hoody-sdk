// Chat apps, Chats: the chats the Bot is in on one app. Approve or mute a chat, choose where the Bot's updates go (the home chat),
// and forget a chat. Every send is a held change. Approving a group says first that everyone in it can read the Bot's replies,
// and what whoever writes there can ask the Bot for.
import { hostEnv } from '@core';
import { UnderHead } from '../../../kit/calm/Stands';
import { Stack, AnatomySection, Band, Button, ConfirmDialog, DataTable, Dialog, EmptyState, RowNote, StatusPill, Tag, When, createColumnHelper, LeaveGuard, useDrawerParam, useSearchParam, useStrings, type RowActionEntry } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { homeInForce, ownerless, type Change, type Channel, type ChannelChange, type ChannelVars, type ChatRow } from '../data';
import { homeCanTake, homeLack, lostSend, privacyOn } from '../chatFlow';
import strings from '../strings.en.json';
import { homeChatOptions, settingRows } from '../chatSettings';
import { dialogOutcome } from './Bits';
import { GroupHowTo, PrivacyBand, ReadLine, RequestedLine } from './ChatFlow';
import openWords from './ChatOpen.strings.en.json';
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
type Dlg = { kind: 'approve'; chat: ChatRow } | { kind: 'forget'; chat: ChatRow } | { kind: 'settings'; id: string } | null;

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
  const fix = channel.chatRows.length === 0 ? 'chan.home.noChats' : barred ? 'chan.home.noneEligible' : options.length === 0 ? 'chan.home.approveFirst' : action === undefined ? 'chan.home.fixMany' : null;
  return (
    <Band
      // noDetails: the agent's note and last error code about the app's home chat, not a rejection of a request: there is nothing to show.
      tone={lack === 'missing' ? 'warn' : 'neutral'}
      size="table"
      actions={action}
    >
      {t(lack === 'missing' ? 'chan.home.missing' : 'chan.home.dropped')}
      {fix ? ` ${t(fix)}` : null}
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

/** `draft` is the draft of the open chat's settings, kept by the drawer so its guard counts it. */
export function ChatsSection({ channel, change, draft, onDraft, onSetup, onSettings, onHome = onSettings }: { channel: Channel; change: ChangeT; draft: SettingsDraft; onDraft: (d: SettingsDraft) => void; onSetup?: () => void; onSettings?: () => void; /** Where the home chat is chosen, when it has a page of its own. */ onHome?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const o = useStrings(openWords);
  const [win, showChat, hideChat] = useDrawerParam('win');
  const [captured, setCaptured] = useState<{ address: string; dialog: NonNullable<Dlg> } | null>(null);
  const dlg = captured && captured.address === win ? captured.dialog : null;
  if (captured && captured.address !== win) setCaptured(null);
  if (!captured && win?.startsWith('bot-chat-')) {
    for (const kind of ['approve', 'forget', 'settings'] as const) {
      const chat = channel.chatRows.find((c) => win === `bot-chat-${kind}:${c.id}`);
      if (!chat || (kind === 'approve' && (chat.kind !== 'group' || chat.state === 'approved'))) continue;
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
  // Approve and Forget are bound to their chat: once no send is running, a refresh that takes the chat away (or, for
  // Approve, shows it approved already) closes the dialog, so Confirm never sends for a chat that is gone or settled.
  const askChat = dlg?.kind === 'approve' || dlg?.kind === 'forget' ? channel.chatRows.find((c) => c.id === dlg.chat.id) : undefined;
  const askGone = (dlg?.kind === 'approve' || dlg?.kind === 'forget') && (askChat === undefined || (dlg.kind === 'approve' && askChat.state === 'approved'));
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
  const columns = useMemo(
    () => [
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
                <span className={l.name}>{chatName(c, t)}</span>
                {FACTS_IN_CELL && home !== null && <Tag>{t('chan.chat.home')}</Tag>}
                {FACTS_IN_CELL && <ChatState state={c.state} />}
              </div>
              {FACTS_IN_CELL && (
                <>
                  <RowNote>{t(c.kind === 'group' ? 'chan.chat.group' : 'chan.chat.dm')}</RowNote>
                  {home === 'auto' && <RowNote>{t('chan.chat.homeAuto')}</RowNote>}
                  <RequestedLine channel={channel} kind={c.kind} state={c.state} />
                  <ReadLine channel={channel} kind={c.kind} canRead={c.canRead} />
                </>
              )}
            </div>
          );
        },
      }),
      ...rowFactFields<ChatRow>([{ id: 'state', cell: (c) => <ChatState state={c.state} /> }]),
      ...homeListFields((c) => homeOfRow(channel, c), { set: t('chan.chat.home'), auto: t('chan.chat.homeAutoField'), label: t('chan.chat.home') }),
      ...rowFactFields<ChatRow>([
        { id: 'kind', cell: (c) => t(c.kind === 'group' ? 'chan.chat.group' : 'chan.chat.dm') },
        { id: 'asks', cell: (c) => <RequestedLine channel={channel} kind={c.kind} state={c.state} /> },
        { id: 'reads', cell: (c) => <ReadLine channel={channel} kind={c.kind} canRead={c.canRead} /> },
      ]),
    ],
    [t, channel],
  );
  // A menu item turned off says why (the menu's rule): a change still running, or one whose answer was lost.
  const busyWhy = change.running ? { disabledReason: t('model.wait') } : busy ? { disabledReason: t('chan.pause.maybeBody') } : {};
  const entries = (c: ChatRow): RowActionEntry[] => {
    const settings: RowActionEntry = { id: 'settings', label: t('set.chat.open'), icon: 'settings', opens: true, isDisabled: busy, ...busyWhy, onAction: () => { setLast(''); gen.current += 1; onDraft(emptyDraft); setDlg({ kind: 'settings', id: c.id }); } };
    const toggle: RowActionEntry =
      c.state === 'approved'
        ? { id: 'mute', label: t('chan.chat.mute'), isDisabled: busy, ...busyWhy, onAction: () => void run({ action: 'chatMute', target: c.id }) }
        : { id: 'approve', label: t('chan.chat.approve'), opens: c.kind === 'group', isDisabled: busy, ...busyWhy, onAction: () => approve(c) };
    const home: RowActionEntry =
      channel.homeChat === c.id
        ? { id: 'home', label: t('chan.chat.clearHome'), isDisabled: busy, ...busyWhy, onAction: () => void run({ action: 'homeClear' }) }
        : { id: 'home', label: t('chan.chat.makeHome'), isDisabled: busy || homeChatOptions([c]).length === 0, ...(homeChatOptions([c]).length === 0 ? { disabledReason: t('chan.chat.homeNeedsApproval') } : busyWhy), onAction: () => void run({ action: 'homeSet', target: c.id }) };
    const forget: RowActionEntry = { id: 'forget', label: t('chan.chat.forget'), icon: 'trash', tone: 'danger', opens: true, isDisabled: busy, ...busyWhy, onAction: () => { setLast(''); setDlg({ kind: 'forget', chat: c }); } };
    // Approve stays inline while a chat asks to join; all other actions live inside the frameless ⋯ menu.
    if (c.state === 'requested') {
      const { disabledReason: _inMenuOnly, ...approveInline } = toggle as Exclude<RowActionEntry, '-'>;
      return [{ ...approveInline, inline: true }, settings, home, '-', forget];
    }
    return [settings, toggle, home, '-', forget];
  };

  // The home-chat notice, the last error and the Telegram privacy warning each decide for themselves; all that apply show.
  const hasHomeNotice = homeLack(channel) !== null && !ownerless(channel);
  const chatsNotice =
    hasHomeNotice || lostSend(channel) !== null || privacyOn(channel) ? (
      <>
        <LostBand channel={channel} />
        <HomeBand channel={channel} busy={busy} onMake={(id) => void run({ action: 'homeSet', target: id })} onUnmute={(id) => void run({ action: 'chatApprove', target: id })} onSettings={onHome} />
        <PrivacyBand channel={channel} steps={false} onSteps={onSetup} />
      </>
    ) : undefined;

  return (
    <Stack gap={4}>
      <AnatomySection id="bot-chats" title={t('chan.rail.chats')} description={t('chan.chatsHelp')} notices={chatsNotice} state={{ kind: 'ready' }} flush={rows.length > 0}>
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
      <GroupHowTo channel={channel} onSettings={onSettings} />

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
      {dlg?.kind === 'approve' && (
        <ConfirmDialog sign="shield"
          overlayId="bots-chats-approve"
          isOpen
          onOpenChange={(o) => !o && hideChat()}
          title={t('chan.chat.approveTitle', { name: nameOf(dlg.chat) })}
          body={t('chan.chat.approveBody')}
          consequences={[o('warn')]}
          confirmLabel={t('chan.chat.approveGo')}
          busy={change.running}
          outcome={own('chatApprove', dlg.chat.id)}
          onCheck={() => change.readBack()}
          onConfirm={() => void run({ action: 'chatApprove', target: dlg.chat.id, acknowledgeGroup: true }).then(done)}
        />
      )}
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
