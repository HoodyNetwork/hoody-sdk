// The width of a chat: both edges of its column can be dragged, and a button takes the whole width. A page puts ChatEdges over exactly the
// room the column may take, inside the box that holds the whole chat (`data-chat-room`: its head, its messages, its message box). The
// button stands anywhere in that box, in every chat's head (ChatHead.tsx).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cx, IconButton } from '../../controls/Button';
import { PaneSeparator, useElementWidth } from '../../layouts/PaneSeparator';
import { useStrings } from '../../strings';
import strings from '../chat.strings.en.json';
import { CHAT_FULL, CHAT_MIN, CHAT_NORMAL, setChatWidth, useChatWidth } from './chatWidth';
import { holdPlace, scrollerIn } from './holdPlace';
import s from './chatWidth.module.css';

/** Less than this is no gain anybody sees. */
const GAIN = 24;
const chatOf = (el: HTMLElement | null) => el?.closest<HTMLElement>('[data-chat-room]') ?? null;

interface Room { readonly room: number; readonly normal: number }
/** The room of each chat on the page, told by its edges to its button: the two are drawn apart, and either may come first. */
const rooms = new Map<Element, Room>();
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());

export interface ChatEdgesProps {
  /** Places the box over the room the column may take: its width is that room. */
  className?: string;
  /** The page's own normal width, where it is not the chat's. */
  normal?: number;
}

export function ChatEdges({ className, normal = CHAT_NORMAL }: ChatEdgesProps) {
  const t = useStrings(strings);
  const chosen = useChatWidth();
  const ref = useRef<HTMLDivElement>(null);
  const room = useElementWidth(ref, true) ?? 0;
  useLayoutEffect(() => {
    const chat = chatOf(ref.current);
    if (!chat) return undefined;
    rooms.set(chat, { room, normal });
    tell();
    return () => { rooms.delete(chat); tell(); };
  }, [room, normal]);
  const held = useRef<(() => void) | null>(null);
  const onDrag = useCallback((on: boolean) => { held.current = on ? holdPlace(scrollerIn(chatOf(ref.current))) : null; }, []);
  const change = useCallback((w: number) => {
    const back = held.current ?? holdPlace(scrollerIn(chatOf(ref.current)));
    setChatWidth(w === normal ? 0 : w);
    back();
  }, [normal]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // A drag selects no text. (The press itself is a pointer event, so nothing is lost with this one.)
    const still = (e: MouseEvent) => e.preventDefault();
    // The wheel over an edge moves the messages, as beside it.
    const wheel = (e: WheelEvent) => {
      const sc = scrollerIn(chatOf(el));
      if (sc && !e.ctrlKey) sc.scrollTop += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? sc.clientHeight : 1);
    };
    el.addEventListener('mousedown', still);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => { el.removeEventListener('mousedown', still); el.removeEventListener('wheel', wheel); };
  }, []);
  const edge = { value: Math.min(chosen || normal, room), range: { min: CHAT_MIN, max: room, def: normal }, onChange: change, onDrag, gain: 2 as const, label: t('width.edge') };
  return (
    <div ref={ref} className={cx(s.edges, className)} style={{ '--column': `${chosen || normal}px` } as CSSProperties} data-chat-edges="">
      {/* No room to choose from: nothing to drag. */}
      {room > CHAT_MIN + GAIN && (
        <>
          <PaneSeparator {...edge} dir={-1} className={s.start} mirror />
          <PaneSeparator {...edge} dir={1} className={s.end} />
        </>
      )}
    </div>
  );
}

const NONE: Room = { room: 0, normal: CHAT_NORMAL };

/** Takes the whole width and gives it back. Not there while the chat has no more room than its normal width. */
export function ChatWidthButton({ className }: { className?: string }) {
  const t = useStrings(strings);
  const chosen = useChatWidth();
  const ref = useRef<HTMLSpanElement>(null);
  const [{ room, normal }, setHas] = useState(NONE);
  useLayoutEffect(() => {
    const read = () => { const chat = chatOf(ref.current); setHas((chat && rooms.get(chat)) ?? NONE); };
    read();
    heard.add(read);
    return () => { heard.delete(read); };
  }, []);
  const full = (chosen || normal) >= room;
  const press = () => {
    const back = holdPlace(scrollerIn(chatOf(ref.current)));
    setChatWidth(full ? 0 : CHAT_FULL);
    back();
  };
  return (
    <span ref={ref} className={cx(s.button, className)}>
      {room > normal + GAIN && <IconButton icon={full ? 'minimize' : 'maximize'} label={t('width.full')} tooltip={t(full ? 'width.normal' : 'width.full')} pressed={full} onPress={press} />}
    </span>
  );
}
