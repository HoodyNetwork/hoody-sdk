// What a short form tells instead of asks. ShortSays: how a thing works, a few words each with its sign. ShortGroups: what it may, what it
// asks about first and what it is told never to do, each group on a ground of its own. ShortNamed: the name over a small choice (in a
// window's foot, on the edge of a question's box). ShortTold: among those choices something that is told, not chosen; a press leads to it.
import type { ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import s from './told.module.css';

export const ShortSays = ({ items }: { items: readonly { icon: IconName; text: string }[] }) => (
  <ul className={s.says}>{items.map((i) => <li key={i.text}><Icon name={i.icon} />{i.text}</li>)}</ul>
);

export interface ShortGroup {
  /** Its sign and that sign's color. */
  kind: 'may' | 'asks' | 'never';
  name: string;
  lines: readonly string[];
}

const SIGN: Record<ShortGroup['kind'], IconName> = { may: 'check-circle', asks: 'help', never: 'x' };

/** Beside each other, below each other on a phone. A group without lines is left out. Stands in a Disclosure. */
export const ShortGroups = ({ groups }: { groups: readonly ShortGroup[] }) => (
  <div className={s.groups}>
    {groups.filter((g) => g.lines.length > 0).map((g) => (
      <div key={g.kind} role="group" data-kind={g.kind} aria-label={g.name}>
        <b aria-hidden="true"><Icon name={SIGN[g.kind]} />{g.name}</b>
        <ul>{g.lines.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
    ))}
  </div>
);

/** The control says its name to a screen reader itself; here it is only drawn. */
export const ShortNamed = ({ name, children }: { name: string; children: ReactNode }) => <div className={s.named} data-short-named=""><span aria-hidden="true">{name}</span>{children}</div>;

export const ShortTold = ({ icon, label, onPress, children }: { icon: IconName; /** What it says and where a press leads. */ label: string; onPress: () => void; children: ReactNode }) => (
  <button type="button" className={s.told} aria-label={label} onClick={onPress}><Icon name={icon} />{children}</button>
);
