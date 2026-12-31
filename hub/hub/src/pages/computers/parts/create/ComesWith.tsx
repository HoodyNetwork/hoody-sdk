// What a new computer comes with, in the browser's window: one line at first sight, with the way to the window's second step
// (Places), where everything about the new computer that has a usual setting can be changed.
import { Button, PixelSign, useStrings } from '@kit';
import strings from '../../strings.en.json';
import s from './window.module.css';

/** The two kits and Hoody AI, each with its sign; one that was switched off says so. */
export function ComesWith({ kit, dev, ai, changed, onChange, isDisabled }: {
  kit: boolean;
  dev: boolean;
  ai: boolean;
  /** How many settings of the second step differ from the usual ones. */
  changed: number;
  onChange: () => void;
  isDisabled: boolean;
}) {
  const t = useStrings(strings);
  const all = [
    { sign: 'program', name: t('create.hoodyKit'), on: kit },
    { sign: 'terminal', name: t('create.devKit'), on: dev },
    { sign: 'ai', name: t('create.ai'), on: ai },
  ] as const;
  return (
    <section className={s.comes} aria-label={t('create.comesTitle')}>
      <h3>{t('create.comesTitle')}</h3>
      <ul>
        {all.map((x) => (
          <li key={x.sign} data-off={x.on ? undefined : ''}>
            <PixelSign name={x.sign} size={16} />
            {x.on ? x.name : t('create.comesOff', { name: x.name })}
          </li>
        ))}
      </ul>
      <div className={s.change} data-second-step="">
        {changed ? <span>{t('create.changed', { count: changed })}</span> : null}
        <Button size="sm" variant="secondary" aria-label={t('create.changeAll')} isDisabled={isDisabled} onPress={onChange}>{t('create.change')}</Button>
      </div>
    </section>
  );
}
