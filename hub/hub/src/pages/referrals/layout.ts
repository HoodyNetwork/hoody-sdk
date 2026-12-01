// The Referrals page's order, in one place, so the order can change here alone. Row A's order is also the phone
// order, where the two cards stack: links first (the page's action), then Referral credit. Then the sections in order.
export const ROW_A = ['links', 'credit'] as const;
export const SECTIONS = ['levels', 'people', 'monthly'] as const;

export type RowACard = (typeof ROW_A)[number];
export type Section = (typeof SECTIONS)[number];

/** Row A side by side from this much content width (px), as `.walletCols` (parts.module.css); under it the cards stack. */
export const WALLET_ROW_PX = 1060;
/** Blank rows between the page's blocks in a terminal (cards, banners, sections). */
export const BLOCK_GAP = 1;
