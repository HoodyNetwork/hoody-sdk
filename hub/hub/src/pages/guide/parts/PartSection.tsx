// A part of the reference on the web: one area with its sign, name and one sentence, its links in the head.
import { Button, Link, LinkButton, StateBody, type AnyAction, type SectionActions, type SectionState } from '@kit';
import type { ReactNode } from 'react';
import { Area } from '../../../kit/look';
import type { SectionId } from '../logic';
import { PART_SIGN, type PartId } from './parts';
import s from './start.module.css';

export interface PartSectionProps {
  id: SectionId;
  title: string;
  lede?: string;
  /** The part's own links, in its head: the page it is about, its docs. */
  actions?: SectionActions;
  /** Its data state (loading / notHere / readFailed); ready without one. */
  state?: SectionState;
  /** One closing line under the body. */
  note?: string;
  children?: ReactNode;
}

function HeadLink({ action: a }: { action: AnyAction }) {
  if (!('href' in a)) return <Button size="sm" onPress={a.onPress}>{a.label}</Button>;
  return a.href.startsWith('https:') ? <Link href={a.href} variant="nav" iconEnd="external">{a.label}</Link> : <LinkButton size="sm" href={a.href}>{a.label}</LinkButton>;
}

export default function PartSection({ id, title, lede, actions, state, note, children }: PartSectionProps) {
  const heads = actions?.secondary ?? [];
  return (
    <Area
      id={`guide-${id}`}
      sign={PART_SIGN[id as PartId]}
      title={title}
      note={lede}
      action={heads.length > 0 ? <>{heads.map((a) => <HeadLink key={a.id} action={a} />)}</> : undefined}
      foot={note}
    >
      <div className={s.partBody}>
        <StateBody state={state} primary={undefined}>{children}</StateBody>
      </div>
    </Area>
  );
}
