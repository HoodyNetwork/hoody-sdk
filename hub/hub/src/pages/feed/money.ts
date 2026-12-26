// An amount in dollars as the Feed says it: "50 cents" below a dollar, "$1.10" from there on.
import { hubLocale } from '@kit';

interface Say {
  (key: 'money.cents', vars: { count: number }): string;
  (key: 'money.less'): string;
}

export function money(usd: number, t: Say): string {
  const cents = Math.round(usd * 100);
  // Something was spent: "0 cents" would say that nothing was.
  if (cents === 0 && usd > 0) return t('money.less');
  if (cents < 100) return t('money.cents', { count: cents });
  return new Intl.NumberFormat(hubLocale(), { style: 'currency', currency: 'USD' }).format(usd);
}
