// The settings of a connected chat app in a browser: five pages beside a menu that shows what each one is set to. A page has the few
// settings most people need in sight and the rest under "More"; which setting stands where is appPlaces.ts, each on one page only.
// It sends nothing: the window hands in what each press does, and one Save at the window's foot sends the whole draft.
import { AnatomySection, Band, Button, IconButton, MoreSettings, SettingsForm as FormPage, Switch, TextField, Dialog, formatNumber, useStrings, type IconName } from '@kit';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { SetRow, SetRows } from '../../../../kit/calm';
import { QuietAct, StandsGroup } from '../../../../kit/calm/Stands';
import { APP_PLACES, placeRows, type AppPlace } from '../../appPlaces';
import { effectiveOf, homeChatOptions } from '../../chatSettings';
import { homeInForce, type Channel } from '../../data';
import { homeLack } from '../../chatFlow';
import strings from '../../strings.en.json';
import { SettingsForm } from '../ChatSettings';
import { has, key, type SettingsDraft } from '../ChatSettings.pure';
import { ownerName } from '../chatOwner';
import { readsOf } from './guide';
import guideWords from './guide.strings.en.json';
import s from './pages.module.css';
import words from './pages.strings.en.json';

export const PLACE_ICON: Record<AppPlace, IconName> = { who: 'account', approvals: 'shield', updates: 'bell', answers: 'message', limits: 'sliders' };

/** The pages a row leads to; each has its way back to the page it was opened from. */
export type DeepPart = 'people' | 'chats' | 'join' | 'reads' | 'token';

const chatName = (c: Channel, id: string): string => {
  const row = c.chatRows.find((x) => x.id === id);
  return row ? row.title || row.platformChat || row.id : id;
};
const asksOf = (c: Channel): number => c.chatRows.filter((x) => x.kind === 'group' && x.state === 'requested').length;

/** What each page is set to, in a few words, for the menu: the saved values. */
export function usePlaceSummary(): (place: AppPlace, c: Channel) => string {
  const t = useStrings(strings);
  const p = useStrings(words);
  return (place, c) => {
    const value = (name: string) => effectiveOf(c.view, name);
    const said = (name: string): string => {
      const k = `set.v.${name}.${String(value(name))}`;
      return has(k) ? t(key(k)) : ''; // a value this page has no words for, or none read: nothing rather than a guess
    };
    if (place === 'who') return asksOf(c) > 0 ? p('asks', { count: asksOf(c) }) : said('dm_policy') && p('who.direct', { who: said('dm_policy') });
    if (place === 'approvals') return said('gate_deciders');
    if (place === 'updates') {
      const home = homeInForce(c);
      return home ? p('updates.to', { chat: chatName(c, home.chatId) }) : p('updates.nowhere');
    }
    const n = value(place === 'answers' ? 'max_parts' : 'rate_user_per_hour');
    if (typeof n !== 'number') return '';
    if (place === 'answers') return p('answers.parts', { count: n });
    return n > 0 ? p('limits.hour', { count: n }) : p('limits.free');
  };
}

export interface AppPageProps {
  channel: Channel;
  place: AppPlace;
  draft: SettingsDraft;
  onDraft: (d: SettingsDraft) => void;
  /** A change is running, or whether the last one went through is not known. */
  busy: boolean;
  /** The chats page holds a draft not saved yet. */
  chatsEdited: boolean;
  tokenBad: boolean;
  /** What just happened, said once: it stands under the page's title. */
  news?: ReactNode;
  onPart: (p: DeepPart) => void;
  onDisconnect: () => void;
}

export function AppPage({ channel: c, place, draft, onDraft, busy, chatsEdited, tokenBad, news, onPart, onDisconnect }: AppPageProps) {
  const p = useStrings(words);
  const g = useStrings(guideWords);
  const { top, more } = placeRows(place, c.kind);
  const now = (name: string): unknown => (name in draft.edits ? draft.edits[name] : effectiveOf(c.view, name));
  // While it is meant to read only what is for it, "What it reads in groups" says what it gets and leads to the steps. The agent's
  // note matters once it is meant to read everything and can't.
  const notes = c.notes.filter((n) => n.field !== 'mention_only' || now('mention_only') === false);
  const common = { scope: 'channel' as const, kind: c.kind, view: c.view, notes, chats: c.chatRows, home: c.home, draft, onDraft, disabled: busy };
  const wrong = more.some((r) => draft.bad.includes(r.name));
  const approved = c.chatRows.filter((x) => x.state === 'approved');
  const groups = approved.filter((x) => x.kind === 'group').length;
  const dms = approved.length - groups;
  const owner = ownerName(c);
  const join = g(c.kind === 'telegram' ? 'row.join' : 'row.join.channel');
  const picked = now('push_events');
  const homeless = homeInForce(c) === null && !now('home_chat');

  const chats = chatsEdited ? g('row.edited') : asksOf(c) > 0 ? p('asks', { count: asksOf(c) })
    : approved.length === 0 ? g('row.chats.none') : groups === 0 ? g('row.chats.dm', { count: dms }) : dms === 0 ? g('row.chats.group', { count: groups })
      : g('row.chats.v', { dms: g('row.chats.dm', { count: dms }), groups: g('row.chats.group', { count: groups }) });

  return (
    <AnatomySection id={`bot-chat-${place}`} title={p(place)} description={p(`${place}.say`)} state={{ kind: 'ready' }}>
      <div className={s.page}><FormPage>
        {news}
        {place === 'updates' && homeless && (homeChatOptions(c.chatRows).length === 0 ? (
          <Band tone="warn" size="table" /* noDetails: no chat exists that could take updates; nothing was refused */
            actions={<Button size="sm" variant="secondary" onPress={() => onPart('join')}>{join}</Button>}>
            {p(c.kind === 'telegram' ? 'noChat' : 'noChat.channel')}
          </Band>
        ) : homeLack(c) === 'missing' ? null : ( // the agent's own note stands under the field and says it
          <Band tone="neutral" size="table" /* noDetails: no home chat is chosen; nothing was refused */>{p('pickHome')}</Band>
        ))}
        <SettingsForm {...common} rows={top} paged />
        {/* The right is given person by person: the way there stands under the choice that needs it. */}
        {place === 'approvals' && now('gate_deciders') === 'named' && (
          <SetRows label={p('deciders')}><SetRow id="deciders" inside label={p('deciders')} value={p('deciders.v')} onPress={() => onPart('people')} /></SetRows>
        )}
        {place === 'updates' && !homeless && Array.isArray(picked) && picked.length === 0 && (
          <Band tone="neutral" size="table" /* noDetails: no kind of update is picked; nothing was refused */>{p('nonePicked')}</Band>
        )}
        {place === 'who' && (
          <StandsGroup title={p('chatsGroup')}>
            <SetRows label={p('chatsGroup')}>
              <SetRow id="people" inside label={g('row.people')} onPress={() => onPart('people')}
                value={owner === '' ? g('row.people.none') : g('row.people.v', { count: c.principals.length, owner, more: formatNumber(c.principals.length - 1) })} />
              <SetRow id="chats" inside label={g('row.chats')} value={chats} onPress={() => onPart('chats')} />
              <SetRow id="join" inside label={join} value={g('row.join.v')} onPress={() => onPart('join')} />
              <SetRow id="reads" inside label={g('row.reads')} value={g(`row.reads.${readsOf(c)}`)} onPress={() => onPart('reads')} />
            </SetRows>
          </StandsGroup>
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
