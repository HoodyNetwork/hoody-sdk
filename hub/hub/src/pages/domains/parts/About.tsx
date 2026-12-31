// One part of "About this name" (renewal, owner, privacy, registration, nameservers). On the web it is one row: what it is
// and how it stands, its one button, and the details with everything rarer behind the three dots. A terminal keeps the
// part's own title with its facts under it.
import { ActionMenu, Button, Dialog, Facts, LinkButton, SubSection, useContainerNarrow, useGo, useStrings, type AnyAction, type MenuList, type PixelSignName, type SectionActions } from '@kit';
import { hostEnv } from '@core';
import { ThingRow } from '@kit/look';
import { useState, type ComponentProps, type ReactNode } from 'react';
import strings from '../strings.en.json';
import s from './About.module.css';

export interface AboutProps {
  sign: PixelSignName;
  title: string;
  /** How it stands, in a few words. */
  line: ReactNode;
  /** Said after the line on the web: why something can't be done here now. */
  why?: string | undefined;
  /** Said under the title in a terminal, and over the details on the web. */
  description?: string | undefined;
  actions?: SectionActions | undefined;
  facts: ComponentProps<typeof Facts>['items'];
  /** Bands that must be seen, and the part's windows. */
  children?: ReactNode;
}

function Press({ a }: { a: AnyAction }) {
  if ('href' in a) return <LinkButton size="sm" href={a.href}>{a.label}</LinkButton>;
  return <Button size="sm" chip={false} busy={a.busy} isDisabled={a.disabledReason !== undefined} disabledReason={a.disabledReason} onPress={a.onPress}>{a.label}</Button>;
}

export function About({ sign, title, line, why, description, actions, facts, children }: AboutProps) {
  const t = useStrings(strings);
  const go = useGo();
  const phone = useContainerNarrow(520);
  const [open, setOpen] = useState(false);
  if (hostEnv().browserPage !== true) {
    return (
      <SubSection title={title} state={{ kind: 'ready' }} description={description} actions={actions}>
        {children}
        {facts.length > 0 ? <Facts layout="spec" label={title} items={facts} /> : null}
      </SubSection>
    );
  }
  const all: readonly AnyAction[] = [...(actions?.primary ? [actions.primary] : []), ...(actions?.secondary ?? [])];
  // On a phone the row keeps its room for what it says: its button is the first entry behind the dots.
  const shown = phone ? [] : all;
  const menu: MenuList = [
    ...(phone ? all.map((a) => ({
      id: a.id, label: a.label, icon: a.icon ?? ('pen' as const), opens: true,
      ...('href' in a ? { onAction: () => go(a.href) } : { isDisabled: a.disabledReason !== undefined || a.busy === true, disabledReason: a.disabledReason, onAction: a.onPress }),
    })) : []),
    ...(facts.length > 0 ? [{ id: 'details', label: t('about.details'), icon: 'info' as const, opens: true, onAction: () => setOpen(true) }] : []),
    ...(actions?.menu ?? []),
  ];
  return (
    <>
      <ThingRow
        sign={sign}
        name={title}
        line={<><span className={s.line}>{line}</span>{why ? <span className={s.why}>{why}</span> : null}</>}
        actions={<>
          {shown.map((a) => <Press key={a.id} a={a} />)}
          {menu.length > 0 ? <ActionMenu label={t('about.more', { part: title })} about={{ sign, name: title }} items={menu} /> : <span className={s.none} aria-hidden="true" />}
        </>}
      />
      {/* The bands are hidden rows only while there are none (:empty). */}
      <li className={s.under}>{children}</li>
      {open ? (
        <Dialog isOpen onOpenChange={setOpen} size="lg" title={title} body={why ? undefined : description}>
          <Facts layout="spec" columns={1} label={title} items={facts} />
        </Dialog>
      ) : null}
    </>
  );
}
