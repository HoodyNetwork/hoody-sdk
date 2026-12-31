// What a send that started nothing says: fixed words, never the program's text (it can quote the link).
import type { useStrings } from '@kit';
import type { SendResult } from './data';
import type strings from './link.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const KNOWN = new Set(['CHANGES_OFF', 'FILE_PATH_BUSY', 'FORBIDDEN', 'NOT_FOUND', 'HELD', 'FULL']);

export function unsentWords(t: T, r: SendResult, computer: string): string {
  if (r.state === 'busy') return t('result.busy', { computer });
  const code = r.code ?? '';
  if (KNOWN.has(code)) return t(`result.${code}` as 'result.HELD');
  if (code === '403') return t('result.FORBIDDEN');
  if (code === '404') return t('result.NOT_FOUND');
  return r.state === 'notSent' ? t('result.notSent') : t('result.refused');
}
