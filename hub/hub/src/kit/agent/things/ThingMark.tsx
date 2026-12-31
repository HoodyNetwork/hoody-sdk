// ThingMark: a name in an answer that is one of the chat's own things (things.pure.ts), pressable: a note or a file opens beside the chat,
// a computer or a program on its page. It only ever opens. What it leads to comes from the thing, never from the answer's words, and
// stands in its card on hover and focus. ThingRows: the notes this answer's own work changed, by name, in the card under it.
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { useButton } from 'react-aria';
import { hostEnv } from '@core';
import { Button, cx } from '../../controls/Button';
import { TextButton } from '../../controls/Link';
import { HoverCard, HoverCardBody } from '../../overlays/HoverCard';
import { ActionMenu, type MenuAction } from '../../overlays/Overlays';
import { PixelSign } from '../../PixelSign';
import { useStrings } from '../../strings';
import { useLinkHost } from '../linkHost';
import { clean, scrubSecrets } from '../code';
import type { Thing, Touched } from './things.pure';
import { opens, openThing } from './Things';
import strings from './things.strings.en.json';
import talk from '../Conversation.module.css';
import s from './things.module.css';

/** The Hub's own address of a thing's page. */
export const addressOf = (x: Thing): string => `${hostEnv().pageAddress?.origin ?? ''}/auth/home#${x.page}`;

export function ThingMark({ thing: x, children }: { thing: Thing; children: ReactNode }) {
  const t = useStrings(strings);
  const host = useLinkHost();
  if (!opens(x, host)) return <>{children}</>;
  const beside = (x.kind === 'note' || x.kind === 'file') && !!host.beside;
  return (
    <HoverCard over under card={() => (
      <HoverCardBody
        title={x.name}
        facts={[
          { label: t('thing.what'), value: t(`thing.kind.${x.kind}`) },
          x.kind === 'computer' || !x.computer.name ? null : { label: t('thing.on'), value: x.computer.name },
          { label: t('thing.press'), value: t(beside ? 'thing.pressBeside' : 'thing.pressPage') },
        ]}
      />
    )}>
      <NameButton label={t('thing.open', { name: x.name })} onPress={() => openThing(x, host)}>{children}</NameButton>
    </HoverCard>
  );
}

/** A button that breaks over two lines like the words it stands for, so nothing moves when it takes their place. A browser never breaks a
 *  <button>: this is a <span> with a button's role, focus and keys. */
function NameButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const at = useRef<HTMLSpanElement>(null);
  const { buttonProps } = useButton({ elementType: 'span', 'aria-label': label, onPress }, at);
  return <span {...buttonProps} ref={at} className={s.name} data-literal="">{children}</span>;
}

/** One changed note: what was added, Open, and the rest behind the dots. */
function ThingRow({ thing: x, lines }: Touched) {
  const t = useStrings(strings);
  const host = useLinkHost();
  const [shown, setShown] = useState(false);
  const added = `+${lines.length}`;
  if (!opens(x, host)) return null;
  const items: MenuAction[] = [
    { id: 'page', label: t('thing.page'), icon: 'external', onAction: () => host.openHub(x.page) },
    { id: 'copy', label: t('thing.copy'), icon: 'link', copy: addressOf(x), onAction: () => undefined },
  ];
  return (
    <div className={cx(talk.resultPart, s.row)} data-thing-row="">
      <PixelSign name="book" size={18} />
      <span className={s.thing}><bdi translate="no">{x.name}</bdi>{lines.length > 0 && <span className={s.count}>{added}</span>}</span>
      <span className={s.acts}>
        {lines.length > 0 && <TextButton aria-expanded={shown} onPress={() => setShown(!shown)}>{t(shown ? 'thing.what.hide' : 'thing.what.show')}</TextButton>}
        <Button size="sm" variant="secondary" aria-label={t('thing.open', { name: x.name })} onPress={() => openThing(x, host)}>{t('thing.openWord')}</Button>
        <ActionMenu items={items} label={t('thing.more', { name: x.name })} size="sm" />
      </span>
      {shown && <ul className={s.lines} aria-label={t('thing.added', { name: x.name })}>{lines.map((y, i) => <li key={i}><bdi>{clean(scrubSecrets(y), 300).text}</bdi></li>)}</ul>}
    </div>
  );
}

/** The room of `count` rows, for an answer far from the screen: one empty element each, as a long chat has hundreds. `box`: the first. */
export function ThingRoom({ count, box }: { count: number; box: Ref<HTMLDivElement> }) {
  return <>{Array.from({ length: count }, (_, i) => <div key={i} ref={i === 0 ? box : undefined} className={cx(talk.resultPart, s.row, s.room)} data-thing-room="" />)}</>;
}

/** `waiting`: so many more notes were changed whose name is not known. Each has its row, in a named row's own boxes, so nothing moves when
 *  the name comes. After a moment it says that a note was changed, and that stays when no name comes. */
export function ThingRows({ touched, waiting = 0 }: { touched: readonly Touched[]; waiting?: number }) {
  const t = useStrings(strings);
  return (
    <>
      {touched.map((x) => <ThingRow key={x.thing.key} {...x} />)}
      {Array.from({ length: waiting }, (_, i) => <div key={i} className={cx(talk.resultPart, s.row)} data-thing-waits=""><span className={cx(s.thing, s.nameless)}>{t('thing.nameless')}</span><span className={s.acts} /></div>)}
    </>
  );
}
