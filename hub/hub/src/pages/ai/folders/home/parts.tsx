// What both the list and the side of a folder's page are made of: its chats in the order the person needs them, one row for a chat,
// the repository in words. Reads and actions are the chat list's own (useChats, useRowChat); here is only the order and the look.
import { useMemo, useState, type ReactNode } from 'react';
import { ActionMenu, formatRelative, maskId, TextButton, useDataView, useStrings, type MenuEntry } from '@kit';
import { Face } from '@kit/chat';
import { Rows, ThingRow, type ThingState } from '@kit/look';
import { pageFaq } from '../../faq';
import aiStrings from '../../strings.en.json';
import { chatLink } from '../../links';
import { providerOf } from '../../menu/list.logic';
import { chatChanged } from '../../parts/chatChanged';
import type { ChatRow } from '../../parts/chats.logic';
import type { ChatsAt, ChatsRead } from '../../parts/data';
import { listShows, useRowChat } from '../../parts/RowChat';
import paneStrings from '../../parts/Pane.strings.en.json';
import type { RepoStatus } from '../logic';
import strings from './home.strings.en.json';
import s from './home.module.css';

/** So many rows of a group stand at first; the rest is one press away. */
const FEW = 8;

export interface FolderChats {
  needs: ChatRow[];
  works: ChatRow[];
  rest: ChatRow[];
  /** All of this folder, whatever is searched. */
  count: number;
  bots: string[];
  query: string;
  setQuery: (v: string) => void;
  hrefOf: (r: ChatRow) => string;
  menuOf: (r: ChatRow) => MenuEntry[];
  dialogs: ReactNode;
}

const NO_COLUMNS: readonly never[] = [];
const idOf = (r: ChatRow) => r.key;
const wordsOf = (r: ChatRow) => [r.title, r.bot];

/** The folder's chats out of the computer's: those that need the person, those at work, the others by their last word.
 *  The search is every list's (useDataView): a link's ?q= fills it once and leaves the address, and it stands after a look at
 *  another tab. Only its matches are used: the groups are lists of their own, no table. */
export function useFolderChats(at: ChatsAt, chats: ChatsRead, folder: string, handle: string, computerName: string): FolderChats {
  const mine = useMemo(() => chats.rows?.filter((r) => r.cwd === folder), [chats.rows, folder]);
  const view = useDataView<ChatRow>({ rows: mine, columns: NO_COLUMNS, getRowId: idOf, search: wordsOf, context: `folder|${at.target.container.id}|${at.realm}|${folder}` });
  const byTime = [...view.matchedRows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const again = (chat: Parameters<typeof chatChanged>[0]) => { if (listShows(at.realm, at.target.container.id, chat)) chats.refetch(); chatChanged(chat); };
  const tp = useStrings(aiStrings);
  const rowChat = useRowChat({
    faqItem: pageFaq(tp).byId.settle, faqLabel: tp('settle.link'),
    where: () => (handle ? { target: at.target, handle, scope: at.realm, name: computerName } : null),
    onRenamed: (_name, chat) => again(chat), onClosed: again, onDeleted: again,
  });
  return {
    needs: byTime.filter((r) => r.group === 'needs'),
    works: byTime.filter((r) => r.group !== 'needs' && r.mark === 'running'),
    rest: byTime.filter((r) => r.group !== 'needs' && r.mark !== 'running'),
    count: mine?.length ?? 0,
    bots: [...new Set((mine ?? []).flatMap((r) => (r.bot ? [r.bot] : [])))],
    query: view.q,
    setQuery: (v) => view.setQ(v),
    hrefOf: (r) => chatLink({ computer: handle, realm: r.realm, sid: r.sid, id: at.target.container.id }),
    menuOf: (r) => rowChat.actions(r) as MenuEntry[],
    dialogs: rowChat.dialogs,
  };
}

/** Whose chat it is, in one word. */
export function useWhose() {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  return (r: ChatRow): string =>
    r.bot !== undefined ? r.bot || p('tag.botUnnamed') : r.claude ? p('tag.claude') : r.agy ? p('tag.agy')
      : r.agent && r.agent !== 'chat' && r.agent !== 'general' ? (/^[0-9a-f]{24}$/i.test(r.agent) ? maskId(r.agent) : r.agent) : t('who.plain');
}

export function ChatFace({ row }: { row: ChatRow }) {
  const state = row.group === 'needs' ? 'needs' : row.mark === 'running' ? 'working' : 'rest';
  return row.bot ? <Face kind="bot" name={row.bot} state={state} /> : <Face kind="agent" provider={providerOf(row)} state={state} />;
}

/** A chat: the sign of who works in it, its title, who and since when right under it. */
export function ChatLines({ rows, of, label }: { rows: ChatRow[]; of: FolderChats; label: string }) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const whose = useWhose();
  const [all, setAll] = useState(false);
  const long = rows.length > FEW + 1;
  const stateOf = (r: ChatRow): ThingState | undefined =>
    r.group === 'needs' ? { tone: 'wait', label: p('mark.needs') } : r.mark === 'running' ? { tone: 'on', label: p('mark.running') }
      : r.mark ? { tone: 'off', label: p(`mark.${r.mark}`) } : undefined;
  return (
    <>
      <Rows label={label}>
        {(all || !long ? rows : rows.slice(0, FEW)).map((r) => {
          const name = r.title || p('row.untitled');
          const state = stateOf(r);
          const href = of.hrefOf(r);
          return (
            <ThingRow key={r.key} mark={<ChatFace row={r} />} name={name} {...(href ? { href } : {})} {...(state ? { state } : {})}
              line={<span className={s.facts}><bdi>{whose(r)}</bdi><span>{r.when ?? (r.at === null ? '' : formatRelative(r.at))}</span></span>}
              actions={<ActionMenu size="sm" label={t('row.actions', { name })} items={of.menuOf(r)} />} />
          );
        })}
      </Rows>
      {long && <div><TextButton onPress={() => setAll(!all)}>{all ? t('less') : t('more', { count: rows.length - FEW })}</TextButton></div>}
    </>
  );
}

/** Where the branch stands, in words. */
export function useBranchWords() {
  const t = useStrings(strings);
  return (st: Extract<RepoStatus, { kind: 'repo' }>): string =>
    st.ahead && st.behind ? t('repo.both', { behind: st.behind, ahead: st.ahead }) : st.behind ? t('repo.fetch', { count: st.behind }) : st.ahead ? t('repo.send', { count: st.ahead }) : t('repo.even');
}
