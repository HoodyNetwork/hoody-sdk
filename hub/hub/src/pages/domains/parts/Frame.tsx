// The frame of the page's other screens (find, prices, contacts, free addresses): its own name in the head, the other
// screens behind the three dots, then the notices, then the screen itself. A terminal keeps the kit's table page.
import { ActionMenu, Button, PixelSign, TablePage, Tabs, useStrings, type DetailTab, type FaqItem, type IconName, type PixelSignName } from '@kit';
import { hostEnv } from '@core';
import { Area, LookPage, PageLead, Surface as LookSurface } from '@kit/look';
import type { ReactNode } from 'react';
import type { useViews } from './common';
import strings from '../strings.en.json';
import s from './Frame.module.css';
import { Questions } from './List';

/** A screen's section as an area of the page; bare in a terminal. `flush`: a table that reaches the card's edges. */
export function Surface({ title, sign, flush = false, note, action, children }: { title: string; sign: PixelSignName; flush?: boolean; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return hostEnv().browserPage === true ? <Area title={title} sign={sign} flush={flush} note={note} action={action}>{children}</Area> : <>{children}</>;
}

/** A section with a title and buttons of its own, in a card: its title, search and rows start on one line, the title on the
 *  shade every card's title has (data-own-title, kit/pro/pro.css). Bare in a terminal. */
export function Card({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <div data-own-title="first"><LookSurface className={s.card}>{children}</LookSurface></div> : <>{children}</>;
}

/** The title of such a section with its sign before it, for AnatomySection's `signed`. A terminal has the words alone. */
export const signedTitle = (sign: PixelSignName, title: string): ReactNode =>
  hostEnv().browserPage === true ? <span className={s.signed}><PixelSign name={sign} size={20} />{title}</span> : undefined;

/** The page's one list: the page's title is its title, so the card has no head. Bare in a terminal. */
export function ListCard({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <LookSurface className={s.list}>{children}</LookSurface> : <>{children}</>;
}

export interface FrameProps {
  title: string;
  why?: string;
  views: ReturnType<typeof useViews>;
  primary?: { label: string; icon: IconName; onPress: () => void; isDisabled?: boolean; disabledReason?: string | undefined } | undefined;
  /** Facts that stand above the table. */
  stats?: ReactNode;
  notice?: ReactNode;
  /** The screen's own questions, before the page's behind the "?". A terminal shows none here. */
  questions?: readonly FaqItem[];
  children: ReactNode;
}

export function Frame({ title, why, views, primary, stats, notice, questions, children }: FrameProps) {
  const t = useStrings(strings);
  if (hostEnv().browserPage !== true) {
    return <TablePage header={{ title, appearance: 'display', ...(why && { subtitle: why }), primary }} views={views} stats={stats} notice={notice}>{children}</TablePage>;
  }
  return (
    <LookPage>
      <PageLead
        scene="domains"
        title={views.items.find((v) => v.id === views.value)?.label ?? title}
        {...(why && { why })}
        short={primary?.icon === 'plus' ? t('short.new') : undefined}
        action={primary && (
          <Button variant="primary" icon={primary.icon} chip={primary.icon === 'plus'} onPress={primary.onPress} isDisabled={primary.isDisabled} disabledReason={primary.disabledReason}>{primary.label}</Button>
        )}
        more={<><Questions first={questions} /><ActionMenu items={views.items.filter((v) => v.id !== views.value && v.id !== 'prices').map((v) => ({ id: v.id, label: v.label, onAction: () => views.onChange(v.id) }))} /></>}
      />
      {notice}
      {stats}
      {children}
    </LookPage>
  );
}

/** The strip of a domain's own page, with what each tab shows (the open one is in the address). */
export function PartsOfOne({ label, tabs, className }: { label: string; tabs: readonly DetailTab[]; className?: string | undefined }) {
  return <Tabs onPage label={label} items={tabs} param="tab" shown={5} panelClassName={className} />;
}
