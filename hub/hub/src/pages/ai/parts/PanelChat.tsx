// The AI panel's two faces that come from the AI page: the list of Bots and agents, and one chat. Both are the page's own parts
// (the menu's list, Conversation) in the panel's width, so every function a chat has on the page is here too. A press on a chat, on All chats or on
// New chat stays in the panel; Open in full goes to the same chat on the page.
import { ActionMenu, IconButton, Skeleton, useStrings } from '@kit';
import { SlimHead } from '@kit/agent/slim/SlimHead';
import { SearchField } from '@kit/forms/fields';
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Button as Press } from 'react-aria-components';
import type { PanelChatRef } from '../../../ask/panelView';
import { chatLink, idTail } from '../links';
import { ChatsMenu, type MenuFlags } from '../menu';
import type { MenuBot } from '../menu/list.logic';
import { keyOf } from './chats.logic';
import { keepPlaceOf } from './keptPlace';
import { Conversation } from './Conversation';
import { ChatPlaceContext, useAiChats, useChatGo, type ChatPlace } from './Pane.pure';
import { ChatsBeside } from './Pane';
import type { PageText } from './pageSource';
import strings from './PanelChat.strings.en.json';
import s from './PanelChat.module.css';

const SHOWS = ['all', 'bots', 'agents'] as const;
const NONE = {};
const NO_BOTS: readonly MenuBot[] = [];
const STAY = () => {};
/** What the person folded or chose in the list, for as long as the tab is open. */
let folded: ReadonlySet<string> = new Set();

export interface PanelPlace {
  onList: () => void;
  onNew: () => void;
  onOpen: (chat: PanelChatRef) => void;
  /** Opens a Bot here, by its address; absent on the page Bots itself, where a press opens it on the page. */
  onBot?: ((href: string) => void) | undefined;
  /** Goes to the page's address and puts the panel away. */
  onFull: (href: string) => void;
  onClose: () => void;
  /** What the page beside the panel shows, for the message box of an open chat: its line, and the text with it. */
  line?: (fill: (text: string) => void) => ReactNode;
  page?: PageText;
  /** It was the panel's own new chat; `menu`: its menu was pressed there. */
  from?: { words: string; menu?: true };
  /** The Bots of the running computers, from the shell's own read; absent where the page Bots is not served. */
  bots?: readonly MenuBot[];
}

/** The two signs at the end of the panel's head line. */
export function End({ full, at }: { full: string; at: PanelPlace }) {
  const t = useStrings(strings);
  return (
    <>
      {full && <IconButton icon="maximize" size="sm" label={t('panel.full')} onPress={() => at.onFull(full)} />}
      <IconButton icon="x" size="sm" label={t('panel.close')} onPress={at.onClose} />
    </>
  );
}

export function PanelList(at: PanelPlace) {
  return <ChatsBeside><PlaceOf at={at} full="/ai"><List at={at} /></PlaceOf></ChatsBeside>;
}

export function PlaceOf({ at, full, children }: { at: PanelPlace; full: string; children: ReactNode }) {
  const { onOpen, onList, onNew, line, page, from } = at;
  const t = useStrings(strings);
  // Beside a browser Back and Close are the same way: Back alone stands there and Open in full is in the chat's menu, so its title has room.
  const oneWay = at.onClose === onList;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` is made anew at each render; its three ways are the panel's own, fixed
  const place = useMemo<ChatPlace>(() => ({ open: onOpen, list: onList, fresh: onNew, end: oneWay ? <></> : <End full={full} at={at} />, ...(oneWay && full ? { full: { label: t('panel.full'), onAction: () => at.onFull(full) } } : {}), ...(page ? { line, page } : {}), ...(from ? { from } : {}) }), [full, oneWay, onOpen, onList, onNew, line, page, from, t]);
  return <ChatPlaceContext.Provider value={place}>{children}</ChatPlaceContext.Provider>;
}

/** The menu's ONE list of Bots and agents (../menu), so a pin, a search and an order are the same in both. A press on an agent opens it
 *  here, and so does one on a Bot; a folder and every other address open on their page. */
function List({ at }: { at: PanelPlace }) {
  const t = useStrings(strings);
  const go = useChatGo();
  const [query, setQuery] = useState('');
  const [marks, setMarks] = useState<ReadonlySet<string>>(folded);
  const flags = useMemo<MenuFlags>(() => ({ has: (id) => marks.has(id), toggle: (id) => {
    const next = new Set(marks);
    if (!next.delete(id)) next.add(id);
    folded = next; setMarks(next);
  } }), [marks]);
  const show = SHOWS.find((x) => marks.has('show:' + x)) ?? 'all';
  const pick = (next: (typeof SHOWS)[number]) => { folded = new Set([...marks].filter((m) => !m.startsWith('show:')).concat(next === 'all' ? [] : ['show:' + next])); setMarks(folded); };
  // A link of the list keeps its address (a new tab, copy); a plain press stays in the panel where the panel can show it.
  const press = (e: MouseEvent) => {
    const href = (e.target as Element).closest('a')?.getAttribute('href')?.replace(/^.*#/, '');
    if (!href?.startsWith('/') || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (/^\/ai\/c\//.test(href) && !/[?&]details/.test(href)) go(href); else if (at.onBot && /^\/bots\?(.*&)?sel=/.test(href)) at.onBot(href); else at.onFull(href);
  };
  return (
    <div className={s.face}>
      <header className={s.head}>
        <h2 className={s.name}>{t('panel.chats')}</h2>
        <span className={s.end}>
          <ActionMenu label={t('panel.make')} size="sm" icon="plus" items={[
            { id: 'chat', label: t('panel.new'), description: t('panel.newSays'), onAction: at.onNew },
            ...(at.bots ? [{ id: 'bot', label: t('panel.newBot'), description: t('panel.newBotSays'), onAction: () => at.onFull('/bots?drawer=new') }] : []),
          ]} />
          <End full="/ai" at={at} />
        </span>
      </header>
      <div className={s.find}>
        <SearchField label={t('panel.search')} placeholder={t('panel.search')} value={query} onChange={setQuery} width="full" />
        {at.bots && <div className={s.shows} role="group" aria-label={t('panel.show')}>
          {SHOWS.map((id) => <Press key={id} aria-pressed={show === id} onPress={() => pick(id)}>{t(`panel.show.${id}`)}</Press>)}
        </div>}
      </div>
      <div className={s.list} data-areas="">
        <ChatsMenu onPick={press} query={query} path="" search={NONE} go={STAY} follow={STAY} flags={flags} touch={false} bots={at.bots ?? NO_BOTS} show={at.bots ? show : 'agents'} />
      </div>
    </div>
  );
}

export function PanelChat({ chat, ...given }: PanelPlace & { chat: PanelChatRef }) {
  const at = { ...given, onFull: (href: string) => { keepPlaceOf(chat.sid, document.querySelector('[data-panel-chat]')); given.onFull(href); } };
  // Only a fixture address names a chat by its id alone: it is looked up in the list first.
  if (!chat.computer) return <ChatsBeside><Find sid={chat.sid} at={at} /></ChatsBeside>;
  const tail = chat.id && chat.id.length > 12 ? idTail(chat.id) : chat.id ?? '';
  const full = chatLink({ sid: chat.sid, computer: chat.computer, realm: chat.realm, ...(chat.id && chat.id.length > 12 ? { id: chat.id } : {}) });
  return (
    <ChatsBeside openKey={keyOf(chat.realm, chat.sid)} openComputer={chat.computer} tail={tail}>
      <PlaceOf at={at} full={full}>
        <div className={s.face} data-panel-chat=""><Conversation key={`${chat.computer}|${chat.realm}|${chat.sid}`} sid={chat.sid} computer={chat.computer} realm={chat.realm} idEnd={tail} pane={null} /></div>
      </PlaceOf>
    </ChatsBeside>
  );
}

function Find({ sid, at }: { sid: string; at: PanelPlace }) {
  const t = useStrings(strings);
  const { onOpen } = at;
  const c = useAiChats();
  const row = c?.chats.rows?.find((r) => r.sid === sid);
  useEffect(() => { if (c?.handle && row) onOpen({ sid, computer: c.handle, realm: row.realm, id: c.at.target.container.id }); }, [c, row, sid, onOpen]);
  return (
    <div className={s.face}>
      <SlimHead title={t('panel.opening')} onChats={at.onList} end={<End full="" at={at} />} />
      <div className={s.opening}><Skeleton variant="text" rows={5} /></div>
    </div>
  );
}
