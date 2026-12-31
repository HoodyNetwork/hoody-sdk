// Who can open a program's address: what holds now, in words, and the way to change it. The rules belong to the computer
// and are saved in its place Access, so a choice here opens that place (one port for everyone: with the port filled in).
// A word here is a promise, so it says only what the rule does: an internet address lets in everybody behind it, and it is
// "yours" only when it is the one this person comes from now. No rule read here proves that nobody but the person gets in.
import { useStrings, type PixelSignName } from '@kit';
import { useMemo } from 'react';
import { Pick } from '../../../../../kit/pick';
import { useAccessLock, useAccessRules, useAccessScope, useMyIp } from '../../../data';
import type { Computer } from '../../../types';
import { modeOf, sitesIn, type AccessMode } from '../../access.logic';
import strings from './strings.en.json';

export type WhoCan = 'everyone' | 'people' | 'peopleAndIps' | 'myIp' | 'oneIp' | 'ips' | 'private' | 'own';

/** The words and the order of Access (AccessDrawer.strings.en.json), from closed to open. */
const CHOICES = ['private', 'people', 'ips', 'myIp', 'everyone'] as const;
const SIGN: Record<WhoCan, PixelSignName> = { everyone: 'web', people: 'key', peopleAndIps: 'key', myIp: 'home', oneIp: 'list', ips: 'list', private: 'lock', own: 'list' };
/** What holds now but cannot be chosen, and the choice it stands in place of. */
const INSTEAD: Partial<Record<WhoCan, (typeof CHOICES)[number]>> = { oneIp: 'ips', peopleAndIps: 'people' };

/** `me`: the internet address this person comes from now; null while it is not known. */
export function whoCan(m: AccessMode, port: number | undefined, me: string | null): WhoCan {
  if (port !== undefined && sitesIn(m).some((x) => port >= x.port && port <= (x.to ?? x.port))) return 'everyone';
  switch (m.kind) {
    case 'anyone': return 'everyone';
    // `open`: people were added, and everybody else is still let in.
    case 'people': return m.open ? 'everyone' : m.myIp ? 'peopleAndIps' : 'people';
    case 'myIp': return me !== null && m.ip === me ? 'myIp' : 'oneIp';
    case 'advanced': return 'own';
    default: return m.kind;
  }
}

export interface WhoRead {
  /** Undefined while it is read; null where this sign-in cannot read it. */
  can: (port: number | undefined) => WhoCan | null | undefined;
  /** The one internet address of the rule, where it has just one. */
  ip: string | null;
}

export function useWhoCan(c: Computer): WhoRead {
  const rules = useAccessRules(c.id, true);
  const scope = useAccessScope(c.id, true);
  // A change just saved, of its own rules or of its project's, takes some seconds to hold: until then nothing is said, and
  // nothing either while asking whether it holds fails.
  const said = useAccessLock(c).rules;
  const lost = said === 'unread';
  const onWay = said === 'way';
  const mode = useMemo(() => (rules.data && scope.data && !onWay && !lost ? modeOf(rules.data, scope.data) : null), [rules.data, scope.data, onWay, lost]);
  const me = useMyIp(mode?.kind === 'myIp');
  const mine = me.isError ? null : me.data?.ip ?? null;
  const reading = !mode && (onWay || rules.isPending || (scope.isPending && !rules.isError));
  // Whose address it is comes a moment later: until then "Checking…", never one word and then another.
  const asking = mode?.kind === 'myIp' && me.isPending && me.fetchStatus !== 'paused';
  const can = (port: number | undefined): WhoCan | null | undefined => {
    if (!mode) return reading ? undefined : null;
    const k = whoCan(mode, port, mine);
    return asking && k === 'oneIp' ? undefined : k;
  };
  return { can, ip: mode?.kind === 'myIp' ? mode.ip : null };
}

/** `whole`: the choice is the computer's one rule, also where everyone may (no single port to open). */
export function WhoPick({ who, ip, name, computer, whole = false, onChange }: { who: WhoCan | undefined; ip: string | null; name: string; computer: string; whole?: boolean; onChange: (who: string) => void }) {
  const t = useStrings(strings);
  const instead = who && INSTEAD[who];
  const kinds: readonly WhoCan[] = instead ? CHOICES.map((k): WhoCan => (k === instead ? who : k)) : who === 'own' ? [...CHOICES, 'own'] : CHOICES;
  return (
    <Pick
      size="toolbar"
      label={t('who.label', { name })}
      placeholder={t('who.reading')}
      isDisabled={who === undefined}
      rows={kinds.map((k) => ({ id: k, name: t(`who.${k}`), sign: SIGN[k], line: t(`who.${k}.is`, { ip: ip ?? '' }), note: t(k === 'everyone' && !whole ? 'who.note.everyone' : 'who.note.other', { computer, name }) }))}
      value={who}
      onChange={(id) => { if (id !== who) onChange(id); }}
    />
  );
}
