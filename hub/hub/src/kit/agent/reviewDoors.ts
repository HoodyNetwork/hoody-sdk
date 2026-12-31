// reviewDoors: what a person can do about a review that did not finish, given by the page that holds the chat's dialogs. The strip draws
// them only on the review of the chat's last work (`turnId`): "Review again" reviews the last turn, whatever strip it is pressed on.
import { createContext } from 'react';
import type { agent } from '@core';

export interface ReviewDoorsValue {
  /** The review the doors belong to: the chat's last one, with nothing asked after it. */
  turnId: string;
  /** Opens Review now. */
  again: () => void;
  /** Opens the chat's Automatic review dialog, where it is switched off and its model is chosen. */
  settings: () => void;
  /** The same dialog for one purpose: another model is chosen and saved there, then Review now opens by itself. */
  other: () => void;
}

export const ReviewDoors = createContext<ReviewDoorsValue | null>(null);

/** The finished review nothing was asked after, by its turn id; '' for none. */
export function lastReviewed(blocks: readonly { k: string; review?: agent.AutoReview }[]): string {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i]!;
    if (b.k === 'user') return '';
    if (b.k === 'review' && b.review) return b.review.state === 'done' ? b.review.turnId : '';
  }
  return '';
}
