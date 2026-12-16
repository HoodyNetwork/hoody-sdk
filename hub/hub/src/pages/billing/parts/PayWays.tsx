import { ChoiceCards, RowNote, useStrings, type ChoiceCard } from '@kit';
import type { TopUpMethod } from '../types';
import type { T } from './Bits';
import strings from './Funds.strings.en.json';
import { payMethods } from './payMethods';
import s from './Funds.module.css';

type Method = TopUpMethod['key'];

interface WaysProps {
  t: T;
  methods: readonly TopUpMethod[];
  value: Method;
  onChange: (method: Method) => void;
  locked: boolean;
}

/**
 * Brand marks for one payment provider: shown as information inside its card, never as buttons, because the buyer picks
 * the card, Alipay or coin on the provider's own page.
 */
function BrandMarks({ kind, label }: { kind: Method; label: string }) {
  const f = useStrings(strings);
  const list = payMethods[kind];
  return (
    <div
      className={s.marks}
      data-kind={kind}
      role="img"
      aria-label={f('accepts', { route: label, list: list.map((m) => m.label).join(', ') })}
    >
      {list.map((item) => {
        const Mark = 'mark' in item ? item.mark : undefined;
        return (
          <span key={item.id} className={s.method} aria-hidden="true">
            <span className={s.face}>
              {Mark ? <Mark /> : <bdi className={s.chipWord}>{item.label}</bdi>}
              {kind === 'crypto' && (
                <>
                  <bdi className={s.coinName}>{item.label}</bdi>
                  <bdi className={s.ticker}>{item.id.toUpperCase()}</bdi>
                </>
              )}
            </span>
          </span>
        );
      })}
      {kind === 'crypto' && <span className={s.more} aria-hidden="true">{f('moreCoins')}</span>}
    </div>
  );
}

/**
 * The payment provider selector (card or crypto): two ChoiceCards holding each provider's accepted marks and handoff
 * line inside the selected card, or a single clean summary card when only one provider is enabled.
 */
export function PayWays({ t, methods, value, onChange, locked }: WaysProps) {
  const f = useStrings(strings);
  const single = methods.length === 1;
  if (single) {
    const only = methods[0]!;
    const label = only.key === 'card' ? f('cards') : t('top.crypto');
    const payPage = f(only.key === 'card' ? 'cardPage' : 'cryptoPage');
    return (
      <div className={s.ways}>
        <div className={s.singleCard}>
          <div className={s.singleHead}>
            <bdi className={s.singleName}>{label}</bdi>
            <RowNote>{payPage}</RowNote>
          </div>
          <BrandMarks kind={only.key} label={label} />
          <RowNote>{f(only.key === 'crypto' ? 'coinOptions' : 'cardOptions')}</RowNote>
        </div>
      </div>
    );
  }
  const options: ChoiceCard<Method>[] = methods.map(({ key }) => {
    const label = key === 'card' ? f('cards') : t('top.crypto');
    return {
      value: key,
      name: label,
      line: f(key === 'card' ? 'cardHint' : 'coinHint'),
      cue: <RowNote>{f(key === 'card' ? 'cardPage' : 'cryptoPage')}</RowNote>,
      detailWide: true,
      detail: (
        <>
          <BrandMarks kind={key} label={label} />
          <RowNote>{f(key === 'crypto' ? 'coinOptions' : 'cardOptions')}</RowNote>
        </>
      ),
    };
  });
  return (
    <div className={s.ways}>
      <ChoiceCards<Method>
        label={t('top.method')}
        value={value}
        options={options}
        onChange={(key) => {
          if (!locked && key !== value) onChange(key);
        }}
        isDisabled={locked}
      />
    </div>
  );
}
