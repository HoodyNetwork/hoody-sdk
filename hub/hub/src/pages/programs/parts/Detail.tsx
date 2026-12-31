// The inspector, as Computer > Backups: the program's Start, Restart and Stop in the pane's footer (ProgramFooter, the
// ListDetailPage detailFooter view.tsx passes; Logs in the header's ⋯ menu), its notes, an At a glance block of facts, one Ports list (every port's state, address and
// aliases, with Start a port as its primary) and the Sandbox.
import type { AliasRow } from '@core';
import {
  AnatomySection, Band, Button, CardScope, ConfirmDialog, DetailFooter, DetailPage, Facts, InfoTip, PixelSign, SettingRow, Stack, StatusPill, Switch, TextButton, When, placed, useDetailPane, usePageArrangement, useStrings, type FaqItem, type MenuEntry, type PixelSignName, type Translate,
} from '@kit';
import { useId, type ReactNode } from 'react';
import { type Action, type Row as ProgramRow, ask, duration, tone } from '../logic';
import strings from '../strings.en.json';
import { Ports, type AliasesFailedProps } from './Addresses';
import { PROBLEM_LOGS_ACTION } from './listPlan';
import { OpNote } from './OpNote';
import { type Op, isHeld } from './ops';
import { EditDrawer, EditNote, type EditApi } from './EditProgram';
import { RemoveDialog, RemoveNote, type RemoveApi } from './RemoveProgram';
import rs from '../run/run.module.css';
import { Sheet } from '../run/Sheet';
import { useSandboxBusy } from '../sandbox/busy';
import { SandboxPanel } from '../sandbox/SandboxPanel';
import sbStrings from '../sandbox/strings.en.json';
import { endsValue, problemText, stateLabel, stopText } from './words';

export interface Confirm {
  /** The account/realm/computer partition the confirmation was asked in. */
  part: string;
  key: string;
  act: Action;
  /** A per-port action of a range program: the confirmed part (null: the whole program). */
  port: number | null;
  /** A port-range program (links.ts programOp makes a whole stop or restart cover every part). */
  range: boolean;
}

export interface DetailProps {
  /** The window an address asked for (?win=), once, for this program. */
  initialWindow?: string | undefined;
  row: ProgramRow;
  /** Its sign, before the name. */
  sign?: PixelSignName;
  /** A phone: the name has the head for itself, whole; its state stands under it, and Logs is in the menu. */
  phone?: boolean;
  /** What it begins with: its web address, its live picture and who can open it. */
  hero?: (facts: ReactNode) => ReactNode;
  /** Where this computer's addresses are kept: a short address leads there, its card opens the site. */
  addressesHref?: string;
  /** What it belongs to, as links with their card: its computer. */
  places?: readonly { label: string; value: ReactNode }[];
  /** Hands what went wrong to the computer's agent; absent: nothing to repair. */
  onRepair?: () => void;
  /** The page's answer about system programs: linked under the system-program note when given. */
  systemFaq?: FaqItem;
  op: Op | undefined;
  confirm: Confirm | null;
  /** The page's press path; a press it sent answers with its outcome ('done' = known success), nothing otherwise. */
  onAct: (row: ProgramRow, action: Action, opts: { port: number | null; range: boolean; boot?: boolean }) => void | Promise<string | undefined>;
  onConfirm: () => void;
  onCancelConfirm: () => void;
  /** The op the control showed travels with the row (OpNote): the action names exactly that send. */
  onCheck: (row: ProgramRow, shown: Op) => void;
  onDismiss: (row: ProgramRow, shown: Op) => Promise<boolean>;
  /** Absent: no Logs page on this load (Logs controls are hidden). */
  onLogs?: (row: ProgramRow, port: number | null) => void;
  /** The list's own refresh (a program whose state the computer did not report offers it). */
  onRefresh?: () => void;
  /** Where inside a sending page its held change is checked or dismissed (OpNote senderPath). */
  senderPath?: (page: string) => string | undefined;
  /** A port's web address on this computer ('' while the computer's server is not known). */
  addressOf?: (port: number) => string;
  /** Create an alias for exactly one port (Computers' alias drawer); absent while it cannot be offered. */
  onAlias?: (port: number) => void;
  /** The program's aliases by port (logic programAliases): listed beside each port's address. */
  aliases?: ReadonlyMap<number, readonly AliasRow[]>;
  /** The alias read failed: one failed line with Try again in the Ports section's notices, for the whole table. */
  aliasesFailed?: AliasesFailedProps;
  /** The first alias read is out: one line in the Ports section's notices says the aliases are being read. */
  aliasesLoading?: boolean;
  /** Remove (view.tsx's hook): the menu's Remove for a program the person added, its confirm and its note. Absent:
   *  no Remove here. */
  remove?: RemoveApi;
  /** The computer's name, for the Remove confirm. */
  computer?: string;
  /** Edit (view.tsx's hook): the menu's Edit for a program the person added, its drawer and its note. Absent: no
   *  Edit here. */
  edit?: EditApi;
  /** The id of the sandbox-wait line under the header: view.tsx gives the same id to ProgramFooter, whose actions point
   *  at it (aria-describedby). Absent: a fresh one. */
  waitId?: string;
}

/** What holds the program's Start, Restart and Stop: its own held change, a removal or an edit out or not known yet
 *  (held), or a sandbox save of it that is sending, pending, unknown or unclear (sbHeld; core's hold or this tab's note;
 *  view.tsx run() refuses them too). Shown off, with the reason, until the hold settles or is dismissed. */
function useHolds(t: Translate<typeof strings>, row: ProgramRow, op: Op | undefined, remove: RemoveApi | undefined, edit: EditApi | undefined) {
  const held = isHeld(op) || !!remove?.busy(row.key) || !!edit?.busy(row.key);
  const sandboxBusy = useSandboxBusy();
  const sbHeld = sandboxBusy(row.key, row.id);
  return { held, sbHeld, off: held || sbHeld, disabledReason: held && !sbHeld ? t('ports.held') : undefined };
}

/** True when the program offers one of Start, Restart, Stop: view.tsx passes ProgramFooter only then, so no empty bar. */
export const hasProgramFooter = (row: ProgramRow): boolean => row.can.start || row.can.restart || row.can.stop;

export interface ProgramFooterProps extends Pick<DetailProps, 'row' | 'op' | 'onAct' | 'remove' | 'edit'> {
  /** The Detail's sandbox-wait line (DetailProps.waitId). */
  waitId: string;
}

/** The whole program's actions in the pane's footer. */
export function ProgramFooter({ row, op, onAct, remove, edit, waitId }: ProgramFooterProps) {
  const t = useStrings(strings);
  // While a change of the program is out or held (this page's, a sandbox save, a remove or an edit), the actions stay
  // in place, off, with the reason.
  const { off, sbHeld, disabledReason } = useHolds(t, row, op, remove, edit);
  const all = !!row.range;
  const v = { name: row.name || t('unnamed') };
  const act = (a: 'start' | 'restart' | 'stop', icon: 'play' | 'reload' | 'stop') => (
    <Button
      key={a}
      icon={icon}
      chip={false}
      aria-label={a !== 'start' && all ? t(`action.${a}AllName` as 'action.stopAllName', v) : t(`action.${a}Name` as 'action.startName', v)}
      isDisabled={off}
      aria-describedby={sbHeld ? waitId : undefined}
      disabledReason={disabledReason}
      onPress={() => onAct(row, a, { port: null, range: all })}
    >
      {t(`action.${a}`)}
    </Button>
  );
  return (
    <DetailFooter>
      {row.can.start && act('start', 'play')}
      {row.can.restart && act('restart', 'reload')}
      {row.can.stop && act('stop', 'stop')}
    </DetailFooter>
  );
}

/** Show the program’s state, available actions, ports and sandbox policy. */
export function Detail({ row, initialWindow, sign, phone = false, hero, places = [], addressesHref, onRepair, systemFaq: _systemFaq, op, confirm, onAct, onConfirm, onCancelConfirm, onCheck, onDismiss, onLogs, onRefresh, senderPath, addressOf, onAlias, aliases, aliasesFailed, aliasesLoading = false, remove, computer = '', edit, waitId: givenWaitId }: DetailProps) {
  const t = useStrings(strings);
  // The theme's arrangement of the program's detail (running/main, nest `detail`): its body (program-main: At a glance,
  // Ports, Sandbox) and its own footer (program-actions) are blocks it may leave out. The notes about a change that may
  // have gone through, the problem line and the dialogs always draw. FULL draws everything, as before.
  const detailArr = usePageArrangement('programs').screen('running', 'main')?.nested.detail;
  const showMain = placed(detailArr, 'programs.program-main');
  // A removal of the program that is being sent or is not known yet holds its other actions, as a held change does.
  const rmAttempt = remove?.attempt(row.key);
  const edAttempt = edit?.attempt(row.key);
  const ts = useStrings(sbStrings);
  const { held, sbHeld, off, disabledReason } = useHolds(t, row, op, remove, edit);
  // The reason is written once under the header (the footer's actions and the boot switch point at it); the Ports
  // table says it once more in its own notices, and each port action carries it as its disabled reason.
  const ownWaitId = useId();
  const waitId = givenWaitId ?? ownWaitId;
  const asked = confirm && confirm.key === row.key ? confirm : null;
  const question = asked ? ask(row, asked.act) : null;
  const nameText = row.name || t('unnamed');
  // A program that needs a look says what went wrong in one line under the header, pointing at its log (and, for a
  // state the computer did not report, offering the list's refresh), unless an action's own note is speaking for it.
  const problem = op ? null : problemText(t, nameText, row.state, row.exitCode, row.refused);
  const unknown = row.state === 'unknown';
  const all = !!row.range;
  const v = { name: nameText };

  // The ⋯ menu: Logs, then (a program the person added only) Remove, which asks first. While another change of the
  // program is held or out the menu leaves Remove out (the row's own menu shows it off with the reason; the note here
  // says what is held): a second reason line here takes the panel past its explanation budget.
  const canRemove = !!remove?.offers(row);
  // Edit (name and command), under the same rule, before Remove.
  const canEdit = !!edit?.offers(row);
  const menu: MenuEntry[] = [
    ...(onLogs ? [{ id: 'logs', label: t('action.logsName', v), onAction: () => onLogs(row, null) }] : []),
    ...((canRemove || canEdit) && !off && onLogs ? ['-' as const] : []),
    ...(canEdit && !off ? [{ id: 'edit', label: t('action.editName', v), icon: 'pen' as const, opens: true, onAction: () => edit?.ask(row) }] : []),
    ...(canRemove && !off ? [{ id: 'remove', label: t('action.removeName', v), icon: 'trash' as const, tone: 'danger' as const, opens: true, onAction: () => remove?.ask(row) }] : []),
  ];
  // Its log, and for one that needs a look the agent's repair, stand in the head: one press, as on its card.
  const pane = useDetailPane();
  const logsInHead = !!onLogs && !phone;
  const headerActions = logsInHead || onRepair ? (
    <>
      {onRepair ? <Button chip={false} onPress={onRepair}>{t('fix.agent')}</Button> : null}
      {logsInHead ? <Button chip={false} aria-label={t('action.logsName', v)} onPress={() => onLogs(row, null)}>{t('action.logs')}</Button> : null}
    </>
  ) : undefined;

  // Editable startup follows the read-only facts. System programs carry a caution beside Kind.
  // State lives in the header pill unless the computer could not read it; ports live in the Ports section.
  const lastStop = row.state !== 'running' && row.state !== 'starting' ? stopText(t, row.stop) : null;
  const showStartup = row.scope !== 'temporary' && (row.can.boot || row.lazy || row.boot);
  const startup = row.can.boot ? (
    <Switch
      label={t('bootSwitch')}
      isSelected={row.boot}
      isDisabled={off}
      // As the footer's actions: a sandbox change's wait is the line under the header, a held change says its own reason.
      aria-describedby={sbHeld ? waitId : undefined}
      disabledReason={disabledReason}
      onChange={(on) => onAct(row, 'boot', { port: null, range: all, boot: on })}
    />
  ) : row.lazy ? t('lazy') : t('boot');
  const kindValue = row.scope === 'system'
    ? <>{t('kind.system')} <InfoTip text={t('sysHint')} subject={t('kind.system')} /></>
    : t(`kind.${row.scope}`);
  const facts = [
    { label: t('fact.kind'), value: kindValue },
    ...places,
    ...(!row.known ? [{ label: t('fact.state'), value: t('unreadable') }] : []),
    ...(row.up !== null ? [{ label: t('fact.up'), value: duration(row.up) }] : []),
    ...(row.policy ? [{ label: t('fact.restarts'), value: t(row.policy === 'always' ? 'pol.always' : row.policy === 'unexpected' ? 'pol.crash' : 'pol.once') }] : []),
    ...(showStartup && !row.can.boot ? [{ label: t('fact.startup'), value: startup }] : []),
    ...(row.ends !== null ? [{ label: t('fact.ends'), value: <When at={row.ends} text={endsValue(t, row.ends)} /> }] : []),
    ...(lastStop !== null && row.stop?.at != null ? [{ label: t('fact.lastStop'), value: <When at={row.stop.at} text={lastStop} /> }] : []),
  ];

  // Startup is one more line of the same list: no gap sets it apart.
  const factList = (
    <div className={rs.factList}>
      <Facts layout="spec" columns={1} items={facts} label={t('detail.facts')} />
      {showStartup && row.can.boot ? <SettingRow fact label={t('fact.startup')}>{startup}</SettingRow> : null}
    </div>
  );

  // An action in progress shows in the header's status pill.
  const workingHeader = op?.status === 'working'
    ? (op.port === null && (op.act === 'start' || op.act === 'stop' || op.act === 'restart') ? t(`op.w.${op.act}` as 'op.w.stop', v) : t('op.working'))
    : null;
  const statePill = workingHeader
    ? <StatusPill tone="neutral" dot>{workingHeader}</StatusPill>
    : <StatusPill tone={tone(row.state)} dot>{stateLabel(t, row.state, row.exitCode, row.downloading)}</StatusPill>;

  return (
    // The kit detail: in the list pane it draws the DetailHeader with its × (Close details), as every page's
    // inspector does.
    <DetailPage
      header={{
        title: nameText,
        ...(sign ? { leading: <PixelSign name={sign} size={32} /> } : {}),
        ...(phone ? {} : { meta: statePill }),
        ...(headerActions ? { actions: headerActions } : {}),
      }}
      {...(phone ? { titleWraps: true, titleIsName: true } : {})}
      {...(menu.length ? { menu } : {})}
      // In a list's pane the host passes ProgramFooter as the pane's detailFooter (a bar under the scrolling detail). A
      // host with no pane (the details alone) has no such slot: the details draw the same footer themselves.
      {...(!pane && hasProgramFooter(row) ? { footer: <ProgramFooter row={row} op={op} onAct={onAct} remove={remove} edit={edit} waitId={waitId} /> } : {})}
      arrangement={detailArr}
      blocks={{ footer: 'programs.program-actions' }}
    >
      <CardScope panelSections>
      <Stack gap={4}>
        {phone ? <div>{statePill}</div> : null}
        {sbHeld &&<p id={waitId}>{ts('sb.actionsWait')}</p>}
        {problem && (
          <Band
            tone={unknown ? 'warn' : 'danger'}
            size="table"
            /* noDetails: the program's state from the overview, not a rejection; no error to show */
            // Logs is the header menu's: the note points at it and adds no second button, except where listPlan says
            // the note carries its own (the terminal, whose header folds Logs into its menu).
            actions={
              unknown && onRefresh ? <TextButton onPress={onRefresh}>{t('problem.refresh')}</TextButton>
              : PROBLEM_LOGS_ACTION && onLogs && !unknown ? <TextButton onPress={() => onLogs(row, null)}>{t('action.logs')}</TextButton>
              : undefined
            }
          >
            {onLogs && !unknown && !row.refused ?`${problem} ${t('problem.why')}` : problem}
          </Band>
        )}
        {!op && row.waits && <Band tone="neutral" size="table">{t(`why.waits.${row.waits}`)}</Band>}
        {/* The system-program confirm is a Dialog; the "these keep the computer working" note stays
            once, behind the Kind InfoTip. */}
        <ConfirmDialog overlayId="programs-confirm"
          isOpen={!!(asked && question)}
          onOpenChange={(open) => !open && onCancelConfirm()}
          title={asked ? t(`ask.${asked.act}T` as 'ask.stopT', { name: nameText }) : ''}
          body={asked && question ? t('ask.body', { name: nameText, computer: computer || t('computer.this') }) : undefined}
          consequences={asked && question ? [
            ...(question.dep ? [t(`dep.${question.dep}` as 'dep.agent')] : []),
            // This page runs through the daemon: once it is stopped, nothing can be started from here.
            // What a restart is needs no line of its own beside what stops answering meanwhile.
            ...(asked.act === 'restart' && question.dep ? [] : [t(asked.act === 'restart' ? 'ask.restartFoot' : question.dep === 'daemon' ? 'ask.footDaemon' : 'ask.foot')]),
          ] : []}
          consequenceIcons={question?.dep ? ['warn', 'programs'] : ['programs']}
          confirmIcon={asked?.act === 'restart' ? 'reload' : 'stop'}
          confirmLabel={asked ? t(`ask.${asked.act}Go` as 'ask.stopGo') : ''}
          // Stop and restart are plain confirms with the accent action: nothing is deleted.
          onConfirm={onConfirm}
        />
        {remove && <RemoveDialog api={remove} computer={computer} rowKey={row.key} />}
        {edit && <EditDrawer api={edit} rowKey={row.key} />}
        {/* One note of the two. Only one of them can be working or not known (each waits for the other), and that one
            comes first: its Check again must not sit behind the other's settled refusal. An edit's refusal is the open
            drawer's own line, so it is not said here a second time. */}
        {edAttempt && edit && (edit.busy(row.key) || (!rmAttempt && edit.asked?.key !== row.key)) ? (
          <EditNote askDismiss={initialWindow === 'dismiss-edit'} attempt={edAttempt} onCheck={(a) => edit.check(row.key, a)} onDismiss={(a) => edit.dismiss(row.key, a)} />
        ) : rmAttempt && remove ? (
          <RemoveNote askDismiss={initialWindow === 'dismiss-remove'} attempt={rmAttempt} onCheck={(a) => remove.check(row.key, a)} onDismiss={(a) => remove.dismiss(row.key, a)} />
        ) : null}
        {op && op.status !== 'working' && <OpNote askDismiss={initialWindow === 'dismiss-operation'} op={op} name={nameText} onCheck={(o) => onCheck(row, o)} onDismiss={(o) => onDismiss(row, o)} {...(senderPath ? { senderPath } : {})} />}
        {showMain ? (
        <>
        <Sheet {...(hero || row.scope === 'temporary' ? {} : { sign: 'list' as const })}>
          {hero ? hero(factList) : (
            <AnatomySection id="glance" title={t('detail.glance')} headless={row.scope === 'temporary'}>{factList}</AnatomySection>
          )}
        </Sheet>
        <Sheet sign="plug"><Ports
          initialWindow={initialWindow}
          key={row.key}
          row={row}
          nameText={nameText}
          held={held}
          sbHeld={sbHeld}
          onAct={(a, o) => onAct(row, a, o)}
          {...(onLogs ? { onLogs: (port: number) => onLogs(row, port) } : {})}
          {...(addressOf ? { addressOf } : {})}
          {...(onAlias ? { onAlias } : {})}
          {...(aliases ? { aliases } : {})}
          {...(addressesHref ? { addressesHref } : {})}
          {...(aliasesFailed ? { aliasesFailed } : {})}
          aliasesLoading={aliasesLoading}
        /></Sheet>
        <Sheet sign="shield"><SandboxPanel computer={computer} {...(initialWindow ? { initialWindow } : {})} key={`sandbox|${row.key}`} row={row} onRestart={() => onAct(row, 'restart', { port: null, range: all })} restartHeld={off} /></Sheet>
        </>
        ) : null}
      </Stack>
      </CardScope>
    </DetailPage>
  );
}
