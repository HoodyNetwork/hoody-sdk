// Sends a change to the browser shown, with its guards: the page still shows it, and nothing else is on its way.
import { showErrorToast, showToast, useLiveLocation, useStrings } from '@kit';
import { send, type Action } from './data';
import type { Item } from './logic';
import strings from './strings.en.json';

export type Act = (action: Action, options?: Parameters<typeof send>[2]) => void;

export function useAct(at: Item) {
  const t = useStrings(strings);
  const location = useLiveLocation();
  const { entry } = at;
  const session = entry?.session;
  const running = at.available && !entry?.error && session?.state === 'running' && !session.attached;
  const locked = !entry || !!entry.busy || !!entry.reading || !!entry.hold;
  const act: Act = (action, options) => {
    if (locked || !running) return;
    const here = location();
    if (here.pathname !== '/browsers') return;
    const sel = new URLSearchParams(here.searchStr).get('sel');
    if (sel && sel !== at.id) return;
    const name = t('address', { computer: at.computer.name, n: at.index });
    void send(entry, action, options).then(done => {
      if (done && (action === 'copy' || action === 'clear')) showToast({ tone: 'ok', title: t('done', { action: t(`act.${action}`), name }) });
    }).catch(error => showErrorToast(t('changeError'), error));
  };
  return { act, locked, running };
}
