// Where a document leads: to the server or reservation it is about, and to paying it while it is open.
import { links } from '../links';
import type { BelongsTo, DocDetail } from './logic';

/** The page of what the document is about; null for a domain, an image and an older document, which name no such page. */
export function wayOf(about: BelongsTo | null): string | null {
  if (about?.type === 'subscription') return links.walletOf(about.id);
  // A rental's row in Your servers carries this id (inventory.ts otherRow).
  if (about?.type === 'rental') return links.walletOf(`rental-${about.id}`);
  return about?.type === 'reservation' ? links.servers({ tab: 'reservations' }) : null;
}

export const isOpenInvoice = (d: Pick<DocDetail, 'status'>): boolean => d.status === 'draft' || d.status === 'sent';

/** Paying an open invoice, where the Hub has a payment for it: a server's plan. */
export const payOf = (d: Pick<DocDetail, 'status' | 'belongsTo'>): string | null =>
  isOpenInvoice(d) && d.belongsTo?.type === 'subscription' ? links.checkout('pay', { sub: d.belongsTo.id, view: 'documents' }) : null;
