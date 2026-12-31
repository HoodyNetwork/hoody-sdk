// Home's "Start here" card: claim your server, open your computer, make your first Bot. One card with a picture for each step; the
// next one has the one button, a done step says what was done, a later one what it waits for. The words, the facts and the
// button come from useStart.ts. The terminal draws its own (StartHere.term.tsx).
import { Button, Heading, Icon, LinkButton, SignText, SrOnly, Widget, openOutside, useStrings, type MenuEntry } from '@kit';
import type { ReactElement } from 'react';
import homeStrings from '../strings.en.json';
import { Picture } from './Picture';
import strings from './start.strings.en.json';
import type { StartCard, StartItem } from './useStart';
import z from './steps.module.css';

export interface StartHereProps {
  card: StartCard;
  /** Hide it (Customize brings it back). Absent where Customize is not offered (the setup screen). */
  onHide?: () => void;
}

/** The step's buttons: the one that does it, and the computer's terminal beside it. */
function Foot({ item: { button: b, terminal } }: { item: StartItem }) {
  const t = useStrings(strings);
  if (!b && terminal === undefined) return null;
  const variant = b?.primary ? 'primary' : 'secondary';
  const named = b?.name !== undefined && b.name !== b.label ? { 'aria-label': b.name } : {};
  return (
    <span className={z.stepFoot}>
      {b?.claim
        ? <Button literal variant={variant} iconEnd={b.icon} busy={b.claim.busy} isDisabled={b.claim.isDisabled} onPress={b.claim.press}>{b.label}</Button>
        : b?.href !== undefined && <LinkButton literal variant={variant} iconEnd={b.icon} href={b.href} {...named}>{b.label}</LinkButton>}
      {terminal !== undefined && <Button variant="secondary" icon="terminal" onPress={() => { openOutside(terminal); }}>{t('computer.terminal')}</Button>}
    </span>
  );
}

export function StartHere({ card, onHide }: StartHereProps): ReactElement | null {
  const t = useStrings(strings);
  const home = useStrings(homeStrings);
  const menu: MenuEntry[] | undefined = onHide && [{ id: 'hide', label: t('hide'), icon: 'eye-off', onAction: onHide }];
  return (
    <Widget
      size="l"
      fit
      tall
      flush
      lead
      title={<SignText sign={{ pixel: 'bolt' }}>{t('title')}</SignText>}
      description={t('progress', { done: card.done, total: card.items.length })}
      menu={menu}
    >
      <ol className={z.steps} aria-label={t('title')}>
        {card.items.map((item, i) => (
          <li key={item.id} className={z.step} data-step={item.id} data-state={item.waits ? 'wait' : item.state} aria-current={item.waits || item.state === 'now' ? 'step' : undefined}>
            <span className={z.stand}><Picture name={item.id} /></span>
            <div className={z.words}>
              <span className={z.stepName}>
                <span className={z.stepNo}>{item.state === 'done' ? <Icon name="check" size="sm" /> : i + 1}</span>
                <span className={z.name}><Heading>{item.title}</Heading></span>
                {/* The tick says it to the eye only; a step that waits says so in its line. */}
                {item.state === 'done' && <SrOnly>{home('steps.status.done')}</SrOnly>}
              </span>
              {item.text && <span className={z.body}>{item.text}</span>}
              <Foot item={item} />
            </div>
          </li>
        ))}
      </ol>
    </Widget>
  );
}
