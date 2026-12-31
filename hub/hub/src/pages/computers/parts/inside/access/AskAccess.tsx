// "Ask the Agent" in the page's head while Access is open: a button, on a phone a row of the computer's menu. It opens the
// panel's own question through its address (?win=ask-access), so it is there once the rules are read: before that, or when
// they can't be read, there is nothing to ask.
import { useCan } from '@core';
import { useSearchParam, useStrings } from '@kit';
import { useAccessRules } from '../../../data';
import type { Computer } from '../../../types';
import strings from './strings.en.json';

/** `on`: the place Access is open. Undefined while there is nothing to ask. */
export function useAskAccess(c: Computer, on: boolean): { label: string; open: () => void } | undefined {
  const t = useStrings(strings);
  const can = useCan('resources.proxy_aliases');
  const rules = useAccessRules(c.id, on && can);
  const [, setWin] = useSearchParam('win');
  if (!on || !rules.data || rules.isError || rules.fetchStatus === 'paused') return undefined;
  return { label: t('ask'), open: () => setWin('ask-access', { replace: true, keepScroll: true }) };
}
