// What needs the person and what works now, for the bar's two windows and their numbers. Only from reads the shell already owns: a
// window that opens starts no list of its own. Each thing stands once.
import { botKeyOf, computerHref, computerSel, useBotsAwaitingDecision } from '@core';
import { askOn, focusAskDock, useAskDock } from '@kit/ask';
import { useComputerStateWord } from '@kit/data/ComputerRow';
import { useStrings } from '@kit/strings';
import { useAskActivityLabel, useAskWaiting } from '../../../ask';
import { isFailed } from '../../AreasComputers';
import { shownStateOf, useShellData, type ShellData } from '../../context';
import { botHref, chatTail, useAllMenuChats, useMenuBots, usePanelWaiting } from '../../menuWork';
import { dueRows } from '../../needNotices.logic';
import { usePageLink } from '../../pageLinks';
import shell from '../../strings.en.json';
import strings from './strings.en.json';

/** A chat on its computer, as the kit opens it (ConvRef, ShownComputer). */
export interface ChatAt {
  ref: { computer: string; realm: string; sid: string };
  /** Its computer. The server its calls go to is looked up where the chat is opened (Chat.tsx): what the shell knows is a name to show. */
  at: { project: string; id: string; name: string };
}
interface Line { key: string; name: string; note: string; href?: string; press?: () => void }
export type Need = Line & (
  | { kind: 'bot'; bot: string; /** The request it waits with; none: it is answered on its own page. */ gate?: string; why?: 'tasks' | 'limit' | 'people' }
  | { kind: 'chat'; chat?: ChatAt; provider?: Provider }
  | { kind: 'computer'; /** Only one that a restart can bring back: not one whose server expired. */ at?: ChatAt['at'] }
  | { kind: 'notice'; notice: string; sign: NonNullable<ShellData['needNotices']>[number]['sign'] }
  | { kind: 'pay' }
);
/** Whose program an agent's chat runs in, for its face: what the menu's list says. */
export type Provider = ReturnType<typeof useAllMenuChats>[number]['provider'];
export type Work = Line & ({ kind: 'bot'; bot: string; /** The Bot's own page with its Stop question open, where that part is not here. */ stop: string } | { kind: 'chat'; chat?: ChatAt; provider?: Provider; /** The conversations this one row stands for. */ many?: number });

/** A chat's address, as chatTail writes it, read back into the chat. */
function chatOf(tail: string): ChatAt['ref'] | null {
  const m = /^\/c\/([^?]+)\?(.*)$/.exec(tail);
  const q = new URLSearchParams(m?.[2]);
  const computer = q.get('computer'), realm = q.get('realm');
  return m?.[1] && computer && realm ? { computer, realm, sid: decodeURIComponent(m[1]) } : null;
}

/** Why a Bot needs someone, in the menu's words (menuWork.ts `why`); one that waits for an answer says where. */
const WHY = { tasks: 'why.tasks', limit: 'why.limit', people: 'why.people' } as const;

/** How many work: a row can stand for several conversations of the side panel. */
export const workCount = (rows: readonly Work[]) => rows.reduce((n, r) => n + (r.kind === 'chat' ? r.many ?? 1 : 1), 0);

export function useNow(): { needs: Need[]; works: Work[]; /** How many work (workCount). */ working: number; /** More may wait than are named here. */ capped: boolean; /** Not every computer has answered: no number yet. */ counting: boolean; /** More may work than are named here. */ worksCapped: boolean } {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const data = useShellData();
  const ask = useAskDock();
  const asked = useAskWaiting();
  const panel = usePanelWaiting(asked) && askOn();
  const { activity } = useAskActivityLabel();
  const bots = usePageLink('bots'), ai = usePageLink('ai'), computers = usePageLink('computers');
  const word = useComputerStateWord();
  const menuBots = useMenuBots();
  // Of every running computer, each with its own: what is pressed here goes to that one, never to the top bar's.
  const chats = useAllMenuChats();
  const { gates } = useBotsAwaitingDecision();
  const here = data.computers.find((c) => c.id === data.computerId);
  const openPanel = () => { if (ask.isOpen) requestAnimationFrame(focusAskDock); else ask.open(); };
  const place = (ref: ChatAt['ref'] | null, id: string | undefined): ChatAt | undefined => {
    const c = data.computers.find((x) => x.id === id);
    return ref && c?.project ? { ref, at: { project: c.project, id: c.id, name: c.name } } : undefined;
  };

  const needs: Need[] = [
    ...(bots ? data.botsNeedingYou ?? [] : []).map((b): Need => {
      const key = botKeyOf(b.computerId, b.realm, b.id);
      const gate = gates.get(key);
      const known = menuBots.find((x) => x.key === key);
      const said = b.elsewhere ?? known;
      const why = said && said.why !== '' && said.why !== 'answer' ? said.why : undefined;
      // Of one in another realm no request is read here: its own question stands in its chat.
      const inChat = gate || why === 'limit' || why === 'people' || b.elsewhere?.why === 'answer';
      return {
        kind: 'bot', key: `bot:${key}`, bot: key, name: b.name, note: (said?.ask || (why ? t(WHY[why]) : t('waits.on', { computer: b.computerName }))) + (b.elsewhere ? ` · ${b.elsewhere.realm}` : ''), ...(why ? { why } : {}),
        href: botHref(bots!.href, key, b.realm, data.realmId) + (inChat ? '' : '&tab=work'), ...(gate ? { gate } : {}),
      };
    }),
    ...(data.waitingChats ?? []).flatMap((c): Need[] => {
      const tail = chatTail(c);
      const chat = place({ computer: c.computer, realm: c.realm, sid: c.sid }, c.id);
      return ai && tail ? [{ kind: 'chat', key: `chat:${c.id}/${c.realm}/${c.sid}`, name: c.title || h('top.ask'), note: (chat ? t('waits.on', { computer: chat.at.name }) : t('waits')) + (c.elsewhere ? ` · ${c.elsewhere}` : ''), href: ai.href + tail, ...(chat ? { chat } : {}), provider: chats.find((x) => x.tail === tail)?.provider ?? 'other' }] : [];
    }),
    ...(panel ? [{ kind: 'chat', key: 'panel', name: t('side'), note: here ? t('waits.on', { computer: here.name }) : t('waits'), press: openPanel } satisfies Need] : []),
    ...(computers ? data.computers.filter(isFailed) : []).map((c): Need => ({ kind: 'computer', key: `pc:${c.id}`, name: c.name, note: word(shownStateOf(c) ?? 'failed'), href: computerHref(computerSel(c)), ...(c.project && shownStateOf(c) === 'failed' ? { at: { project: c.project, id: c.id, name: c.name } } : {}) })),
  ];
  // The dot on AI also counts a chat no list names here (another computer's, a saved one): it gets a row of its own.
  if (asked && ai && askOn() && !needs.some((r) => r.kind === 'chat')) needs.push({ kind: 'chat', key: 'ai', name: h('top.ask'), note: t('waits'), href: ai.href });
  // The one thing here that no agent asks, then the notices that need the person and that no row above tells already.
  for (const d of dueRows(data.due)) needs.push({ kind: 'pay', key: `pay:${d.text}`, name: t('payTitle'), note: d.text, href: d.href });
  for (const n of data.needNotices ?? []) needs.push({ kind: 'notice', key: `notice:${n.id}`, notice: n.id, sign: n.sign, name: n.title, note: n.line, href: n.href });

  const botOn = (id: string) => { const c = data.computers.find((x) => x.id === id); return c ? t('bot.on', { computer: c.name }) : ''; };
  const works: Work[] = [
    ...(bots ? menuBots.filter((b) => b.running && !b.waiting) : []).map((b): Work => ({
      kind: 'bot', key: `bot:${b.key}`, bot: b.key, name: b.name, href: botHref(bots!.href, b.key, b.realm, data.realmId), stop: `${botHref(bots!.href, b.key, b.realm, data.realmId)}&do=stop`,
      note: botOn(b.computer),
    })),
    // An agent a Bot started is that Bot's work: it counts with it (useAllMenuChats leaves it out), here as on every page.
    ...(ai ? chats.filter((c) => c.active && !c.waiting) : []).map((c): Work => {
      const chat = place(chatOf(c.tail), c.computer.id);
      return { kind: 'chat', key: `chat:${c.tail}`, name: c.title, note: t('agent.on', { computer: c.computer.name }), href: ai!.href + c.tail, ...(chat ? { chat } : {}), provider: c.provider };
    }),
  ];
  // Conversations of the side panel the chat list does not name are one row: what is known of them is how many.
  const named = new Set([...needs, ...works].flatMap((r) => (r.kind === 'chat' && r.chat && r.chat.at.id === here?.id ? [`${r.chat.ref.realm}/${r.chat.ref.sid}`] : [])));
  const loose = (activity?.now ?? []).filter((x) => !named.has(x)).length;
  if (loose > 0 && askOn()) works.push({ kind: 'chat', key: 'dock', many: loose, name: t('side'), note: h('top.running', { count: loose, name: here?.name ?? '' }), press: openPanel });
  return { needs, works, working: workCount(works), capped: !!data.chatsAtLeast || !!bots && (!!data.botsWaitingAtLeast || (data.botsWaiting ?? 0) > (data.botsNeedingYou?.length ?? 0)), counting: !!data.counting, worksCapped: !!data.chatsAtLeast || !!bots && !!data.botsWaitingAtLeast };
}
