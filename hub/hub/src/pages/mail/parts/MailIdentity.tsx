import { Monogram } from '@kit';

// A sender can change their display name. Use the address for the tint in every view.
export function MailIdentity({ address, name, small }: { address: string; name?: string | null; small?: boolean }) {
  // The kit's one mark palette (never the accent's yellow): the same sender has the same colour on every page.
  return <Monogram name={name || address} size={small ? 'md' : 'lg'} tintKey={address} />;
}
