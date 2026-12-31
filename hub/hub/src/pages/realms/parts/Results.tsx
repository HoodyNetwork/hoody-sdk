// What Create did, inside the New realm window: the name's outcome, each computer's state, the checks and second sends, and
// the way on. "Not there" after a lost send is a reading, not a failure.
import {
  AnatomySection, Band, Button, ComputerLetter, ConfirmDialog, DataTable, ErrorDetails, Facts, InlineActions, MarkCell, Outcome, Row, RowNote, Stack, StatusPill, SubSection,
  createColumnHelper, errorSentence, useErrorInfo, useStrings, useWindow, type OutcomeLike,
} from '@kit';
import { StateWord, type ThingState } from '@kit/look';
import { REALM_LIMIT_CODE, type RealmColor } from '@core';
import { computersIn } from '../links';
import { REALM_IDS_UNREADABLE, notSeenText, stillOut, summary, type Engine, type EngineState, type ItemState } from '../logic';
import strings from '../strings.en.json';
import { ColourName } from './ColourName';

const READY = { kind: 'ready' } as const;
const RESENDABLE: ReadonlySet<ItemState> = new Set(['missing', 'changed', 'failed', 'gone']);
const TONE: Record<ItemState, ThingState['tone']> = {
  waiting: 'off', sending: 'soon', saved: 'on', unknown: 'unsure', unchecked: 'unsure', changed: 'wait', gone: 'wait', missing: 'bad', failed: 'bad',
};
// An earlier send still out may land yet: a refusal or a read without the realm is about the latest try only.
const toneOf = (it: EngineState['items'][number]) => (it.sent !== null && (it.state === 'missing' || it.state === 'failed') ? 'unsure' : TONE[it.state]);

/** A computer's send the account's Realm limit refused: the one sentence every surface shows for it, with its details. */
function LimitRefused({ error }: { error: unknown }) {
  const t = useStrings(strings);
  const info = useErrorInfo(error);
  return <Band tone="warn" error={error}>{info ? errorSentence(info) : t('limit.reached')}</Band>;
}

function itemLabel(it: EngineState['items'][number]): `item.${ItemState}` | 'item.notSeen' | 'item.unread' | 'item.retryRefused' | 'item.unreadable' {
  if (it.state === 'unchecked' && it.sent === null) return 'item.unread';
  if (it.state === 'missing' && it.sent !== null) return 'item.notSeen';
  if (it.state === 'failed' && it.sent !== null) return 'item.retryRefused';
  // The API could not read the computer's stored realms, so it saved nothing (its own sentence, not a bare Refused).
  if (it.state === 'failed' && it.code === REALM_IDS_UNREADABLE) return 'item.unreadable';
  return `item.${it.state}`;
}

const NAME_TEXT: Record<string, 'name.takenNow' | 'name.unreadNow' | 'name.unsafeNow' | 'name.lost'> = { NAME_TAKEN: 'name.takenNow', NAMES_UNREAD: 'name.unreadNow', CAS_REQUIRED: 'name.unsafeNow', NAME_LOST: 'name.lost' };
// The latest try's reason while an earlier one is still out: no "nothing was saved", which that one may undo.
const NAME_WHY: Record<string, 'name.whyTaken' | 'name.whyUnread' | 'name.whyUnsafe'> = { NAME_TAKEN: 'name.whyTaken', NAMES_UNREAD: 'name.whyUnread', CAS_REQUIRED: 'name.whyUnsafe' };

/** What Create did: the name's outcome, each computer's state, the checks and second sends, and the way on. */
export function Results({
  run,
  color,
  colorsById,
  isBrowser,
  onOpen,
  canOpen,
  onRestart,
}: {
  run: { e: Engine; s: EngineState };
  color: RealmColor;
  colorsById: ReadonlyMap<string, string | null | undefined>;
  isBrowser: boolean;
  onOpen: (to: string) => void;
  canOpen: boolean;
  onRestart: () => void;
}) {
  const t = useStrings(strings);
  const { e, s } = run;
  const sum = summary(s);
  const n = s.name;
  // An earlier name send still out may land yet: whatever the latest read or try said, the outcome stays pending
  // (Check again reads); a refusal is said to be about the latest try only.
  const outLater = n.out && n.state !== 'saved' && n.state !== 'sending';
  const nameOutcome: OutcomeLike | null =
    n.state === 'saved' ? { kind: 'done' }
      : n.state === 'unknown' ? { kind: 'pending', message: t(n.code === 'NAME_UNCHECKED' ? 'name.unchecked' : n.unread ? 'name.unread' : 'name.mayNotSave') }
        : outLater && n.state === 'missing' ? { kind: 'pending', message: t(notSeenText(n)) }
        : outLater ? { kind: 'pending', message: t('name.retryRefused', { why: t(NAME_WHY[n.code ?? ''] ?? 'name.whyRefused') }) }
        : n.state === 'missing' ? { kind: 'failed', message: t(NAME_TEXT[n.code ?? ''] ?? 'name.lost') }
          : n.state === 'failed' ? { kind: n.notSent ? 'not_sent' : 'failed', message: t(NAME_TEXT[n.code ?? ''] ?? 'name.refused') }
            : null;
  const done = s.phase === 'done' && n.state === 'saved';
  const joined = s.items.filter((it) => it.state === 'saved').map((it) => it.name);
  const has = (st: ItemState) => s.items.some((it) => it.state === st);
  // A computer whose lost send core still holds: adding it again is offered with this warning in view. When its
  // realms moved since, the earlier send would put back the set it had then, so that one says so.
  const held = s.items.some((it) => it.sent !== null && RESENDABLE.has(it.state) && it.state !== 'changed');
  const heldMoved = s.items.some((it) => it.sent !== null && it.state === 'changed');
  const counts = (['saved', 'unknown', 'refused', 'waiting'] as const).filter((k) => sum[k] > 0);
  const [dismissing, setDismissing] = useWindow('realm-stop-tracking');
  // The repair question, with the computers it was asked for (their names as shown then).
  const unreadable = s.items.filter((it) => it.state === 'failed' && it.code === REALM_IDS_UNREADABLE && !it.notSent && it.sent === null);
  const [repairing, setRepairing] = useWindow('realm-repair');
  const repairOpen = repairing && e.canRepairComputers();
  const notes = [
    ...(s.items.some((it) => it.state === 'unknown' || stillOut(it)) ? [{ label: t('items.check'), value: t('items.unknownHelp') }] : []),
    ...(e.canDismissHeld() ? [{ label: t('items.dismissHeld'), value: t('items.heldSavedHelp') }] : []),
    ...(s.items.some((it) => it.sent !== null && it.code === 'ELSEWHERE') ? [{ label: t('items.elsewhereLabel'), value: t('items.heldElsewhereHelp') }] : []),
    ...(has('changed') ? [{ label: t('item.changed'), value: t('items.changedHelp') }] : []),
    ...(has('gone') ? [{ label: t('item.gone'), value: t('items.goneHelp') }] : []),
    ...(unreadable.length > 0 ? [{ label: t('item.unreadable'), value: t('items.unreadableHelp') }] : []),
    ...(held ? [{ label: t('items.heldLabel'), value: t('items.heldHelp') }] : []),
    ...(heldMoved ? [{ label: t('items.heldMovedLabel'), value: t('items.heldMovedHelp') }] : []),
  ];
  const sendKey = !has('waiting') ? 'items.resend' : s.items.some((it) => RESENDABLE.has(it.state)) ? 'items.rest' : 'items.start';
  const sendLabel = t(sendKey);
  const singleInlineSend = s.items.length === 1 && e.canSendComputers() && !e.canCheckComputers() && !e.canRepairComputers() && !e.canDismissHeld();
  const icol = createColumnHelper<EngineState['items'][number]>();
  const columns = [
    icol.accessor('name', {
      header: t('col.name'),
      meta: { priority: 1 },
      cell: (c) => <MarkCell mark={<ComputerLetter name={c.getValue()} color={colorsById.get(c.row.original.id)} />}>{c.getValue()}</MarkCell>,
    }),
    icol.accessor('state', {
      header: t('col.state'),
      meta: { list: 'status' },
      cell: (c) => {
        const it = c.row.original;
        return (
          <Row gap={2} align="center" wrap>
            <StateWord tone={toneOf(it)} label={t(itemLabel(it))} />
            {it.state === 'failed' && it.error != null ? <ErrorDetails error={it.error} mode="button" /> : null}
            {singleInlineSend ? <Button size="sm" onPress={() => void e.sendComputers()}>{t(sendKey)}</Button> : null}
          </Row>
        );
      },
    }),
  ];
  const itemActions = [
    ...(e.canCheckComputers() ? [{ id: 'items-check', label: t('items.check'), icon: 'reload' as const, onPress: () => void e.checkComputers() }] : []),
    ...(e.canRepairComputers() ? [{ id: 'items-repair', label: t('repair.action'), tone: 'danger' as const, opens: 'dialog' as const, onPress: () => setRepairing(true) }] : []),
    ...(e.canDismissHeld() ? [{ id: 'items-dismiss', label: t('items.dismissHeld'), tone: 'danger' as const, opens: 'dialog' as const, onPress: () => setDismissing(true) }] : []),
    ...(!singleInlineSend && e.canSendComputers() ? [{ id: 'items-send', label: sendLabel, onPress: () => void e.sendComputers() }] : []),
  ];
  const itemsBlock = (
    <>
      <DataTable bare presentation={isBrowser ? 'list' : 'auto'} label={t('items.table')} data={s.items} columns={columns} getRowId={(r) => r.id} sortParam={false} noViewMenu />
      {/* What each state or action in the list means, only the ones in view: one list, each sentence under the
          words the list or its buttons use. */}
      {notes.length > 0 && <Facts layout="plain" columns={1} label={t('items.notes')} items={notes} />}
      {itemActions.length > 0 && <InlineActions label={t('items.actions')} actions={itemActions} />}
    </>
  );
  const doneTitle = sum.kind === 'empty' ? t('done.empty', { name: s.alias }) : sum.kind === 'ok' ? t('done.ok', { name: s.alias }) : t('done.made', { name: s.alias });
  return (
    <Stack gap={4}>
      <ConfirmDialog
        sign="clock"
        overlayId="realm-stop-tracking"
        isOpen={dismissing && e.canDismissHeld()}
        onOpenChange={(o) => { if (!o) setDismissing(false); }}
        tone="danger"
        title={t('dismiss.title')}
        body={t('dismiss.body')}
        confirmIcon="x"
        confirmLabel={t('dismiss.go')}
        onConfirm={() => { setDismissing(false); void e.dismissHeld(); }}
      />
      <ConfirmDialog
        sign="shield"
        overlayId="realm-repair-realms"
        isOpen={repairOpen}
        onOpenChange={(o) => { if (!o) setRepairing(false); }}
        tone="danger"
        title={t('repair.title')}
        body={t('repair.body', { names: unreadable.map((it) => it.name).join(', '), realm: s.alias })}
        confirmIcon="realm"
        confirmLabel={t('repair.go')}
        onConfirm={() => { setRepairing(false); void e.repairComputers(); }}
      />
      {!done && (
        n.state === 'sending' ? (
          <StatusPill tone="info">{t('name.saving')}</StatusPill>
        ) : (
          <Outcome
            variant="block"
            outcome={nameOutcome}
            error={n.error}
            // "Not made" only when no earlier write may still land; with one, the earlier-try sentence stays the body
            // (error= alone would replace it with the generic pending words) and the refusal's facts stay in Details.
            title={n.state === 'failed' && n.error && !n.out ? t('name.notMade') : undefined}
            detail={outLater ? nameOutcome?.message : undefined}
            doneText={t(n.code === 'RENAMED' ? 'name.renamed' : 'name.saved', { name: s.alias })}
            onCheck={e.canCheckName() ? () => e.checkName() : undefined}
            onRetry={!outLater && e.canSendName() ? () => void e.sendName() : undefined}
            actions={outLater && e.canSendName() ? <Button size="sm" onPress={() => void e.sendName()}>{t('name.tryAgain')}</Button> : undefined}
          />
        )
      )}
      {!done && e.canRestart() && (
        <InlineActions
          label={t('name.actions')}
          actions={[{ id: 'restart', label: t('restart'), icon: 'arrow-left' as const, onPress: onRestart }]}
        />
      )}
      {!done && e.limitRefused() && <LimitRefused error={s.items.find((it) => it.code === REALM_LIMIT_CODE)?.error} />}
      {s.phase === 'stopped' && <Band tone="warn" /* noDetails: the page was left or the realm switched: what was not sent stays unsent, nothing was refused */>{t('stopped')}</Band>}
      {!done && s.items.length > 0 && (
        <AnatomySection id="new-realm-items" state={READY} title={t('items.title')}>
          {itemsBlock}
        </AnatomySection>
      )}
      {done && (
        <AnatomySection id="new-realm-done" state={READY} title={doneTitle} {...(n.code === 'RENAMED' ? { description: t('name.renamed', { name: s.alias }) } : {})}>
          {e.limitRefused() && <LimitRefused error={s.items.find((it) => it.code === REALM_LIMIT_CODE)?.error} />}
          {/* What was made comes first, as the steps before showed it. Only computers a read or an answer proved in the realm
              are listed. */}
          <Facts
            layout="spec"
            columns={3}
            items={[
              { label: t('summary.name'), value: s.alias },
              { label: t('summary.color'), value: <ColourName color={color} label={t(`color.${color}`)} /> },
              { label: t('done.joined'), value: joined.length ? joined.join(', ') : t('done.joinedNone') },
            ]}
          />
          {s.items.length > 0 && (
            <SubSection title={t('items.title')} state={READY}>
              {/* How many got in and how many did not, one line each, above the rows they sum up. */}
              {sum.kind === 'part' && counts.map((k) => <RowNote key={k}>{t(`count.${k}`, { count: sum[k] })}</RowNote>)}
              {itemsBlock}
            </SubSection>
          )}
          {canOpen && <RowNote>{t('done.newComputersV')}</RowNote>}
          {/* The shell's realm-link key, so the shell switches to the new realm first (?realm= is only the Computers
              filter: without it a computer from Get lands in no realm). */}
          {canOpen && (
            <InlineActions
              label={t('done.actions')}
              size="md"
              primary={{ id: 'open', label: t('open'), onPress: () => onOpen(computersIn(s.id)) }}
              actions={[{ id: 'get', label: t('get'), onPress: () => onOpen(computersIn(s.id, true)) }]}
            />
          )}
        </AnatomySection>
      )}
    </Stack>
  );
}
