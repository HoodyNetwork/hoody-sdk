// A made-up question that can be answered, for a page that has nothing to show yet: who asks, a drawing of what it is about, the
// question and its answers. The caller changes the drawing with each answer, and an answer can be given again. It knows no data and
// sends nothing; the caller gives all words, and `badge` always says that it is an example.
import type { ReactNode } from 'react';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Tag } from '../data/Display';
import { SignText } from '../data/SignText';
import { Heading } from '../layouts/anatomy/Heading';
import s from './TryCard.module.css';

export interface TryCardProps<Id extends string> {
  /** Names the card for a screen reader. */
  label: string;
  /** The name of the Bot that asks. */
  name: string;
  /** Says that it is an example. */
  badge: string;
  title: string;
  /** The answers. */
  options: readonly { id: Id; label: string }[];
  chosen: Id | null;
  onChoose: (id: Id) => void;
  /** What happens now, read aloud when it changes. */
  status: string;
  /** The way to the other question, once there is one. */
  move?: { label: string; onPress: () => void } | undefined;
  /** The drawing: what the answers change. */
  children: ReactNode;
}

export function TryCard<Id extends string>({ label, name, badge, title, options, chosen, onChoose, status, move, children }: TryCardProps<Id>) {
  return (
    <div className={s.card} role="group" aria-label={label} data-try-card={chosen ?? ''}>
      <div className={s.who}>
        <span className={s.name} data-literal=""><SignText cut sign={{ bot: name }}>{name}</SignText></span>
        <Tag>{badge}</Tag>
      </div>
      {children}
      <Heading>{title}</Heading>
      <div className={s.answers} role="group" aria-label={title}>
        {options.map((a) => <Button key={a.id} literal variant="bubble" className={s.choice} pressed={chosen === a.id} onPress={() => onChoose(a.id)}>{a.label}</Button>)}
      </div>
      <div className={s.foot}>
        <p className={s.says} role="status">{status}</p>
        {/* One button for both ways: the keyboard stays on it when the question changes. */}
        {move && <TextButton literal onPress={move.onPress}>{move.label}</TextButton>}
      </div>
    </div>
  );
}

/** Nothing is here yet: what is so with the one way on (WithExampleHead), the card (WithExampleCard), and what else there is
 *  (WithExampleMore). All of it begins at the top; with room the card is beside the rest. `flush`: its place has an edge already. */
export function WithExample({ flush = false, children }: { flush?: boolean; children: ReactNode }) {
  return (
    <div className={s.room}>
      <div className={s.empty} data-flush={flush || undefined} data-with-example="">
        <div className={s.columns}>{children}</div>
      </div>
    </div>
  );
}

/** `back`: the way back, above the title. `hint`: a second line. The children are the way on. */
export function WithExampleHead({ title, body, hint, back, children }: { title: string; body: string; hint?: string | undefined; back?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.head}>
      {back && <div className={s.back}>{back}</div>}
      <Heading>{title}</Heading>
      <p>{body}</p>
      {hint && <p>{hint}</p>}
      {children && <div className={s.action}>{children}</div>}
    </div>
  );
}

export function WithExampleCard({ children }: { children: ReactNode }) {
  return <div className={s.side}>{children}</div>;
}

export function WithExampleMore({ children }: { children: ReactNode }) {
  return <div className={s.more}>{children}</div>;
}

/** A press that opens the example right under it. */
export function ExampleBelow({ children }: { children: ReactNode }) {
  return <div className={s.see}>{children}</div>;
}
