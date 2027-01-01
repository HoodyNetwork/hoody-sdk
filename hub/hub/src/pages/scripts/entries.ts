// What one can do with a script: the "..." of its row in the page's table and in the left menu.
import { EXEC_DEFAULT, computerSel, hostEnv } from '@core';
import { useGo, useStrings, type RowActionEntry } from '@kit';
import { useLogsEntry } from '../logs/links';
import { links } from './links';
import { toHandoff, writable } from './logic';
import { useRunScript } from './parts/runScript';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

export type RowVerb = 'open' | 'test' | 'delete' | 'toggle' | 'run' | 'ai' | 'rename';

/** Leads to the place where it is done; only a run is sent at once. `open`: how the page itself shows a script. */
export function useScriptVerb(exec: number, open?: (id: string) => void): (i: ScriptItem, verb: RowVerb) => void {
  const go = useGo();
  const run = useRunScript();
  const to = (i: ScriptItem, rest = '') => go(`/scripts?sel=${encodeURIComponent(i.id)}${rest}${exec === EXEC_DEFAULT ? '' : `&exec=${exec}`}`);
  return (i, verb) => {
    if (verb === 'open') { if (open) open(i.id); else to(i); }
    else if (verb === 'test') to(i, '&tab=test');
    else if (verb === 'toggle') to(i, '&tab=settings');
    else if (verb === 'delete') to(i, '&tab=settings&delete=1');
    else if (verb === 'rename') to(i, '&win=rename');
    else if (verb === 'ai') to(i, '&ai=1');
    else run(i);
  };
}

export function useScriptEntries(): (i: ScriptItem, o: { computers: readonly CompScripts[]; onAction: (i: ScriptItem, verb: RowVerb) => void; phone?: boolean }) => RowActionEntry[] {
  const t = useStrings(strings);
  const logs = useLogsEntry();
  return (i, { computers, onAction, phone = false }) => {
    const script = toHandoff(i.path);
    const on = computers.find((c) => c.id === i.compId);
    const w = writable(i, on?.caps ?? null);
    return [
      { id: 'open', label: t('menu.open'), icon: 'arrow-right', onAction: () => onAction(i, 'open') },
      { id: 'test', label: t('menu.test'), icon: 'play', key: 't', inline: !phone, onAction: () => onAction(i, 'test') },
      ...(i.served ? [{ id: 'copy', label: t(i.dynamic ? 'menu.copyPattern' : 'menu.copy'), icon: 'copy' as const, copy: `${on?.origin ?? ''}${i.pattern}`, onAction: () => undefined }] : []),
      ...(w === 'ok'
        ? ([
            { id: 'toggle', label: t(i.status === 'off' ? 'menu.on' : 'menu.off'), icon: i.status === 'off' ? 'play' : 'pause', onAction: () => onAction(i, 'toggle') },
            // A run sends no caller key and no force (parts/runScript.ts): a script with a key is refused there, so its Run is off
            // with the Overview's reason, never sent to be refused.
            ...(i.schedule ? [{ id: 'run', label: t('menu.run'), icon: 'play', ...(i.keyed ? { isDisabled: true, disabledReason: t('overview.runWhy.keyed') } : {}), onAction: () => onAction(i, 'run') }] : []),
            { id: 'ai', label: t('ai.primary'), icon: 'sparkle', ...(hostEnv().browserPage === true ? {} : { hover: true }), onAction: () => onAction(i, 'ai') },
          ] as RowActionEntry[])
        : []),
      // Its runs. Logs reads folder 1 only (logic.ts toHandoff): a script of another folder has its calls on its own page.
      ...logs(script ? { computer: computerSel({ id: i.compId, name: i.compName }), script, window: '24h', from: links.item(i.id) } : null),
      '-',
      ...(w === 'ok' && on?.caps?.moves ? [{ id: 'rename', label: t('menu.rename'), icon: 'pen' as const, onAction: () => onAction(i, 'rename') }] : []),
      { id: 'delete', label: t('menu.delete'), icon: 'trash', tone: 'danger', isDisabled: w === 'old', ...(w === 'old' ? { disabledReason: t('group.problem.old') } : {}), onAction: () => onAction(i, 'delete') },
    ];
  };
}
