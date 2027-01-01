// A menu in named groups under a head that says whose it is: two columns where the window has room, one on a phone. The parts draw; which
// rows there are, their words and where they lead is their owner's (shell/account/PersonBody.tsx). It stands in the box of
// PersonButton.tsx. Web only: the terminal draws the same groups as a list (term/shell/Menus.tsx).
import type { ComponentProps, ReactNode } from 'react';
import { Header, type Key, Menu, MenuItem, MenuSection } from 'react-aria-components';
import { cx } from '../controls/Button';
import { Shortcut } from '../controls/Kbd';
import { Icon, type IconName } from '../icons';
import groupLook from '../overlays/groupHead.module.css';
import { LanguageFlag } from '../pickers/LanguageFlag';
import { PersonFace } from './PersonButton';
import { rowKeys } from './rowKeys';
import s from './GroupMenu.module.css';

/** Controls with triggers of their own, in a line under the menu: outside its keyboard collection. */
export const GroupMenuUnder = ({ children }: { children: ReactNode }) => <div className={s.parts}>{children}</div>;

/** Whose menu it is, on the ground of a window's head, with its planet. */
export function GroupMenuHead({ letters, name, children }: { letters: string; name: string; /** GroupMenuLine: what else is known, a line each. */ children?: ReactNode }) {
  return (
    <div className={s.head}>
      <span className={s.planet} aria-hidden="true" />
      <PersonFace letters={letters} large />
      <div className={s.who}>
        <strong className={s.name}>{name}</strong>
        {children}
      </div>
    </div>
  );
}
export const GroupMenuLine = ({ children }: { children: ReactNode }) => <span className={s.detail}>{children}</span>;

export function GroupMenu({ label, onAction, children }: { label: string; onAction: (id: Key) => void; children: ReactNode }) {
  return <div onKeyDownCapture={rowKeys}><Menu className={s.menu} aria-label={label} onAction={onAction}>{children}</Menu></div>;
}

export interface GroupMenuGroupProps {
  /** Seen over the rows; without it the group has only its `label`, for a screen reader. */
  title?: string;
  label?: string;
  /** `rows`: under each other. `pair`, `line`: across both columns, two or four beside each other. `foot`: as `pair`, the last line.
   *  `tiles`, `pictures`: three or four to choose from. */
  as?: 'rows' | 'pair' | 'line' | 'foot' | 'tiles' | 'pictures';
  /** The second column begins with it. */
  second?: boolean;
  /** Its last row is a button (`download`): on a phone that one keeps its words on one line, the row beside it gives way. */
  button?: boolean;
  /** One of the rows is chosen, or each is on or off. */
  choose?: 'one' | 'each';
  chosen?: Iterable<Key>;
  onChoose?: (chosen: ReadonlySet<Key>) => void;
  children: ReactNode;
}
export function GroupMenuGroup({ title, label, as = 'rows', second, button, choose, chosen, onChoose, children }: GroupMenuGroupProps) {
  return (
    <MenuSection className={cx(s[as], second && s.second, button && s.withButton)} {...(label ? { 'aria-label': label } : {})}
      {...(choose ? { selectionMode: choose === 'one' ? 'single' as const : 'multiple' as const, disallowEmptySelection: choose === 'one', selectedKeys: chosen ?? [] } : {})}
      onSelectionChange={(picked) => { if (picked !== 'all') onChoose?.(picked); }}>
      {title && <Header className={cx(groupLook.head, s.heading)}>{title}</Header>}
      {children}
    </MenuSection>
  );
}

export interface GroupMenuRowProps {
  id: string;
  icon?: IconName;
  /** A language's flag in the icon's place. */
  flag?: ComponentProps<typeof LanguageFlag>['mark'];
  label: string;
  /** What a screen reader hears in place of the label. */
  name?: string;
  href?: string;
  /** Opens a page outside the Hub, in a new tab. */
  out?: boolean;
  /** The press saves what `href` answers as a file of this name; drawn as a quiet button at the end of its line. */
  download?: string;
  /** What is chosen now; the row opens a window to change it. */
  value?: string;
  count?: string | null;
  shortcut?: string;
  isOn?: boolean;
  isDisabled?: boolean;
}
export function GroupMenuRow({ id, icon, flag, label, name, href, out, download, value, count, shortcut, isOn, isDisabled }: GroupMenuRowProps) {
  return (
    <MenuItem id={id} className={cx(s.item, download && s.save)} textValue={label} isDisabled={isDisabled ?? false} {...(name ? { 'aria-label': name } : {})} {...(href ? { href } : {})} {...(download ? { download } : {})} {...(out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {icon && <Icon name={icon} />}
      {flag && <span className={s.flag}><LanguageFlag mark={flag} /></span>}
      <span className={s.word}>{label}</span>
      {count && <span className={s.count}>{count}</span>}
      {shortcut && <Shortcut keys={shortcut} className={s.end} />}
      {isOn && <Icon name="check" size="sm" className={s.end} />}
      {out && <Icon name="external" size="sm" tone="muted" className={s.end} />}
      {value !== undefined && <><span className={s.value}>{value}</span><Icon name="chevron-right" size="sm" tone="muted" /></>}
    </MenuItem>
  );
}

/** One of three beside each other; a press leaves the menu open. */
export function GroupMenuTile({ id, icon, label }: { id: string; icon: IconName; label: string }) {
  return (
    <MenuItem id={id} className={cx(s.item, s.tile)} textValue={label} shouldCloseOnSelect={false}>
      <Icon name={icon} size="sm" />
      <span className={s.word}>{label}</span>
    </MenuItem>
  );
}

/** One of four small pictures; its name is seen while the pointer or the keys are on it. A press leaves the menu open. */
export function GroupMenuPicture({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    // The group knows that the pointer is on one of them: then only that one's name is seen, not that of the one with the focus.
    <MenuItem id={id} className={s.look} textValue={label} aria-label={label} shouldCloseOnSelect={false}
      onHoverStart={(e) => e.target.parentElement?.setAttribute('data-pointed', '')} onHoverEnd={(e) => e.target.parentElement?.removeAttribute('data-pointed')}>
      {children}
      <span className={s.lookName} aria-hidden="true">{label}</span>
    </MenuItem>
  );
}
