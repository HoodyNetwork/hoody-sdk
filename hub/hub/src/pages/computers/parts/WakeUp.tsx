// Start or Resume for one computer outside the Computers page (Home, Files, the first page): the same change, its held and unknown
// outcomes and its Dismiss as the Your computer card (../widget.tsx), sent as Home's.
import { computerLifecycle, useChangesVersion } from '@core';
import { Button, OutcomeBanner, useStrings, type OutcomeKind } from '@kit';
import { useMemo, useState } from 'react';
import strings from '../strings.en.json';
import { Held } from './Held';
import { dismissShownLifecycle, lifecycleElsewhere, lifecycleHeldOf, useWaking } from './ops';
import { asUnknown, useShownRealm } from './runner';

/** What became of a press; `error` for the message's own Details. */
interface Sent { readonly busy: boolean; readonly outcome?: OutcomeKind; readonly error?: unknown }

/** `size`: as tall as the buttons it stands beside. */
export function WakeUp({ id, name, paused, size = 'toolbar' }: { id: string; name: string; paused: boolean; size?: 'toolbar' | 'md' }) {
  const t = useStrings(strings);
  const lifecycle = computerLifecycle.use({ page: 'home' });
  const realm = useShownRealm();
  const version = useChangesVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is core's change signal
  const heldChange = useMemo(() => lifecycleHeldOf(id, realm), [id, realm, version]);
  // The last press and its outcome, of the computer it was pressed on: another computer shows neither.
  const [sentAt, setSentAt] = useState<({ id: string } & Sent) | null>(null);
  const sent: Sent = sentAt?.id === id ? sentAt : { busy: false };
  const settle = (of: string, next: Sent | null) =>
    setSentAt((cur) => (cur?.id === of ? (next ? { id: of, ...next } : null) : cur));
  const op = paused ? 'resume' : 'start';
  const waking = useWaking({ id, status: paused ? 'paused' : 'stopped' });
  return (
    <>
      <Button
        variant="primary"
        size={size}
        icon="play"
        busy={sent.busy || waking.waits}
        onPress={() => {
          if (sent.busy || waking.waits || sent.outcome === 'pending' || heldChange) return;
          setSentAt({ id, busy: true });
          const answered = waking.sending(op);
          void lifecycle
            .run({ id, op })
            .then((r): Sent => ({ busy: false, outcome: asUnknown({ outcome: r.outcome as OutcomeKind, code: r.error?.code ?? undefined }).outcome, error: r.error ?? undefined }))
            .catch((error: unknown): Sent => ({ busy: false, outcome: 'pending', error }))
            .then((next) => { answered(next.outcome === 'done'); settle(id, next.outcome === 'done' ? null : next); });
        }}
      >
        {t(`menu.${op}`)}
      </Button>
      {heldChange ? (
        <Held
          kind="lifecycle"
          name={name}
          dismissOnly={(heldChange.identity as { op?: unknown } | null)?.op === 'restart'}
          elsewhere={lifecycleElsewhere(heldChange, 'home')}
          onCheck={async () => { await lifecycle.readBack().catch(() => false); }}
          onDismiss={async () => { if (await dismissShownLifecycle(id, heldChange.hold, 'home')) settle(id, null); }}
        />
      ) : sent.outcome ? <OutcomeBanner kind={sent.outcome} error={sent.error} onCheck={() => { void lifecycle.readBack().catch(() => false).then((ok) => ok && settle(id, null)); }} /> : null}
    </>
  );
}
