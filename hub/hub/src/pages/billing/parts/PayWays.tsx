import { type FormTile, FormTiles } from './FormTiles';
import { RowNote, useStrings } from '@kit';
import type { TopUpMethod } from '../types';
import type { T } from './Bits';
import strings from './Funds.strings.en.json';
import { payMethods } from './payMethods';
import { PayPicture } from './PayPicture';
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
 * How the buyer picks on the provider's page, under its marks. The card group adds that the wallets appear only where
 * the device supports them, so a buyer who does not see one on the card page knows why.
 */
function MethodNotes({ kind, alone = false }: { kind: Method; alone?: boolean }) {
  const f = useStrings(strings);
  return (
    <>
      {/* Beside a second way to pay the sheet's subtitle says where the card is chosen; the coin's network is said here only. */}
      {(kind === 'crypto' || alone) && <RowNote>{f(kind === 'crypto' ? 'coinOptions' : 'cardOptions')}</RowNote>}
      {/* Isolated: the sentence starts with brand names, and read in English on a right-to-left page until it is
          translated, its full stop must stay at its own end. */}
      {kind === 'card' && (
        <RowNote>
          <bdi>{f('walletNote')}</bdi>
        </RowNote>
      )}
    </>
  );
}

/**
 * The payment provider selector (card or crypto): two ChoiceCards, the selected one holding its provider's accepted
 * marks, or a single clean summary card when only one provider is enabled.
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
            <PayPicture kind={only.key} />
            <bdi className={s.singleName}>{label}</bdi>
            <RowNote>{payPage}</RowNote>
          </div>
          <BrandMarks kind={only.key} label={label} />
          <MethodNotes kind={only.key} alone />
        </div>
      </div>
    );
  }
  const options: FormTile<Method>[] = methods.map(({ key }) => {
    const label = key === 'card' ? f('cards') : t('top.crypto');
    return {
      value: key,
      name: label,
      // The closed card names what it takes; the open one shows those marks, and says when the money is there.
      line: f(key === value ? (key === 'card' ? 'cardWhen' : 'coinWhen') : key === 'card' ? 'cardHint' : 'coinHint'),
      drawn: <PayPicture kind={key} />,
      detailWide: true,
      detail: (
        <>
          <BrandMarks kind={key} label={label} />
          <MethodNotes kind={key} />
        </>
      ),
    };
  });
  return (
    <div className={s.ways}>
      <FormTiles<Method>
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
