// Get a computer's closing section, docked on the footer: what you get, in one sentence, with the facts the form does
// not ask for (the size the server gives it, the system, the software) on one labelled line under it. When something is missing it names that one thing (the
// only coloured phrase) and where to fix it, so a Get computer that cannot send is never unexplained. For a copy it
// names the computer copied and where the copy goes.
import { Facts, formatStorage, FormSection, useStrings, Verdict, VerdictMark, type Fact } from '@kit';
import type { ReactNode } from 'react';
import strings from '../../strings.en.json';
import type { Server } from '../../types';
import { coresText, serverCpuKind, specsText } from '../../logic';


/** What keeps Get computer from sending: a read still out or failed, or the one thing to pick or make. A server is
 *  missing in three ways: there is none ('noServer'), every one is full ('room'), or none is picked ('server'). */
export type Missing = 'loading' | 'serversUnread' | 'projectsUnread' | 'noServer' | 'room' | 'server' | 'project' | 'projectGone';

type MarkKey = 'create.sum.noneServer' | 'create.sum.noServer' | 'create.sum.serverUnpicked' | 'create.sum.noProject' | 'create.sum.projectGone';
/** The one missing thing, as the plate's coloured phrase (the plate spells the same keys out, for the anatomy rule). */
const markKey = (m: Exclude<Missing, 'loading' | 'serversUnread' | 'projectsUnread'>): MarkKey =>
  m === 'noServer' ? 'create.sum.noneServer' : m === 'room' ? 'create.sum.noServer' : m === 'server' ? 'create.sum.serverUnpicked' : m === 'project' ? 'create.sum.noProject' : 'create.sum.projectGone';

/** The plate's sentence for what is missing, as plain words (the footer's reason where the docked plate scrolls with
 *  the form: a phone, a short window, the terminal). While the reads are still out, that they are. */
export function missingWords(t: (k: MarkKey | 'create.sum.notReady' | 'create.sum.serversUnread' | 'create.sum.projectsUnread' | 'create.sum.loading') => string, m: Missing | null): string | undefined {
  if (m === null) return undefined;
  if (m === 'loading') return t('create.sum.loading');
  if (m === 'serversUnread') return t('create.sum.serversUnread');
  if (m === 'projectsUnread') return t('create.sum.projectsUnread');
  return `${t('create.sum.notReady')} ${t(markKey(m))}`;
}

type Props =
  | {
      /** The computer copied; '' while none is picked. */
      copyOf: string;
      /** Where the copy goes, as its form has it now. */
      server?: Server | undefined;
      project?: string | undefined;
      realm?: string | undefined;
    }
  | {
      copyOf?: undefined;
      missing: Missing | null;
      server: Server | undefined;
      /** The software switches that are on, by name. */
      software: readonly string[];
      autostart: boolean;
      /** The Server row offers more room (a plan step this session may take): the plate points there when all are full. */
      canGrow?: boolean;
      /** The Server list offers a new server: the plate points there when there is none, or none can grow. */
      canRent?: boolean;
    };

export function Summary(p: Props) {
  const t = useStrings(strings);
  /** The plate: the form's closing section, docked on the footer, its facts on one labelled line. */
  const plate = (sentence: ReactNode, facts: readonly Fact[], next?: ReactNode) => (
    <FormSection kind="summary" docked>
      <Verdict label={t('create.sum.label')} framed={false} {...(facts.length ? { facts: <Facts layout="line" label={t('create.sum.label')} items={facts} /> } : {})} {...(next ? { next } : {})}>
        {sentence}
      </Verdict>
    </FormSection>
  );
  const { server } = p;
  // Shared hardware counts vCPUs, a whole machine its own cores.
  const kind = server ? serverCpuKind(server) : 'unknown';
  const specs = !server || server.cpu === null ? null : server.ram === null ? coresText(server.cpu, kind, t) : specsText(server.cpu, formatStorage(server.ram), kind, t);
  // A size not known yet says so in words.
  // A whole machine is the user's alone: its computers share it with each other, never with other users.
  const size: Fact = { label: t('create.sum.size'), value: specs ? t(kind === 'dedicated' ? 'create.sum.sharedOwn' : 'create.sum.shared', { size: specs }) : t('create.sum.sizeUnknown') };
  const place = server ? [server.name, server.place ? server.place.split(',')[0] : null].filter(Boolean).join(', ') : '';
  if (p.copyOf !== undefined) {
    if (p.copyOf === '') {
      return plate(t('create.sum.copyAny'), [], t('create.sum.copyPick'));
    }
    const facts: Fact[] = [
      size,
      { label: t('create.sum.files'), value: t('create.sum.filesSame', { name: p.copyOf }) },
      ...(p.project ? [{ label: t('field.project'), value: p.project }] : []),
      ...(p.realm ? [{ label: t('create.realm'), value: p.realm }] : []),
    ];
    return plate(place ? t('create.sum.copyOn', { name: p.copyOf, server: place }) : t('create.sum.copy', { name: p.copyOf }), facts);
  }
  const { missing } = p;
  const facts: Fact[] = [
    size,
    { label: t('create.image'), value: t('create.imageFixed') },
    { label: t('create.g.software'), value: p.software.length ? p.software.join(', ') : t('create.sum.noSoftware') },
  ];
  // Ready, the plate needs no next line; it says so only when the computer will not start by itself.
  const next = missing === null ? (p.autostart ? undefined : t('create.sum.stays'))
    : missing === 'server' ? t('create.sum.fixServer')
    : missing === 'room' ? (p.canGrow ? t('create.sum.fixRoom') : p.canRent ? t('create.sum.fixRent') : t('create.sum.fixFull'))
    : missing === 'noServer' ? (p.canRent ? t('create.sum.fixRent') : undefined)
    : missing === 'project' ? t('create.sum.fixProject')
    : missing === 'projectGone' ? t('create.sum.fixProjectGone')
    : missing === 'projectsUnread' ? t('create.sum.fixUnread')
    : undefined;
  return plate(
    missing === null ? (
      t('create.sum.new', { server: place })
    ) : missing === 'loading' ? (
      t('create.sum.loading')
    ) : missing === 'serversUnread' ? (
      t('create.sum.serversUnread')
    ) : missing === 'projectsUnread' ? (
      t('create.sum.projectsUnread')
    ) : (
      <>
        {t('create.sum.notReady')} <VerdictMark tone="warn">{t(missing === 'noServer' ? 'create.sum.noneServer' : missing === 'room' ? 'create.sum.noServer' : missing === 'server' ? 'create.sum.serverUnpicked' : missing === 'project' ? 'create.sum.noProject' : 'create.sum.projectGone')}</VerdictMark>
      </>
    ),
    facts,
    next,
  );
}
