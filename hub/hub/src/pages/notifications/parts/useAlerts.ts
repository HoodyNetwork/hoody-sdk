// The browser's permission for alerts and this account's choice here, with the three presses that change or try them.
// Permission is asked only from a press, never on load.
import { alertStatus, disableAlerts, enableAlerts, getChoice, isBroken, readEnv, showAlert } from '@core';
import { useStrings } from '@kit';
import { useRef, useState } from 'react';
import type { BrowserOverride } from '../data';
import strings from '../strings.en.json';

export const HELPS = ['chrome', 'firefox', 'safari', 'ios', 'android'] as const;

export function useAlerts(uid: string, override: BrowserOverride | null) {
  const t = useStrings(strings);
  const [env, setEnv] = useState(() => override?.env ?? readEnv());
  const [alerts, setAlerts] = useState(() => (override ? override.alerts : getChoice(uid, 'alerts')));
  const [broken, setBroken] = useState(() => (override ? override.broken : isBroken()));
  /** What the last press led to; read aloud where it is drawn. */
  const [say, setSay] = useState('');
  const busy = useRef(false);
  const sync = (permission?: string) => {
    setEnv((e) => (override ? { ...e, permission: permission ?? e.permission } : readEnv()));
    setAlerts(getChoice(uid, 'alerts'));
    setBroken(isBroken());
  };
  return {
    status: alertStatus(env, { alerts, broken }),
    say,
    enable: async () => {
      if (busy.current) return;
      busy.current = true;
      setSay('');
      const r = await enableAlerts(uid, env);
      busy.current = false;
      sync(r.answer === 'granted' || r.answer === 'denied' ? r.answer : undefined);
      if (r.answer === 'granted') setSay(t(r.remembered ? 'h.result.enabled' : 'h.result.enabledTemp'));
      else if (r.answer === 'denied') setSay(t('h.result.denied'));
      else setSay(t('h.result.noanswer'));
    },
    disable: () => {
      const r = disableAlerts(uid);
      sync();
      setSay(t(r.remembered ? 'h.result.disabled' : 'h.result.disabledTemp'));
    },
    test: async () => {
      setSay('');
      const r = await showAlert({ title: t('h.test.title'), body: t('h.test.body'), tag: 'hub-test' }, env);
      if (r.ok) setSay(t('h.test.sent'));
      else {
        sync();
        setSay(t(r.reason === 'ctor' ? 'h.test.ctor' : r.reason === 'denied' ? 'h.test.denied' : 'h.test.unsupported'));
      }
    },
  };
}
