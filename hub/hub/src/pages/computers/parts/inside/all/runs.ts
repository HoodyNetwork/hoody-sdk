// What a computer's screen shows: what waits for the person first, then what failed, the programs with their port, its VMs, the
// chats at work. Two reads a computer (its programs, its chats); the Bots come from the menu's own read, the VMs from the page's.
// An unanswered read shows nothing.
import { chatWaits, type BotActivity } from '@core';
import { useStrings, type PixelSignName } from '@kit';
import type { LampState } from '@kit/chat/Lamp';
import { chatLink } from '../../../../ai/links';
import { links as bots } from '../../../../bots/links';
import { kvmStrings, type VmOn } from '../../../../vms/links';
import { usePrograms } from '../../../data';
import { handleOf } from '../../../logic';
import type { Computer } from '../../../types';
import { useChatsOn } from '../overview/reads';
import strings from './strings.en.json';

export interface Run {
  id: string;
  sign?: PixelSignName;
  bot?: string;
  name: string;
  port?: string;
  /** Absent: it rests (a VM that is off), and `label` says so in words. */
  lamp?: LampState;
  label: string;
  /** Only what waits for the person leads on by itself; the rest is seen on the opened computer. */
  href?: string;
}

const VM_LAMP: Partial<Record<VmOn['kind'], LampState>> = { running: 'working', runFailed: 'failed', createFailed: 'failed', orphaned: 'needs' };

/** A VM's state in the VMs page's own words, and its lamp. */
export function useVmState(): (vm: VmOn) => { lamp?: LampState; label: string } {
  const t = useStrings(kvmStrings);
  return (vm) => {
    const lamp = VM_LAMP[vm.kind];
    return { ...(lamp ? { lamp } : {}), label: t(`state.${vm.kind}`) };
  };
}

export function useRuns(c: Computer, on: boolean, active: BotActivity | undefined, vms: readonly VmOn[] | undefined): Run[] {
  const t = useStrings(strings);
  const vmState = useVmState();
  const programs = usePrograms(c, on);
  const chats = useChatsOn(c, on);
  if (!on) return [];
  const mine = programs.data?.filter((p) => !p.system) ?? [];
  const program = (p: (typeof mine)[number], bad: boolean): Run => ({
    id: `program:${p.id}`, sign: 'program', name: p.name, lamp: bad ? 'failed' : 'working', label: t(bad ? 'run.failed' : 'run.runs'),
    ...(p.ports.length ? { port: `:${p.ports[0]}` } : {}),
  });
  const chat = (x: NonNullable<typeof chats>[number], waits: boolean): Run => {
    const href = waits ? chatLink({ computer: handleOf(c), realm: x.realm, sid: x.id, id: c.id }) : undefined;
    return {
      id: `chat:${x.realm}:${x.id}`, sign: 'chat', name: (x.name ?? x.firstMessage ?? '').split('\n')[0]?.trim() || t('run.chat'),
      lamp: waits ? 'needs' : 'working', label: t(waits ? 'run.waits' : 'run.works'), ...(href ? { href } : {}),
    };
  };
  const own = (chats ?? []).filter((x) => x.agent !== 'bot');
  const machines = (vms ?? []).map((v): Run => ({ id: `vm:${v.name}`, sign: 'vm', name: v.name, ...vmState(v) }));
  const lit = (lamp: LampState | undefined) => machines.filter((v) => v.lamp === lamp);
  return [
    ...(active?.state === 'ok' ? active.bots : []).filter((b) => b.waits).map((b): Run => ({ id: `bot:${b.key}`, bot: b.name, name: b.name, lamp: 'needs', label: t('run.waits'), href: bots.item(b.key) })),
    ...own.filter((x) => chatWaits(x)).map((x) => chat(x, true)),
    ...mine.filter((p) => p.state === 'failed' || p.state === 'ended').map((p) => program(p, true)),
    ...lit('failed'), ...lit('needs'),
    // Programs before chats at work: their port is what one comes here to read.
    ...mine.filter((p) => p.state === 'running').map((p) => program(p, false)),
    ...lit('working'),
    ...own.filter((x) => !chatWaits(x) && x.state === 'running').map((x) => chat(x, false)),
    ...lit(undefined),
  ];
}
