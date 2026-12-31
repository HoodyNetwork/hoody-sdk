// What one can do with the things of a page: a heading and up to four of them side by side, each an icon, a name and one line. The icon
// is plain, in the colour of the text, and as tall as the name with the line under it. Nothing here is pressed but the x.
//   over a list        in a card, small; `onHide` takes it away (the page keeps that, and says the same behind its "?"). On a phone the
//                      names alone: the list stays in sight
//   `large`            on a page without anything yet, under its first button, without a card and without an x
import { IconButton } from '../controls/Button';
import { Icon, type IconName } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import s from './canDo.module.css';

export interface CanDoItem {
  id: string;
  icon: IconName;
  /** Two to four words. */
  name: string;
  /** One line. */
  line: string;
}

export interface CanDoProps {
  title: string;
  items: readonly CanDoItem[];
  large?: boolean;
  hideLabel?: string;
  onHide?: () => void;
}

export function CanDo({ title, items, large = false, hideLabel, onHide }: CanDoProps) {
  return (
    <div role="group" className={s.intro} data-large={large ? '' : undefined} aria-label={title}>
      <div className={s.title} data-card-title={large ? undefined : ''}><Heading>{title}</Heading></div>
      {hideLabel && onHide && <span className={s.close}><IconButton variant="ghost" size="sm" icon="x" label={hideLabel} onPress={onHide} /></span>}
      <ul className={s.things}>
        {items.map((x) => (
          <li key={x.id} className={s.thing}>
            <Icon name={x.icon} size="lg" className={s.sign} />
            <span className={s.words}>
              <span className={s.name}>{x.name}</span>
              <span className={s.line}>{x.line}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
