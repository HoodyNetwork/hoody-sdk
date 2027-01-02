// The settings of a connected chat app in a browser: pages beside a menu that shows what each one is set to. A page has the few
// settings most people need in sight and the rest under "More"; which setting stands where is appPlaces.ts, each on one page only.
// It sends nothing: the window hands in what each press does, and one Save at the window's foot sends the whole draft.
import { AnatomySection, Band, Button, IconButton, MoreSettings, SettingsForm as FormPage, Switch, TextField, Dialog, formatNumber, useStrings, type IconName } from '@kit';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { SetRow, SetRows } from '../../../../kit/calm';
import { QuietAct, StandsGroup } from '../../../../kit/calm/Stands';
import { APP_PLACES, placeRows, type AppPlace, type SettingPlace } from '../../appPlaces';
import { effectiveOf, homeChatOptions } from '../../chatSettings';
import { homeInForce, type Channel } from '../../data';
import { groupsAsking, homeKeptOut, homeLack } from '../../chatFlow';
import { heldWhileOff } from '../../chatStatus';
import strings from '../../strings.en.json';
import { SettingsForm } from '../ChatSettings';
import { has, key, type SettingsDraft } from '../ChatSettings.pure';
import { isOwnChat, ownerName } from '../chatOwner';
import groupWords from '../GroupClosed.strings.en.json';
import { APP_NAME } from './Guide';
import { CONTENT_NOTE, HISTORY_NOTE } from './guide';
import guideWords from './guide.strings.en.json';
import s from './pages.module.css';
import words from './pages.strings.en.json';

export const PLACE_ICON: Record<AppPlace, IconName> = { chats: 'message', people: 'account', who: 'lock', approvals: 'shield', updates: 'bell', answers: 'pen', limits: 'sliders' };

/** The agent's notes that a chat app keeps messages from the Bot. */
const HELD_NOTES: ReadonlySet<string> = new Set(['telegram_privacy_on', CONTENT_NOTE, HISTORY_NOTE]);

/** The pages a row leads to; each has its way back to the page it was opened from. */
export type DeepPart = 'people' | 'chats' | 'join' | 'reads' | 'token';

const chatName = (c: Channel, id: string): string => {
  const row = c.chatRows.find((x) => x.id === id);
  return row ? row.title || row.platformChat || row.id : id;
};

/** What each page is set to, in a few words, for the menu: the saved values. */
export function usePlaceSummary(): (place: AppPlace, c: Channel) => string {
  const t = useStrings(strings);
  const p = useStrings(words);
  const g = useStrings(guideWords);
  return (place, c) => {
    const value = (name: string) => effectiveOf(c.view, name);
    const said = (name: string): string => {
      const k = `set.v.${name}.${String(value(name))}`;
      return has(k) ? t(key(k)) : ''; // a value this page has no words for, or none read: nothing rather than a guess
    };
    if (place === 'chats') {
      if (groupsAsking(c) > 0) return p('asks', { count: groupsAsking(c) });
      const groups = c.chatRows.filter((x) => x.kind === 'group').length;
      const dms = c.chatRows.length - groups;
      return c.chatRows.length === 0 ? g('row.chats.none') : groups === 0 ? g('row.chats.dm', { count: dms }) : dms === 0 ? g('row.chats.group', { count: groups })
        : g('row.chats.v', { dms: g('row.chats.dm', { count: dms }), groups: g('row.chats.group', { count: groups }) });
    }
    if (place === 'people') {
      const owner = ownerName(c);
      return owner === '' ? g('row.people.none') : g('row.people.v', { count: c.principals.length, owner, more: formatNumber(c.principals.length - 1) });
    }
    if (place === 'who') return said('dm_policy') && p('who.direct', { who: said('dm_policy') });
    if (place === 'approvals') return said('gate_deciders');
    if (place === 'updates') {
      const home = homeInForce(c);
      if (!home || homeKeptOut(c)) return p('updates.nowhere');
      const row = c.chatRows.find((x) => x.id === home.chatId);
      return row && isOwnChat(c, row) ? p('updates.toYou') : p('updates.to', { chat: chatName(c, home.chatId) });
    }
    const n = value(place === 'answers' ? 'max_parts' : 'rate_user_per_hour');
    if (typeof n !== 'number') return '';
    if (place === 'answers') return p('answers.parts', { count: n });
    return n > 0 ? p('limits.hour', { count: n }) : p('limits.free');
  };
}

export interface AppPageProps {
  channel: Channel;
  place: SettingPlace;
  draft: SettingsDraft;
  onDraft: (d: SettingsDraft) => void;
  /** A change is running, or whether the last one went through is not known. */
  busy: boolean;
  tokenBad: boolean;
  /** What just happened, said once: it stands under the page's title. */
  news?: ReactNode;
  onPart: (p: DeepPart) => void;
  onDisconnect: () => void;
}

export function AppPage({ channel: c, place, draft, onDraft, busy, tokenBad, news, onPart, onDisconnect }: AppPageProps) {
  const p = useStrings(words);
  const g = useStrings(guideWords);
  const w = useStrings(groupWords);
  const { top, more } = placeRows(place, c.kind, c.view);
  const now = (name: string): unknown => (name in draft.edits ? draft.edits[name] : effectiveOf(c.view, name));
  // What the chat app itself keeps from the Bot is said here only while the switch promises more (heldWhileOff), once, with the way to
  // put it right; the agent's own notes about it stay out. Each group's row under Chats says how it stands there.
  const notes = c.notes.filter((n) => !HELD_NOTES.has(n.code));
  const held = place === 'who' ? heldWhileOff(c, now('mention_only') !== false) : null;
  const common = { scope: 'channel' as const, kind: c.kind, view: c.view, notes, chats: c.chatRows, home: c.home, feed: c.feed, draft, onDraft, disabled: busy };
  const wrong = more.some((r) => draft.bad.includes(r.name));
  const join = g(c.kind === 'telegram' ? 'row.join' : 'row.join.channel');
  const picked = now('push_events');
  const homeless = homeInForce(c) === null && !now('home_chat');

  return (
    <AnatomySection id={`bot-chat-${place}`} title={p(place)} description={p(`${place}.say`)} state={{ kind: 'ready' }}>
      <div className={s.page}><FormPage>
        {news}
        {place === 'updates' && homeKeptOut(c) && (
          <Band tone="warn" size="table" /* noDetails: the owner's own answer about a Feed; nothing was refused */
            actions={<Button literal size="sm" variant="secondary" onPress={() => onPart('chats')}>{p('chats')}</Button>}>
            {w('home.out')}
          </Band>
        )}
        {place === 'updates' && homeless && (homeChatOptions(c.chatRows).length === 0 && c.chatRows.some((x) => x.feedOut === true && x.state === 'approved') ? (
          <Band tone="warn" size="table" /* noDetails: every group waits for the owner's yes; nothing was refused */
            actions={<Button literal size="sm" variant="secondary" onPress={() => onPart('chats')}>{p('chats')}</Button>}>
            {w('home.feed')}
          </Band>
        ) : homeChatOptions(c.chatRows).length === 0 ? (
          <Band tone="warn" size="table" /* noDetails: no chat exists that could take updates; nothing was refused */
            actions={<Button size="sm" variant="secondary" literal onPress={() => onPart('join')}>{join}</Button>}>
            {p(c.kind === 'telegram' ? 'noChat' : 'noChat.channel')}
          </Band>
        ) : homeLack(c) === 'missing' ? null : ( // the agent's own note stands under the field and says it
          <Band tone="neutral" size="table" /* noDetails: no home chat is chosen; nothing was refused */>{p('pickHome')}</Band>
        ))}
        <SettingsForm {...common} rows={top} paged />
        {held && (
          <Band tone="warn" size="table" /* noDetails: what the chat app passes on to the Bot; nothing was refused */
            actions={<Button literal size="sm" variant="secondary" onPress={() => onPart('reads')}>{g('fix.reads')}</Button>}>
            {w(held, { app: APP_NAME[c.kind] })}
          </Band>
        )}
        {/* The right is given person by person: the way there stands under the choice that needs it. */}
        {place === 'approvals' && now('gate_deciders') === 'named' && (
          <SetRows label={p('deciders')}><SetRow id="deciders" inside label={p('deciders')} value={p('deciders.v')} onPress={() => onPart('people')} /></SetRows>
        )}
        {place === 'updates' && !homeless && Array.isArray(picked) && picked.length === 0 && (
          <Band tone="neutral" size="table" /* noDetails: no kind of update is picked; nothing was refused */>{p('nonePicked')}</Band>
        )}
        <MoreSettings title={p('more')} description={p('more.of', { count: more.length })} mustSee={wrong}>
          <SettingsForm {...common} rows={more} paged />
        </MoreSettings>
        {/* Last of all: what ends the connection. */}
        {place === 'limits' && (
          <StandsGroup title={p('connection')}>
            <SetRows label={p('connection')}>
              <SetRow id="token" inside label={g(c.kind === 'slack' ? 'row.tokens' : 'row.token')} value={g(tokenBad ? 'row.token.bad' : 'row.token.v')} onPress={() => onPart('token')} />
            </SetRows>
            <QuietAct><Button size="sm" variant="ghost" onPress={onDisconnect}>{g('disconnect')}</Button></QuietAct>
          </StandsGroup>
        )}
      </FormPage></div>
    </AnatomySection>
  );
}

/** A phone's first sight: the pages as rows with what each is set to. */
export function PlaceMenu({ channel, edited, onOpen }: { channel: Channel; edited: (p: AppPlace) => boolean; onOpen: (p: AppPlace) => void }) {
  const p = useStrings(words);
  const g = useStrings(guideWords);
  const summary = usePlaceSummary();
  return (
    <SetRows label={p('menu')}>
      {APP_PLACES.map((x) => <SetRow key={x} id={x} inside label={p(x)} value={edited(x) ? g('row.edited') : summary(x, channel)} onPress={() => onOpen(x)} />)}
    </SetRows>
  );
}

/** Under the window's title: the app, its bot, and how it stands. */
export function AppUnder({ at, state }: { at: ReactNode; state: ReactNode }) {
  return <span className={s.under}><span>{at}</span> {state}</span>;
}

/** In the window's head: the pencil for the name, and whether the app answers. */
export function AppHeadActs({ channel, name, isOn, busy, outcome, onCheck, tooLong, onRename, onRun }: {
  channel: Channel;
  /** The name as saved. */
  name: string;
  isOn: boolean;
  /** How the last change went; the dialog shows it only for its own send. */
  outcome: ComponentProps<typeof Dialog>['outcome'];
  onCheck: () => void;
  busy: boolean;
  /** Said under the field when a name is too long. */
  tooLong: (name: string) => string | undefined;
  /** Resolves true once the agent has the new name. */
  onRename: (name: string) => Promise<boolean>;
  onRun: (on: boolean) => void;
}): ReactNode {
  const t = useStrings(strings);
  const p = useStrings(words);
  const [text, setText] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const next = (text ?? '').trim();
  const send = () => {
    setSent(true);
    void onRename(next).then((ok) => { if (ok) setText(null); });
  };
  return (
    <>
      <IconButton icon="pen" size="sm" variant="ghost" label={p('rename')} isDisabled={busy} onPress={() => { setSent(false); setText(name); }} />
      <span className={s.isOn} aria-hidden="true">{p(isOn ? 'isOn' : 'isOff')}</span>
      <Switch label={p('on', { name: channel.label })} labelHidden isSelected={isOn} isDisabled={busy} onChange={onRun} />
      <Dialog sign="chat" overlayId="bots-chat-apps-rename" size="sm" isOpen={text !== null} onOpenChange={(o) => !o && setText(null)} title={p('rename.title')}
        primaryLabel={t('chan.name.save')} primaryDisabled={busy || next === '' || next === name || tooLong(next) !== undefined}
        onPrimary={send} dirty={text !== null && next !== name} {...(sent && busy && !outcome ? {} : { guardParams: ['win', 'app', 'tab', 'sel'] })} busy={sent && busy && !outcome} outcome={sent ? outcome : undefined} onCheck={onCheck}>
        <TextField label={t('chan.name.label')} description={t('chan.name.help')} value={text ?? ''} onChange={setText} errorMessage={tooLong(next)} />
      </Dialog>
    </>
  );
}
