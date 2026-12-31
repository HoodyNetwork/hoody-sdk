// One part of a domain's own page: on the web a framed card with its head (sign, title, its quiet buttons), a sentence under
// it, and what has to be said first; in a terminal the kit's section. `id` is where a jump lands, on both.
import { AnatomySection, Button, SettingGroup, SettingRow, Stack, SubSection, type AnyAction, type PixelSignName, type SectionActions } from '@kit';
import { hostEnv } from '@core';
import { Area } from '@kit/look';
import type { ReactNode } from 'react';
import one from './PointLine.module.css';

export interface PartProps {
  id: string;
  title: string;
  sign: PixelSignName;
  description?: ReactNode;
  actions?: SectionActions | undefined;
  /** Said before the content. */
  notices?: ReactNode;
  children: ReactNode;
}

function Press({ a }: { a: AnyAction }) {
  if ('href' in a) return null;
  return <Button size="sm" chip={false} icon={a.icon} busy={a.busy} isDisabled={a.disabledReason !== undefined} disabledReason={a.disabledReason} onPress={a.onPress}>{a.label}</Button>;
}

/** The cards of one tab below each other, in a width one can read. A terminal has them as they are. */
export function Parts({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <div className={one.page}>{children}</div> : <>{children}</>;
}

/** One setting: on the web a card of its own (its name is the head, its help the sentence, its button beside the head); in a
 *  terminal the kit's row. */
export function SettingPart({ id, title, sign, label, help, action, children }: { id: string; title: string; sign: PixelSignName; label: string; help: string; action?: ReactNode; children: ReactNode }) {
  if (hostEnv().browserPage === true) return <Area id={id} title={title} sign={sign} note={help} action={action}>{children}</Area>;
  return <SettingGroup label={title}><SettingRow label={label} help={help} actions={action}>{children}</SettingRow></SettingGroup>;
}

/** The same card for a part inside a tab that has a section of its own already: a terminal keeps its smaller heading. */
export function InnerPart({ id, title, sign, description, actions, children }: Omit<PartProps, 'notices'>) {
  if (hostEnv().browserPage === true) return <Part id={id} title={title} sign={sign} description={description} actions={actions}>{children}</Part>;
  return <SubSection title={title} state={{ kind: 'ready' }} description={description as string | undefined} actions={actions}>{children}</SubSection>;
}

export function Part({ id, title, sign, description, actions, notices, children }: PartProps) {
  if (hostEnv().browserPage !== true) {
    return <AnatomySection id={id} title={title} state={{ kind: 'ready' }} description={description as string | undefined} actions={actions} notices={notices}>{children}</AnatomySection>;
  }
  return (
    <Area id={id} title={title} sign={sign} note={description} action={actions?.secondary?.length ? <>{actions.secondary.map((a) => <Press key={a.id} a={a} />)}</> : undefined}>
      <Stack gap={4}>{notices}{children}</Stack>
    </Area>
  );
}
