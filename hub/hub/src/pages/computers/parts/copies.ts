// What of a computer can be copied, in the order of the menu's Copy list: its ids and names as the command line, the SDK and
// the API take them, then its addresses. What it does not have now stays, off with the reason; an SSH key can be added right there.
import { routingNode } from '@core';
import { useCopyEntry, useStrings, type MenuEntry } from '@kit';
import { allows, hasSshKey, sshHost, type Caps } from '../logic';
import quick from '../quick/strings.en.json';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { programUrl } from '../urls';
import type { ComputerAction } from './menu';

/** The address every program of the computer has, its program and number still open: `…-{program}-{number}.<server>…`. */
export function addressPattern(terminal: string): string {
  return /-terminal-1\./.test(terminal) ? terminal.replace('-terminal-1.', '-{program}-{number}.') : '';
}

/** The row "Copy" of a computer's menu, the same wherever the menu stands. */
export function useComputerCopies(caps: Caps, onAction: (c: Computer, a: ComputerAction) => void): (c: Computer) => MenuEntry[] {
  const t = useStrings(strings);
  const q = useStrings(quick);
  const copyEntry = useCopyEntry();
  return (c) => {
    const host = sshHost(c);
    const terminal = programUrl(c, 'terminal');
    const addKey = allows(caps, 'sshKey') ? { label: t('ssh.key.set'), onAction: () => onAction(c, 'ssh') } : undefined;
    return copyEntry([
      { kind: 'computerId', value: c.id, field: 'id' },
      { kind: 'projectId', value: c.project_id, field: 'project_id' },
      { kind: 'computerName', value: c.name, field: 'name' },
      { kind: 'serverName', value: routingNode(c), field: 'server_name' },
      { kind: 'sshAddress', value: host, field: 'ssh_hostname' },
      { kind: 'sshCommand', value: host && hasSshKey(c) ? `ssh ${host}` : '', ...(host ? { missing: { reason: q('ssh.noKey'), way: addKey } } : {}) },
      { kind: 'terminalUrl', value: terminal, missing: { reason: t('menu.noTerminal') } },
      { kind: 'addressPattern', value: addressPattern(terminal) },
    ]);
  };
}
