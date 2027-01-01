// ChatHead: the one head of a chat, for a Bot and for an agent: whose face, its name, how it stands and where it works. Its own width
// decides the form, never the window's: from 840 px one low row; below it (a side panel, a phone) the 56 px head of kit/agent/slim, with the
// card behind its title (computer, model, changes, what is at work). What can be done with the chat is the page's menu, which offers what
// `can` allows.
import type { ReactElement, ReactNode } from 'react';
import type { ConvCapability } from '../agent/ConvHeader';
import type { DetailsTab } from '../agent/DetailsPanel';
import { SlimHead, type SlimDoor } from '../agent/slim/SlimHead';
import { isSmall, useSizeClass, type SizeClass } from '../agent/useSizeClass';
import { IconButton } from '../controls/Button';
import { ComputerLink } from '../controls/ComputerLink';
import { computerSelOf } from '../controls/computerSelOf';
import { Link } from '../controls/Link';
import { Tag } from '../data/Display';
import { Icon } from '../icons';
import { QuestionsSlot } from '../layouts/headQuestions';
import { MarkOpens, NameMenuScope, NameOpens } from '../overlays/NameMenu';
import { sentence } from '../signGap';
import { useStrings } from '../strings';
import { ThingLink } from '../thing';
import { Face } from './Face';
import { Lamp, type LampState } from './Lamp';
import { has, type Chat, type ChatState } from './shape';
import { metaOf, snapshotOf } from './Talk';
import { ChatWidthButton } from './width/ChatWidth';
import strings from './chat.strings.en.json';
import s from './chat.module.css';

/** What the head reads of a chat. A host that draws the talk elsewhere gives these alone. */
export type HeadChat = Pick<Chat, 'kind' | 'key' | 'who' | 'place' | 'model' | 'can' | 'state' | 'stateWhy' | 'title'> & Partial<Pick<Chat, 'talk' | 'asks' | 'queue' | 'doing' | 'edits' | 'editsMore' | 'helpers'>> & {
  /** The state's own word where the general one says less ("At its limit" for "Needs you"): it stands in its place, with the same lamp. */
  stateWord?: string;
};

export interface ChatHeadProps {
  chat: HeadChat;
  /** Absent: its own width decides. A host that shapes the rest of the chat by a width of its own gives it. */
  size?: SizeClass;
  /** Who started it, as the page words it; absent: `who.startedBy`. */
  owner?: ReactNode;
  /** What this chat can do, said only when it is less than usual. */
  capability?: ConvCapability | null | undefined;
  /** Back to the list of chats, and how many others wait for the person. Only the narrow form has it: a wide page has the list beside it. */
  onChats?: (() => void) | undefined;
  waiting?: number;
  /** The narrow form: its title is still being read (SlimParts `naming`). */
  naming?: boolean | undefined;
  /** Opens the side panel, at a part of it. */
  onPanel?: ((part: DetailsTab) => void) | undefined;
  panelOpen?: boolean;
  /** The ways onto its computer (Terminal, Desktop, Files), in the card behind the title. */
  doors?: readonly SlimDoor[];
  /** Opens the page's own choice of the model, from the card. */
  onModel?: (() => void) | undefined;
  /** The page's own part of that card. */
  card?: ReactNode;
  /** Where the folder's name leads. */
  folderHref?: string;
  /** The wide form: the name opens the one list of Bots and agents. */
  onSwitch?: () => void;
  /** The wide form: what the chat's own page says of it behind one button (a Bot's job and settings), before its place. */
  about?: ReactNode;
  /** The one button of this moment (Fix, Stop), before everything else at the end of the line. */
  main?: ReactNode;
  menu?: ReactNode;
  /** At the very end: Open in full, Close. */
  end?: ReactNode;
}

type Pose = { state: 'rest' | 'working' | 'needs' | 'failed'; off?: true };
const FACE: Readonly<Record<ChatState, Pose>> = {
  loading: { state: 'rest' }, idle: { state: 'rest' }, working: { state: 'working' }, needs: { state: 'needs' }, failed: { state: 'failed' }, unreachable: { state: 'failed' },
  paused: { state: 'rest', off: true }, closed: { state: 'rest', off: true }, off: { state: 'rest', off: true },
};
/** The states said in words; a chat that rests says nothing. */
const SAID: Partial<Record<ChatState, { word: keyof typeof strings; lamp?: LampState }>> = {
  working: { word: 'chat.state.working', lamp: 'working' }, needs: { word: 'chat.state.needs', lamp: 'needs' }, failed: { word: 'chat.state.failed', lamp: 'failed' },
  unreachable: { word: 'chat.state.unreachable', lamp: 'failed' }, paused: { word: 'chat.state.paused' }, closed: { word: 'chat.state.closed' }, off: { word: 'chat.state.off' },
};

const lastPart = (path: string): string => path.replace(/\/+$/u, '').split('/').pop() || path;
/** The home folder has no name of its own: the list of chats calls it so, too (pages/ai/menu/list.logic.ts). */
const HOME = /^\/(?:home\/[^/]+|root)\/?$/;

/** A sentence with a link where `name` stands ("on {{computer}}"). */
const around = (say: (name: string) => string, node: ReactElement): ReactNode => { const [a = '', b = ''] = say('\u0001').split('\u0001'); return sentence(a, node, b); };

export function ChatHead(p: ChatHeadProps) {
  const { chat } = p;
  const t = useStrings(strings);
  const [ref, measured] = useSizeClass<HTMLDivElement>('l');
  const size = p.size ?? measured;
  const { who, place, can, state } = chat;
  const said = SAID[state];
  const face = (px: 20 | 32, pose: Pose) => (chat.kind === 'bot' ? <Face kind="bot" name={who.sign ?? who.name} size={px === 32 ? 44 : px} {...pose} /> : <Face kind="agent" provider={who.provider} size={px} {...pose} />);
  const by = who.startedBy;
  const started = p.owner ?? (by && around((name) => t('chat.startedBy', { name }), <ThingLink kind="bot" name={by.name} href={by.href} sign={false} />));
  if (isSmall(size)) {
    const snap = snapshotOf({ talk: [], asks: [], queue: [], doing: null, edits: [], ...chat });
    const helpers = (chat.helpers ?? []).some((h) => h.state === 'working' || h.state === 'waiting');
    return (
      <div ref={ref} className={s.head} data-chat-head="narrow">
        <SlimHead
          // Its line has the state in words with its lamp: the face only dims where nothing can run.
          mark={face(20, { state: 'rest', ...(FACE[state].off ? { off: true } : {}) })} title={chat.title} naming={p.naming} meta={metaOf(chat)} snapshot={{ ...snap, facts: { ...snap.facts, children: helpers } }}
          state={state === 'failed' || state === 'off' ? state : undefined} stateWhy={chat.stateWhy} stateWord={chat.stateWord} owner={started} computerHref={place.computerHref} onChats={p.onChats} waiting={p.waiting ?? 0} doors={p.doors ?? []}
          bot={chat.kind === 'bot'} modelName={chat.model.label} onModel={has(can, 'switchModel') ? p.onModel : undefined} onDetails={p.onPanel} capability={p.capability} card={p.card} actions={<>{p.main}<QuestionsSlot />{p.menu}</>} end={p.end}
        />
      </div>
    );
  }
  const folder = has(can, 'folder') && place.folder ? place.folder : '';
  const folderName = HOME.test(folder) ? t('chat.home') : lastPart(folder);
  const name = <span className={s.headName} title={chat.title}>{chat.title}</span>;
  return (
    <div ref={ref} className={s.head} data-chat-head="wide">
      <NameMenuScope off={!!p.onSwitch}><header className={s.headIn}>
        <MarkOpens>{face(32, FACE[state])}</MarkOpens>
        <h2 className={s.headTitle}>
          {p.onSwitch ? <button type="button" className={s.headSwitch} aria-haspopup="dialog" onClick={p.onSwitch}>{name}<Icon name="chevron-down" size="sm" /></button> : <NameOpens>{name}</NameOpens>}
        </h2>
        {said && <span className={s.headState} data-quiet={said.lamp ? undefined : ''}>{said.lamp && <Lamp state={said.lamp} />}{chat.stateWord ?? t(said.word)}</span>}
        {p.capability && <span title={p.capability.text}><Tag>{p.capability.tag}</Tag></span>}
        <p className={s.headPlace}>
          {chat.stateWhy && <span className={s.headWhy} title={chat.stateWhy}>{chat.stateWhy}</span>}
          {folder && (p.folderHref ? <Link href={p.folderHref} variant="inline">{folderName}</Link> : <span title={folder}>{folderName}</span>)}
          {place.computer && <span className={s.headOn}>{around((computer) => t(folder ? 'chat.on' : 'chat.onAlone', { computer }), <ComputerLink name={place.computer} {...computerSelOf(place.computerHref)} underlined cut />)}</span>}
          {started && <span className={s.headBy}>{started}</span>}
        </p>
        {p.about && <div className={s.headAbout}>{p.about}</div>}
        <div className={s.headEnd}>
          {p.main}
          <QuestionsSlot />
          <ChatWidthButton />
          {p.onPanel && <IconButton data-details-toggle="" icon="panel-right" label={t('chat.panel')} pressed={p.panelOpen === true} onPress={() => p.onPanel?.(chat.edits?.length ? 'edits' : 'activity')} />}
          {p.menu}{p.end}
        </div>
      </header></NameMenuScope>
    </div>
  );
}
