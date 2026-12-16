// Get a computer's picture of what you get: the computer as it will stand in your list (its mark and colour, its
// name), where it runs (flag, city, server), the size the server gives it (cores, memory, disk), the system, what comes
// with it, and the project and realm it is filed under. It follows the form as it is filled. When something is missing
// it names that one thing (the only coloured phrase) and the row under it that fixes it (the way out is on that row,
// once), so a Get computer that cannot send is never unexplained. For a copy it names the computer copied and where the copy goes.
import { FeaturePlate, formatMemory, formatStorage, Icon, Link, PlateSentence, Row, Stack, usePageLink, useStrings, VerdictMark, type IconName, type PageLink, type PlateStat } from '@kit';
import type { ReactNode } from 'react';
import { links as billingLinks } from '../../../billing/links';
import strings from '../../strings.en.json';
import type { Server } from '../../types';
import { serverCpuKind, type PaidWait } from '../../logic';
import { Flag, RealmDot } from '../Bits';
import { MachineMark } from '../MachineMark';
import { ProjectDot } from '../ProjectDot';
import { QuietNote } from '../TabA';


/** What keeps Get computer from sending: a read still out or failed, or the one thing to pick or make. A server is
 *  missing in three ways: there is none ('noServer'), every one is full ('room'), or none is picked ('server'). */
/** The paid-server waits (no server is offered and a paid server takes none now): being set up, a change of the plan
 *  running, on hold, a payment due. Never "no server": the account has one. */
export type Missing = 'loading' | 'serversUnread' | 'projectsUnread' | 'noServer' | 'room' | 'server' | 'project' | 'projectGone' | 'paidSettingUp' | 'paidBusy' | 'paidStuck' | 'paidEnded' | 'paidHeld' | 'paidPastDue';

type MarkKey = 'create.sum.noneServer' | 'create.sum.noServer' | 'create.sum.serverUnpicked' | 'create.sum.noProject' | 'create.sum.projectGone' | 'create.sum.paidSettingUp' | 'create.sum.paidBusy' | 'create.sum.paidStuck' | 'create.sum.paidEnded' | 'create.sum.paidHeld' | 'create.sum.paidPastDue';
/** The one missing thing, as the plate's coloured phrase (the plate spells the same keys out, for the anatomy rule). */
const markKey = (m: Exclude<Missing, 'loading' | 'serversUnread' | 'projectsUnread'>): MarkKey =>
  m === 'noServer' ? 'create.sum.noneServer' : m === 'room' ? 'create.sum.noServer' : m === 'server' ? 'create.sum.serverUnpicked' : m === 'project' ? 'create.sum.noProject'
    : m === 'paidSettingUp' ? 'create.sum.paidSettingUp' : m === 'paidBusy' ? 'create.sum.paidBusy' : m === 'paidStuck' ? 'create.sum.paidStuck' : m === 'paidEnded' ? 'create.sum.paidEnded' : m === 'paidHeld' ? 'create.sum.paidHeld' : m === 'paidPastDue' ? 'create.sum.paidPastDue' : 'create.sum.projectGone';

/** The plate's sentence for what is missing, as plain words (the footer's reason where the docked plate scrolls with
 *  the form: a phone, a short window, the terminal). While the reads are still out, that they are. */
export function missingWords(t: (k: MarkKey | 'create.sum.notReady' | 'create.sum.serversUnread' | 'create.sum.projectsUnread' | 'create.sum.loading') => string, m: Missing | null): string | undefined {
  if (m === null) return undefined;
  if (m === 'loading') return t('create.sum.loading');
  if (m === 'serversUnread') return t('create.sum.serversUnread');
  if (m === 'projectsUnread') return t('create.sum.projectsUnread');
  return `${t('create.sum.notReady')} ${t(markKey(m))}`;
}

type FixKey = 'create.sum.stays' | 'create.sum.fixServer' | 'create.sum.fixRoom' | 'create.sum.fixRent' | 'create.sum.fixFull' | 'create.sum.fixPaidSoon' | 'create.sum.fixPaidStuck' | 'create.sum.fixPaidEnded' | 'create.sum.fixPaidBilling' | 'create.sum.fixPaidPay' | 'create.sum.fixProject' | 'create.sum.fixProjectGone' | 'create.sum.fixUnread';
/** Where the missing thing is fixed, as the plate's next line (and the footer's, where the plate scrolls out of view).
 *  A payment due is paid in Billing, so its line is the link there where this page load serves Billing (`billing`, the
 *  caller's usePageLink('billing')), else the same words as text; a server on hold is started again there. Ready,
 *  there is no next line; it says so only when the computer will not start by itself. */
export function nextStep(t: (k: FixKey) => string, missing: Missing | null, o: { autostart?: boolean; canGrow?: boolean | undefined; canRent?: boolean | undefined; paused?: boolean | undefined; billing?: PageLink | null } = {}): ReactNode {
  if (missing === null) return o.autostart === false ? t('create.sum.stays') : undefined;
  if (missing === 'server') return t('create.sum.fixServer');
  if (missing === 'room') return o.canGrow ? t('create.sum.fixRoom') : o.canRent ? t('create.sum.fixRent') : o.paused ? undefined : t('create.sum.fixFull');
  if (missing === 'noServer') return o.canRent ? t('create.sum.fixRent') : undefined;
  if (missing === 'paidSettingUp' || missing === 'paidBusy') return t('create.sum.fixPaidSoon');
  // A change that did not finish: the team is checking it, so no "few minutes" is promised.
  if (missing === 'paidStuck') return t('create.sum.fixPaidStuck');
  if (missing === 'paidEnded') return t('create.sum.fixPaidEnded');
  if (missing === 'paidHeld') return t('create.sum.fixPaidBilling');
  if (missing === 'paidPastDue') return o.billing?.kind === 'hub' ? <Link href={billingLinks.subscriptions}>{t('create.sum.fixPaidPay')}</Link> : t('create.sum.fixPaidPay');
  if (missing === 'project') return t('create.sum.fixProject');
  if (missing === 'projectGone') return t('create.sum.fixProjectGone');
  if (missing === 'projectsUnread') return t('create.sum.fixUnread');
  return undefined;
}

/** Why a paid server takes no new computer now and what to do about it, in the words Get a computer uses: the line a
 *  copy's Server field shows in place of "no room" (the server may well have room; it only cannot take a computer now).
 *  The step follows the reason, as on the create plate: a reason alone leaves the reader with nowhere to go. */
export function paidWaitWords(t: (k: 'create.sum.notReady' | PaidWhyKey | PaidStepKey) => string, wait: PaidWait): string {
  const [why, step] = PAID_WAIT_WORDS[wait];
  return `${t('create.sum.notReady')} ${t(why)} ${t(step)}`;
}
type PaidWhyKey = 'create.sum.paidSettingUp' | 'create.sum.paidBusy' | 'create.sum.paidStuck' | 'create.sum.paidEnded' | 'create.sum.paidHeld' | 'create.sum.paidPastDue';
const PAID_WAIT_WORDS: Record<PaidWait, readonly [PaidWhyKey, PaidStepKey]> = {
  settingUp: ['create.sum.paidSettingUp', 'create.sum.fixPaidSoon'],
  busy: ['create.sum.paidBusy', 'create.sum.fixPaidSoon'],
  stuck: ['create.sum.paidStuck', 'create.sum.fixPaidStuck'],
  ended: ['create.sum.paidEnded', 'create.sum.fixPaidEnded'],
  held: ['create.sum.paidHeld', 'create.sum.fixPaidBilling'],
  pastDue: ['create.sum.paidPastDue', 'create.sum.fixPaidPay'],
};

type PaidShortKey = 'create.sum.shortSettingUp' | 'create.sum.shortBusy' | 'create.sum.shortStuck' | 'create.sum.shortEnded' | 'create.sum.shortHeld' | 'create.sum.shortPastDue';
type PaidStepKey = 'create.sum.fixPaidSoon' | 'create.sum.fixPaidStuck' | 'create.sum.fixPaidEnded' | 'create.sum.fixPaidBilling' | 'create.sum.fixPaidPay';
const PAID_SHORT: Partial<Record<Missing, readonly [PaidShortKey, PaidStepKey]>> = {
  paidSettingUp: ['create.sum.shortSettingUp', 'create.sum.fixPaidSoon'],
  paidBusy: ['create.sum.shortBusy', 'create.sum.fixPaidSoon'],
  paidStuck: ['create.sum.shortStuck', 'create.sum.fixPaidStuck'],
  paidEnded: ['create.sum.shortEnded', 'create.sum.fixPaidEnded'],
  paidHeld: ['create.sum.shortHeld', 'create.sum.fixPaidBilling'],
  paidPastDue: ['create.sum.shortPastDue', 'create.sum.fixPaidPay'],
};
/** A waiting paid server in one line, for a short screen's footer (the plate leaves its reason out there): the reason
 *  in a few words, then the step. Every reason has its own pair, so none borrows another's words. */
export function paidShortWords(t: (k: PaidShortKey | PaidStepKey) => string, missing: Missing | null): string {
  const [why, step] = (missing ? PAID_SHORT[missing] : undefined) ?? (['create.sum.shortSettingUp', 'create.sum.fixPaidSoon'] as const);
  return `${t(why)} ${t(step)}`;
}

/** The same line for a part of the page that keeps its own strings table (the Snapshots tab). */
export function usePaidWaitWords(wait: PaidWait | null): string | undefined {
  const t = useStrings(strings);
  return wait ? paidWaitWords(t, wait) : undefined;
}

/** Something the computer is filed under, with its colour (a project, a realm). */
interface Named { name: string; color?: string | undefined }

type Props =
  | {
      /** The computer copied; '' while none is picked. */
      copyOf: string;
      /** The copy's name as its form has it now, and the colour of the computer copied. */
      name?: string | undefined;
      color?: string | undefined;
      /** Where the copy goes, as its form has it now. */
      server?: Server | undefined;
      project?: Named | undefined;
      realm?: Named | undefined;
    }
  | {
      copyOf?: undefined;
      missing: Missing | null;
      server: Server | undefined;
      /** The name and colour the computer gets, as the form has them now (no name: the plate shows no computer). */
      name?: string | undefined;
      color?: string | undefined;
      /** The project and the realm it is filed under (the realm only inside one). */
      project?: Named | undefined;
      realm?: Named | undefined;
      /** The software switches that are on (each one on unless said). */
      kit?: boolean | undefined;
      dev?: boolean | undefined;
      ai?: boolean | undefined;
      /** The switches that are on, by name: what a caller of the earlier plate passes. The plate reads `kit`, `dev`
       *  and `ai`. */
      software?: readonly string[] | undefined;
      autostart: boolean;
      /** The Server row offers more room (a plan step this session may take): the plate points there when all are full. */
      canGrow?: boolean;
      /** The Server list offers a new server: the plate points there when there is none, or none can grow. */
      canRent?: boolean;
      /** Every server in use takes no computer now (paused, max 0): deleting a computer frees no place there. */
      paused?: boolean;
      /** What the footer under the plate already says (the terminal's): 'step' the next step, so the plate gives the
       *  reason alone; 'all' the reason and the next step (a short screen, where the plate is out of view), so the
       *  plate keeps its facts only. Nothing is on screen twice. */
      said?: 'step' | 'all';
    };

/** Builds the server's three figures (cores, memory, disk) for the plate's figures. */
function specsOf(server: Server | undefined, t: ReturnType<typeof useStrings<typeof strings>>): PlateStat[] {
  if (!server) return [];
  const kind = serverCpuKind(server);
  const items: PlateStat[] = [];
  if (server.cpu !== null) {
    items.push({
      label: kind === 'shared' ? t('card.vcpu') : t(kind === 'dedicated' ? 'card.dedicated' : 'card.cores', { count: server.cpu }),
      value: String(server.cpu),
    });
  }
  if (server.ram !== null) items.push({ label: t('create.sum.ram'), value: formatMemory(server.ram) });
  if (server.disk !== null) items.push({ label: t('create.sum.disk'), value: formatStorage(server.disk) });
  return items;
}

/** Renders the Get a computer live feature plate showing what the user gets or what is missing. */
export function Summary(p: Props) {
  const billing = usePageLink('billing');
  const t = useStrings(strings);
  const { server } = p;
  const kind = server ? serverCpuKind(server) : 'unknown';
  const sized = !!server && (server.cpu !== null || server.ram !== null || server.disk !== null);
  // A size not known yet says so in words: no server is picked, or the picked server's size could not be read.
  // A whole machine is the user's alone: its computers share it with each other, never with other users.
  const sizeNote = sized ? t(kind === 'dedicated' ? 'create.sum.shareOwn' : 'create.sum.share') : server ? t('create.sum.sizeUnread') : t('create.sum.sizeUnknown');
  const place = server ? [server.name, server.place ? server.place.split(',')[0] : null].filter(Boolean).join(', ') : '';
  const specs = specsOf(server, t);
  const filed = (project: Named | undefined, realm: Named | undefined) =>
    project || realm ? (
      <Row gap={4} wrap align="center">
        {project ? (
          <Row gap={1} align="center">
            <span>{t('field.project')}</span>
            <ProjectDot color={project.color} />
            <strong>{project.name}</strong>
          </Row>
        ) : null}
        {realm ? (
          <Row gap={1} align="center">
            <span>{t('create.realm')}</span>
            <RealmDot color={realm.color} />
            <strong>{realm.name}</strong>
          </Row>
        ) : null}
      </Row>
    ) : undefined;
  /** The plate: the label and the system, the computer (mark, name, sentence), then figures, inclusions and filing. */
  const plate = (o: {
    name: string;
    color?: string | undefined;
    sentence: ReactNode;
    next?: ReactNode;
    warn?: boolean;
    showBody?: boolean;
    chips?: readonly { icon?: IconName; label: string }[];
    chipsLabel?: string;
    extra?: ReactNode;
    footer?: ReactNode;
  }) => (
    <FeaturePlate
      label={t('create.sum.label')}
      title={t('create.sum.label')}
      tools={
        <Row gap={1} align="center">
          <Icon name="debian" size="sm" />
          <span>{t('create.imageFixed')}</span>
        </Row>
      }
      identity={
        <>
          {o.name ? <MachineMark item={{ name: o.name, ...(o.color ? { color: o.color } : {}) }} large /> : null}
          <Stack gap={1}>
            {o.name ? <strong>{o.name}</strong> : null}
            {o.sentence === null ? null : (
              <Row gap={2} align="center">
                {server?.cc && !o.warn ? <Flag cc={server.cc} /> : null}
                <PlateSentence>{o.sentence}</PlateSentence>
              </Row>
            )}
            {o.next ? <QuietNote>{o.next}</QuietNote> : null}
          </Stack>
        </>
      }
      items={o.showBody ? specs : undefined}
      chips={o.showBody ? o.chips : undefined}
      chipsLabel={o.showBody ? o.chipsLabel : undefined}
      footer={o.showBody ? o.footer : undefined}
    >
      {/* The plate's figures are the server's size (cores, memory, disk); this note says what that size means. */}
      {o.showBody ? (
        <Stack gap={1}>
          <QuietNote>{sizeNote}</QuietNote>
          {o.extra}
        </Stack>
      ) : null}
    </FeaturePlate>
  );
  if (p.copyOf !== undefined) {
    if (p.copyOf === '') {
      return plate({ name: '', sentence: t('create.sum.copyAny'), next: t('create.sum.copyPick') });
    }
    return plate({
      name: p.name || p.copyOf,
      color: p.color,
      sentence: place ? t('create.sum.copyOn', { name: p.copyOf, server: place }) : t('create.sum.copy', { name: p.copyOf }),
      showBody: true,
      chipsLabel: t('create.sum.files'),
      chips: [{ icon: 'copy', label: t('create.sum.filesSame', { name: p.copyOf }) }],
      footer: filed(p.project, p.realm),
    });
  }
  const { missing } = p;
  const name = p.name ?? '';
  const kit = p.kit ?? true;
  const dev = p.dev ?? true;
  const ai = p.ai ?? true;
  // What comes with it, as the software switches have it now: the Hoody Kit's programs, the developer tools, Hoody AI.
  const comes: { icon: IconName; label: string }[] = [
    ...(kit ? ([
      { icon: 'terminal', label: t('program.terminal') },
      { icon: 'display', label: t('program.screen') },
      { icon: 'files', label: t('program.files') },
      { icon: 'browser', label: t('program.browser') },
      { icon: 'hoody-ai-agent', label: t('create.inc.agent') },
    ] as const) : []),
    { icon: 'link', label: t('create.inc.links') },
    ...(dev ? ([{ icon: 'hoody-code', label: t('create.inc.dev') }] as const) : []),
    ...(ai ? ([{ icon: 'hoody-ai', label: t('create.ai') }] as const) : []),
  ];
  const bodyProps = {
    showBody: true,
    chipsLabel: t('create.sum.comes'),
    chips: comes,
    extra: kit ? null : <QuietNote>{t('create.inc.bare')}</QuietNote>,
    footer: filed(p.project, p.realm),
  };
  const next = nextStep(t, missing, { ...p, billing });
  if (p.said === 'all' && missing !== null) return plate({ name, color: p.color, sentence: null, ...bodyProps });
  if (missing === null) return plate({ name, color: p.color, sentence: t('create.sum.new', { server: place }), next: p.said ? undefined : next, ...bodyProps });
  if (missing === 'loading') return plate({ name, color: p.color, sentence: t('create.sum.loading') });
  const sentence = missing === 'serversUnread' ? (
    t('create.sum.serversUnread')
  ) : missing === 'projectsUnread' ? (
    t('create.sum.projectsUnread')
  ) : missing === 'paidSettingUp' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidSettingUp')}</VerdictMark></>
  ) : missing === 'paidBusy' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidBusy')}</VerdictMark></>
  ) : missing === 'paidStuck' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidStuck')}</VerdictMark></>
  ) : missing === 'paidEnded' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidEnded')}</VerdictMark></>
  ) : missing === 'paidHeld' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidHeld')}</VerdictMark></>
  ) : missing === 'paidPastDue' ? (
    <>{t('create.sum.notReady')} <VerdictMark tone="warn">{t('create.sum.paidPastDue')}</VerdictMark></>
  ) : (
    <>
      {t('create.sum.notReady')} <VerdictMark tone="warn">{t(missing === 'noServer' ? 'create.sum.noneServer' : missing === 'room' ? 'create.sum.noServer' : missing === 'server' ? 'create.sum.serverUnpicked' : missing === 'project' ? 'create.sum.noProject' : 'create.sum.projectGone')}</VerdictMark>
    </>
  );
  // A project is the only thing missing: the server and its size are known, so the picture stays whole under the reason.
  const projectOnly = missing === 'project' || missing === 'projectGone' || missing === 'projectsUnread';
  return plate({ name, color: p.color, sentence, next: p.said ? undefined : next, warn: true, ...(projectOnly && server ? bodyProps : {}) });
}
