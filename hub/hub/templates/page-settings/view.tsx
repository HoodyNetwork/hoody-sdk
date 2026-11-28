// The __ID__ page: settings (layout `settings`). Sections of SettingRows with a
// section nav kept in the URL (?section=), a summary rail, and one sticky save bar.
//
// The standard pieces, all from the kit:
//   SettingsPage + SettingRow   label and help on the start side, the control on the end side
//                               (the row's label names the control: aria-label, or htmlFor + id)
//   FormFooter as `footer`      only while the draft is dirty or a save's outcome is showing;
//                               Save is the page's one accent, so the header has no primary
//   Form                        wraps each section's fields: Enter saves, and the change outcome
//                               locks them
//   OutcomeBanner kind=pending  as the page's `notice` while a save or the delete may have gone through: Check
//                               again (only reads, never resends) and Stop tracking (the kit asks first, bound to
//                               that attempt). Both are the page's, above the read: a page that is loading or failed
//                               to read still shows them, and a read that comes back never frees them
//   DangerConfirm               types the name before the delete; a delete whose answer never came closes it, and
//                               the page's notice holds it (a read that finds the settings gone proves it)
//   EmptyState size="compact"   inside a section; the page states only for the whole page
import {
  Button,
  DangerConfirm,
  EmptyState,
  ErrorState,
  Facts,
  Form,
  FormFooter,
  OutcomeBanner,
  Section,
  Select,
  SettingRow,
  SettingsPage,
  Skeleton,
  Switch,
  TextField,
  toOutcome,
  usePendingToast,
  useStrings,
} from '@kit';
import { useEffect, useRef, useState } from 'react';
import { type Settings, type SettingsDraft, useDeleteAll, useSaveSettings, useSettings } from './data';
import { REGIONS, draftOf, isDirty, sameAsSent } from './logic';
import strings from './strings.en.json';

export default function __PASCAL__Page() {
  const t = useStrings(strings);
  const settings = useSettings();
  const header = { title: t('title'), subtitle: t('subtitle') };
  // The save and the delete are the page's, never the form's: a read that loses its data (loading again, failed)
  // unmounts the form, and an attempt kept there would go with it, unwarned, and come back with Save free.
  const attempt = useSettingsAttempt(async () => {
    const fresh = await settings.refetch();
    // Only a fresh answer proves anything: a failed read (even one that kept the old settings) leaves it unknown.
    return fresh.isError ? undefined : fresh.data;
  });
  const remove = useDeleteAttempt(async () => {
    const fresh = await settings.refetch();
    // The settings answered "not found": they are gone. Any other failed read tells nothing. A live page reads its
    // API's own not-found answer here (a 404 for this workspace), never a missing field.
    if (fresh.isError) return fresh.error?.kind === 'not_found' ? 'gone' : undefined;
    return 'there';
  });
  // The save that may have gone through: the page's notice holds it, whatever the read does.
  const sent = attempt.save.variables;
  const unknown = attempt.unresolved && attempt.outcome === 'pending' && sent !== undefined ? sent : undefined;
  // The page is left while a save is unknown: the kit's toast keeps the outcome and its Check again in reach.
  usePendingToast(unknown ? PENDING : null, attempt.check);
  // The delete that may have gone through, held the same way.
  const removing = remove.unknown;
  usePendingToast(removing ? PENDING : null, remove.check);
  const notice = unknown || removing ? (
    <>
      {unknown ? <SaveBanner attempt={attempt} unknown={unknown} /> : null}
      {removing ? <DeleteBanner remove={remove} unknown={removing} /> : null}
    </>
  ) : undefined;

  if (settings.isPending) return <SettingsPage header={header} sections={[{ id: 'general', title: t('section.general'), content: <Skeleton variant="rows" rows={4} /> }]} notice={notice} />;
  if (!settings.data) {
    return (
      <SettingsPage
        header={header}
        sections={[
          {
            id: 'general',
            title: t('section.general'),
            content: <ErrorState title={t('error.title')} body={t('error.body')} onRetry={() => void settings.refetch()} retrying={settings.isFetching} />,
          },
        ]}
        notice={notice}
      />
    );
  }
  return <SettingsForm saved={settings.data} attempt={attempt} remove={remove} unknown={unknown} removing={removing} />;
}

const PENDING = { kind: 'pending' as const };

/**
 * The page's one save and its read-back. Check again only READS: the save is done when the settings read back are what
 * was sent (logic.ts sameAsSent), and otherwise stays pending. Settings that differ never prove the save was not applied: another
 * writer may have changed a field after this save landed (AGENTS.md "Unknown outcome"), so the person's way out
 * is the warned Stop tracking. It never resends. Every read-back result is bound to the attempt it checked: one that
 * answers after that attempt was stopped or replaced changes nothing. Stop tracking frees only the attempt it was
 * opened for, and only while that attempt is still unresolved.
 */
function useSettingsAttempt(readBack: () => Promise<Settings | undefined>) {
  const save = useSaveSettings();
  const [settled, setSettled] = useState<object | null>(null);
  // What the last Check again of an attempt found, kept with the attempt it read for.
  const [result, setResult] = useState<{ of: object; kind: 'unread' | 'unknown' } | null>(null);
  // The Check again out now, kept with the attempt it reads for (a token per read: only the read that set it clears it).
  const [checking, setChecking] = useState<{ of: object; token: number } | null>(null);
  const reads = useRef(0);
  const sent = save.variables;
  // In flight, or answered "may have gone through" and not yet proved: nothing else is sent meanwhile.
  const unresolved = sent !== undefined && settled !== sent && (save.isPending || save.data?.outcome === 'pending');
  // The attempt now current and whether it is still unresolved, read after an await or a warning (a render's values
  // are that render's, and the leave toast keeps a Check again from a page that is gone).
  const current = useRef({ sent, unresolved });
  current.current = { sent, unresolved };
  return {
    save,
    unresolved,
    /** The outcome of the save sent: 'done' once a read proved it. */
    outcome: sent === undefined ? undefined : settled === sent ? ('done' as const) : (save.data?.outcome ?? (save.isError ? ('failed' as const) : undefined)),
    /** Whether a Check again is out for the attempt shown (another attempt's read never marks this one busy). */
    checkingFor: (v: object | undefined) => v !== undefined && checking?.of === v,
    /** What the last Check again of the attempt shown found ('unread': the settings could not be read). */
    resultFor: (v: object | undefined) => (v !== undefined && result?.of === v ? result.kind : undefined),
    send: (v: SettingsDraft) => {
      setSettled(null);
      setResult(null);
      save.mutate(v);
    },
    /**
     * Check again. Answers as the kit's checks do (the leave toast closes on `true`, says "Couldn't check" on `false`):
     * true once it settled the attempt, or when the attempt it was asked for is no longer tracked; false when the
     * settings could not be read; undefined while the save is still not known either way.
     */
    check: async (): Promise<boolean | undefined> => {
      const v = current.current.sent;
      if (!v || !current.current.unresolved) return true;
      const token = ++reads.current;
      setChecking({ of: v, token });
      try {
        const fresh = await readBack();
        // Answered after this attempt was stopped or replaced: it proves nothing about the one now shown.
        if (current.current.sent !== v || !current.current.unresolved) return true;
        if (!fresh) {
          setResult({ of: v, kind: 'unread' });
          return false;
        }
        if (sameAsSent(v, fresh)) {
          setSettled(v);
          // Settled now, not at the next render: a Check again pressed before it reads nothing again.
          current.current = { sent: v, unresolved: false };
          return true;
        }
        setResult({ of: v, kind: 'unknown' });
        return undefined;
      } finally {
        setChecking((c) => (c?.token === token ? null : c));
      }
    },
    /** Stop tracking the attempt the person was shown (`shown`), after the kit's warning; any other attempt stays. */
    stop: (shown: SettingsDraft) => {
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      if (current.current.sent === shown && current.current.unresolved) save.reset();
    },
  };
}

type SettingsAttempt = ReturnType<typeof useSettingsAttempt>;
type DeleteAttempt = ReturnType<typeof useDeleteAttempt>;

/** The pending save's banner, bound to the attempt shown: Check again, and Stop tracking after the kit's question. */
function SaveBanner({ attempt, unknown }: { attempt: SettingsAttempt; unknown: SettingsDraft }) {
  const t = useStrings(strings);
  const found = attempt.resultFor(unknown);
  return (
    <OutcomeBanner
      kind="pending"
      attempt={unknown}
      known={t('save.known')}
      checkLine={t('save.checkLine')}
      result={found === 'unknown' ? t('save.resultUnknown') : found === 'unread' ? t('save.resultUnread') : null}
      stopLine={t('save.stopLine')}
      onCheck={() => void attempt.check()}
      checking={attempt.checkingFor(unknown)}
      onDismiss={() => attempt.stop(unknown)}
    />
  );
}

/** The unknown delete's banner, bound to the attempt shown: Check again, and Stop tracking after the kit's question. */
function DeleteBanner({ remove, unknown }: { remove: DeleteAttempt; unknown: object }) {
  const t = useStrings(strings);
  return (
    <OutcomeBanner
      kind="pending"
      attempt={unknown}
      known={t('delete.known')}
      checkLine={t('delete.checkLine')}
      stopLine={t('delete.stopLine')}
      onCheck={() => void remove.check()}
      checking={remove.checkingFor(unknown)}
      onDismiss={() => remove.stop(unknown)}
    />
  );
}

/**
 * The page's one delete and its read-back, bound as the save is. Each press is an attempt, named by its own record (a
 * delete sends no variables). Check again only READS: the delete is done when the settings read answers that they are
 * gone; settings still there, or a read that fails another way, keep it pending. Stop tracking (the page banner's,
 * after the kit's question) frees only the attempt shown, and only while it is still unresolved.
 */
function useDeleteAttempt(readGone: () => Promise<'gone' | 'there' | undefined>) {
  const del = useDeleteAll();
  const [sent, setSent] = useState<object | null>(null);
  const [settled, setSettled] = useState<object | null>(null);
  const [checking, setChecking] = useState<{ of: object; token: number } | null>(null);
  const reads = useRef(0);
  const unresolved = sent !== null && settled !== sent && (del.isPending || del.data?.outcome === 'pending');
  const current = useRef({ sent, unresolved });
  current.current = { sent, unresolved };
  return {
    unresolved,
    busy: del.isPending,
    outcome: sent === null ? undefined : settled === sent ? ('done' as const) : (del.data?.outcome ?? (del.isError ? ('failed' as const) : undefined)),
    /** The attempt shown while its outcome is unknown. */
    unknown: unresolved && del.data?.outcome === 'pending' ? sent ?? undefined : undefined,
    checkingFor: (a: object | undefined) => a !== undefined && checking?.of === a,
    send: () => {
      const a = {};
      setSent(a);
      setSettled(null);
      current.current = { sent: a, unresolved: true };
      del.mutate();
    },
    /** Check again, answering as the kit's checks do: true once settled or no longer tracked, false when the settings
     *  could not be read, undefined while the delete is still not known either way. */
    check: async (): Promise<boolean | undefined> => {
      const a = current.current.sent;
      if (!a || !current.current.unresolved) return true;
      const token = ++reads.current;
      setChecking({ of: a, token });
      try {
        const read = await readGone();
        if (current.current.sent !== a || !current.current.unresolved) return true;
        if (read === undefined) return false;
        if (read === 'gone') {
          setSettled(a);
          current.current = { sent: a, unresolved: false };
          return true;
        }
        return undefined;
      } finally {
        setChecking((c) => (c?.token === token ? null : c));
      }
    },
    /** Stop tracking the attempt the person was shown (`shown`), after the kit's warning; any other stays. */
    stop: (shown: object) => {
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      if (current.current.sent === shown && current.current.unresolved) del.reset();
    },
  };
}

function SettingsForm({ saved, attempt, remove, unknown, removing }: { saved: Settings; attempt: SettingsAttempt; remove: DeleteAttempt; unknown: SettingsDraft | undefined; removing: object | undefined }) {
  const t = useStrings(strings);
  const [confirming, setConfirming] = useState(false);
  const sent = attempt.save.variables;
  const outcome = attempt.outcome;
  // Mounted again on a save still unknown (the read came back): the form shows what was sent, locked.
  const [draft, setDraft] = useState<SettingsDraft>(() => (attempt.unresolved && sent ? sent : draftOf(saved)));
  const set = (patch: Partial<SettingsDraft>) => setDraft((d) => ({ ...d, ...patch }));
  // Once a save is done, what was sent is the baseline (the read-back refreshes `saved` itself): the draft is clean.
  const baseline = outcome === 'done' && sent ? sent : draftOf(saved);
  const dirty = isDirty(baseline, draft);
  const submit = () => {
    if (!dirty || attempt.unresolved) return;
    attempt.send({ ...draft, name: draft.name.trim() });
  };
  const discard = () => setDraft(baseline);
  const form = { onSubmit: submit, busy: attempt.save.isPending, outcome };
  // A delete whose answer never came: the page's notice holds it, so the confirm closes and stays shut until it is
  // proved or stopped.
  const held = removing !== undefined;
  // The same notice as the page's other branches: the holds, above the read.
  const notice = unknown || removing ? (
    <>
      {unknown ? <SaveBanner attempt={attempt} unknown={unknown} /> : null}
      {removing ? <DeleteBanner remove={remove} unknown={removing} /> : null}
    </>
  ) : undefined;
  useEffect(() => {
    if (held) setConfirming(false);
  }, [held]);

  return (
    <SettingsPage
      header={{ title: t('title'), subtitle: t('subtitle') }}
      sections={[
        {
          id: 'general',
          title: t('section.general'),
          description: t('section.generalHelp'),
          content: (
            <Form {...form}>
              <SettingRow label={t('field.name')} help={t('field.nameHelp')} htmlFor="__ID__-name">
                <TextField aria-label={t('field.name')} id="__ID__-name" value={draft.name} onChange={(name) => set({ name })} reserveError />
              </SettingRow>
              <SettingRow label={t('field.region')} help={t('field.regionHelp')}>
                <Select aria-label={t('field.region')} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}`) }))} value={draft.region} onChange={(region) => set({ region })} />
              </SettingRow>
            </Form>
          ),
        },
        {
          id: 'notifications',
          title: t('section.notifications'),
          description: t('section.notificationsHelp'),
          content: (
            <>
              <Form {...form}>
                <SettingRow label={t('field.emailAlerts')} help={t('field.emailAlertsHelp')}>
                  <Switch label={t('field.emailAlerts')} isSelected={draft.emailAlerts} onChange={(emailAlerts) => set({ emailAlerts })} />
                </SettingRow>
              </Form>
              {saved.channels.length === 0 ? (
                <EmptyState icon="bell" title={t('channels.empty')} size="compact" />
              ) : (
                saved.channels.map((c) => (
                  <SettingRow key={c.id} label={c.name} help={t(`channel.${c.kind}`)} />
                ))
              )}
            </>
          ),
        },
        {
          id: 'danger',
          title: t('section.danger'),
          tone: 'danger',
          content: (
            <SettingRow label={t('danger.delete')} help={t('danger.deleteHelp')} tone="danger">
              <Button tone="danger" isDisabled={held} disabledReason={t('delete.heldReason')} onPress={() => setConfirming(true)}>
                {t('danger.deleteAction')}
              </Button>
              <DangerConfirm
                isOpen={confirming}
                onOpenChange={setConfirming}
                title={t('danger.confirmTitle')}
                body={t('danger.deleteHelp')}
                confirmLabel={t('danger.deleteAction')}
                confirmText={saved.name}
                onConfirm={() => {
                  if (!remove.unresolved) remove.send();
                }}
                busy={remove.busy}
                outcome={held ? undefined : (toOutcome(remove.outcome) ?? undefined)}
              />
            </SettingRow>
          ),
        },
      ]}
      summary={
        <Section title={t('summary.title')}>
          <Facts
            columns={1}
            items={[
              { label: t('summary.region'), value: t(`region.${saved.region}`) },
              { label: t('summary.channels'), value: saved.channels.length },
            ]}
          />
        </Section>
      }
      notice={notice}
      // The save bar exists only while there is something to save or an outcome to show; a save that may have gone
      // through is the notice's, never the bar's.
      footer={
        attempt.unresolved && outcome === 'pending' ? undefined : (dirty || outcome !== undefined ? (
          <FormFooter dirty={dirty} busy={attempt.save.isPending} outcome={outcome} onSubmit={submit} onDiscard={discard} submitLabel={t('save')} />
        ) : undefined)
      }
    />
  );
}
