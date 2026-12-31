// A change that may have gone through, shown where it was sent: what was sent, Check again (reads, never
// resends) and a warned Dismiss. Used in place of a fresh form while core holds the change.
import type { HeldFrom } from '@core';
import { Band, Button, ConfirmDialog, PageLinkTo, StateBody, usePageVisible, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import strings from '../strings.en.json';

// The kinds whose send makes something: sending one again makes a second one. Any other is a change, repeated.
const MAKES: ReadonlySet<string> = new Set(['create', 'copy', 'aliasCreate', 'projectCreate']);

// The pages that share a lock with this one, by name; any other sender reads as "another page".
const PAGE_NAME = { computers: 'held.from.computers', scripts: 'held.from.scripts', keys: 'held.from.keys', home: 'held.from.home', programs: 'held.from.programs', board: 'held.from.board', bots: 'held.from.bots' } as const;

/** The Dismiss a question was opened for. */
interface Asked { go: () => unknown }

/** `elsewhere`: another page sent the change (core's heldBy 'other') and only that page can settle it, so there is
 *  no Dismiss here (it would not release it): a link to that page instead, when this load serves it. When core
 *  does not know which page it was, or that page is hidden, Check again: it only reads (core never judges another
 *  page's change, so it frees nothing here); the band goes when the sender's own proof or Dismiss frees the change. */
export function Held({
  kind,
  name,
  text,
  checking,
  dismissOnly,
  elsewhere,
  onCheck,
  onDismiss,
  more,
}: {
  /** Another way on, before Check again (Force stop beside a Stop nobody answered). */
  more?: ReactNode;
  kind: 'create' | 'copy' | 'remove' | 'rename' | 'colour' | 'realms' | 'ssh' | 'aliasCreate' | 'aliasRemove' | 'redeem' | 'run' | 'lifecycle' | 'projectCreate' | 'projectUpdate' | 'projectRemove' | 'makeDefault';
  name: string;
  /** The band's sentence, for a part that keeps its own words (it then takes the place of `held.<kind>`). */
  text?: string;
  checking?: boolean;
  dismissOnly?: boolean;
  elsewhere?: { from: HeldFrom | null } | null;
  onCheck: () => unknown;
  /** Absent: no Dismiss (the change frees only on its proof, as a lost project delete until a read found it). */
  onDismiss?: () => unknown;
}) {
  const t = useStrings(strings);
  // The question keeps the Dismiss the band had when it was opened: confirming frees what was shown then, never
  // a later send that took its place while the question was open.
  const [asked, setAsked] = useState<Asked | null>(null);
  const from = elsewhere?.from ?? null;
  const page = from && Object.hasOwn(PAGE_NAME, from.page) ? t(PAGE_NAME[from.page as keyof typeof PAGE_NAME]) : t('held.from.other');
  // Only a sender page this load serves gets a link: a hidden one gets none (not even its classic view).
  const fromServed = usePageVisible(from?.page ?? '');
  const sentence = elsewhere ? t('held.elsewhere', { page }) : (text ?? t(`held.${kind}`, { name }));
  return (
    <>
      <Band
        tone="warn"
        size="table"
        // This band says it: the shell then leaves its own message in the corner away.
        held={!elsewhere}
        actions={
          elsewhere ? (
            from && fromServed ? (
              <PageLinkTo page={from.page} href={from.path} variant="inline">{t('held.open', { page })}</PageLinkTo>
            ) : dismissOnly ? null : (
              <Button size="sm" onPress={() => void onCheck()} busy={checking}>{t('held.check')}</Button>
            )
          ) : (
            <>
              {more}
              {dismissOnly ? null : <Button size="sm" onPress={() => void onCheck()} busy={checking}>{t('held.check')}</Button>}
              {onDismiss && <Button size="sm" variant="ghost" onPress={() => setAsked({ go: onDismiss })}>{t('held.dismiss')}</Button>}
            </>
          )
        }
      >
        {sentence}
      </Band>
      {/* A band that turned read-only (another page's hold) takes its open question with it. */}
      <DismissQuestion kind={kind} asked={elsewhere ? null : asked} setAsked={setAsked} />
    </>
  );
}

/** A held creation as the create drawer's whole body: the form is gone, and this says why and what to do. */
export function HeldCreate({ name, onCheck, onDismiss }: { name: string; onCheck: () => unknown; onDismiss: () => unknown }) {
  const t = useStrings(strings);
  const [asked, setAsked] = useState<Asked | null>(null);
  return (
    <>
      {/* The mark of a lost answer said here (as Band's `held`): the shell leaves its own message in the corner away. */}
      <span hidden data-outcome="pending" />
      <StateBody
        state={{
          kind: 'notHere',
          icon: 'hourglass',
          title: t('held.title'),
          body: t('held.create', { name }),
          action: { id: 'held-check', label: t('held.check'), onPress: () => void onCheck() },
          second: { id: 'held-dismiss', label: t('held.dismiss'), opens: 'dialog', dismiss: true, onPress: () => setAsked({ go: onDismiss }) },
        }}
      />
      <DismissQuestion kind="create" asked={asked} setAsked={setAsked} />
    </>
  );
}

function DismissQuestion({ kind, asked, setAsked }: { kind: string; asked: Asked | null; setAsked: (a: Asked | null) => void }) {
  const t = useStrings(strings);
  return (
    <ConfirmDialog overlayId="computers-held-dismiss"
      isOpen={asked !== null}
      onOpenChange={(o) => !o && setAsked(null)}
      title={t('held.dismissTitle')}
      body={t(MAKES.has(kind) ? 'held.dismissBody' : 'held.dismissBodyChange')}
      confirmIcon="x"
      confirmLabel={t('held.dismissGo')}
      onConfirm={() => {
        const go = asked?.go;
        setAsked(null);
        if (go) void go();
      }}
    />
  );
}
