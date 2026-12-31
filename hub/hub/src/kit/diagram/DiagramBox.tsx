// One box of a Diagram. A head on a ground of its own, in the quiet colour of its state (the state's words and sign stand there too,
// never the colour alone), then what it wants or does, and at the foot, set off from that, its last message. What the box has no room
// for stands on the card that comes when the pointer rests on its name. A press anywhere opens it.
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { When } from '../data/When';
import { Icon } from '../icons';
import { HoverCard } from '../overlays/HoverCard';
import type { DiagramGroup } from './layout';
import s from './DiagramBox.module.css';

export interface DiagramMessage {
  /** Who spoke, a small sign. */
  sign: ReactNode;
  /** "Last message". */
  label: string;
  /** Its words; `none` stands there when it has none. */
  words: string;
  none: string;
  /** When it was said; '' where that is not known. */
  at?: string;
}

export interface DiagramBoxProps {
  /** Where it stands for the person; 'failed' draws its last run as failed. */
  group: DiagramGroup | 'failed';
  /** The box all others hang on: its name is larger and its sign has no frame. */
  root?: boolean;
  sign: ReactNode;
  name: string;
  /** What a press on it does, in words ("Open the chat of Chief"). */
  openLabel: string;
  /** Its own address, for a new tab; without it a press only calls onOpen. */
  href?: string;
  onOpen: () => void;
  /** Its state in words, and since when. */
  state: string;
  at?: string;
  /** What the card on its name says (with an address); null: no card now. */
  card?: (() => ReactNode) | null;
  /** The request it waits with, answered in place. */
  answer?: ReactNode;
  /** The command or question it waits with, on one line. */
  wants?: string;
  /** What it does right now, and the step it is on. */
  doing?: string;
  steps?: { at: number; of: number; label: string } | null;
  /** The button that opens the request here, with a quiet word before it ("2 more requests"). */
  ask?: { label: string; more?: string; onPress: () => void } | null;
  message?: DiagramMessage | null;
  /** The quiet button that writes to it. */
  reply?: { label: string; onPress: () => void } | null;
}

/** A press that opens in place: the main button with no key that asks the browser for a new tab or window. */
const plain = (e: MouseEvent): boolean => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
/** Up to this many steps are drawn one by one; the words say every count. */
const STEPS = 12;
/** A request that opens within this time of the press on Answer was opened by it. */
const PRESS_MS = 1500;

export function DiagramBox({ group, root = false, sign, name, openLabel, href, onOpen, state, at, card = null, answer, wants, doing, steps, ask, message, reply }: DiagramBoxProps) {
  const press = (e: MouseEvent): void => {
    if (!plain(e)) return;
    e.preventDefault();
    onOpen();
  };
  const answering = Boolean(answer);
  // The request opened by the box's own button takes the keyboard, which stood on that button; one that opened by itself does not.
  // A press that opened something else instead (the task) counts no more a moment later.
  const pressed = useRef(-Infinity);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (answering && performance.now() - pressed.current < PRESS_MS) place.current?.focus({ preventScroll: true });
    pressed.current = -Infinity;
  }, [answering]);
  const write = reply && <span className={s.quiet}><Button size="sm" onPress={reply.onPress}>{reply.label}</Button></span>;
  return (
    <article className={s.box} data-root={root ? '' : undefined} data-group={group} data-answering={answering ? '' : undefined}>
      <header className={s.head}>
        <span className={s.tile}>{sign}</span>
        <span className={s.names}>
          {href === undefined
            ? <button type="button" className={s.name} aria-label={openLabel} onClick={onOpen}><bdi>{name}</bdi></button>
            : <HoverCard over card={card}><a className={s.name} dir="auto" href={href} aria-label={openLabel} onClick={press}>{name}</a></HoverCard>}
          <span className={s.state}>{state}{doing && <span className={s.now}><bdi>{doing}</bdi></span>}{at && <span className={s.when}><When at={at} /></span>}</span>
        </span>
      </header>
      {/* A press on the rest of the box opens it too; the card of the name comes over the head alone, never over what is read here. */}
      {href !== undefined && !answering && <a className={s.cover} href={href} aria-hidden="true" tabIndex={-1} onClick={press}><span>{name}</span></a>}
      {(answering || wants || doing || ask) && (
        <div className={s.body}>
          {!message && write}
          {answering ? <div ref={place} className={s.answer} role="group" aria-label={name} tabIndex={-1}>{answer}</div> : (
            <>
              {wants && <code className={s.wants} dir="ltr">{wants}</code>}
              {doing && (
                <div className={s.doing}>
                  <Icon name="clock" size="sm" /><span><bdi>{doing}</bdi></span>
                  {steps && (
                    <span className={s.steps} role="img" aria-label={steps.label}>
                      {steps.of <= STEPS && Array.from({ length: steps.of }, (_, i) => <i key={i} data-on={i + 1 < steps.at ? 'past' : i + 1 === steps.at ? 'now' : undefined} />)}
                    </span>
                  )}
                </div>
              )}
              {ask && (
                <div className={s.acts}>
                  {ask.more && <span className={s.more}>{ask.more}</span>}
                  <Button variant="primary" onPress={() => { pressed.current = performance.now(); ask.onPress(); }}>{ask.label}</Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {message && (
        <div className={s.message}>
          {write}
          <span className={s.label}>{message.sign}{message.label}{message.at && message.words && <span className={s.when}><When at={message.at} /></span>}</span>
          <p className={s.line} data-none={message.words ? undefined : ''}>{message.words ? <bdi>{message.words}</bdi> : message.none}</p>
        </div>
      )}
    </article>
  );
}
