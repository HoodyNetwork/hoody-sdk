// "New agent" from any place of this tab that picks one (kit useAdding): the Agents page's own form, over what the person is doing.
import type { Target } from '@core';
import { lazyPanel, useAdding, useStrings, type Adding } from '@kit';
import { createElement } from 'react';
import type { AgentsRead } from './data';
import strings from './strings.en.json';

const NewAgent = lazyPanel(() => import('./NewAgent'), 'NewAgent');

/** `at`: the computer and the realm the agent is made in; null: nowhere now, so nothing is offered. `onMade` gets its name; the
 *  list is read again first. */
export function useNewAgent(at: { target: Target; realm: string } | null, agents: AgentsRead, onMade: (name: string) => void): Adding {
  const t = useStrings(strings);
  return useAdding({
    label: t('create.open'),
    can: at !== null,
    form: (close) => at && createElement(NewAgent, {
      target: at.target, realm: at.realm, taken: agents.rows?.map((r) => r.name) ?? [], onClose: close, onRefresh: agents.retry,
      onCreated: (name) => { agents.retry(); close(); onMade(name); },
    }),
  });
}
