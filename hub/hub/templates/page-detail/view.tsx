// The __ID__ page: one record (layout `detail`). The header names the record and
// carries its one primary (Edit); tabs split the body and stay in the URL (?tab=); the facts
// rail (aside) holds the id, owner and dates. Edits open in a drawer (?edit=1).
//
// The standard pieces, all from the kit:
//   DetailPage   header, tabs (?tab), aside facts, a sticky footer when actions must stay in reach
//   Drawer + Form + FormFooter   edits; "Saved" in the footer
//   OutcomeBanner kind=pending  a rename whose answer never came, above the locked form: Check again (only reads)
//                               and Stop tracking (the kit asks first, bound to the attempt shown); on the page
//                               itself while the record is loading or could not be read, so it is never out of reach
//   EmptyState / ErrorState size="compact" inside a tab or section, the page states otherwise
import {
  DetailPage,
  Drawer,
  DrawerCancel,
  EmptyState,
  ErrorState,
  Facts,
  Form,
  FormFooter,
  OutcomeBanner,
  Section,
  Skeleton,
  StatusPill,
  TextField,
  WidgetList,
  WidgetRow,
  formatBytes,
  formatDateTime,
  useDrawerParam,
  usePendingToast,
  useStrings,
  type Tone,
} from '@kit';
import { useRef, useState } from 'react';
import { type RecordDetail, type RecordStatus, useRecord, useSaveRecord } from './data';
import { type SentRename, canRename, sameAsSent } from './logic';
import strings from './strings.en.json';

const TONE: Record<RecordStatus, Tone> = { active: 'ok', paused: 'neutral', failed: 'danger' };

export default function __PASCAL__Page() {
  const t = useStrings(strings);
  const record = useRecord();
  const [editing, openEdit, closeEdit] = useDrawerParam('edit');
  // The rename attempt is the page's, never the drawer's: closing the drawer keeps an unknown save, and reopening it
  // shows Check again (AGENTS.md "Attempts bind to their target").
  const attempt = useRenameAttempt(async () => {
    const fresh = await record.refetch();
    // Only a fresh answer proves anything: a failed read (even one that kept the old record) leaves it unknown.
    return fresh.isError ? undefined : fresh.data;
  });
  // The name the record had when the last rename was sent: once the record no longer shows it (the read-back, or
  // another writer), the record's own name is the drawer's baseline again.
  const [sentFrom, setSentFrom] = useState<{ of: object; name: string } | null>(null);
  // Without the record there is no drawer: a rename that may have gone through is shown on the page instead, with its
  // Check again and Stop tracking, until the record is back.
  const sent = attempt.save.variables;
  const held = attempt.unresolved && attempt.outcome === 'pending' && sent !== undefined ? sent : undefined;
  const banner = held ? <RenameBanner attempt={attempt} unknown={held} /> : undefined;

  if (record.isPending) {
    return (
      <DetailPage header={{ title: t('title') }} banner={banner}>
        <Skeleton variant="detail" />
      </DetailPage>
    );
  }
  if (!record.data) {
    return (
      <DetailPage header={{ title: t('title') }} banner={banner}>
        <ErrorState title={t('error.title')} body={t('error.body')} onRetry={() => void record.refetch()} retrying={record.isFetching} />
      </DetailPage>
    );
  }

  const r = record.data;
  return (
    <>
      <DetailPage
        header={{
          title: r.name,
          meta: (
            <StatusPill tone={TONE[r.status]} dot>
              {t(`status.${r.status}`)}
            </StatusPill>
          ),
          subtitle: r.realm,
          primary: { label: t('action.edit'), icon: 'pen', onPress: () => openEdit('1') },
        }}
        tabs={[
          {
            id: 'overview',
            label: t('tab.overview'),
            content: (
              <Section title={t('overview.title')} description={t('overview.body')}>
                <Facts
                  columns={2}
                  items={[
                    { label: t('fact.size'), value: formatBytes(r.sizeBytes) },
                    { label: t('fact.created'), value: formatDateTime(r.createdAt) },
                  ]}
                />
              </Section>
            ),
          },
          {
            id: 'activity',
            label: t('tab.activity'),
            badge: r.activity.length > 0 ? r.activity.length : undefined,
            content: (
              <Section title={t('activity.title')}>
                {r.activity.length === 0 ? (
                  <EmptyState icon="clock" title={t('activity.empty')} size="compact" />
                ) : (
                  <WidgetList label={t('activity.list')}>
                    {r.activity.map((a) => (
                      <WidgetRow key={a.id} label={a.text} meta={formatDateTime(a.at)} />
                    ))}
                  </WidgetList>
                )}
              </Section>
            ),
          },
        ]}
        aside={
          <Section title={t('aside.title')}>
            <Facts
              columns={1}
              items={[
                { label: t('fact.id'), id: r.id },
                { label: t('fact.owner'), value: r.owner },
                { label: t('fact.realm'), value: r.realm },
                { label: t('fact.created'), value: formatDateTime(r.createdAt) },
              ]}
            />
          </Section>
        }
      />
      {editing !== undefined && (
        <EditDrawer record={r} attempt={attempt} sentFrom={sentFrom} onSent={(of, name) => setSentFrom({ of, name })} onClose={closeEdit} />
      )}
    </>
  );
}

type RenameAttempt = ReturnType<typeof useRenameAttempt>;

const PENDING = { kind: 'pending' as const };

/**
 * The page's one rename and its read-back. Check again only READS: it settles the rename as done when the fresh
 * record is what was sent (logic.ts sameAsSent), and otherwise keeps it pending. A record under another name
 * never proves the rename was not applied: another writer may have renamed it after this rename landed (AGENTS.md
 * "Unknown outcome"), so the person's way out is the warned Stop tracking. It never resends. Every read-back
 * result is bound to the attempt it checked: one that answers after that attempt was stopped or replaced changes
 * nothing. Stop tracking frees only the attempt it was opened for, and only while that attempt is still unresolved.
 */
function useRenameAttempt(readBack: () => Promise<RecordDetail | undefined>) {
  const save = useSaveRecord();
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
  // are that render's, and the leave toast keeps a Check again from a drawer that is gone).
  const current = useRef({ sent, unresolved });
  current.current = { sent, unresolved };
  return {
    save,
    unresolved,
    /** The outcome of the rename sent: 'done' once a read proved it. */
    outcome: sent === undefined ? undefined : settled === sent ? ('done' as const) : (save.data?.outcome ?? (save.isError ? ('failed' as const) : undefined)),
    /** Whether a Check again is out for the attempt shown (another attempt's read never marks this one busy). */
    checkingFor: (v: object | undefined) => v !== undefined && checking?.of === v,
    /** What the last Check again of the attempt shown found ('unread': the record could not be read). */
    resultFor: (v: object | undefined) => (v !== undefined && result?.of === v ? result.kind : undefined),
    send: (v: SentRename) => {
      setSettled(null);
      setResult(null);
      save.mutate(v);
    },
    /**
     * Check again. Answers as the kit's checks do (the leave toast closes on `true`, says "Couldn't check" on `false`):
     * true once it settled the attempt, or when the attempt it was asked for is no longer tracked; false when the
     * record could not be read; undefined while the rename is still not known either way.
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
    stop: (shown: SentRename) => {
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      if (current.current.sent === shown && current.current.unresolved) save.reset();
    },
  };
}

/** The pending rename's banner, bound to the attempt shown: Check again, and Stop tracking after the kit's question. */
function RenameBanner({ attempt, unknown }: { attempt: RenameAttempt; unknown: SentRename }) {
  const t = useStrings(strings);
  const found = attempt.resultFor(unknown);
  return (
    <OutcomeBanner
      kind="pending"
      attempt={unknown}
      known={t('edit.known')}
      checkLine={t('edit.checkLine')}
      result={found === 'unknown' ? t('edit.resultUnknown') : found === 'unread' ? t('edit.resultUnread') : null}
      stopLine={t('edit.stopLine')}
      onCheck={() => void attempt.check()}
      checking={attempt.checkingFor(unknown)}
      onDismiss={() => attempt.stop(unknown)}
    />
  );
}

/**
 * Rename in a drawer. "Saved" lives in the footer; a rename that may have gone through is the kit OutcomeBanner above
 * the locked form (Check again, and Stop tracking after its own warning, bound to this attempt), with Close as the
 * footer.
 */
function EditDrawer({ record, attempt, sentFrom, onSent, onClose }: {
  record: RecordDetail;
  attempt: RenameAttempt;
  sentFrom: { of: object; name: string } | null;
  onSent: (sent: object, from: string) => void;
  onClose: () => void;
}) {
  const t = useStrings(strings);
  const sent = attempt.save.variables;
  const mine = sent !== undefined && sent.id === record.id;
  const last = mine ? attempt.outcome : undefined;
  // The settled save this drawer found when it opened (an earlier drawer's): its "Saved" is not shown here again.
  const [before] = useState(() => (mine && !attempt.unresolved && last !== 'pending' ? sent : undefined));
  const outcome = sent !== undefined && sent === before ? undefined : last;
  // Once Saved, the sent name is the accepted one and the baseline, until the record shows a name other than the one
  // it had when the rename was sent (the read-back refreshed it, or someone renamed it since): then the record's.
  const moved = sentFrom !== null && sentFrom.of === sent && record.name !== sentFrom.name;
  const base = last === 'done' && sent && !moved ? sent.name : record.name;
  const pendingHere = mine && attempt.unresolved;
  // Reopened on its own unknown save: the form shows what was sent (locked), never the record's current name. Reopened
  // after it was Saved: the baseline, so the draft starts clean.
  const [name, setName] = useState(pendingHere && sent ? sent.name : base);
  const dirty = canRename(base, name);
  const busy = attempt.save.isPending && mine;
  // This drawer's rename may have gone through: the banner holds it (the form stays locked through its outcome).
  const unknown = pendingHere && outcome === 'pending' && sent !== undefined ? sent : undefined;
  // Closed (or left) while unknown: the kit's toast keeps the outcome and its Check again in reach.
  usePendingToast(unknown ? PENDING : null, attempt.check);
  const submit = () => {
    if (!dirty || attempt.unresolved) return;
    const v = { id: record.id, name: name.trim() };
    onSent(v, record.name);
    attempt.send(v);
  };
  return (
    <Drawer
      // The panel's remembered-width name, unique per page id; Drawer.resizekeys.test fails on a duplicate after scaffolding.
      resizeKey="__ID__-edit"
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('edit.title')}
      subtitle={record.name}
      size="sm"
      dirty={dirty && outcome !== 'done' && !unknown}
      busy={busy}
      footer={unknown ? <DrawerCancel label={t('edit.close')} /> : <FormFooter dirty={dirty} busy={busy} outcome={outcome} onSubmit={submit} submitLabel={t('edit.save')} />}
    >
      {unknown && <RenameBanner attempt={attempt} unknown={unknown} />}
      <Form onSubmit={submit} busy={busy} outcome={outcome}>
        <TextField label={t('edit.name')} value={name} onChange={setName} reserveError />
      </Form>
    </Drawer>
  );
}
