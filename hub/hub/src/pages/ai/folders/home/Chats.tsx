// The first page of a folder: a message box to start, its chats in the order the person needs them, and beside them the repository and
// what runs. While there is no row to show (reading, signed out, computer off, no chat) the shared chat list says it (ChatList).
import { useMemo } from 'react';
import { computerHandle } from '@core';
import { IconButton, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area } from '@kit/look';
import { ChatList } from '../../parts/ChatList';
import { useChats, type ChatsAt } from '../../parts/data';
import paneStrings from '../../parts/Pane.strings.en.json';
import type { FolderWrites } from '../Commit';
import type { FolderAt } from '../data';
import type { AccountComputer } from '../folder';
import { ChatLines, useFolderChats } from './parts';
import { Rest } from './Rest';
import { HereCard, RepoCard } from './Side';
import { StartBox } from './StartBox';
import strings from './home.strings.en.json';
import s from './home.module.css';

/** From so many chats on the list has a search. */
const SEARCH_FROM = 5;

export function Chats({ at, computer, flow, onRepository }: { at: FolderAt; computer: AccountComputer; flow: FolderWrites; onRepository: () => void }) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const handle = computerHandle(computer);
  const chatsAt = useMemo<ChatsAt>(() => ({ target: at.target, realm: at.realm }), [at]);
  const chats = useChats(chatsAt);
  const mine = useFolderChats(chatsAt, chats, at.cwd, handle, computer.name);
  const groups = [
    { id: 'needs', label: t('group.needs'), rows: mine.needs },
    { id: 'works', label: t('group.works'), rows: mine.works },
    { id: 'rest', label: t('group.rest'), rows: mine.rest },
  ].filter((g) => g.rows.length > 0);
  return (
    <div className={s.room}>
      <div className={s.desk}>
        <div className={s.main}>
          <StartBox at={at} computer={computer} />
          {mine.count === 0 ? <ChatList at={chatsAt} chats={chats} handle={handle} computerName={computer.name} folder={at.cwd} /> : (
            <Area title={t('chats')} sign="chat" count={mine.count}
              {...(mine.count >= SEARCH_FROM || mine.query ? { tools: <ListSearch view={{ q: mine.query, setQ: mine.setQuery }} label={t('search')} /> } : {})}
              action={<IconButton icon="reload" label={p('list.refresh')} onPress={chats.refetch} />}>
              {groups.length === 0 && <p className={s.quiet}>{t('none')}</p>}
              {groups.map((g) => (
                <section key={g.id} aria-label={g.label}>
                  <h3 className={s.sub} data-calls={g.id === 'needs' ? '' : undefined}>{g.label}</h3>
                  <ChatLines rows={g.rows} of={mine} label={g.label} />
                </section>
              ))}
              <Rest chats={chats} read={`${at.target.container.id}|${at.realm}|${at.cwd}`} />
            </Area>
          )}
        </div>
        <div className={s.side}>
          <RepoCard at={at} flow={flow} onOpen={onRepository} />
          <HereCard at={at} computer={computer} handle={handle} chats={mine} />
        </div>
      </div>
      {mine.dialogs}
    </div>
  );
}
