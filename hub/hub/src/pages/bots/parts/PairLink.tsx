// The one-tap pairing link of a Telegram code, under the code itself (owner code in Setup, invite code in People): the
// Bot's chat link with the code as its start parameter, to open on the phone or scan as a QR code. The link is as secret
// as the code (whoever opens it pairs, and with an owner code becomes the owner), so it is a kit SecretField (masked until
// Show, copied without showing, wiped with the page) and its QR code is the kit QrButton's, drawn only after Show. It is
// built from the code the holder has now and nothing else: no code, a code of the other kind, or a press still waiting
// for its answer all mean no link, and the holder's own wipes (Done, a cancel, the drawer closing, expiry, a newer issue)
// take it away with the code. The typed code stays above it as the way that always works.
import { CHAT_SLOTS, ChatNames, Disclosure, Facts, QrButton, RowNote, SecretField, Stack, useStrings } from '@kit';
import { pairLink, pairingMinutes } from '../chatFlow';
import { clearCode, useCodeMayHaveChanged, useHeldCode, type CodeKind } from '../codes';
import type { Channel } from '../data';
import strings from '../strings.en.json';

export interface PairLinkProps {
  /** The Bot's uid: with the chat app it names the code holder. */
  uid: string;
  /** The chat app: its kind and username decide whether a link exists at all. */
  channel: Channel;
  /** Which code this link carries: an owner code shows only in Setup, an invite only in People. */
  kind: CodeKind;
}

/** The pairing link of the code held now for this Telegram app, with Copy, Show and its QR code; nothing when there is no link to make. */
export function PairLink({ uid, channel, kind }: PairLinkProps) {
  const t = useStrings(strings);
  const held = useHeldCode(uid, channel.id);
  // A press with no answer yet: the agent may have replaced or removed the code, so there is no link, as with no code.
  const mayHaveChanged = useCodeMayHaveChanged(uid, channel.id);
  const link = held !== null && held.kind === kind && !mayHaveChanged ? pairLink(channel, held.code) : null;
  if (link === null) return null;
  const name = t('flow.pair.label');
  return (
    // Open from the start: the link is the quick way, the steps around it the way that always works.
    <Disclosure title={t('flow.pair.title')} defaultExpanded>
      <Stack gap={3}>
        <RowNote>
          <ChatNames text={t('flow.pair.how', CHAT_SLOTS)} />
        </RowNote>
        {/* A wipe of the link (the page hid, its context ended) drops the code too: the two are one secret. */}
        <SecretField label={name} value={link} once={false} copyLabel={t('flow.pair.copy')} onWipe={() => clearCode(uid, channel.id)} />
        <Facts
          label={t('flow.pair.facts')}
          layout="spec"
          columns={1}
          items={[
            { label: t('flow.pair.fact.qr'), value: <QrButton url={link} name={name} keyed reach={{ text: t(`flow.pair.reach.${kind}`) }} logo="bot" size="sm" /> },
            { label: t('flow.pair.fact.time'), value: t('flow.owner.fact.codeValue', { min: pairingMinutes(channel) }) },
            // Some Telegram apps open the chat without sending the code: Start sends it, and the typed code always works.
            { label: t('flow.pair.fact.fallback'), value: t('flow.pair.fact.fallbackValue') },
          ]}
        />
      </Stack>
    </Disclosure>
  );
}
