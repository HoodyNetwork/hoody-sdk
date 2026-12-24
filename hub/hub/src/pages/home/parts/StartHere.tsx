// Home's "Start here" card: claim your server, open your computer, make your first Bot. One card, the next step wide
// and with the one button; a done step says what was done, a later one what it waits for. The words, the facts and the
// button come from useStart.ts; the card and the steps are the kit's (Widget `lead`, Track `across`). The terminal draws
// the same (StartHere.term.tsx).
import { Button, LinkButton, Track, TrackStep, Widget, openOutside, useStrings, type MenuEntry, type TrackStepFoot } from '@kit';
import type { ReactElement } from 'react';
import strings from './start.strings.en.json';
import type { StartCard, StartItem } from './useStart';

export interface StartHereProps {
  card: StartCard;
  /** Hide it (Customize brings it back). Absent where Customize is not offered (the setup screen). */
  onHide?: () => void;
}

/** The step's buttons: the one that does it, and the computer's terminal beside it. */
function footOf({ button: b, terminal }: StartItem, t: ReturnType<typeof useStrings<typeof strings>>): TrackStepFoot | undefined {
  if (!b && terminal === undefined) return undefined;
  const variant = b?.primary ? 'primary' : 'secondary';
  const named = b?.name !== undefined && b.name !== b.label ? { 'aria-label': b.name } : {};
  return {
    primary: b?.claim
      ? <Button literal variant={variant} iconEnd={b.icon} busy={b.claim.busy} isDisabled={b.claim.isDisabled} onPress={b.claim.press}>{b.label}</Button>
      : b?.href !== undefined ? <LinkButton literal variant={variant} iconEnd={b.icon} href={b.href} {...named}>{b.label}</LinkButton> : undefined,
    secondary: terminal !== undefined ? <Button variant="secondary" icon="terminal" onPress={() => { openOutside(terminal); }}>{t('computer.terminal')}</Button> : undefined,
  };
}

export function StartHere({ card, onHide }: StartHereProps): ReactElement | null {
  const t = useStrings(strings);
  const menu: MenuEntry[] | undefined = onHide && [{ id: 'hide', label: t('hide'), icon: 'eye-off', onAction: onHide }];
  return (
    <Widget
      size="l"
      fit
      tall
      flush
      lead
      title={t('title')}
      description={t('progress', { done: card.done, total: card.items.length })}
      menu={menu}
    >
      <Track label={t('title')} across>
        {card.items.map((item) => (
          <TrackStep key={item.id} id={item.id} state={item.waits ? 'wait' : item.state} name={item.title} why={item.text || undefined} foot={footOf(item, t)} />
        ))}
      </Track>
    </Widget>
  );
}
