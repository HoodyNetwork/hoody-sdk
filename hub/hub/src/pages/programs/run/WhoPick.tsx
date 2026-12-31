// Who can open a program's address: what holds now, and the way to each other choice. The rules belong to the computer and
// are saved on its Permissions tab, so a choice here opens that tab (one port open to everyone: with the port filled in).
import { useStrings, type PixelSignName } from '@kit';
import { Pick } from '../../../kit/pick';
import strings from './strings.en.json';
import type { Who } from './who';

/** The words and the order of Access on the computer's page, from closed to open. */
const CHOICES = ['private', 'people', 'ips', 'myIp', 'everyone'] as const;
const SIGN: Record<Who, PixelSignName> = { everyone: 'web', people: 'key', peopleAndIps: 'key', myIp: 'home', oneIp: 'list', ips: 'list', private: 'lock', own: 'list' };
/** What holds now but cannot be chosen, and the choice it stands in place of. */
const INSTEAD: Partial<Record<Who, (typeof CHOICES)[number]>> = { oneIp: 'ips', peopleAndIps: 'people' };

export interface WhoPickProps {
  who: Who | undefined;
  name: string;
  computer: string;
  port: number;
  /** `port`: only this port, to everyone. Otherwise the computer's whole choice. */
  onChange: (port?: number) => void;
  className?: string;
}

export function WhoPick({ who, name, computer, port, onChange, className }: WhoPickProps) {
  const t = useStrings(strings);
  const instead = who && INSTEAD[who];
  const kinds: readonly Who[] = instead ? CHOICES.map((k): Who => (k === instead ? who : k)) : who === 'own' ? [...CHOICES, 'own'] : CHOICES;
  return (
    <Pick
      size="toolbar"
      label={t('who.label', { name })}
      placeholder={t('who.reading')}
      isDisabled={who === undefined}
      {...(className ? { className } : {})}
      rows={kinds.map((k) => ({
        id: k,
        name: t(`who.${k}`),
        sign: SIGN[k],
        line: t(`who.${k}.is`),
        note: k === 'everyone' ? t('who.note.everyone', { computer, port: String(port) }) : t('who.note.other', { computer }),
      }))}
      value={who}
      onChange={(id) => { if (id !== who) onChange(id === 'everyone' ? port : undefined); }}
    />
  );
}
